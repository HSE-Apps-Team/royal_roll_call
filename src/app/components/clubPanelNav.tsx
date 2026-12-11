"use client";

import React from "react";
import SideNav, { SideNavItem, SideNavUser } from "./sideNav";
import { canSee, ClubRole, ClubSection } from "@/lib/canSee";
import type { PermissionKey } from "@/lib/clubPermissions";

type ClubPanelSectionDef = {
  value: ClubSection;
  label: string;
  icon: string;
  group: "Overview" | "Setup" | "Attendance" | "Access";
};

/** Every Club Executive Panel section in side nav order. */
export const CLUB_PANEL_SECTIONS: ClubPanelSectionDef[] = [
  { value: "overview", label: "Overview", icon: "grid", group: "Overview" },
  { value: "config", label: "Club Config", icon: "gear", group: "Setup" },
  { value: "members", label: "Manage Members", icon: "person-lines-fill", group: "Setup" },
  { value: "groups", label: "Member Groups", icon: "people", group: "Setup" },
  { value: "events", label: "Events", icon: "calendar-check", group: "Attendance" },
  { value: "lookup", label: "Look Up Students", icon: "search", group: "Attendance" },
  { value: "roles", label: "Exec And Roles", icon: "person-badge", group: "Access" },
];

export const CLUB_PANEL_BACK_LABELS: Record<ClubRole, string> = {
  Staff: "Back To Staff Homepage",
  Student: "Back To Student Homepage",
  Admin: "Back To Admin Homepage",
};

/** The role line under the signed-in user's name. */
export const CLUB_PANEL_ROLE_LABELS: Record<ClubRole, string> = {
  Staff: "Staff",
  Student: "Student Exec",
  Admin: "Admin",
};

export type ClubPanelNavOptions = {
  role?: ClubRole;
  /** A club exec's role permissions; decide which sections they see. Ignored for Staff and Admin. */
  permissions?: readonly PermissionKey[];
  /** Red count badges by section, e.g. { events: 1 }. */
  badges?: Partial<Record<ClubSection, number | string>>;
};

/**
 * Builds the grouped SideNav items (Overview / Setup / Attendance)
 * for one role, dropping sections `canSee` hides and empty group labels.
 */
export function buildClubPanelNavItems({ role = "Staff", permissions = [], badges = {} }: ClubPanelNavOptions = {}): SideNavItem[] {
  const visible = CLUB_PANEL_SECTIONS.filter((s) => canSee(s.value, role, permissions));
  const items: SideNavItem[] = [];
  let lastGroup = "";

  visible.forEach((s) => {
    if (s.group !== lastGroup && s.group !== "Overview") {
      items.push({ section: s.group });
    }
    lastGroup = s.group;

    items.push({
      value: s.value,
      label: s.label,
      icon: s.icon,
      badge: badges[s.value],
    });
  });

  return items;
}

type ClubPanelNavProps = ClubPanelNavOptions & {
  /** Active section. */
  value?: ClubSection;
  onChange?: (section: ClubSection) => void;
  /** Homepage for the role; the label comes from the role. */
  backHref?: string;
  /** The signed-in user; null shows no user block. */
  user?: SideNavUser | null;
  onUserClick?: () => void;
  footer?: React.ReactNode;
  compact?: boolean;
  logoHref?: string;
  className?: string;
};

export default function ClubPanelNav({
  role = "Staff",
  permissions = [],
  badges,
  value = "overview",
  onChange,
  backHref = "/",
  user = null,
  onUserClick,
  footer,
  compact = false,
  logoHref,
  className = "",
}: ClubPanelNavProps) {
  const items = buildClubPanelNavItems({ role, permissions, badges });
  const active = canSee(value, role, permissions) ? value : "overview";

  return (
    <SideNav
      items={items}
      value={active}
      onChange={(v) => onChange?.(v as ClubSection)}
      user={user}
      onUserClick={onUserClick}
      back={{ label: CLUB_PANEL_BACK_LABELS[role], href: backHref }}
      footer={footer}
      compact={compact}
      logoHref={logoHref}
      className={className}
    />
  );
}
