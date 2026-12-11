"use client";

import { useCallback, useRef, useState } from "react";
import PageTitle from "./pageTitle";
import StudentLookup, { type LookupStudent } from "./studentLookup";
import "../css/staff.css";
import { useToast } from "../context/ToastContext";
import { getStudentLookupDetail, type StudentIndexEntry, type StudentLookupDetail } from "@/actions/studentLookup";

type StudentLookupViewProps = {
  students: StudentIndexEntry[];
  /** The school's date, ISO ("2026-11-25"). */
  today: string;
};

/**
 * The Look Up Students page body for staff and admins, wired to the student lookup actions.
 * Search runs over every student in the school; a student's clubs and events are fetched
 * when their tab is shown, so the page never loads the whole school's attendance at once.
 */
export default function StudentLookupView({ students, today }: StudentLookupViewProps) {
  const { showToast } = useToast();
  const [details, setDetails] = useState<Record<number, StudentLookupDetail>>({});
  const requested = useRef(new Set<number>());

  const load = useCallback(
    async (studentId: number) => {
      try {
        const detail = await getStudentLookupDetail(studentId);
        setDetails((prev) => ({ ...prev, [studentId]: detail }));
      } catch {
        requested.current.delete(studentId);
        showToast("Could not load that student. Please try again.", "danger");
      }
    },
    [showToast],
  );

  const onShow = useCallback(
    (id: string) => {
      const studentId = Number(id);
      if (requested.current.has(studentId)) return;
      requested.current.add(studentId);
      load(studentId);
    },
    [load],
  );

  const lookupStudents: LookupStudent[] = students.map((s) => {
    const detail = details[s.studentId];
    return {
      id: String(s.studentId),
      fName: s.fName,
      lName: s.lName,
      email: s.email,
      gradYear: s.gradClass,
      studentId: String(s.studentId),
      leftSchool: !s.active,
      loading: !detail,
      clubs: (detail?.clubs ?? []).map((c) => ({
        name: c.clubName,
        exec: c.isExec,
        group: c.groupName ?? undefined,
        inactive: !c.isActive,
      })),
      events: (detail?.events ?? []).map((e) => ({
        id: e.eventId,
        name: e.name,
        club: e.clubName,
        date: e.date,
        status: e.status,
      })),
    };
  });

  return (
    <div className="staff-lookup">
      <PageTitle
        align="left"
        subtitle="Search by name, email or student ID to see clubs, groups and event attendance."
        style={{ margin: 0 }}
      >
        Look Up Students
      </PageTitle>

      <StudentLookup students={lookupStudents} today={today} onShow={onShow} />
    </div>
  );
}
