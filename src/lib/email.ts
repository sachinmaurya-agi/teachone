import nodemailer from "nodemailer";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    });
  }
  return transporter;
}

export function appUrl(path = "") {
  const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "";
  const base = (process.env.APP_URL || vercelUrl || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

/** Sends an email. Never throws — a failed email must not break the user's action. */
export async function sendEmail(msg: EmailMessage): Promise<boolean> {
  // Deactivated accounts are anonymised to an address on the reserved .invalid domain.
  if (msg.to.endsWith(".invalid")) return false;
  const t = getTransporter();
  if (!t) {
    if (process.env.NODE_ENV === "production") {
      // Never write recipients or token links to production logs.
      console.warn(`[email] SMTP is not configured, so "${msg.subject}" was not sent.`);
    } else if (process.env.NODE_ENV !== "test") {
      console.info(`[email:console] To: ${msg.to} | ${msg.subject}\n${msg.text}\n`);
    }
    return false;
  }
  const from = process.env.EMAIL_FROM || (process.env.SMTP_USER ? `TeachOne <${process.env.SMTP_USER}>` : "");
  if (!from) {
    console.error("[email] Set EMAIL_FROM (or SMTP_USER) to send email.");
    return false;
  }
  try {
    await t.sendMail({ from, ...msg });
    return true;
  } catch (err) {
    console.error("[email] failed to send", err instanceof Error ? err.message : err);
    return false;
  }
}
