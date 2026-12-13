import { handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { openBillingPortal } from "@/lib/billing";
export const POST = handle(async () => (await openBillingPortal(await currentUser())) ?? { url: null });
