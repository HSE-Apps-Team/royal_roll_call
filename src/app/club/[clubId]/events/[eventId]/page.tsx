import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import EventAttendanceUI from "./ui";
import { getClubName } from "@/actions/club";
import { getClubEvent } from "@/actions/events";
import { requireClubPermit } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/canSee";
import { schoolToday } from "@/lib/schoolDate";

export default function EventAttendancePage({ params }: PageProps<"/club/[clubId]/events/[eventId]">) {
  return (
    <Suspense fallback={null}>
      <EventAttendanceLoader params={params} />
    </Suspense>
  );
}

async function EventAttendanceLoader({ params }: { params: Promise<{ clubId: string; eventId: string }> }) {
  await connection();
  const { clubId: clubParam, eventId: eventParam } = await params;
  const clubId = Number(clubParam);
  const eventId = Number(eventParam);
  if (!Number.isInteger(clubId) || !Number.isInteger(eventId)) notFound();
  const { access, permissions } = await requireClubPermit(clubId, "events");

  const [clubName, event] = await Promise.all([getClubName(clubId), getClubEvent(clubId, eventId)]);
  if (clubName === null || !event) notFound();

  return (
    <EventAttendanceUI
      clubId={clubId}
      clubName={clubName}
      event={event}
      today={schoolToday()}
      canTakeAttendance={hasPermission(access, permissions, "take_attendance")}
      canManageEvents={hasPermission(access, permissions, "manage_events")}
    />
  );
}
