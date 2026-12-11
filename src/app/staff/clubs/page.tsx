import { Suspense } from "react";
import AllClubsView from "@/app/components/allClubsView";
import { getAllClubs } from "@/actions/clubDirectory";
import { requireUser } from "@/lib/auth/guards";

export default function AllClubsPage() {
  return (
    <Suspense fallback={null}>
      <AllClubsLoader />
    </Suspense>
  );
}

async function AllClubsLoader() {
  // HSE staff only: external staff are sent back to their home
  const user = await requireUser("staff");
  const clubs = await getAllClubs();

  return <AllClubsView clubs={clubs} needsStaffId={user.staffId === null} />;
}
