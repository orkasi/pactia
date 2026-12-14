import PublicPage from "@/components/PublicPage";
import Sign from "./Sign";
export const metadata = { robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <PublicPage><Sign token={(await params).token} /></PublicPage>;
}
