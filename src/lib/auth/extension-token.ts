import crypto from "node:crypto";
import { verifySessionAccount, sessionCheckMessage } from "@/lib/auth/account";

export const EXTENSION_TOKEN_DOMAIN = "promptplus-extension-v1";
export const EXTENSION_TOKEN_SCOPE = "extension" as const;
export const DEFAULT_EXTENSION_TOKEN_TTL_SECONDS = 3600;

export interface ExtensionTokenPayload {
  sub: string;
  authVersion: number;
  scope: typeof EXTENSION_TOKEN_SCOPE;
  exp: number;
}

export type VerifyExtensionTokenResult =
  | { valid: true; payload: ExtensionTokenPayload }
  | { valid: false; reason: string };

export type ExtensionBearerAuthResult =
  | { provided: false }
  | {
      provided: true;
      ok: true;
      user: { id: string; authVersion: number; emailVerified: Date | null };
      payload: ExtensionTokenPayload;
    }
  | {
      provided: true;
      ok: false;
      status: 401 | 503;
      error: string;
      code: string;
    };

function getExtensionSecret(): string {
  const configuredSecret = (
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.ENCRYPTION_KEY ||
    ""
  )
    .replace(/['"\r\n]/g, "")
    .trim();

  if (process.env.NODE_ENV === "production" && !configuredSecret) {
    throw new Error(
      "CRITICAL SECURITY ERROR: AUTH_SECRET or NEXTAUTH_SECRET must be configured in production."
    );
  }

  return configuredSecret || "development-secret-fallback-key-32chars";
}

function deriveSigningKey(secret: string): Buffer {
  return crypto
    .createHmac("sha256", secret)
    .update(EXTENSION_TOKEN_DOMAIN)
    .digest();
}

function signPayloadEncoded(encodedPayload: string, signingKey: Buffer): string {
  return crypto
    .createHmac("sha256", signingKey)
    .update(`${EXTENSION_TOKEN_DOMAIN}.${encodedPayload}`)
    .digest("base64url");
}

/**
 * Signs a short-lived HMAC-SHA256 bearer token scoped to the browser extension.
 */
export function signExtensionToken(
  subject: { sub: string; authVersion: number },
  ttlSeconds: number = DEFAULT_EXTENSION_TOKEN_TTL_SECONDS
): string {
  if (!subject.sub || typeof subject.sub !== "string") {
    throw new Error("Extension token subject (sub) is required");
  }
  if (!Number.isInteger(subject.authVersion)) {
    throw new Error("Extension token authVersion must be an integer");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload: ExtensionTokenPayload = {
    sub: subject.sub,
    authVersion: subject.authVersion,
    scope: EXTENSION_TOKEN_SCOPE,
    exp: nowSeconds + Math.max(1, Math.floor(ttlSeconds)),
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayloadEncoded(encodedPayload, deriveSigningKey(getExtensionSecret()));
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies an extension bearer token's HMAC signature, structure, scope, and expiration.
 */
export function verifyExtensionToken(token: string): VerifyExtensionTokenResult {
  if (!token || typeof token !== "string") {
    return { valid: false, reason: "Missing extension token" };
  }

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: "Malformed extension token" };
  }

  const [encodedPayload, providedSignature] = parts;
  const expectedSignature = signPayloadEncoded(
    encodedPayload,
    deriveSigningKey(getExtensionSecret())
  );

  const providedBuf = Buffer.from(providedSignature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { valid: false, reason: "Invalid extension token signature" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
  } catch {
    return { valid: false, reason: "Invalid extension token payload" };
  }

  if (!parsed || typeof parsed !== "object") {
    return { valid: false, reason: "Invalid extension token payload" };
  }

  const candidate = parsed as Record<string, unknown>;
  if (typeof candidate.sub !== "string" || !candidate.sub.trim()) {
    return { valid: false, reason: "Invalid extension token subject" };
  }
  if (typeof candidate.authVersion !== "number" || !Number.isInteger(candidate.authVersion)) {
    return { valid: false, reason: "Invalid extension token authVersion" };
  }
  if (candidate.scope !== EXTENSION_TOKEN_SCOPE) {
    return { valid: false, reason: "Invalid extension token scope" };
  }
  if (typeof candidate.exp !== "number" || !Number.isFinite(candidate.exp)) {
    return { valid: false, reason: "Invalid extension token expiry" };
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (candidate.exp <= nowSeconds) {
    return { valid: false, reason: "Extension token expired" };
  }

  return {
    valid: true,
    payload: {
      sub: candidate.sub,
      authVersion: candidate.authVersion,
      scope: EXTENSION_TOKEN_SCOPE,
      exp: candidate.exp,
    },
  };
}

/**
 * Extracts a Bearer token from the Authorization header if present.
 */
export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : null;
}

/**
 * Authenticates an extension request carrying `Authorization: Bearer <token>`
 * and checks `verifySessionAccount(sub, authVersion)` against the database.
 */
export async function authenticateExtensionBearer(
  request: Request
): Promise<ExtensionBearerAuthResult> {
  const token = extractBearerToken(request);
  if (!token) {
    return { provided: false };
  }

  const verified = verifyExtensionToken(token);
  if (!verified.valid) {
    return {
      provided: true,
      ok: false,
      status: 401,
      error: verified.reason,
      code: "invalid_token",
    };
  }

  const account = await verifySessionAccount(
    verified.payload.sub,
    verified.payload.authVersion
  );
  if (!account.ok) {
    return {
      provided: true,
      ok: false,
      status: account.status,
      error: sessionCheckMessage(account),
      code: account.reason,
    };
  }

  return {
    provided: true,
    ok: true,
    user: account.user,
    payload: verified.payload,
  };
}
