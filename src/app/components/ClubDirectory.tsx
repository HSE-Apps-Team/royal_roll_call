"use client";

import React, { useState } from "react";
import FilterBar from "./filterBar";
import SaveButton from "./saveButton";
import SectionHead from "./sectionHead";
import ClubCard from "./clubCard";
import Badge from "./badge";
import EmptyState from "./emptyState";
import ConfirmDialog from "./ConfirmDialog";
import "../css/staff.css";
import { plural } from "@/lib/plural";
import { fullName, type PersonName } from "@/lib/personName";

export type DirectoryClub = {
  id: number;
  name: string;
  /** Bootstrap Icons name without the `bi-` prefix. */
  icon: string;
  members: number;
  staff: PersonName[];
  /** The viewer may open the panel, manage staff and delete this club (admin, or assigned HSE staff). */
  canManage: boolean;
  /** HSE staff not yet assigned: show Join As Staff. */
  canJoin: boolean;
};

type ClubDirectoryProps = {
  clubs: DirectoryClub[];
  onCreateClick: () => void;
  onJoin: (clubId: number) => void;
  onManageStaff: (clubId: number) => void;
  onDeleteClub: (clubId: number) => void;
  panelHref: (clubId: number) => string;
  /** Sort the viewer's own clubs first (HSE staff). */
  mineFirst?: boolean;
  className?: string;
};

// The All Clubs grid. What each card offers depends on the viewer (see AllClubsView).
export default function ClubDirectory({
  clubs,
  onCreateClick,
  onJoin,
  onManageStaff,
  onDeleteClub,
  panelHref,
  mineFirst = false,
  className = "",
}: ClubDirectoryProps) {
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<DirectoryClub | null>(null);

  const q = query.trim().toLowerCase();
  const matching = clubs.filter((c) => c.name.toLowerCase().includes(q));
  const shown = mineFirst ? [...matching].sort((a, b) => Number(b.canManage) - Number(a.canManage)) : matching;

  return (
    <div className={`staff-directory ${className}`.trim()}>
      {/* Search and create */}
      <FilterBar
        searchPlaceholder="Search Clubs"
        searchValue={query}
        onSearchChange={setQuery}
        actions={
          <SaveButton variant="danger" icon="plus-circle" onClick={onCreateClick}>
            Create Club
          </SaveButton>
        }
      />

      {/* Count */}
      <SectionHead className="staff-directory-count">
        {plural(clubs.length, "Club")}
        {q ? ` · ${shown.length} Shown` : ""}
      </SectionHead>

      {/* Cards */}
      {shown.length > 0 ? (
        <div className="club-card-grid">
          {shown.map((c) => (
            <ClubCard
              key={c.id}
              name={c.name}
              icon={c.icon}
              meta={plural(c.members, "Member")}
              actions={
                c.canManage ? (
                  <>
                    <SaveButton size="sm" icon="box-arrow-up-right" href={panelHref(c.id)}>
                      Open Club Panel
                    </SaveButton>
                    <SaveButton size="sm" variant="secondary" icon="person-gear" onClick={() => onManageStaff(c.id)}>
                      Manage Staff
                    </SaveButton>
                    <SaveButton size="sm" variant="danger" icon="trash" onClick={() => setDeleting(c)}>
                      Delete Club
                    </SaveButton>
                  </>
                ) : c.canJoin ? (
                  <SaveButton size="sm" variant="secondary" icon="person-plus" onClick={() => onJoin(c.id)}>
                    Join As Staff
                  </SaveButton>
                ) : null
              }
            >
              <span className="staff-card-label">Staff</span>
              {c.staff.length > 0 ? (
                <div className="staff-card-staff">{c.staff.map(fullName).join(", ")}</div>
              ) : (
                <div>
                  <Badge tone="denied">No Staff Assigned</Badge>
                </div>
              )}
            </ClubCard>
          ))}
        </div>
      ) : (
        <EmptyState message={clubs.length === 0 ? "No clubs yet. Create the first one." : "No clubs match your search."} />
      )}

      {deleting && (
        <ConfirmDialog
          message={`Delete ${deleting.name}? It disappears from every list, including students' clubs and events. Only the site's admin can restore it.`}
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            onDeleteClub(deleting.id);
            setDeleting(null);
          }}
        />
      )}
    </div>
  );
}
