import { handle } from "@/lib/api";
import { publicFee } from "@/lib/fees";
type Ctx = { params: Promise<{ token: string }> };
export const GET = handle(async (_r: Request, { params }: Ctx) => publicFee((await params).token));
