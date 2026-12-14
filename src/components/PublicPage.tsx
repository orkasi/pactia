import Link from "next/link";
import { Logo } from "@/components/AppShell";

export default function PublicPage({ children, foot = true }: { children: React.ReactNode; foot?: boolean }) {
  return (
    <main className="wrap pub">
      <div className="top"><Logo /></div>
      {children}
      {foot && <footer className="pub-foot">Sent with <Link href="/">Pactia</Link>, usage rights tracking for UGC creators. <Link href="/legal">Privacy &amp; Terms</Link></footer>}
    </main>
  );
}
