import { Suspense } from "react";
import { requireUser } from "@/lib/auth/guards";
import StudentLookupView from "@/app/components/studentLookupView";
import { getStudentIndex } from "@/actions/studentLookup";
import { schoolToday } from "@/lib/schoolDate";

export default function AdminLookupPage() {
  return (
    <Suspense fallback={null}>
      <AdminLookupLoader />
    </Suspense>
  );
}

async function AdminLookupLoader() {
  await requireUser("admin");
  const students = await getStudentIndex();

  return <StudentLookupView students={students} today={schoolToday()} outreachLinked={!!process.env.OUTREACH_DATABASE_URL} />;
}
