import { Suspense } from "react";
import ReportsUI from "./ui";
import { requireUser } from "@/lib/auth/guards";

export default function AdminReportsPage() {
  return (
    <Suspense fallback={null}>
      <AdminReportsLoader />
    </Suspense>
  );
}

async function AdminReportsLoader() {
  await requireUser("admin");
  // Each report fetches its own data when exported (src/actions/reports.tsx)
  return <ReportsUI outreachLinked={!!process.env.OUTREACH_DATABASE_URL} />;
}
