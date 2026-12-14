import PublicPage from "@/components/PublicPage";
import Renew from "./Renew";
export const metadata = { title: "Renew usage rights", robots: { index: false } };
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string>> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  return <PublicPage><Renew token={token} paid={sp.paid === "1"} /></PublicPage>;
}
