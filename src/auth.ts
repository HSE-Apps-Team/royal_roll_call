import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import type { Provider } from "next-auth/providers";
import { isDevMode, isSchoolEmail, looksLikeEmail, normalizeEmail } from "@/lib/auth/domains";

// Sign-in for Royal Roll Call (Auth.js v5, JWT sessions, no database adapter).
//
//  - microsoft-entra-id: HSE staff (@hse.k12.in.us) and students (@hsestudents.org). Any other
//    Microsoft account is turned away.
//  - password: external staff (coaches and others outside the HSE Microsoft system). Their
//    accounts come from invites (src/actions/clubStaff.tsx, src/actions/auth.tsx).
//  - dev: only when DEV_MODE=true, and it replaces Microsoft. Sign in as any school email (or an
//    existing external staff email) with no password, to test every role locally.
//
// The session only says who signed in and how (email + method). What they may do is worked out
// from the database on every request (src/lib/auth/currentUser.ts), so adding someone to the
// admin list or assigning them to a club takes effect without signing in again.

/** The login form's own error, shown as-is. */
class LoginError extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

const devMode = isDevMode();

const providers: Provider[] = [
  Credentials({
    id: "password",
    name: "Email and password",
    credentials: { email: {}, password: {} },
    async authorize(credentials) {
      const email = normalizeEmail(credentials?.email);
      const password = String(credentials?.password ?? "");
      if (!email || !password) throw new LoginError("missing");
      if (isSchoolEmail(email)) throw new LoginError("use-microsoft");

      const { checkExternalLogin } = await import("@/lib/auth/staffAccounts");
      const staff = await checkExternalLogin(email, password);
      if (!staff) throw new LoginError("invalid");

      return { id: `staff:${staff.staffId}`, email: staff.email, name: staff.name, method: "password" };
    },
  }),
];

if (devMode) {
  providers.push(
    Credentials({
      id: "dev",
      name: "Dev sign-in",
      credentials: { email: {} },
      async authorize(credentials) {
        const email = normalizeEmail(credentials?.email);
        if (!looksLikeEmail(email)) throw new LoginError("invalid-email");

        if (isSchoolEmail(email)) {
          return { id: email, email, name: null, method: "microsoft" };
        }
        // Outside emails can only stand in for an external staff account that exists
        const { findExternalStaffByEmail } = await import("@/lib/auth/staffAccounts");
        const staff = await findExternalStaffByEmail(email);
        if (!staff) throw new LoginError("dev-unknown-external");
        return { id: `staff:${staff.staffId}`, email: staff.email, name: staff.name, method: "password" };
      },
    }),
  );
} else {
  providers.push(
    MicrosoftEntraID({
      clientId: process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
      clientSecret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
      issuer: `https://login.microsoftonline.com/${process.env.AUTH_MICROSOFT_ENTRA_TENANT_ID}/v2.0`,
      authorization: { params: { prompt: "select_account" } },
    }),
  );
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers,
  trustHost: true,
  pages: { signIn: "/login", error: "/login" },

  // Rolling: the cookie is re-issued on use, so this is 8 hours of inactivity (a school day).
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },

  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider !== "microsoft-entra-id") return true;

      // Only accounts from HSE's own Microsoft tenant
      const tenant = (profile as { tid?: string } | undefined)?.tid;
      if (!tenant || tenant !== process.env.AUTH_MICROSOFT_ENTRA_TENANT_ID) return "/login?error=domain";

      // Entra puts the school address in email or preferred_username depending on the account
      const email = normalizeEmail(
        user.email || (profile as { preferred_username?: string } | undefined)?.preferred_username,
      );
      if (!isSchoolEmail(email)) return "/login?error=domain";
      user.email = email;
      user.method = "microsoft";
      return true;
    },

    async jwt({ token, user }) {
      if (user) {
        token.email = normalizeEmail(user.email);
        token.method = user.method === "password" ? "password" : "microsoft";
        if (user.name) token.name = user.name;
      }
      return token;
    },

    async session({ session, token }) {
      session.user.email = typeof token.email === "string" ? token.email : "";
      session.user.method = token.method === "password" ? "password" : "microsoft";
      return session;
    },
  },
});
