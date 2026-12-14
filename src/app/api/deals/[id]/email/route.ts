import { body, handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { emailBrand } from "@/lib/emailbrand";
type Ctx = { params: Promise<{ id: string }> };
export const POST = handle(async (req: Request, { params }: Ctx) => emailBrand(await currentUser(), (await params).id, await body(req)));
