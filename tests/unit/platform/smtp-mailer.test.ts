import nodemailer from "nodemailer";
import { describe, expect, it } from "vitest";
import { SmtpMailer } from "../../../apps/api/src/lib/mailer.js";

// jsonTransport builds the real message without a network call.
const capture = async (url: string) => {
  const transport = nodemailer.createTransport({ jsonTransport: true });
  const sent: { message: string }[] = [];
  const original = transport.sendMail.bind(transport);
  transport.sendMail = (async (mail: nodemailer.SendMailOptions) => {
    const info = await original(mail);
    sent.push(info as unknown as { message: string });
    return info;
  }) as typeof transport.sendMail;
  await new SmtpMailer(transport, "Tickets <no-reply@example.com>").sendPasswordReset("asha@example.com", url);
  return JSON.parse(sent[0]!.message);
};

describe("SmtpMailer", () => {
  it("should send the reset link to the user from the configured sender", async () => {
    const mail = await capture("http://localhost:5173/reset-password?token=abc");
    expect(mail.to[0].address).toBe("asha@example.com");
    expect(mail.from.address).toBe("no-reply@example.com");
    expect(mail.subject).toBe("Reset your password");
    expect(mail.text).toContain("http://localhost:5173/reset-password?token=abc");
  });

  it("should HTML-escape the link in the HTML body", async () => {
    const mail = await capture('http://x/reset?token=a"><script>');
    expect(mail.html).not.toContain("<script>");
  });
});
