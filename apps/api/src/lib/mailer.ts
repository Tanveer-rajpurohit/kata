import type { Transporter } from "nodemailer";
import { logger } from "./logger.js";

export interface Mailer {
  sendPasswordReset(to: string, resetUrl: string): Promise<void>;
}

const RESET_SUBJECT = "Reset your password";
const RESET_VALID_MINUTES = 15;

export class SmtpMailer implements Mailer {
  constructor(
    private readonly transport: Transporter,
    private readonly from: string,
  ) {}

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    const text = [
      "We received a request to reset your password.",
      `Open this link within ${RESET_VALID_MINUTES} minutes to choose a new one:`,
      resetUrl,
      "",
      "If you did not ask for this, ignore this email. Your password stays the same.",
    ].join("\n");
    const href = escapeHtml(resetUrl);
    const html = `<p>We received a request to reset your password.</p>
<p><a href="${href}">Choose a new password</a> (valid for ${RESET_VALID_MINUTES} minutes).</p>
<p>If the button does not work, paste this link into your browser:<br>${href}</p>
<p>If you did not ask for this, ignore this email. Your password stays the same.</p>`;
    await this.transport.sendMail({ from: this.from, to, subject: RESET_SUBJECT, text, html });
  }
}

// No SMTP configured. In development the link goes to the log so the flow can
// be tried end to end; in production the token never touches the log.
export class LogMailer implements Mailer {
  constructor(private readonly exposeLinks: boolean) {}

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    if (this.exposeLinks) {
      logger.info({ to, resetUrl }, "password reset link (dev mailer)");
    } else {
      logger.warn("password reset requested but no mail transport is configured");
    }
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
