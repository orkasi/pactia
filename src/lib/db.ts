import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");

const MIGRATIONS: string[] = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE,
    name TEXT,
    plan TEXT NOT NULL DEFAULT 'free',
    stripe_customer_id TEXT,
    stripe_subscription_id TEXT,
    pro_until TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE magic_links (
    token_hash TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    used_at TEXT
  );

  CREATE TABLE brands (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    contact_email TEXT,
    instagram TEXT,
    tiktok TEXT,
    website TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX brands_user ON brands(user_id);

  CREATE TABLE deals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    usage_type TEXT NOT NULL,
    platforms TEXT NOT NULL DEFAULT '[]',
    start_date TEXT NOT NULL,
    usage_days INTEGER NOT NULL,
    fee_cents INTEGER NOT NULL DEFAULT 0,
    renewal_cents INTEGER,
    currency TEXT NOT NULL DEFAULT 'usd',
    remind_days INTEGER NOT NULL DEFAULT 7,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    sign_token_hash TEXT UNIQUE,
    sent_at TEXT,
    signed_at TEXT,
    signer_name TEXT,
    signer_email TEXT,
    signed_snapshot TEXT,
    signed_hash TEXT,
    reminded_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX deals_user ON deals(user_id);

  CREATE TABLE deal_links (
    id TEXT PRIMARY KEY,
    deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'creator_post',
    platform TEXT,
    state TEXT NOT NULL DEFAULT 'unchecked',
    title TEXT,
    last_checked_at TEXT,
    went_live_at TEXT,
    removed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX links_deal ON deal_links(deal_id);

  CREATE TABLE renewals (
    id TEXT PRIMARY KEY,
    deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    extra_days INTEGER NOT NULL,
    price_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'usd',
    status TEXT NOT NULL DEFAULT 'open',
    checkout_session_id TEXT,
    paid_at TEXT,
    payer_email TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX renewals_deal ON renewals(deal_id);

  CREATE TABLE events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deal_id TEXT REFERENCES deals(id) ON DELETE CASCADE,
    user_id TEXT,
    type TEXT NOT NULL,
    data TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX events_deal ON events(deal_id);

  CREATE TABLE stripe_events (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    received_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `,
  `
  ALTER TABLE deals ADD COLUMN opened_at TEXT;
  ALTER TABLE deal_links ADD COLUMN alerted_at TEXT;
  `,
  `
  ALTER TABLE deals ADD COLUMN sample INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE renewals ADD COLUMN url_token TEXT;
  `,
  `
  ALTER TABLE deals ADD COLUMN pay_method TEXT;
  ALTER TABLE deals ADD COLUMN pay_details TEXT;
  ALTER TABLE deals ADD COLUMN pay_within_days INTEGER;
  ALTER TABLE deals ADD COLUMN pay_token TEXT;
  ALTER TABLE deals ADD COLUMN fee_paid_at TEXT;
  ALTER TABLE deals ADD COLUMN fee_paid_via TEXT;
  ALTER TABLE deals ADD COLUMN fee_payer_email TEXT;
  ALTER TABLE deals ADD COLUMN fee_checkout_session_id TEXT;
  CREATE UNIQUE INDEX deals_pay_token ON deals(pay_token);
  `,
  `
  ALTER TABLE users ADD COLUMN tz TEXT;
  `,
  `
  ALTER TABLE deals ADD COLUMN cover TEXT;
  `,
];

function open(): Database.Database {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(path.join(DATA_DIR, "pactia.db"));
  db.pragma("busy_timeout = 5000");
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  const migrate = db.transaction(() => {
    const v = db.pragma("user_version", { simple: true }) as number;
    if (v >= MIGRATIONS.length) return false;
    db.exec(MIGRATIONS[v]);
    db.pragma(`user_version = ${v + 1}`);
    return true;
  });
  while (migrate.immediate()) {}
  return db;
}

const g = globalThis as unknown as { __pactiaDb?: Database.Database };
export const db: Database.Database = g.__pactiaDb ?? (g.__pactiaDb = open());

export function now(): string {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}
