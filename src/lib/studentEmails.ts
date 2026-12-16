import "server-only";
import { appUrl, emailDisabledReason, inBatches, sendEmailBatch, type OutgoingEmail } from "@/lib/email";
import { escapeHtml, layout } from "@/lib/emailLayout";

// Emails to students. Staff emails are in src/lib/auth/staffEmails.ts.

export type StudentNotifyOutcome =
  /** How many emails went out. */
  | { sent: number }
  /** Sending is off (EMAIL_SENDING): the emails were written to the server log instead. */
  | { sent: 0; skipped: true }
  | { sent: number; error: string };

type AddedStudent = { email: string; fName: string };

/**
 * Tells students they were added to a club. Sent in batches of up to 100 (one Resend request
 * each). Replies go to the person who added them.
 */
export async function sendAddedToClubStudentEmails(
  students: AddedStudent[],
  club: string,
  addedBy: { name: string; email: string },
): Promise<StudentNotifyOutcome> {
  const href = `${appUrl()}/student`;
  const emails: OutgoingEmail[] = students
    .filter((s) => s.email)
    .map((s) => ({
      to: s.email,
      sender: "updates",
      replyTo: addedBy.email ? [addedBy.email] : undefined,
      subject: `You've been added to ${club} on Royal Roll Call`,
      html: layout(
        `You've been added to ${club}`,
        [
          `Hi ${escapeHtml(s.fName)},`,
          `${escapeHtml(addedBy.name)} added you to <strong>${escapeHtml(club)}</strong> on Royal Roll Call.`,
          // Not "school Microsoft account": an outside sender naming Microsoft next to a sign-in
          // button looks like credential phishing to the district's filter.
          "Sign in with your school account to see the club's events and your attendance.",
        ],
        { label: "Open Royal Roll Call", href },
        "If you think this was a mistake, reply to this email.",
      ),
      text:
        `Hi ${s.fName},\n\n${addedBy.name} added you to ${club} on Royal Roll Call.\n\n` +
        `Sign in with your school account to see the club's events and your attendance: ${href}\n\n` +
        "If you think this was a mistake, reply to this email.",
    }));
  if (emails.length === 0) return { sent: 0 };

  if (emailDisabledReason()) {
    for (const email of emails) console.info(`[email not sent: sending is off] To: ${email.to}\nSubject: ${email.subject}\n`);
    return { sent: 0, skipped: true };
  }

  let sent = 0;
  for (const batch of inBatches(emails)) {
    const result = await sendEmailBatch(batch);
    if ("error" in result) return { sent, error: result.error };
    sent += result.sent;
  }
  return { sent };
}
