import { Suspense } from "react";
import AllClubsView from "@/app/components/allClubsView";
import { getAllClubs, getAllStaff } from "@/actions/clubDirectory";
import { requireUser } from "@/lib/auth/guards";

export default function AdminAllClubsPage() {
  return (
    <Suspense fallback={null}>
      <AdminAllClubsLoader />
    </Suspense>
  );
}

async function AdminAllClubsLoader() {
  await requireUser("admin");
  const [clubs, staff] = await Promise.all([getAllClubs(), getAllStaff()]);

  return <AllClubsView clubs={clubs} staff={staff} admin />;
}
