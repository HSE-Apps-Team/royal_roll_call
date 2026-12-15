import { Suspense } from "react";
import { connection } from "next/server";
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
  // Today's date decides the school year, so this renders at request time. Without it, a prefetch
  // in dev mode (where the admin needs no database lookup) reaches new Date() while prerendering.
  await connection();
  await requireUser("admin");
  const [admin, home] = await Promise.all([getCurrentAdmin(), getAdminHome()]);

  return <AdminHomeUI adminName={`${admin.fName} ${admin.lName}`.trim()} home={home} />;
}
