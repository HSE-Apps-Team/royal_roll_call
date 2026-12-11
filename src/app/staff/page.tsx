import { Suspense } from "react";
import BannerHeader from "@/app/components/bannerHeader";
import ClubPanelTiles from "@/app/components/clubPanelTiles";
import "@/app/css/staff.css";
import { getCurrentStaff, getMyStaffClubs } from "@/actions/staff";
import { requireUser } from "@/lib/auth/guards";
import { fullName } from "@/lib/personName";

// TODO: show each club's logo once logos are uploaded; clubs have no icon of their own
const CLUB_ICON = "people";

export default function StaffHomePage() {
  return (
    <Suspense fallback={null}>
      <StaffHomeLoader />
    </Suspense>
  );
}

async function StaffHomeLoader() {
  await requireUser("staff", "external");
  const [staff, clubs] = await Promise.all([getCurrentStaff(), getMyStaffClubs()]);

  return (
    <div className="staff-home">
      <BannerHeader eyebrow={staff.external ? "Staff" : "HSE Staff"} title={`Welcome, ${fullName(staff)}!`} />
      <ClubPanelTiles
        clubs={clubs.map((c) => ({
          name: c.clubName,
          icon: CLUB_ICON,
          total: c.members,
          href: `/club/${c.clubId}`,
        }))}
        emptyText={
          staff.external
            ? "You haven't been added to a club yet. Your club's HSE staff sponsor can add you."
            : "You're not on any clubs yet. Open All Clubs and choose Join As Staff on the clubs you run."
        }
      />
    </div>
  );
}
