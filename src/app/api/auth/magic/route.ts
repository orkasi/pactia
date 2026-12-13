import { handle, body } from "@/lib/api";
import { requestMagicLink } from "@/lib/auth";
export const POST = handle(async (req: Request) => requestMagicLink(await body(req)));
