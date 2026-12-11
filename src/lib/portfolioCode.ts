// Portfolio document numbers ("RO-7Q4K-2M9X"). No imports, so the Verify lookup form can use
// it in the browser; new numbers are made on the server (generatePortfolioCode in portfolio.ts).

// No 0, O, 1, I or L, so a number read off paper is not mistyped
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_PATTERN = new RegExp(`^RO-[${CODE_ALPHABET}]{4}-[${CODE_ALPHABET}]{4}$`);

// The [code] segment of a URL as typed. A stray "%" cannot be decoded, so it is kept as is.
export function codeFromParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

// Reads a typed document number, e.g. "ro7q4k2m9x" or "7Q4K 2M9X" -> "RO-7Q4K-2M9X".
// Anything that cannot be a document number returns null.
export function normalizePortfolioCode(input: string): string | null {
  let chars = input.toUpperCase().replace(/[\s-]/g, "");
  if (chars.length === 10 && chars.startsWith("RO")) chars = chars.slice(2);
  if (chars.length !== 8) return null;
  const code = `RO-${chars.slice(0, 4)}-${chars.slice(4)}`;
  return CODE_PATTERN.test(code) ? code : null;
}
