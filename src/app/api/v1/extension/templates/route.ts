// @public-route
import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/lib/api/response-headers";
import { getExtensionCorsHeaders } from "@/lib/api/extension-cors";
import { auth } from "@/lib/auth/config";
import { authenticateExtensionBearer } from "@/lib/auth/extension-token";
import { getDb } from "@/lib/db/prisma";
import { EXTENSION_VERSION } from "@/lib/version";
import { EXTENSION_CURATED_BLUEPRINTS } from "@/lib/extension-blueprints";

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: getExtensionCorsHeaders(request, "GET, OPTIONS"),
  });
}

export async function GET(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
  const corsHeaders = getExtensionCorsHeaders(request, "GET, OPTIONS");

  try {
    let userBlueprints: Array<{ id: string; title: string; category: string; desc: string; text: string }> = [];

    // Check optional authenticated session or bearer token for user's own cloud saved prompts
    try {
      let userId: string | undefined;
      const bearer = await authenticateExtensionBearer(request);
      if (bearer.provided) {
        if (bearer.ok) userId = bearer.user.id;
      } else {
        const session = await auth();
        userId = session?.user?.id;
      }

      if (userId) {
        const savedPrompts = await getDb().prompt.findMany({
          where: { userId, deletedAt: null },
          select: {
            id: true,
            title: true,
            category: true,
            enhancedText: true,
            originalText: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 10,
        });

        userBlueprints = savedPrompts.map((p) => ({
          id: p.id,
          title: p.title || "Untitled Blueprint",
          category: p.category || "Cloud",
          desc: p.originalText
            ? p.originalText.slice(0, 90) + (p.originalText.length > 90 ? "…" : "")
            : "Cloud prompt",
          text: p.enhancedText || p.originalText,
        }));
      }
    } catch {
      // Gracefully continue with curated templates if DB is unavailable
    }

    return jsonResponse(
      {
        success: true,
        version: EXTENSION_VERSION,
        data: {
          curated: EXTENSION_CURATED_BLUEPRINTS,
          userPrompts: userBlueprints,
        },
      },
      {
        requestId,
        headers: {
          ...corsHeaders,
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (error) {
    return jsonResponse(
      {
        success: false,
        error: (error as Error).message || "Failed to fetch extension templates",
        data: {
          curated: EXTENSION_CURATED_BLUEPRINTS,
          userPrompts: [],
        },
      },
      {
        status: 500,
        requestId,
        headers: corsHeaders,
      }
    );
  }
}
