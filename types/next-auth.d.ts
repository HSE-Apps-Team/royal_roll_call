import type { DefaultSession } from "next-auth";

/** How someone signed in: Microsoft (HSE staff, students, admins) or email + password (external staff). */
type SignInMethod = "microsoft" | "password";

declare module "next-auth" {
  interface Session {
    user: {
      email: string;
      method: SignInMethod;
    } & DefaultSession["user"];
  }

  interface User {
    method?: SignInMethod;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    method?: SignInMethod;
  }
}

export {};
