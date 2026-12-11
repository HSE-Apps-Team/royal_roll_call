import { Suspense } from "react";
import { notFound } from "next/navigation";
import ManageMembersUI from "./ui";
import { getClubName } from "@/actions/club";
import { getClubGroups, getClubMembers, getStudentListInfo } from "@/actions/members";
import { requireClubAccess } from "@/lib/auth/guards";

export default function ManageMembersPage({ params }: PageProps<"/club/[clubId]/members">) {
  return (
    <Suspense fallback={null}>
      <ManageMembersLoader params={params} />
    </Suspense>
  );
}

async function ManageMembersLoader({ params }: { params: Promise<{ clubId: string }> }) {
  const clubId = Number((await params).clubId);
  if (!Number.isInteger(clubId)) notFound();
  await requireClubAccess(clubId, "members");

  const [clubName, members, groups, studentList] = await Promise.all([
    getClubName(clubId),
    getClubMembers(clubId),
    getClubGroups(clubId),
    getStudentListInfo(clubId),
  ]);
  if (clubName === null) notFound();

  return (
    <ManageMembersUI
      clubId={clubId}
      clubName={clubName}
      initialMembers={members}
      groups={groups}
      studentList={studentList}
    />
  );
}
