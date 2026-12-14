import { cookies } from "next/headers";
import { config } from "./config";
import { token } from "./ids";

const STATE_COOKIE = "pactia_oauth_state";

export async function newState() {
  const state = token();
  (await cookies()).set(STATE_COOKIE, state, { httpOnly: true, sameSite: "lax", secure: config.appUrl.startsWith("https:"), path: "/", maxAge: 600 });
  return state;
}

export async function checkState(state: string | null) {
  const jar = await cookies();
  const expected = jar.get(STATE_COOKIE)?.value;
  jar.delete(STATE_COOKIE);
  if (!state || !expected || state !== expected) throw new Error("state");
}

export const tokenClaims = (idToken: string | undefined): Record<string, unknown> =>
  JSON.parse(Buffer.from((idToken || "").split(".")[1] || "", "base64url").toString() || "{}");
