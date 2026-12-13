export const config = {
  appUrl: (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, ""),
  freeDealLimit: Number(process.env.FREE_DEAL_LIMIT || 3),
  proPriceCents: Number(process.env.PRO_PRICE_CENTS || 900),
  proYearPriceCents: Number(process.env.PRO_YEAR_PRICE_CENTS || 6000),
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  stripeProPriceId: process.env.STRIPE_PRO_PRICE_ID || "",
  stripeProYearPriceId: process.env.STRIPE_PRO_YEAR_PRICE_ID || "",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  appleClientId: process.env.APPLE_CLIENT_ID || "",
  appleTeamId: process.env.APPLE_TEAM_ID || "",
  appleKeyId: process.env.APPLE_KEY_ID || "",
  applePrivateKey: process.env.APPLE_PRIVATE_KEY || "",
  smtpUrl: process.env.SMTP_URL || "",
  mailFrom: process.env.MAIL_FROM || "Pactia <hello@localhost>",
  showDevLinks: process.env.SHOW_DEV_LINKS === "1" || (!process.env.SMTP_URL && process.env.NODE_ENV !== "production"),
  metaOembedToken: process.env.META_OEMBED_TOKEN || "",
  jobsEnabled: process.env.JOBS_ENABLED !== "0",
  jobsIntervalMinutes: Number(process.env.JOBS_INTERVAL_MINUTES || 60),
  linkCheckHours: Number(process.env.LINK_CHECK_HOURS || 4),
  cronSecret: process.env.CRON_SECRET || "",
  proEmails: (process.env.PRO_EMAILS || "").toLowerCase().split(",").map((e) => e.trim()).filter(Boolean),
};

export const stripeMode = (): "live" | "test" | "mock" =>
  !config.stripeSecretKey ? "mock" : config.stripeSecretKey.startsWith("sk_live_") ? "live" : "test";
