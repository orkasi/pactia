import EditDeal from "./EditDeal";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EditDeal id={(await params).id} />;
}
