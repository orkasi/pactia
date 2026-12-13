import { handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { addSampleDeals, removeSampleDeals } from "@/lib/sample";
export const POST = handle(async () => addSampleDeals(await currentUser()));
export const DELETE = handle(async () => removeSampleDeals(await currentUser()));
