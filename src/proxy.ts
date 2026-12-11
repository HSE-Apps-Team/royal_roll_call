import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import { auth } from "@/auth";
import { DEV_ADMIN_EMAIL, devRoleForPath, type DevRole } from "@/lib/auth/devAccounts";
import { isDevMode, isStaffEmail, isStudentEmail } from "@/lib/auth/domains";
import { GATE_COOKIE, gatePassword, gateToken } from "@/lib/siteGate";

// 1. Pre-launch site gate (SITE_PASSWORD): every page needs the password first.
// 2. Coarse sign-in check: the app's areas need a session, otherwise back to the sign-in page.
//    In dev mode, /student, /staff and /admin sign in as fixed dev accounts instead.
//    This only checks "signed in at all". Which areas and clubs someone may use is checked in
//    each page and server action (src/lib/auth/guards.ts), since Server Functions can be called
//    without going through a page.

// Whether the signed-in user already fits a dev role (anyone fitting stays signed in as themselves)
function fitsDevRole(role: DevRole, user: { email?: string | null; method?: string } | undefined): boolean {
  const email = user?.email?.toLowerCase();
  if (!email) return false;
  if (role === "student") return isStudentEmail(email);
  if (role === "admin") return email === DEV_ADMIN_EMAIL;
  // staff: HSE staff other than the dev admin, or external staff (password sign-in)
  return user?.method === "password" || (isStaffEmail(email) && email !== DEV_ADMIN_EMAIL);
}

const APP_AREAS = ["/staff", "/admin", "/student", "/club"];

const signInCheck = auth((request) => {
  const { pathname, search } = request.nextUrl;
  const inAppArea = APP_AREAS.some((area) => pathname === area || pathname.startsWith(`${area}/`));
  // Dev mode: /student, /staff and /admin sign you in as that role's dev account (switching if
  // you're signed in as a different role), so you can jump between roles from the address bar
  const devRole = isDevMode() ? devRoleForPath(pathname) : null;
  if (devRole && !fitsDevRole(devRole, request.auth?.user)) {
    const url = new URL("/api/dev-login", request.url);
    url.searchParams.set("as", devRole);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  if (inAppArea && !request.auth?.user) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
});

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  const password = gatePassword();
  if (password) {
    const { pathname, search } = request.nextUrl;
    const unlocked = request.cookies.get(GATE_COOKIE)?.value === (await gateToken(password));
    // Invite and reset links from email hit the gate too, and come back to the link after
    if (!unlocked && pathname !== "/unlock") {
      const url = new URL("/unlock", request.url);
      url.searchParams.set("next", pathname + search);
      return NextResponse.redirect(url);
    }
  }

  const response = (await signInCheck(request, event as never)) ?? NextResponse.next();
  if (password) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  // Everything except Next.js build assets, the icons, and the Auth.js endpoints (the Microsoft
  // callback comes from a redirect, and the browser that started sign-in already passed the gate).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|api/auth).*)"],
};
