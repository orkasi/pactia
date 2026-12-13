import { config } from "./config";
import { checkState, newState, tokenClaims } from "./oauth";

export const googleEnabled = () => !!(config.googleClientId && config.googleClientSecret);
const redirectUri = () => `${config.appUrl}/api/auth/google/callback`;

export async function googleAuthUrl() {
  const q = new URLSearchParams({
    client_id: config.googleClientId, redirect_uri: redirectUri(), response_type: "code",
    scope: "openid email profile", state: await newState(), prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export async function googleUser(code: string | null, state: string | null): Promise<{ email: string; name: string | null }> {
  await checkState(state);
  if (!code) throw new Error("code");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: config.googleClientId, client_secret: config.googleClientSecret, redirect_uri: redirectUri(), grant_type: "authorization_code" }),
  });
  if (!r.ok) throw new Error("token");
  const c = tokenClaims(((await r.json()) as { id_token?: string }).id_token);
  const fromGoogle = c.iss === "https://accounts.google.com" || c.iss === "accounts.google.com";
  if (!fromGoogle || c.aud !== config.googleClientId || !c.email || c.email_verified !== true) throw new Error("claims");
  return { email: String(c.email).toLowerCase(), name: c.name ? String(c.name) : null };
}
