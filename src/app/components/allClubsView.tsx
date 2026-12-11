"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PageTitle from "./pageTitle";
import ClubDirectory from "./ClubDirectory";
import CreateClubDialog from "./CreateClubDialog";
import StaffIdDialog from "./StaffIdDialog";
import ManageClubStaffDialog from "./ManageClubStaffDialog";
import "../css/staff.css";
import { useToast } from "../context/ToastContext";
import { assignMyselfToClub, createClub, deleteClub } from "@/actions/clubStaff";
import type { DirectoryClubRow, StaffMember } from "@/actions/clubDirectory";

// TODO: show each club's logo once logos are uploaded; clubs have no icon of their own
const CLUB_ICON = "people";

type AllClubsViewProps = {
  clubs: DirectoryClubRow[];
  /** Admins: every staff member, for direct assignment in Manage Staff. */
  staff?: StaffMember[];
  admin?: boolean;
  /** HSE staff who haven't entered their staff ID yet; asked once on their first join or create. */
  needsStaffId?: boolean;
};

/** Something waiting on the one-time staff ID. */
type Pending = { kind: "join"; clubId: number; clubName: string } | { kind: "create"; name: string };

/**
 * All Clubs. Admins manage every club. HSE staff join clubs themselves ("Join As Staff"), and for
 * clubs they're assigned to can open the panel, add external staff and delete the club.
 */
export default function AllClubsView({ clubs, staff = [], admin = false, needsStaffId = false }: AllClubsViewProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState<number | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  const managedClub = clubs.find((c) => c.clubId === managing);

  async function join(clubId: number, staffId?: string): Promise<string | null> {
    const clubName = clubs.find((c) => c.clubId === clubId)?.clubName ?? "this club";
    if (needsStaffId && !staffId) {
      setPending({ kind: "join", clubId, clubName });
      return null;
    }
    const result = await assignMyselfToClub(clubId, staffId);
    if (!result.success) {
      if (result.needsStaffId && !staffId) setPending({ kind: "join", clubId, clubName });
      else if (!staffId) showToast(result.error, "danger");
      return result.error;
    }
    setPending(null);
    showToast(result.message ?? "Joined.", "success");
    return null;
  }

  async function create(name: string, staffId?: string): Promise<string | null> {
    if (!admin && needsStaffId && !staffId) {
      setCreating(false);
      setPending({ kind: "create", name });
      return null;
    }
    const result = await createClub(name, staffId);
    if (!result.success) {
      if (result.needsStaffId && !staffId) {
        setCreating(false);
        setPending({ kind: "create", name });
        return null;
      }
      return result.error;
    }
    setCreating(false);
    setPending(null);
    showToast(result.message ?? `${name} created.`, "success");
    return null;
  }

  return (
    <div className="all-clubs">
      <PageTitle
        align="left"
        subtitle={
          admin
            ? "Create clubs, manage their staff, and delete clubs."
            : "Join the clubs you run as staff. Once you're on a club, you can add coaches and other outside staff to it."
        }
        style={{ margin: 0 }}
      >
        All Clubs
      </PageTitle>

      <ClubDirectory
        clubs={clubs.map((c) => ({
          id: c.clubId,
          name: c.clubName,
          icon: CLUB_ICON,
          members: c.members,
          staff: c.staff,
          canManage: admin || c.mine,
          canJoin: !admin && !c.mine,
        }))}
        mineFirst={!admin}
        onCreateClick={() => setCreating(true)}
        onJoin={(clubId) => join(clubId)}
        onManageStaff={setManaging}
        onDeleteClub={async (clubId) => {
          const name = clubs.find((c) => c.clubId === clubId)?.clubName ?? "Club";
          try {
            await deleteClub(clubId);
            showToast(`${name} deleted.`, "success");
          } catch {
            showToast("Could not delete the club.", "danger");
          }
        }}
        panelHref={(clubId) => `/club/${clubId}`}
      />

      {creating && (
        <CreateClubDialog
          hint={admin ? "Assign staff afterward with Manage Staff." : "You'll be assigned to it as staff."}
          onClose={() => setCreating(false)}
          onCreate={(name) => create(name)}
        />
      )}

      {pending && (
        <StaffIdDialog
          actionLabel={pending.kind === "join" ? `join ${pending.clubName}` : `create ${pending.name}`}
          onClose={() => setPending(null)}
          onSubmit={async (staffId) => {
            const error = pending.kind === "join" ? await join(pending.clubId, staffId) : await create(pending.name, staffId);
            if (!error) router.refresh();
            return error;
          }}
        />
      )}

      {managedClub && (
        <ManageClubStaffDialog
          clubId={managedClub.clubId}
          clubName={managedClub.clubName}
          allStaff={admin ? staff : undefined}
          onClose={() => setManaging(null)}
        />
      )}
    </div>
  );
}
