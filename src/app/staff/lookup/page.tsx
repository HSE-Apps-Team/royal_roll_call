import { Suspense } from "react";
import { requireUser } from "@/lib/auth/guards";
import StudentLookupView from "@/app/components/studentLookupView";
import { getStudentIndex } from "@/actions/studentLookup";
import { schoolToday } from "@/lib/schoolDate";

export default function StaffLookupPage() {
  return (
    <Suspense fallback={null}>
      <StaffLookupLoader />
    </Suspense>
  );
}

async function StaffLookupLoader() {
  const user = await requireUser("staff", "external");
  const students = await getStudentIndex();

  return <StudentLookupView
      students={students}
      today={schoolToday()}
      // External staff never see Royals Outreach history
      outreachLinked={user.kind === "staff" && !!process.env.OUTREACH_DATABASE_URL}
    />;
}
