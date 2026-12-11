import "server-only";
import { appUrl, emailDisabledReason, sendEmail, type OutgoingEmail } from "@/lib/email";

// The only emails Royal Roll Call sends: telling external staff they were added to a club,
// inviting someone new to make an account, and password resets.

const BLUE = "#194b99";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function layout(title: string, paragraphs: string[], button?: { label: string; href: string }, footnote?: string) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;font:15px/1.5 Arial,sans-serif;color:#1d2433">${p}</p>`).join("");
  const cta = button
    ? `<p style="margin:22px 0"><a href="${escapeHtml(button.href)}" style="display:inline-block;padding:12px 22px;background:${BLUE};color:#fff;text-decoration:none;border-radius:8px;font:600 15px Arial,sans-serif">${escapeHtml(button.label)}</a></p>`
    : "";
  const note = footnote
    ? `<p style="margin:18px 0 0;font:13px/1.5 Arial,sans-serif;color:#5b6475">${footnote}</p>`
    : "";
  return `<!DOCTYPE html><html><body style="margin:0;background:#f3f5f9">
<div style="max-width:560px;margin:0 auto;padding:28px 16px">
<div style="background:#fff;border-radius:12px;border-top:6px solid ${BLUE};padding:28px">
<h1 style="margin:0 0 16px;font:700 20px Arial,sans-serif;color:${BLUE}">${escapeHtml(title)}</h1>
${body}${cta}${note}
</div>
<p style="text-align:center;margin:16px 0 0;font:12px Arial,sans-serif;color:#7a8394">Royal Roll Call · Hamilton Southeastern Schools</p>
</div></body></html>`;
}

/** What happened to an email: sent, not sent (error), or skipped because sending is off (logged). */
export type EmailOutcome = { sent: true } | { sent: false; error: string } | { sent: false; skipped: true };

// While sending is off (EMAIL_SENDING), the email is written to the server log instead, so
// invite and reset links can still be tested by copying them from the console.
async function send(email: OutgoingEmail): Promise<EmailOutcome> {
  if (emailDisabledReason()) {
    console.info(`[email not sent: sending is off] To: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
    return { sent: false, skipped: true };
  }
  const result = await sendEmail(email);
  return "error" in result ? { sent: false, error: result.error } : { sent: true };
}

/** An existing external staff member was added to another club. */
export function sendAddedToClubEmail(to: string, clubName: string, addedBy: string) {
  const href = `${appUrl()}/`;
  const club = escapeHtml(clubName);
  return send({
    to,
    subject: `You've been added to ${clubName} on Royal Roll Call`,
    html: layout(
      `You've been added to ${clubName}`,
      [`${escapeHtml(addedBy)} added you as staff for <strong>${club}</strong> on Royal Roll Call.`, "Sign in with your email and password to see the club and take attendance."],
      { label: "Open Royal Roll Call", href },
    ),
    text: `${addedBy} added you as staff for ${clubName} on Royal Roll Call.\n\nSign in with your email and password: ${href}`,
  });
}

/** Someone with no account was invited; the link lets them set their name and password. */
export function sendInviteEmail(to: string, clubName: string, invitedBy: string, token: string, days: number) {
  const href = `${appUrl()}/invite?token=${encodeURIComponent(token)}`;
  const club = escapeHtml(clubName);
  return send({
    to,
    subject: `You're invited to help run ${clubName} on Royal Roll Call`,
    html: layout(
      `Join ${clubName} on Royal Roll Call`,
      [
        `${escapeHtml(invitedBy)} invited you to be staff for <strong>${club}</strong> on Royal Roll Call, Hamilton Southeastern's club attendance app.`,
        "Click below to enter your name and create a password. You'll use this email and that password to sign in.",
      ],
      { label: "Create Your Account", href },
      `This link works once and expires in ${days} days. If you weren't expecting this, you can ignore it.`,
    ),
    text: `${invitedBy} invited you to be staff for ${clubName} on Royal Roll Call.\n\nCreate your account (link expires in ${days} days):\n${href}\n\nIf you weren't expecting this, you can ignore it.`,
  });
}

export function sendPasswordResetEmail(to: string, token: string, minutes: number) {
  const href = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  return send({
    to,
    subject: "Reset your Royal Roll Call password",
    html: layout(
      "Reset your password",
      ["Someone asked to reset the password for this email on Royal Roll Call."],
      { label: "Choose a New Password", href },
      `This link works once and expires in ${minutes} minutes. If you didn't ask for this, you can ignore it; your password stays the same.`,
    ),
    text: `Reset your Royal Roll Call password (link expires in ${minutes} minutes):\n${href}\n\nIf you didn't ask for this, you can ignore it.`,
  });
}
