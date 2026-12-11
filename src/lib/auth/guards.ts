import "server-only";
import { notFound, redirect } from "next/navigation";
import { canSee, type ClubSection } from "@/lib/canSee";
import { getClubAccess, getCurrentUser, homeFor, type ClubAccess, type CurrentUser, type UserKind } from "./currentUser";

// Guards for pages (redirect / 404) and server actions (throw). Every server action checks for
// itself: proxy.ts only does a coarse "signed in?" check, and Server Functions can be called
// directly, so the page that shows a button is never the only check.

type UserOf<K extends UserKind> = Extract<CurrentUser, { kind: K }>;

//--------------------------------------------------------------------------------------//
//                                        Pages                                         //
//--------------------------------------------------------------------------------------//

/** For pages: the signed-in user if they are one of `kinds`; otherwise off to sign-in or their own home. */
export async function requireUser<K extends UserKind>(...kinds: K[]): Promise<UserOf<K>> {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  if (kinds.length > 0 && !(kinds as UserKind[]).includes(user.kind)) redirect(homeFor(user));
  return user as UserOf<K>;
}

/** For club panel pages: the user's access to the club, or a 404 (also hides that the club exists). */
export async function requireClubAccess(clubId: number, section?: ClubSection): Promise<ClubAccess> {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  const access = await getClubAccess(clubId);
  if (!access || (section && !canSee(section, access))) notFound();
  return access;
}

//--------------------------------------------------------------------------------------//
//                                    Server actions                                    //
//--------------------------------------------------------------------------------------//

export class NotAllowedError extends Error {
  constructor(message = "You don't have access to do that.") {
    super(message);
    this.name = "NotAllowedError";
  }
}

/** For server actions: the signed-in user if they are one of `kinds`, otherwise throws. */
export async function assertUser<K extends UserKind>(...kinds: K[]): Promise<UserOf<K>> {
  const user = await getCurrentUser();
  if (!user) throw new NotAllowedError("Please sign in again.");
  if (kinds.length > 0 && !(kinds as UserKind[]).includes(user.kind)) throw new NotAllowedError();
  return user as UserOf<K>;
}

/**
 * For server actions on one club: throws unless the user may use this part of its panel.
 * `section` limits club execs (Student access) to the sections staff opened to them;
 * `staffOnly` refuses execs outright.
 */
export async function assertClubAccess(
  clubId: number,
  opts: { section?: ClubSection; staffOnly?: boolean } = {},
): Promise<{ user: CurrentUser; access: ClubAccess }> {
  const user = await getCurrentUser();
  if (!user) throw new NotAllowedError("Please sign in again.");
  const access = await getClubAccess(clubId);
  if (!access) throw new NotAllowedError();
  if (opts.staffOnly && access === "Student") throw new NotAllowedError();
  if (opts.section && !canSee(opts.section, access)) throw new NotAllowedError();
  return { user, access };
}
