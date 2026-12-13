import { Logo } from "@/components/AppShell";
import Pay from "./Pay";
export const metadata = { robots: { index: false } };
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string>> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  return <main className="wrap" style={{ maxWidth: 680 }}><div className="top"><Logo /></div><Pay token={token} paid={sp.paid === "1"} /></main>;
}
