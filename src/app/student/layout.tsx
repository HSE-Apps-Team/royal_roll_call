import { Suspense } from "react";
import StudentNavUI from "./nav";
import { getCurrentStudent } from "@/actions/student";
import { getMyEventsTodayCount } from "@/actions/events";
import { requireUser } from "@/lib/auth/guards";
import "../css/shell.css";

export default function StudentLayout({ children }: LayoutProps<"/student">) {
  return (
    <div className="shell">
      {/* Nav shows the signed-in student, so it streams in at request time */}
      <Suspense fallback={null}>
        <StudentNavLoader />
      </Suspense>

      <main className="shell-main">
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}

async function StudentNavLoader() {
  await requireUser("student");
  const [student, eventsToday] = await Promise.all([getCurrentStudent(), getMyEventsTodayCount()]);

  return (
    <StudentNavUI user={{ fName: student.fName, lName: student.lName, role: "Student" }} eventsToday={eventsToday} />
  );
}
