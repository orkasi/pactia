import Dashboard from "./Dashboard";
export const metadata = { title: "Deals" };
export const dynamic = "force-dynamic";
export default async function AppHome({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <Dashboard expired={(await searchParams).link === "expired"} />;
}
