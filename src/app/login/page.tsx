import Link from "next/link";
import { Logo } from "@/components/AppShell";
import { googleEnabled } from "@/lib/google";
import { appleEnabled } from "@/lib/apple";
import Login from "./Login";
export const metadata = { title: "Log in" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="wrap login">
      <div className="top"><Logo /></div>
      <Login google={googleEnabled()} apple={appleEnabled()} error={error === "google" || error === "apple" ? `${error === "google" ? "Google" : "Apple"} sign-in didn't work. Try again or use your email.` : null} />
      <footer className="pub-foot"><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></footer>
    </main>
  );
}
