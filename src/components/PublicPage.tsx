import Link from "next/link";
import { Logo } from "@/components/AppShell";

export default function PublicPage({ children }: { children: React.ReactNode }) {
  return (
    <main className="wrap pub">
      <div className="top"><Logo /></div>
      {children}
      <footer className="pub-foot">Sent with <Link href="/">Pactia</Link>, usage rights tracking for UGC creators. <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></footer>
    </main>
  );
}
