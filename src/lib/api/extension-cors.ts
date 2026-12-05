import { PUBLISHED_EXTENSION_ID } from "@/lib/auth/csrf";

const STATIC_ALLOWED_ORIGINS = new Set([
  "https://prompt-plus-three.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

function configuredExtensionIds(): string[] {
  const configured = (process.env.EXTENSION_ORIGINS || "")
    .split(",")
    .map((value) => value.trim().replace(/^chrome-extension:\/\//, "").replace(/\/$/, ""))
    .filter(Boolean);
  return configured.length > 0 ? configured : [PUBLISHED_EXTENSION_ID];
}

function configuredAppOrigins(): string[] {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    ...(process.env.TRUSTED_ORIGINS || "").split(","),
  ];
  const origins: string[] = [];
  for (const item of candidates) {
    const trimmed = (item || "").trim();
    if (!trimmed) continue;
    try {
      origins.push(new URL(trimmed).origin);
    } catch {
      // Ignore malformed origin entries
    }
  }
  return origins;
}

/**
 * Checks whether an Origin header is permitted to access extension API endpoints.
 */
export function isAllowedExtensionOrigin(origin: string | null | undefined): origin is string {
  if (!origin) return false;

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  if (parsed.protocol === "chrome-extension:") {
    if (!parsed.hostname) return false;
    // Mirror the CSRF gate: an unpacked dev extension has a different id.
    if (process.env.NODE_ENV !== "production") return true;
    return configuredExtensionIds().includes(parsed.hostname);
  }

  if (STATIC_ALLOWED_ORIGINS.has(parsed.origin)) {
    return true;
  }

  return configuredAppOrigins().includes(parsed.origin);
}

/**
 * Builds restricted CORS headers for extension endpoints with `Vary: Origin`.
 * Never emits `Access-Control-Allow-Origin: *`.
 */
export function getExtensionCorsHeaders(
  request?: Request,
  methods: string = "GET, POST, OPTIONS"
): Record<string, string> {
  const origin = request?.headers.get("origin");
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-PromptPlus-Client, X-Requested-With, X-Title, HTTP-Referer",
    Vary: "Origin",
  };

  if (isAllowedExtensionOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return headers;
}
