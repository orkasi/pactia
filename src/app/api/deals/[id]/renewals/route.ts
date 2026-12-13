import { handle, body } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { createRenewal } from "@/lib/renewals";
type Ctx = { params: Promise<{ id: string }> };
export const POST = handle(async (req: Request, { params }: Ctx) => createRenewal(await currentUser(), (await params).id, await body(req)));
