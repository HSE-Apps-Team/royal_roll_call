import { Suspense } from "react";
import { requireUser } from "@/lib/auth/guards";
import MyEventsUI from "./ui";
import { getMyEvents } from "@/actions/events";
import { schoolToday } from "@/lib/schoolDate";

export default function MyEventsPage() {
  return (
    <Suspense fallback={null}>
      <MyEventsLoader />
    </Suspense>
  );
}

async function MyEventsLoader() {
  await requireUser("student");
  const events = await getMyEvents({ includeOutreach: true });

  return <MyEventsUI events={events} today={schoolToday()} outreachLinked={!!process.env.OUTREACH_DATABASE_URL} />;
}
