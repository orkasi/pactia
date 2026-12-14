import Proof from "./Proof";
export const metadata = { title: "Signed terms" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Proof id={(await params).id} />;
}
