import PublicPage from "@/components/PublicPage";
import Pay from "./Pay";
export const metadata = { title: "Pay the fee", robots: { index: false } };
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string>> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  return <PublicPage><Pay token={token} paid={sp.paid === "1"} /></PublicPage>;
}
