import { body, handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { startProCheckout } from "@/lib/billing";

export const POST = handle(async (req: Request) => {
  const b = (await body(req)) as { interval?: string };
  return startProCheckout(await currentUser(), b.interval === "year" ? "year" : "month");
});
