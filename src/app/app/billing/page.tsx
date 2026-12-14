import Billing from "./Billing";
export const metadata = { title: "Plans" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  return <><div className="page-head"><h1>Plans</h1></div><Billing upgraded={sp.upgraded === "1"} /></>;
}
