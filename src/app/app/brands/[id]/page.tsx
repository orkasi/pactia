import Brand from "./Brand";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Brand id={(await params).id} />;
}
