import { notFound } from "next/navigation";
import type { NextRequest } from "next/server";
import { signIn } from "@/auth";
import { isDevMode } from "@/lib/auth/domains";
import { DEV_ADMIN_EMAIL, DEV_STAFF_EMAIL, isDevRole } from "@/lib/auth/devAccounts";
import { getFirstActiveStudentEmail } from "@/lib/ssot";

// DEV_MODE only: /api/dev-login?as=student&next=/student signs in as that role's dev account and
// goes on to `next`. The proxy sends signed-out (or wrong-role) visits to /student, /staff and
// /admin here. Anywhere else this route doesn't exist.

const safeNext = (value: string | null, fallback: string) =>
  value && /^\/(?![/\\])[^\\\x00-\x20\x7f]*$/.test(value) ? value : fallback;

export async function GET(request: NextRequest) {
  if (!isDevMode()) notFound();

  const as = request.nextUrl.searchParams.get("as");
  if (!isDevRole(as)) return new Response("as must be student, staff or admin", { status: 400 });

  const email =
    as === "staff"
      ? DEV_STAFF_EMAIL
      : as === "admin"
        ? DEV_ADMIN_EMAIL
        : process.env.DEV_STUDENT_EMAIL?.trim().toLowerCase() || (await getFirstActiveStudentEmail());
  if (!email) return new Response("No active students in hse-ssot to sign in as.", { status: 500 });

  // Throws Next's redirect to `next` once the session cookie is set
  await signIn("dev", { email, redirectTo: safeNext(request.nextUrl.searchParams.get("next"), `/${as}`) });
}
