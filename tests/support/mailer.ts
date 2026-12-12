import type { Mailer } from "../../apps/api/src/lib/mailer.js";

// Records reset links instead of sending mail, so tests can read the token.
export class CapturingMailer implements Mailer {
  readonly sent: { to: string; resetUrl: string }[] = [];

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    this.sent.push({ to, resetUrl });
  }

  lastTokenFor(email: string): string {
    const mail = this.sent.filter((m) => m.to === email).at(-1);
    if (!mail) throw new Error(`no reset mail sent to ${email}`);
    const token = new URL(mail.resetUrl).searchParams.get("token");
    if (!token) throw new Error(`reset link has no token: ${mail.resetUrl}`);
    return token;
  }
}
