import nodemailer, { type Transporter } from "nodemailer";
import { config } from "./config";

let transport: Transporter | null = null;

type Mail = { to: string; subject: string; text: string; fromName?: string; replyTo?: string | null };

const fromAddress = /<([^>]+)>/.exec(config.mailFrom)?.[1] ?? config.mailFrom;

export async function sendMail(m: Mail): Promise<{ delivered: boolean }> {
  if (!config.smtpUrl) {
    console.log(`[mail:dev] to=${m.to} subject=${JSON.stringify(m.subject)}\n${m.text}`);
    return { delivered: false };
  }
  transport ??= nodemailer.createTransport(config.smtpUrl);
  const from = m.fromName ? { name: m.fromName, address: fromAddress } : config.mailFrom;
  await transport.sendMail({ from, to: m.to, subject: m.subject, text: m.text, replyTo: m.replyTo ?? undefined });
  return { delivered: true };
}
