"use client";

import { useCallback, useEffect, useState } from "react";
import ModalShell from "./ModalShell";
import SaveButton from "./saveButton";
import IconButton from "./iconButton";
import Input from "./input";
import Select from "./select";
import ListRow from "./listRow";
import Badge from "./badge";
import { useToast } from "../context/ToastContext";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../css/staff.css";
import {
  addExternalStaff,
  adminAssignStaff,
  getClubStaffList,
  removeStaffFromClub,
  revokeInvite,
  type ClubStaffList,
} from "@/actions/clubStaff";

/** A staff member an admin can assign directly. */
export type AssignableStaff = { staffId: number; fName: string; lName: string };

type ManageClubStaffDialogProps = {
  clubId: number;
  clubName: string;
  /** Admins only: every staff member, for direct assignment. */
  allStaff?: AssignableStaff[];
  onClose: () => void;
};

const name = (s: { fName: string; lName: string; email?: string }) => `${s.fName} ${s.lName}`.trim() || s.email || "";

// The club's staff and open invites. HSE staff assigned to the club (and admins) add external
// staff by email and remove any staff member, HSE or external; admins can also assign any existing staff member.
export default function ManageClubStaffDialog({ clubId, clubName, allStaff = [], onClose }: ManageClubStaffDialogProps) {
  const { showToast } = useToast();
  const [list, setList] = useState<ClubStaffList | null>(null);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState("");

  const load = useCallback(async () => setList(await getClubStaffList(clubId)), [clubId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once when the dialog opens
    load();
  }, [load]);

  async function run(task: () => Promise<{ success: boolean; error?: string; message?: string }>) {
    setBusy(true);
    const result = await task();
    setBusy(false);
    if (!result.success) {
      showToast(result.error ?? "That didn't work.", "danger");
      return false;
    }
    if (result.message) showToast(result.message, "success");
    await load();
    return true;
  }

  async function invite() {
    if (!email.trim()) {
      setEmailError("Enter an email address.");
      return;
    }
    setBusy(true);
    const result = await addExternalStaff(clubId, email);
    setBusy(false);
    if (!result.success) {
      setEmailError(result.error);
      return;
    }
    showToast(result.message ?? "Added.", "success");
    setEmail("");
    await load();
  }

  const assignedIds = new Set(list?.staff.map((s) => s.staffId));
  const assignable = allStaff.filter((s) => !assignedIds.has(s.staffId));

  return (
    <ModalShell
      title={`Staff · ${clubName}`}
      width="520px"
      onClose={onClose}
      footer={<SaveButton onClick={onClose}>Done</SaveButton>}
    >
      {!list ? (
        <div className="staff-assign-empty">Loading…</div>
      ) : (
        <div className="staff-dialog-fields">
          <div className="staff-assign-list">
            {list.staff.map((s) => {
              const canRemove = list.canAssignAnyone || s.isMe || list.canManageExternal;
              return (
                <ListRow
                  key={s.staffId}
                  title={name(s)}
                  subtitle={s.email}
                  subtitleTone="muted"
                  density="compact"
                  trailing={
                    <span className="d-inline-flex align-items-center gap-2">
                      {s.kind === "external" ? <Badge tone="info">External</Badge> : <Badge tone="approved">HSE</Badge>}
                      {s.isMe && <Badge tone="pending">You</Badge>}
                      {canRemove && (
                        <IconButton
                          icon="x-lg"
                          label={s.isMe ? "Leave this club" : `Remove ${name(s)}`}
                          className="staff-icon-target"
                          onClick={() => !busy && run(() => removeStaffFromClub(clubId, s.staffId))}
                        />
                      )}
                    </span>
                  }
                />
              );
            })}
            {list.invites.map((i) => (
              <ListRow
                key={`invite-${i.inviteId}`}
                title={i.email}
                subtitle={`Invited · link expires ${new Date(i.expiresAt).toLocaleDateString()}`}
                subtitleTone="muted"
                density="compact"
                trailing={
                  <span className="d-inline-flex align-items-center gap-2">
                    <Badge tone="pending">Invite Sent</Badge>
                    <IconButton
                      icon="x-lg"
                      label={`Withdraw invite to ${i.email}`}
                      className="staff-icon-target"
                      onClick={() => !busy && run(() => revokeInvite(i.inviteId))}
                    />
                  </span>
                }
              />
            ))}
            {list.staff.length === 0 && list.invites.length === 0 && (
              <div className="staff-assign-empty">No staff assigned yet.</div>
            )}
          </div>

          {list.canManageExternal && (
            <form
              className="staff-assign-add"
              onSubmit={(e) => {
                e.preventDefault();
                if (!busy) invite();
              }}
            >
              <Input
                className="staff-assign-select"
                label="Add External Staff"
                type="email"
                placeholder="coach@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setEmailError(undefined);
                }}
                error={emailError}
                hint="Coaches and others without an HSE account. They'll get an email to join."
              />
              <SaveButton variant="secondary" type="submit" disabled={busy}>
                {busy ? "Sending…" : "Add"}
              </SaveButton>
            </form>
          )}

          {/* HSE staff can't be added by anyone else; they join clubs themselves */}
          {list.canManageExternal && (
            <div className="staff-assign-note">
              <i className="bi bi-info-circle" aria-hidden="true" />
              <p>
                Trying to add an HSE staff member? You can&apos;t add them here. They need to sign in to Royal Roll
                Call with their HSE Microsoft account, find this club on All Clubs and click Join As Staff.
              </p>
            </div>
          )}

          {list.canAssignAnyone && assignable.length > 0 && (
            <div className="staff-assign-add">
              <Select
                className="staff-assign-select"
                label="Assign Existing Staff"
                placeholder="Select Staff"
                // Picked by ID, so two staff with the same name can't be mixed up
                options={assignable.map((s) => ({ value: String(s.staffId), label: name(s) }))}
                value={pick}
                onChange={(e) => setPick(e.target.value)}
              />
              <SaveButton
                variant="secondary"
                disabled={busy || !pick}
                onClick={async () => {
                  const staff = assignable.find((s) => String(s.staffId) === pick);
                  if (staff && (await run(() => adminAssignStaff(clubId, staff.staffId)))) setPick("");
                }}
              >
                Assign
              </SaveButton>
            </div>
          )}

          {!list.canManageExternal && (
            <p className="text-muted small mb-0">
              Only HSE staff assigned to this club can add or remove staff.
            </p>
          )}
        </div>
      )}
    </ModalShell>
  );
}
