import nodemailer, { type Transporter } from "nodemailer";
import { config } from "./config";

let transport: Transporter | null = null;

type Mail = { to: string; subject: string; text: string };

export async function sendMail(m: Mail): Promise<{ delivered: boolean }> {
  if (!config.smtpUrl) {
    console.log(`[mail:dev] to=${m.to} subject=${JSON.stringify(m.subject)}\n${m.text}`);
    return { delivered: false };
  }
  transport ??= nodemailer.createTransport(config.smtpUrl);
  await transport.sendMail({ from: config.mailFrom, to: m.to, subject: m.subject, text: m.text });
  return { delivered: true };
}
