import { Suspense } from "react";
import { notFound } from "next/navigation";
import MemberGroupsUI from "./ui";
import { getClubName } from "@/actions/club";
import { getClubMembers } from "@/actions/members";
import { getMemberGroups } from "@/actions/groups";
import { requireClubAccess } from "@/lib/auth/guards";

export default function MemberGroupsPage({ params }: PageProps<"/club/[clubId]/groups">) {
  return (
    <Suspense fallback={null}>
      <MemberGroupsLoader params={params} />
    </Suspense>
  );
}

async function MemberGroupsLoader({ params }: { params: Promise<{ clubId: string }> }) {
  const clubId = Number((await params).clubId);
  if (!Number.isInteger(clubId)) notFound();
  await requireClubAccess(clubId, "groups");

  const [clubName, groups, members] = await Promise.all([
    getClubName(clubId),
    getMemberGroups(clubId),
    getClubMembers(clubId),
  ]);
  if (clubName === null) notFound();

  return (
    <MemberGroupsUI
      clubId={clubId}
      clubName={clubName}
      initialGroups={groups}
      members={members}
    />
  );
}
