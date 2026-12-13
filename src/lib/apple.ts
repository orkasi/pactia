import { createPrivateKey, sign } from "node:crypto";
import { config } from "./config";
import { checkState, newState, tokenClaims } from "./oauth";

export const appleEnabled = () => !!(config.appleClientId && config.appleTeamId && config.appleKeyId && config.applePrivateKey);
const redirectUri = () => `${config.appUrl}/api/auth/apple/callback`;

export async function appleAuthUrl() {
  const q = new URLSearchParams({
    client_id: config.appleClientId, redirect_uri: redirectUri(), response_type: "code",
    scope: "name email", response_mode: "form_post", state: await newState(),
  });
  return `https://appleid.apple.com/auth/authorize?${q}`;
}

function clientSecret() {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const iat = Math.floor(Date.now() / 1000);
  const head = b64({ alg: "ES256", kid: config.appleKeyId });
  const body = b64({ iss: config.appleTeamId, iat, exp: iat + 300, aud: "https://appleid.apple.com", sub: config.appleClientId });
  const key = createPrivateKey(config.applePrivateKey.replace(/\\n/g, "\n"));
  const sig = sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return `${head}.${body}.${sig}`;
}

export async function appleUser(code: string | null, state: string | null): Promise<{ email: string }> {
  await checkState(state);
  if (!code) throw new Error("code");
  const r = await fetch("https://appleid.apple.com/auth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: config.appleClientId, client_secret: clientSecret(), redirect_uri: redirectUri(), grant_type: "authorization_code" }),
  });
  if (!r.ok) throw new Error("token");
  const c = tokenClaims(((await r.json()) as { id_token?: string }).id_token);
  const verified = c.email_verified === true || c.email_verified === "true";
  if (c.iss !== "https://appleid.apple.com" || c.aud !== config.appleClientId || !c.email || !verified) throw new Error("claims");
  return { email: String(c.email).toLowerCase() };
}

export function appleName(raw: string | null): string | null {
  try {
    const n = JSON.parse(raw || "").name;
    return [n?.firstName, n?.lastName].filter(Boolean).join(" ").slice(0, 80) || null;
  } catch { return null; }
}
