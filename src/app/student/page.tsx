import { Suspense } from "react";
import StudentHomeUI from "./ui";
import { getCurrentStudent, getMyClubs } from "@/actions/student";
import { getMyEvents } from "@/actions/events";
import { requireUser } from "@/lib/auth/guards";
import { schoolToday } from "@/lib/schoolDate";

export default function StudentHomePage() {
  return (
    <Suspense fallback={null}>
      <StudentHomeLoader />
    </Suspense>
  );
}

async function StudentHomeLoader() {
  await requireUser("student");
  const [student, clubs, events] = await Promise.all([getCurrentStudent(), getMyClubs({ includeOutreach: true }), getMyEvents()]);

  return <StudentHomeUI student={student} clubs={clubs} events={events} today={schoolToday()} />;
}
