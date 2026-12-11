"use client";

import { useMemo, useRef, useState } from "react";
import "bootstrap-icons/font/bootstrap-icons.css";
import ClubSectionHeader from "@/app/components/clubSectionHeader";
import SectionHead from "@/app/components/sectionHead";
import Input from "@/app/components/input";
import Select from "@/app/components/select";
import IconButton from "@/app/components/iconButton";
import SaveButton from "@/app/components/saveButton";
import ClubSaveBar from "@/app/components/clubSaveBar";
import ConfirmDialog from "@/app/components/ConfirmDialog";
import EmptyState from "@/app/components/emptyState";
import "@/app/css/club.css";
import { useToast } from "@/app/context/ToastContext";
import { fullName } from "@/lib/personName";
import { plural } from "@/lib/plural";
import { PERMISSION_AREAS, permissionsInArea, type PermissionArea, type PermissionKey } from "@/lib/clubPermissions";
import { saveClubRoles, type ClubRole } from "@/actions/roles";
import type { ClubMember } from "@/actions/members";

type ExecRolesUIProps = {
  clubId: number;
  clubName: string;
  initialRoles: ClubRole[];
  members: ClubMember[];
  /** A club exec's own permissions (they can only give out these); null for staff and admins. */
  grantable: PermissionKey[] | null;
};

const SEARCH_LIMIT = 6;

// Each area's permissions run from least to most, so a level is "the first N of them".
function levelOf(area: PermissionArea, perms: PermissionKey[]): string {
  const keys = permissionsInArea(area).map((p) => p.key);
  const on = keys.filter((k) => perms.includes(k)).length;
  return keys.slice(0, on).every((k) => perms.includes(k)) ? String(on) : "custom";
}

function withLevel(area: PermissionArea, perms: PermissionKey[], level: number): PermissionKey[] {
  const keys = permissionsInArea(area).map((p) => p.key);
  return [...perms.filter((p) => !keys.includes(p)), ...keys.slice(0, level)];
}

function levelLabels(area: PermissionArea): string[] {
  const ps = permissionsInArea(area);
  if (ps.length === 1) return ["No Access", "Allowed"];
  return ["No Access", ...ps.map((p, i) => (i === ps.length - 1 ? `Full Access (${p.name})` : p.name))];
}

export default function ExecRolesUI({ clubId, clubName, initialRoles, members, grantable }: ExecRolesUIProps) {
  const { showToast } = useToast();
  const nextTempId = useRef(-1);

  const [roles, setRoles] = useState(initialRoles);
  const [saved, setSaved] = useState(initialRoles);
  const [deletedIds, setDeletedIds] = useState<number[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(initialRoles[0]?.roleId ?? null);
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ClubRole | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const dirty = JSON.stringify(roles) !== JSON.stringify(saved) || deletedIds.length > 0;
  const current = roles.find((r) => r.roleId === selectedId) ?? roles[0];

  const memberById = useMemo(() => new Map(members.map((m) => [m.studentId, m])), [members]);
  const roleOfStudent = useMemo(
    () => new Map(roles.flatMap((r) => r.studentIds.map((id) => [id, r] as const))),
    [roles],
  );

  const q = query.trim().toLowerCase();
  const results = q
    ? members
        .filter((m) => m.isActive && !m.leftSchool && !m.unknownStudent)
        .filter((m) => `${fullName(m)} ${m.studentId} ${m.email}`.toLowerCase().includes(q))
        .slice(0, SEARCH_LIMIT)
    : [];

  const updateCurrent = (fn: (r: ClubRole) => ClubRole) => {
    if (!current) return;
    setRoles((all) => all.map((r) => (r.roleId === current.roleId ? fn(r) : r)));
    setError("");
  };

  const addRole = () => {
    const role: ClubRole = { roleId: nextTempId.current--, roleName: "", permissions: [], studentIds: [] };
    setRoles((all) => [...all, role]);
    setSelectedId(role.roleId);
  };

  // Giving a member this role takes them out of any other role (one role each)
  const giveRole = (studentId: number) => {
    if (!current) return;
    setRoles((all) =>
      all.map((r) =>
        r.roleId === current.roleId
          ? { ...r, studentIds: [...r.studentIds.filter((id) => id !== studentId), studentId] }
          : { ...r, studentIds: r.studentIds.filter((id) => id !== studentId) },
      ),
    );
    setQuery("");
  };

  const deleteRole = (role: ClubRole) => {
    setRoles((all) => all.filter((r) => r.roleId !== role.roleId));
    if (role.roleId > 0) setDeletedIds((ids) => [...ids, role.roleId]);
    setSelectedId(roles.find((r) => r.roleId !== role.roleId)?.roleId ?? null);
    setPendingDelete(null);
  };

  const handleSave = async () => {
    if (saving) return;
    if (roles.some((r) => !r.roleName.trim())) {
      setError("Every role needs a name.");
      return;
    }
    setSaving(true);
    try {
      const result = await saveClubRoles(clubId, roles, deletedIds);
      if (!result.success) {
        setError(result.error);
        return;
      }
      const selectedName = current?.roleName.trim().toLowerCase();
      const reselected = result.roles.find((r) => r.roleName.toLowerCase() === selectedName);
      setRoles(result.roles);
      setSaved(result.roles);
      setDeletedIds([]);
      setSelectedId(reselected?.roleId ?? result.roles[0]?.roleId ?? null);
      setError("");
      showToast("Exec roles saved.", "success");
    } catch {
      showToast("Could not save exec roles.", "danger");
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setRoles(saved);
    setDeletedIds([]);
    setError("");
    if (!saved.some((r) => r.roleId === selectedId)) setSelectedId(saved[0]?.roleId ?? null);
  };

  const areasSummary = (r: ClubRole) =>
    PERMISSION_AREAS.filter((a) => permissionsInArea(a).some((p) => r.permissions.includes(p.key))).join(", ") ||
    "Overview only";

  return (
    <div className="club-groups">
      <ClubSectionHeader
        title="Exec And Roles"
        subtitle="Make roles, choose what each one can do, and give them to members. Members with a role are club execs."
        clubName={clubName}
        actions={
          <SaveButton size="sm" variant="secondary" icon="plus-circle" onClick={addRole}>
            Add Role
          </SaveButton>
        }
      />

      <div className="club-note">
        <i className="bi bi-info-circle" aria-hidden="true" />
        <p>
          Every exec can see the club Overview. Everything else depends on their role: for example, an Attendance role
          with Events set to Take Attendance can scan IDs at events but can&apos;t create them.
          {grantable && " You can only give out permissions your own role has."}
        </p>
      </div>

      <div className="club-groups-layout">
        {/* Role list */}
        <div className="club-groups-list" role="tablist" aria-label="Exec roles">
          {roles.length === 0 ? (
            <EmptyState size="sm" message="No roles yet. Add one, like President or Attendance Chair." />
          ) : (
            roles.map((r) => (
              <button
                key={r.roleId}
                type="button"
                role="tab"
                aria-selected={r.roleId === current?.roleId}
                className={`club-groups-list-item ${r.roleId === current?.roleId ? "club-groups-list-item-active" : ""}`.trim()}
                onClick={() => setSelectedId(r.roleId)}
              >
                <span className="club-groups-list-name">{r.roleName || "Untitled Role"}</span>
                <span className="club-muted-line">
                  {plural(r.studentIds.length, "Member")} · {areasSummary(r)}
                </span>
              </button>
            ))
          )}
        </div>

        {/* Role editor */}
        {current && (
          <div className="club-groups-editor">
            <div className="club-groups-name-row">
              <Input
                label="Role Name"
                placeholder="e.g. President"
                value={current.roleName}
                error={error && !current.roleName.trim() ? "Name is required." : undefined}
                onChange={(e) => updateCurrent((r) => ({ ...r, roleName: e.target.value }))}
                className="club-groups-name"
              />
              <IconButton icon="trash" label="Delete Role" onClick={() => setPendingDelete(current)} />
            </div>

            {/* Permissions */}
            <div className="club-groups-block">
              <SectionHead>What This Role Can Do</SectionHead>
              {PERMISSION_AREAS.map((area) => {
                const level = levelOf(area, current.permissions);
                const labels = levelLabels(area);
                const ps = permissionsInArea(area);
                const options = labels
                  .map((label, i) => ({ value: String(i), label }))
                  // An exec can only pick levels made of permissions they have
                  .filter((o) => !grantable || ps.slice(0, Number(o.value)).every((p) => grantable.includes(p.key)) || o.value === level)
                  .concat(level === "custom" ? [{ value: "custom", label: "Custom" }] : []);
                const on = ps.filter((p) => current.permissions.includes(p.key));
                return (
                  <div key={area} className="club-roles-area">
                    <Select
                      label={area}
                      options={options}
                      value={level}
                      onChange={(e) => {
                        if (e.target.value === "custom") return;
                        updateCurrent((r) => ({ ...r, permissions: withLevel(area, r.permissions, Number(e.target.value)) }));
                      }}
                    />
                    <p className="club-muted-line club-roles-area-detail">
                      {on.length === 0 ? "No access." : on.map((p) => p.description).join(" ")}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Members with this role */}
            <div className="club-groups-block">
              <SectionHead>Members With This Role</SectionHead>
              {current.studentIds.length === 0 ? (
                <p className="club-muted-line">No members have this role yet.</p>
              ) : (
                <div className="club-groups-results">
                  {current.studentIds.map((id) => {
                    const m = memberById.get(id);
                    return (
                      <div key={id} className="club-groups-result">
                        <span className="club-groups-result-text">
                          <span className="club-groups-result-name">{m ? fullName(m) : `Student ${id}`}</span>
                          <span className="club-muted-line"> · ID {id}</span>
                        </span>
                        <IconButton
                          icon="x-lg"
                          label={`Take the role from ${m ? fullName(m) : id}`}
                          onClick={() => updateCurrent((r) => ({ ...r, studentIds: r.studentIds.filter((s) => s !== id) }))}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <Input
                label="Give This Role To A Member"
                placeholder="Search by name, ID or email"
                icon="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {results.length > 0 && (
                <div className="club-groups-results">
                  {results.map((m) => {
                    const has = roleOfStudent.get(m.studentId);
                    return (
                      <div key={m.studentId} className="club-groups-result">
                        <span className="club-groups-result-text">
                          <span className="club-groups-result-name">{fullName(m)}</span>
                          <span className="club-muted-line"> · ID {m.studentId}</span>
                        </span>
                        {has?.roleId === current.roleId ? (
                          <span className="club-groups-result-action">Has This Role</span>
                        ) : has ? (
                          <span className="club-groups-result-move">
                            <span className="club-muted-line">{has.roleName || "Untitled Role"}</span>
                            <SaveButton size="sm" variant="secondary" icon="arrow-left-right" onClick={() => giveRole(m.studentId)}>
                              Switch To This Role
                            </SaveButton>
                          </span>
                        ) : (
                          <SaveButton size="sm" icon="person-plus" onClick={() => giveRole(m.studentId)}>
                            Give Role
                          </SaveButton>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {q && results.length === 0 && (
                <p className="club-muted-line">No active members match &quot;{query.trim()}&quot;.</p>
              )}
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="club-error" role="alert">
          {error}
        </p>
      )}

      <ClubSaveBar dirty={dirty} saving={saving} onDiscard={handleDiscard} onSave={handleSave} />

      {pendingDelete && (
        <ConfirmDialog
          title="Delete Role"
          message={`Delete ${pendingDelete.roleName || "this role"}? Its ${plural(pendingDelete.studentIds.length, "member")} will stop being execs. Nothing changes until you save.`}
          confirmLabel="Delete Role"
          onConfirm={() => deleteRole(pendingDelete)}
          onClose={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}
