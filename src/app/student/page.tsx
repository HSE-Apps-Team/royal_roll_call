import { Suspense } from "react";
import { connection } from "next/server";
import StudentHomeUI from "./ui";
import { getCurrentStudent, getMyClubs } from "@/actions/student";
import { getMyEvents } from "@/actions/events";
import { schoolToday } from "@/lib/schoolDate";

export default function StudentHomePage() {
  return (
    <Suspense fallback={null}>
      <StudentHomeLoader />
    </Suspense>
  );
}

async function StudentHomeLoader() {
  // TODO: reading the session makes this request-time once auth is added
  await connection();
  const [student, clubs, events] = await Promise.all([getCurrentStudent(), getMyClubs(), getMyEvents()]);

  return <StudentHomeUI student={student} clubs={clubs} events={events} today={schoolToday()} />;
}
