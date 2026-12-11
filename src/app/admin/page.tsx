import { Suspense } from "react";
import AdminHomeUI from "./ui";
import { getAdminHome } from "@/actions/adminHome";
import { getCurrentAdmin } from "@/actions/admin";
import { requireUser } from "@/lib/auth/guards";

export default function AdminHomePage() {
  return (
    <Suspense fallback={null}>
      <AdminHomeLoader />
    </Suspense>
  );
}

async function AdminHomeLoader() {
  await requireUser("admin");
  const [admin, home] = await Promise.all([getCurrentAdmin(), getAdminHome()]);

  return <AdminHomeUI adminName={`${admin.fName} ${admin.lName}`.trim()} home={home} />;
}
