// @public-route: public read-only catalog of active models for extension settings
import { NextRequest, NextResponse } from "next/server";
import { getExtensionCorsHeaders } from "@/lib/api/extension-cors";
import { jsonResponse } from "@/lib/api/response-headers";
import { MODELS, type ModelProvider } from "@/lib/models";

const SUPPORTED_PROVIDERS: readonly ModelProvider[] = [
  "openai",
  "anthropic",
  "google",
  "openrouter",
  "nvidia",
];

export interface ExtensionCatalogModelItem {
  id: string;
  rawModel: string;
  name: string;
  provider: ModelProvider;
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: getExtensionCorsHeaders(request, "GET, OPTIONS"),
  });
}

export async function GET(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
  const corsHeaders = getExtensionCorsHeaders(request, "GET, OPTIONS");

  const grouped: Record<ModelProvider, ExtensionCatalogModelItem[]> = {
    openai: [],
    anthropic: [],
    google: [],
    openrouter: [],
    nvidia: [],
  };

  for (const model of MODELS) {
    if (model.availability !== "active") continue;
    if (!SUPPORTED_PROVIDERS.includes(model.provider)) continue;
    grouped[model.provider].push({
      id: model.id,
      rawModel: model.rawModel,
      name: model.name,
      provider: model.provider,
    });
  }

  return jsonResponse(
    {
      success: true,
      data: grouped,
      providers: grouped,
    },
    {
      requestId,
      headers: {
        ...corsHeaders,
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
