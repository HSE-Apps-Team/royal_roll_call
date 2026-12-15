// The shared look of every Royal Roll Call email: a card with a title, paragraphs, an optional
// button and an optional footnote. Paragraphs are HTML, so escape anything a person typed.

const BLUE = "#194b99";

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function layout(title: string, paragraphs: string[], button?: { label: string; href: string }, footnote?: string) {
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
