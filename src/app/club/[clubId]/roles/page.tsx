import { Suspense } from "react";
import { notFound } from "next/navigation";
import ExecRolesUI from "./ui";
import { getClubName } from "@/actions/club";
import { getClubMembers } from "@/actions/members";
import { getClubRoles } from "@/actions/roles";
import { requireClubPermit } from "@/lib/auth/guards";

export default function ExecRolesPage({ params }: PageProps<"/club/[clubId]/roles">) {
  return (
    <Suspense fallback={null}>
      <ExecRolesLoader params={params} />
    </Suspense>
  );
}

async function ExecRolesLoader({ params }: { params: Promise<{ clubId: string }> }) {
  const clubId = Number((await params).clubId);
  if (!Number.isInteger(clubId)) notFound();
  const { access, permissions } = await requireClubPermit(clubId, "roles");

  const [clubName, roles, members] = await Promise.all([getClubName(clubId), getClubRoles(clubId), getClubMembers(clubId)]);
  if (clubName === null) notFound();

  return (
    <ExecRolesUI
      clubId={clubId}
      clubName={clubName}
      initialRoles={roles}
      members={members}
      // A club exec editing roles can only give out what their own role has
      grantable={access === "Student" ? permissions : null}
    />
  );
}
