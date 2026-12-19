// @public-route: rate-limited extension enhancement with CORS, bearer/session auth, and deterministic fallback.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { callLLM, createLLMCacheKey } from "@/lib/llm/providers";
import {
  buildArchitectMetaPrompt,
  cleanMasterPromptOutput,
  normalizeContextRules,
} from "@/lib/llm/meta-prompt";
import { resolveServerApiKey, defaultModelForProvider } from "@/lib/llm/server-api-key";
import { canIncurProviderCharges, resolveModelReference } from "@/lib/models";
import {
  checkIpRateLimitAsync,
  extractClientIp,
  getRateLimitHeaders,
  rateLimitStatus,
  rateLimitMessage,
} from "@/lib/rate-limit";
import { executeLoopEngineering } from "@/lib/prompt-engine";
import { enhancementCache } from "@/lib/llm/cache";
import { auth } from "@/lib/auth/config";
import { validateCsrf } from "@/lib/auth/csrf";
import { verifySessionAccount, sessionCheckMessage } from "@/lib/auth/account";
import { authenticateExtensionBearer } from "@/lib/auth/extension-token";
import { getExtensionCorsHeaders } from "@/lib/api/extension-cors";

const RETIRED_MODEL_MESSAGE =
  "This model was retired. Retry with Auto or use Instant.";

function isRetiredModelError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err || "");
  return /is no longer available|not found|deprecated|\b404\b|model_not_found/i.test(message);
}

function getModelLabel(modelId: string | undefined | null): string {
  if (!modelId || modelId === "promptplus-engine") return "Instant";
  const resolved = resolveModelReference(modelId);
  return resolved?.name || modelId;
}

const contextFieldSchema = z
  .union([z.string().max(5000), z.array(z.string().max(1000)).max(50)])
  .optional();

const extensionEnhanceSchema = z.object({
  text: z.string().trim().min(1).max(10000),
  apiKey: z.string().min(5).optional(),
  provider: z.enum(["openai", "anthropic", "openrouter", "nvidia", "google"]).optional(),
  model: z.string().trim().min(1).optional(),
  category: z.string().optional(),
  tone: z.string().optional(),
  length: z.string().optional(),
  level: z.enum(["quick", "deep", "expert"]).optional().default("deep"),
  activeContext: contextFieldSchema,
  context: contextFieldSchema,
});

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: getExtensionCorsHeaders(request, "POST, OPTIONS"),
  });
}

export async function POST(request: NextRequest) {
  const corsHeaders = getExtensionCorsHeaders(request, "POST, OPTIONS");
  const ip = extractClientIp(request);

  const rateCheck = await checkIpRateLimitAsync(`ext:${ip}`, 120, 60 * 60 * 1000);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: rateLimitMessage(rateCheck) },
      {
        status: rateLimitStatus(rateCheck),
        headers: { ...corsHeaders, ...getRateLimitHeaders(rateCheck) },
      }
    );
  }

  let tenantId: string | undefined;
  let isAuthenticated = false;

  const bearer = await authenticateExtensionBearer(request);
  if (bearer.provided) {
    if (!bearer.ok) {
      return NextResponse.json(
        { error: bearer.error, code: bearer.code },
        { status: bearer.status, headers: corsHeaders }
      );
    }
    // Valid extension bearer token skips CSRF.
    tenantId = bearer.user.id;
    isAuthenticated = true;
  } else {
    const session = await auth().catch(() => null);
    if (session?.user?.id) {
      const csrf = validateCsrf(request);
      if (!csrf.valid) {
        return NextResponse.json(
          { error: "CSRF validation failed" },
          { status: 403, headers: corsHeaders }
        );
      }

      const account = await verifySessionAccount(session.user.id, session.user.authVersion);
      if (!account.ok) {
        return NextResponse.json(
          { error: sessionCheckMessage(account), code: account.reason },
          { status: account.status, headers: corsHeaders }
        );
      }

      tenantId = account.user.id;
      isAuthenticated = true;
    }
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400, headers: corsHeaders });
  }

  const parseResult = extensionEnhanceSchema.safeParse(body);
  if (!parseResult.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parseResult.error.flatten() },
      { status: 400, headers: corsHeaders }
    );
  }

  const { text, apiKey, provider, model, category, tone, length, level, activeContext, context } =
    parseResult.data;

  const catalogModel = model ? resolveModelReference(model) : undefined;
  if (model && !catalogModel) {
    return NextResponse.json(
      { error: `Unknown or unsupported model: ${model}` },
      { status: 400, headers: corsHeaders }
    );
  }
  if (catalogModel && catalogModel.availability !== "active") {
    const isDeprecated = catalogModel.availability === "deprecated";
    return NextResponse.json(
      {
        error: isDeprecated
          ? RETIRED_MODEL_MESSAGE
          : `Selected model is unavailable: ${model}`,
        ...(isDeprecated ? { errorCode: "model_retired" } : {}),
      },
      { status: 400, headers: corsHeaders }
    );
  }
  if (provider && catalogModel && catalogModel.provider !== provider) {
    return NextResponse.json(
      { error: `Model ${model} does not belong to provider ${provider}` },
      { status: 400, headers: corsHeaders }
    );
  }

  // Without an explicit provider or a catalog model, an apiKey would be forwarded
  // to the OpenRouter default even if it belongs to another provider.
  if (apiKey && !provider && !model) {
    return NextResponse.json(
      { error: "provider is required when apiKey is supplied" },
      { status: 400, headers: corsHeaders }
    );
  }

  const resolvedProvider = provider || catalogModel?.provider || "openrouter";

  let effectiveKey = apiKey || "";
  let effectiveProvider = resolvedProvider;

  if (!effectiveKey) {
    // Operator keys only ever pay for a model whose terms allow it; a request for a
    // paid model from an anonymous extension user gets the deterministic engine.
    const operatorMayPay = !catalogModel || !canIncurProviderCharges(catalogModel);
    if (isAuthenticated && operatorMayPay) {
      const serverKey = resolveServerApiKey(resolvedProvider);
      if (serverKey && serverKey.provider === resolvedProvider) {
        effectiveKey = serverKey.apiKey;
        effectiveProvider = serverKey.provider;
      }
    } else {
      effectiveKey = "";
    }
  }

  const reqModel =
    catalogModel && effectiveProvider === catalogModel.provider
      ? catalogModel.rawModel
      : defaultModelForProvider(effectiveProvider);

  const contextRules = normalizeContextRules(activeContext, context);
  const contextText = contextRules.join("\n");

  const cacheKey = createLLMCacheKey({
    tenantId,
    apiKey: effectiveKey,
    provider: effectiveProvider,
    text,
    model: reqModel,
    category,
    tone,
    length,
    level,
    activeContext: contextText,
  });
  const cached = tenantId ? enhancementCache.get(cacheKey) : null;
  if (cached) {
    const cleanCachedText = cleanMasterPromptOutput(cached.enhancedText);
    return NextResponse.json(
      {
        success: true,
        cached: true,
        data: {
          enhanced: cleanCachedText,
          model: cached.model,
          modelLabel: getModelLabel(cached.model),
          tokensIn: cached.tokensIn || 0,
          tokensOut: cached.tokensOut || 0,
          provider: "cache",
        },
      },
      { headers: corsHeaders }
    );
  }

  const { metaPrompt, systemInstruction } = buildArchitectMetaPrompt(
    text,
    category,
    tone,
    length,
    level,
    contextRules
  );

  const modelCandidates = effectiveKey.trim()
    ? [{ provider: effectiveProvider, key: effectiveKey, model: reqModel }]
    : [];

  let fallback = false;
  let fallbackReason: string | undefined;
  let errorCode: string | undefined;

  for (const candidate of modelCandidates) {
    try {
      const response = await callLLM({
        tenantId,
        provider: candidate.provider,
        apiKey: candidate.key,
        model: candidate.model,
        systemPrompt: systemInstruction,
        userPrompt: metaPrompt,
        temperature: 0.7,
        maxTokens: 1200,
      });

      const cleanedOutput = cleanMasterPromptOutput(response.content);
      if (!cleanedOutput.trim()) throw new Error("Provider returned an empty enhancement");

      if (tenantId) {
        enhancementCache.set(cacheKey, {
          enhancedText: cleanedOutput,
          model: response.model,
          tokensIn: response.tokensIn,
          tokensOut: response.tokensOut,
        });
      }

      // Non-blocking usage logging only (save-prompt is the only Prompt creation path)
      if (tenantId) {
        const logUserId = tenantId;
        void (async () => {
          try {
            const { getDb } = await import("@/lib/db/prisma");
            await getDb()
              .usageLog.create({
                data: {
                  userId: logUserId,
                  action: "enhance",
                  provider: response.provider,
                  model: response.model,
                  tokensIn: response.tokensIn,
                  tokensOut: response.tokensOut,
                  success: true,
                },
              })
              .catch(() => {});
          } catch {
            // DB fail-safe
          }
        })();
      }

      const modelLabel = getModelLabel(response.model);
      return NextResponse.json(
        {
          enhanced: cleanedOutput,
          model: response.model,
          modelLabel,
          provider: response.provider,
          data: {
            enhanced: cleanedOutput,
            model: response.model,
            modelLabel,
            provider: response.provider,
          },
        },
        { headers: corsHeaders }
      );
    } catch (err) {
      fallback = true;
      if (isRetiredModelError(err)) {
        fallbackReason = RETIRED_MODEL_MESSAGE;
        errorCode = "model_retired";
      } else {
        fallbackReason = err instanceof Error ? err.message : "Cloud provider request failed";
      }
      console.warn(`[Extension Backend] Candidate ${candidate.model} failed; using deterministic engine.`);
    }
  }

  const preferences = [
    tone && `Tone: ${tone}`,
    length && `Length: ${length}`,
    category && `Category: ${category}`,
    contextText && `Active Context Rules:\n${contextText}`,
  ]
    .filter(Boolean)
    .join("\n");
  const result = executeLoopEngineering(preferences ? `${text}\n\n${preferences}` : text, {
    maxCycles: level === "quick" ? 1 : 3,
    zeroFluff: true,
  });
  return NextResponse.json(
    {
      enhanced: result.finalPrompt,
      model: "promptplus-engine",
      modelLabel: "Instant",
      provider: "engine",
      source: "engine",
      ...(fallback
        ? {
            fallback: true,
            fallbackReason,
            ...(errorCode ? { errorCode } : {}),
          }
        : {}),
    },
    { headers: corsHeaders }
  );
}
