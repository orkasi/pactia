import { handle, body } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { BrandInput, createBrand, listBrands } from "@/lib/deals";
export const GET = handle(async () => ({ brands: listBrands(await currentUser()) }));
export const POST = handle(async (req: Request) => createBrand(await currentUser(), BrandInput.parse(await body(req))));
