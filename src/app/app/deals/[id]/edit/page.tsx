import EditDeal from "./EditDeal";
export const metadata = { title: "Edit terms" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EditDeal id={(await params).id} />;
}
