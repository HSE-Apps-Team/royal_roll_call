import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import ClubPanelNavUI from "./nav";
import { getClubEventsTodayCount } from "@/actions/events";
import { getCurrentUser, homeFor } from "@/lib/auth/currentUser";
import { requireClubAccess } from "@/lib/auth/guards";
import "../../css/shell.css";

export default function ClubPanelLayout({ children, params }: LayoutProps<"/club/[clubId]">) {
  return (
    <div className="shell">
      {/* Nav shows the signed-in user and their access to the club, so it streams in at request time */}
      <Suspense fallback={null}>
        <ClubPanelNavLoader params={params} />
      </Suspense>

      <main className="shell-main">
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}

async function ClubPanelNavLoader({ params }: { params: Promise<{ clubId: string }> }) {
  // The Events badge counts today's events, so the nav renders at request time
  await connection();
  const clubId = Number((await params).clubId);
  if (!Number.isInteger(clubId)) notFound();

  // Signed out goes to sign in; no access to this club is a 404
  const role = await requireClubAccess(clubId);
  const [user, eventsToday] = await Promise.all([getCurrentUser(), getClubEventsTodayCount(clubId)]);
  if (!user) notFound();

  return (
    <ClubPanelNavUI
      role={role}
      backHref={homeFor(user)}
      userName={{ fName: user.fName, lName: user.lName }}
      eventsToday={eventsToday}
    />
  );
}
