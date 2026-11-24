import { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/prisma";
import { normalizeTags } from "@/lib/prompts/tags";
import { withAuth } from "@/lib/api/with-auth";
import { jsonResponse } from "@/lib/api/response-headers";

export const GET = withAuth(async (req: NextRequest, { userId, requestId }) => {
  const url = new URL(req.url);
  const id = url.pathname.split("/").pop();

  if (!id) {
    return jsonResponse({ error: "Missing prompt ID" }, { status: 400, requestId });
  }

  const prompt = await getDb().prompt.findFirst({
    where: { id, userId, deletedAt: null },
    include: { versions: { orderBy: { version: "desc" }, take: 50 } },
  });

  if (!prompt) {
    return jsonResponse({ error: "Prompt not found" }, { status: 404, requestId });
  }

  return jsonResponse({ data: prompt }, { requestId });
});

export const PATCH = withAuth(async (req: NextRequest, { userId, requestId }) => {
  const url = new URL(req.url);
  const id = url.pathname.split("/").pop();

  if (!id) {
    return jsonResponse({ error: "Missing prompt ID" }, { status: 400, requestId });
  }

  const existing = await getDb().prompt.findFirst({
    where: { id, userId, deletedAt: null },
    select: { id: true, enhancedText: true },
  });

  if (!existing) {
    return jsonResponse({ error: "Prompt not found" }, { status: 404, requestId });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, { status: 400, requestId });
  }

  const data: Record<string, unknown> = {};
  if (typeof body.enhancedText === "string") data.enhancedText = body.enhancedText;
  // Assessments are written by the scoring route, never trusted from a client.
  if (typeof body.enhancedText === "string" && body.enhancedText !== existing.enhancedText) data.score = Prisma.DbNull;
  if (body.analysis !== undefined) data.analysis = body.analysis;
  if (typeof body.title === "string") data.title = body.title;
  if (typeof body.isFavorite === "boolean") data.isFavorite = body.isFavorite;
  if (body.tags !== undefined) {
    data.tags = normalizeTags(body.tags as string | string[] | null);
  }

  if (Object.keys(data).length === 0) {
    return jsonResponse({ error: "No valid fields to update" }, { status: 400, requestId });
  }

  const updated = await getDb().prompt.update({
    where: { id },
    data,
    select: { id: true, enhancedText: true, score: true, analysis: true, title: true, tags: true, isFavorite: true, updatedAt: true },
  });

  return jsonResponse({ data: updated }, { requestId });
});

export const DELETE = withAuth(async (req: NextRequest, { userId, requestId }) => {
  const url = new URL(req.url);
  const id = url.pathname.split("/").pop();

  if (!id) {
    return jsonResponse({ error: "Missing prompt ID" }, { status: 400, requestId });
  }

  // Soft-delete: set deletedAt timestamp instead of cascading hard delete
  const result = await getDb().prompt.updateMany({
    where: { id, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  });

  if (result.count === 0) {
    return jsonResponse({ error: "Prompt not found" }, { status: 404, requestId });
  }

  return jsonResponse(
    { message: "Prompt soft-deleted successfully", id },
    { requestId }
  );
});
