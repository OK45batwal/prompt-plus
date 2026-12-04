// @public-route
import { NextRequest, NextResponse } from "next/server";
import { validateCsrf } from "@/lib/auth/csrf";
import { calculateStructuralScore } from "@/lib/scoring";
import { auth } from "@/lib/auth/config";
import { verifySessionAccount, sessionCheckMessage } from "@/lib/auth/account";
import { authenticateExtensionBearer } from "@/lib/auth/extension-token";
import { getDb } from "@/lib/db/prisma";
import { normalizeTags } from "@/lib/prompts/tags";
import { jsonResponse } from "@/lib/api/response-headers";
import { getExtensionCorsHeaders } from "@/lib/api/extension-cors";
import {
  checkIpRateLimitAsync,
  extractClientIp,
  getRateLimitHeaders,
  rateLimitStatus,
  rateLimitMessage,
} from "@/lib/rate-limit";

export async function OPTIONS(request?: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: getExtensionCorsHeaders(request, "POST, OPTIONS"),
  });
}

export async function POST(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
  const corsHeaders = getExtensionCorsHeaders(request, "POST, OPTIONS");

  try {
    let userId: string;

    const bearer = await authenticateExtensionBearer(request);
    if (bearer.provided) {
      if (!bearer.ok) {
        return jsonResponse(
          { success: false, error: bearer.error, code: bearer.code },
          { status: bearer.status, requestId, headers: corsHeaders }
        );
      }
      // Valid extension bearer token skips CSRF.
      userId = bearer.user.id;
    } else {
      const session = await auth();

      if (!session || !session.user?.id) {
        return jsonResponse(
          { success: false, error: "Authentication required to save prompts to cloud library." },
          { status: 401, requestId, headers: corsHeaders }
        );
      }

      const csrf = validateCsrf(request);
      if (!csrf.valid) {
        return jsonResponse(
          { success: false, error: "CSRF validation failed" },
          { status: 403, requestId, headers: corsHeaders }
        );
      }

      const account = await verifySessionAccount(session.user.id, session.user.authVersion);
      if (!account.ok) {
        return jsonResponse(
          { success: false, error: sessionCheckMessage(account), code: account.reason },
          { status: account.status, requestId, headers: corsHeaders }
        );
      }

      userId = session.user.id;
    }

    const ip = extractClientIp(request);
    const rateCheck = await checkIpRateLimitAsync(`ext_save:${userId}:${ip}`, 60, 60 * 1000);
    if (!rateCheck.allowed) {
      return jsonResponse(
        { success: false, error: rateLimitMessage(rateCheck) },
        {
          status: rateLimitStatus(rateCheck),
          headers: { ...corsHeaders, ...getRateLimitHeaders(rateCheck) },
          requestId,
        }
      );
    }

    let body: {
      originalText?: string;
      enhancedText?: string;
      category?: string;
      tags?: string | string[];
      tone?: string;
      model?: string;
      score?: number;
    };

    try {
      body = await request.json();
    } catch {
      return jsonResponse(
        { success: false, error: "Invalid JSON body" },
        { status: 400, requestId, headers: corsHeaders }
      );
    }

    if (
      !body ||
      (body.originalText !== undefined && typeof body.originalText !== "string") ||
      (body.enhancedText !== undefined && typeof body.enhancedText !== "string")
    ) {
      return jsonResponse(
        { success: false, error: "Prompt text must be a string" },
        { status: 400, requestId, headers: corsHeaders }
      );
    }
    const originalText = (body.originalText || "").trim();
    const enhancedText = (body.enhancedText || "").trim();

    if (!originalText && !enhancedText) {
      return jsonResponse(
        { success: false, error: "Prompt text is required" },
        { status: 400, requestId, headers: corsHeaders }
      );
    }

    if (originalText.length > 50000 || enhancedText.length > 50000) {
      return jsonResponse(
        { success: false, error: "Prompt text exceeds maximum allowed length of 50,000 characters." },
        { status: 400, requestId, headers: corsHeaders }
      );
    }

    const title =
      originalText.length > 50
        ? originalText.slice(0, 50).trim() + "…"
        : originalText || "Extension Prompt";

    const savedPrompt = await getDb().prompt.create({
      data: {
        userId,
        title,
        originalText: originalText || enhancedText,
        enhancedText: enhancedText || originalText,
        category: body.category || "General",
        tags: normalizeTags(body.tags),
        tone: body.tone || "code",
        model: body.model || "not-recorded",
        score: JSON.parse(
          JSON.stringify({
            ...calculateStructuralScore(enhancedText || originalText),
            measuredBy: "structural",
            measuredTotal: null,
            originalTotal: calculateStructuralScore(originalText || enhancedText).total,
            enhancedTotal: calculateStructuralScore(enhancedText || originalText).total,
          })
        ),
      },
      select: {
        id: true,
        title: true,
        originalText: true,
        enhancedText: true,
        category: true,
        tags: true,
        tone: true,
        model: true,
        score: true,
        createdAt: true,
      },
    });

    // Record usage log
    await getDb()
      .usageLog.create({
        data: {
          userId,
          action: "extension_save",
          promptId: savedPrompt.id,
        },
      })
      .catch((err) => {
        console.error("[save-prompt] Failed to record usage log:", err);
      });

    return jsonResponse(
      {
        success: true,
        data: savedPrompt,
        message: "Prompt saved to Cloud Library successfully",
      },
      { status: 201, requestId, headers: corsHeaders }
    );
  } catch (error) {
    return jsonResponse(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to save prompt",
      },
      { status: 500, requestId, headers: corsHeaders }
    );
  }
}
