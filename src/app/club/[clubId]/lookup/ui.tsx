"use client";

import ClubSectionHeader from "@/app/components/clubSectionHeader";
import StudentLookup, { type LookupStudent } from "@/app/components/studentLookup";
import "@/app/css/club.css";
import type { ClubLookup } from "@/actions/clubLookup";

type ClubLookupUIProps = {
  lookup: ClubLookup;
  /** The school's date, ISO ("2026-11-25"). */
  today: string;
};

export default function ClubLookupUI({ lookup, today }: ClubLookupUIProps) {
  const { clubName, students } = lookup;

  // StudentLookup scopes to one club by name, so each student carries just this club
  const lookupStudents: LookupStudent[] = students.map((s) => ({
    id: String(s.studentId),
    fName: s.fName,
    lName: s.lName,
    email: s.email,
    gradYear: s.gradClass,
    studentId: String(s.studentId),
    leftSchool: s.leftSchool,
    clubs: [
      {
        name: clubName,
        exec: s.isExec,
        group: s.groupName ?? undefined,
        inactive: !s.isActive,
      },
    ],
    events: s.events.map((e) => ({
      id: e.eventId,
      name: e.name,
      club: clubName,
      date: e.date,
      status: e.status,
    })),
  }));

  return (
    <div className="club-lookup">
      <ClubSectionHeader
        title="Look Up Students"
        subtitle="Search by name, email or student ID. Attendance shown is for this club only."
        clubName={clubName}
      />

      <StudentLookup
        students={lookupStudents}
        today={today}
        club={clubName}
        emptyText={students.length === 0 ? "This club has no members yet." : undefined}
      />
    </div>
  );
}
