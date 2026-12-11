// Who an email address belongs to, by domain. Shared by sign-in, role lookup and the
// "add external staff" form (which refuses school addresses).

export const STAFF_DOMAIN = "hse.k12.in.us";
export const STUDENT_DOMAIN = "hsestudents.org";

export const normalizeEmail = (email: unknown): string => String(email ?? "").trim().toLowerCase();

const domainOf = (email: string) => normalizeEmail(email).split("@").at(-1) ?? "";

export const isStaffEmail = (email: string) => domainOf(email) === STAFF_DOMAIN;
export const isStudentEmail = (email: string) => domainOf(email) === STUDENT_DOMAIN;
/** HSE staff or students: these sign in with Microsoft, never with a password. */
export const isSchoolEmail = (email: string) => isStaffEmail(email) || isStudentEmail(email);

// Deliberately loose: one @, something on each side, a dot in the domain, no spaces.
export const looksLikeEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));

/**
 * DEV_MODE=true turns off Microsoft sign-in and shows a "sign in as any email" form instead.
 * Never on the production deployment: there it would let anyone sign in as anyone.
 */
export const isDevMode = () =>
  process.env.DEV_MODE?.toLowerCase() === "true" && process.env.VERCEL_ENV !== "production";
