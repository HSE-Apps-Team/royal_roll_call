"use client";

import { usePathname } from "next/navigation";
import SideNav, { type SideNavItem, type SideNavUser } from "@/app/components/sideNav";
import MobileNav from "@/app/components/MobileNav";

const STAFF_ITEMS: SideNavItem[] = [
  { value: "home", label: "Home", icon: "house", href: "/staff" },
  { value: "clubs", label: "All Clubs", shortLabel: "Clubs", icon: "people", href: "/staff/clubs" },
  { value: "lookup", label: "Look Up Students", shortLabel: "Look Up", icon: "search", href: "/staff/lookup" },
];

type StaffNavUIProps = {
  user: SideNavUser | null;
  /** External staff (coaches etc.) only get Home and Look Up, no All Clubs. */
  external: boolean;
};

export default function StaffNavUI({ user, external }: StaffNavUIProps) {
  const pathname = usePathname();
  const items = external ? STAFF_ITEMS.filter((item) => item.value !== "clubs") : STAFF_ITEMS;
  const section = items.find((item) => item.href === pathname)?.value;

  return (
    <>
      <SideNav items={items} value={section} user={user} />
      <MobileNav items={items} value={section} user={user} />
    </>
  );
}
