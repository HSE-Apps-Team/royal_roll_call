import { Suspense } from "react";
import StaffNavUI from "./nav";
import { getCurrentStaff } from "@/actions/staff";
import { requireUser } from "@/lib/auth/guards";
import "../css/shell.css";

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <div className="shell">
      {/* Nav shows the signed-in staff member, so it streams in at request time */}
      <Suspense fallback={null}>
        <StaffNavLoader />
      </Suspense>

      <main className="shell-main">
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}

async function StaffNavLoader() {
  // HSE staff and external staff; admins and students go to their own home
  await requireUser("staff", "external");
  const staff = await getCurrentStaff();

  return (
    <StaffNavUI
      external={staff.external}
      user={{ fName: staff.fName, lName: staff.lName, role: staff.external ? "External Staff" : "Staff" }}
    />
  );
}
