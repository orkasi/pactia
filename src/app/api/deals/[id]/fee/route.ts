import { body, handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { setFeePaid } from "@/lib/fees";
type Ctx = { params: Promise<{ id: string }> };
export const POST = handle(async (req: Request, { params }: Ctx) => setFeePaid(await currentUser(), (await params).id, await body(req)));
