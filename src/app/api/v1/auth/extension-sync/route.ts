// @public-route
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { verifySessionAccount } from "@/lib/auth/account";
import { authenticateExtensionBearer, signExtensionToken } from "@/lib/auth/extension-token";
import { jsonResponse } from "@/lib/api/response-headers";
import { getExtensionCorsHeaders } from "@/lib/api/extension-cors";

export async function OPTIONS(request?: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: getExtensionCorsHeaders(request, "GET, OPTIONS"),
  });
}

export async function GET(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
  const corsHeaders = getExtensionCorsHeaders(request, "GET, OPTIONS");

  try {
    let userId: string | null = null;
    let authVersion = 0;
    let sessionName: string | null | undefined = null;
    let sessionEmail: string | null | undefined = null;
    let sessionImage: string | null | undefined = null;

    const bearer = await authenticateExtensionBearer(request);
    if (bearer.provided) {
      if (!bearer.ok) {
        return jsonResponse(
          {
            authenticated: false,
            user: null,
            savedBlocks: [],
            error: bearer.error,
            code: bearer.code,
          },
          { status: bearer.status, requestId, headers: corsHeaders }
        );
      }
      userId = bearer.user.id;
      authVersion = bearer.user.authVersion;
    } else {
      const session = await auth();
      const account = session?.user?.id
        ? await verifySessionAccount(session.user.id, session.user.authVersion)
        : null;

      if (!session || !session.user || !account?.ok) {
        return jsonResponse(
          {
            authenticated: false,
            user: null,
            savedBlocks: [],
            message: "No active Web Session found. Using local client storage.",
          },
          { requestId, headers: corsHeaders }
        );
      }

      userId = session.user.id;
      authVersion = account.user.authVersion;
      sessionName = session.user.name;
      sessionEmail = session.user.email;
      sessionImage = session.user.image;
    }

    const { getDb } = await import("@/lib/db/prisma");
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [userRecord, userKeys, monthlyUsed, recentPrompts] = await Promise.all([
      getDb()
        .user.findUnique({
          where: { id: userId },
          select: { avatar: true, name: true, email: true },
        })
        .catch(() => null),
      getDb()
        .apiKey.findMany({
          where: { userId, isActive: true },
          select: { provider: true },
        })
        .catch(() => []),
      getDb()
        .usageLog.count({
          where: {
            userId,
            action: "enhance",
            createdAt: { gte: startOfMonth },
          },
        })
        .catch(() => 0),
      getDb()
        .prompt.findMany({
          where: { userId, deletedAt: null },
          select: { id: true, title: true, enhancedText: true, originalText: true, category: true },
          orderBy: { createdAt: "desc" },
          take: 6,
        })
        .catch(() => []),
    ]);

    const connectedProviders = userKeys.map((k) => k.provider);
    const extensionToken = signExtensionToken({ sub: userId, authVersion });

    return jsonResponse(
      {
        authenticated: true,
        extensionToken,
        user: {
          id: userId,
          name: userRecord?.name || sessionName || "Prompt+ User",
          email: userRecord?.email || sessionEmail || "",
          avatar:
            userRecord?.avatar ||
            sessionImage ||
            "https://api.dicebear.com/7.x/bottts/svg?seed=promptplus_arch",
        },
        quota: {
          monthlyUsed,
        },
        savedBlocks: [],
        connectedProviders,
        recentPrompts,
        syncedAt: new Date().toISOString(),
      },
      { requestId, headers: corsHeaders }
    );
  } catch (error) {
    return jsonResponse(
      {
        authenticated: false,
        error: error instanceof Error ? error.message : "Sync check failed",
      },
      { status: 500, requestId, headers: corsHeaders }
    );
  }
}
