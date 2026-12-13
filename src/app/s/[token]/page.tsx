import { Logo } from "@/components/AppShell";
import Sign from "./Sign";
export const metadata = { robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <main className="wrap" style={{ maxWidth: 760 }}><div className="top"><Logo /></div><Sign token={(await params).token} /></main>;
}
