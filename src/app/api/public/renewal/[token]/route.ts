import { handle } from "@/lib/api";
import { renewalByToken } from "@/lib/renewals";
type Ctx = { params: Promise<{ token: string }> };
export const GET = handle(async (_r: Request, { params }: Ctx) => {
  const { renewal, deal, timeline } = renewalByToken((await params).token);
  return {
    status: deal.status === "cancelled" && renewal.status === "open" ? "cancelled" : renewal.status, extra_days: renewal.extra_days, price_cents: renewal.price_cents, currency: renewal.currency,
    deal: { title: deal.title, brand: deal.brand_name, usage_type: deal.usage_type, end_date: timeline.end_date },
  };
});
