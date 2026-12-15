import "server-only";
import { appUrl, emailDisabledReason, sendEmail, type OutgoingEmail } from "@/lib/email";
import { escapeHtml, layout } from "@/lib/emailLayout";

// Emails to staff: telling external staff they were added to a club, inviting someone new to
// make an account, and password resets. Emails to students are in src/lib/studentEmails.ts.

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
