import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import EventsUI from "./ui";
import { getClubName } from "@/actions/club";
import { getClubEvents, getEventGroupOptions } from "@/actions/events";
import { requireClubPermit } from "@/lib/auth/guards";
import { canSee, hasPermission } from "@/lib/canSee";
import { schoolToday } from "@/lib/schoolDate";

export default function EventsPage({ params, searchParams }: PageProps<"/club/[clubId]/events">) {
  return (
    <Suspense fallback={null}>
      <EventsLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EventsLoader({
  params,
  searchParams,
}: {
  params: Promise<{ clubId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const clubId = Number((await params).clubId);
  if (!Number.isInteger(clubId)) notFound();
  const { access, permissions } = await requireClubPermit(clubId, "events");
  const canManage = hasPermission(access, permissions, "manage_events");

  // ?edit=12 opens that event's Edit Event dialog (the attendance page's Edit Event button)
  const edit = (await searchParams).edit;
  const editId = Number(Array.isArray(edit) ? edit[0] : edit);

  const [clubName, events, groups] = await Promise.all([
    getClubName(clubId),
    getClubEvents(clubId),
    getEventGroupOptions(clubId),
  ]);
  if (clubName === null) notFound();

  return (
    <EventsUI
      clubId={clubId}
      clubName={clubName}
      events={events}
      groups={groups}
      canEditGroups={canSee("groups", access, permissions)}
      canManageEvents={canManage}
      today={schoolToday()}
      initialEditId={canManage && Number.isInteger(editId) && editId > 0 ? editId : null}
    />
  );
}
