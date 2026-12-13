"use client";

import React, { useEffect, useState } from "react";
import Input from "./input";
import Tabs from "./tabs";
import BannerHeader from "./bannerHeader";
import StatCard from "./statCard";
import SectionHead from "./sectionHead";
import Badge from "./badge";
import ListRow from "./listRow";
import EmptyState from "./emptyState";
import "./studentLookup.css";
import { STATUS_TONES } from "@/lib/eventFormat";
import { formatDate } from "@/lib/formatDate";
import { plural } from "@/lib/plural";
import { fullName } from "@/lib/personName";
import type { AttendanceStatus } from "@/actions/events";

export type StudentClub = {
  name: string;
  /** Shows the Student Exec badge. */
  exec?: boolean;
  /** Member group inside this club. */
  group?: string;
  /** An inactive member: noted in the banner (club view) or with a badge in Club Affiliations. */
  inactive?: boolean;
};

/** One required event (or walk in) for the student. */
export type LookupEvent = {
  id: number;
  /** A Royals Outreach event: noted in the list. IDs are only unique within one app. */
  outreach?: boolean;
  name: string;
  club: string;
  /** ISO date, e.g. "2026-11-25". */
  date: string;
  /** Null when not marked yet. A past event that was never marked counts as Absent. */
  status: AttendanceStatus | null;
};

export type LookupStudent = {
  /** Unique key; also used as the selected tab value. */
  id: string;
  fName: string;
  lName: string;
  email: string;
  /** Null when the school has no grad class on file. */
  gradYear: number | string | null;
  /** School student ID, shown in the club view and matched by search. */
  studentId?: string;
  /** Graduated or left the school: noted in the banner. Their history is still shown. */
  leftSchool?: boolean;
  clubs: StudentClub[];
  events: LookupEvent[];
  /** Clubs and events are still being fetched; the detail shows a loading line instead. */
  loading?: boolean;
};

type StudentLookupProps = {
  students?: LookupStudent[];
  /** The school's date, ISO ("2026-11-25"). Events before it are past. */
  today: string;
  /**
   * Scope everything to one club (Club Executive Panel): only that club's events and a
   * detail row with Member Group.
   */
  club?: string;
  /** Called with the id of the student whose detail is shown, so their data can be fetched. */
  onShow?: (id: string) => void;
  /** Most student tabs shown at once; extra matches get a "Showing 5 of N" line. */
  maxTabs?: number;
  query?: string;
  onQueryChange?: (query: string) => void;
  selectedId?: string;
  onSelect?: (id: string) => void;
  searchPlaceholder?: string;
  emptyText?: string;
  className?: string;
};

// A past event nobody marked counts as Absent, as on the student's own My Events page
const pastStatus = (e: LookupEvent): AttendanceStatus => e.status ?? "Absent";

// Events that count toward the attendance numbers: every past event, plus today's once marked
const isCounted = (e: LookupEvent, today: string) => e.date < today || (e.date === today && e.status !== null);

// "4 of 5 attended" for the counted events in the list
const attendedLine = (events: LookupEvent[], today: string) => {
  const past = events.filter((e) => isCounted(e, today));
  if (past.length === 0) return "No past events";
  const attended = past.filter((e) => ["Present", "Late"].includes(pastStatus(e))).length;
  return `${attended} of ${plural(past.length, "event")} attended`;
};

export default function StudentLookup({
  students = [],
  today,
  club,
  onShow,
  maxTabs = 5,
  query,
  onQueryChange,
  selectedId,
  onSelect,
  searchPlaceholder = "Search Students",
  emptyText = "No students match your search.",
  className = "",
}: StudentLookupProps) {
  const [innerQuery, setInnerQuery] = useState("");
  const [innerSelected, setInnerSelected] = useState<string>();

  const q = (query ?? innerQuery).trim().toLowerCase();
  const pool = club ? students.filter((s) => s.clubs.some((c) => c.name === club)) : students;
  const matches = pool.filter((s) =>
    `${fullName(s)} ${s.email} ${s.studentId ?? ""}`.toLowerCase().includes(q),
  );
  const current = selectedId ?? innerSelected;
  const student = matches.find((s) => s.id === current) ?? matches[0];

  const shownId = student?.id;
  useEffect(() => {
    if (shownId !== undefined) onShow?.(shownId);
  }, [shownId, onShow]);

  // Keep the selected student on its tab even when it falls past maxTabs
  const shown = matches.slice(0, maxTabs);
  if (student && !shown.includes(student)) shown[shown.length - 1] = student;

  function changeQuery(next: string) {
    setInnerQuery(next);
    onQueryChange?.(next);
  }

  function select(id: string) {
    setInnerSelected(id);
    onSelect?.(id);
  }

  return (
    <div className={`student-lookup ${className}`.trim()}>
      {/* Search */}
      <div className="student-lookup-search">
        <Input
          icon="search"
          placeholder={searchPlaceholder}
          value={query ?? innerQuery}
          onChange={(e) => changeQuery(e.target.value)}
        />
        {student && (
          <Tabs
            ariaLabel="Matching Students"
            tabs={shown.map((s) => ({ value: s.id, label: fullName(s) }))}
            value={student.id}
            onChange={select}
          />
        )}
        {matches.length > maxTabs && (
          <div className="student-lookup-more">
            Showing {maxTabs} of {matches.length} students. Keep typing to narrow the list.
          </div>
        )}
        {!student && <div className="student-lookup-empty">{emptyText}</div>}
      </div>

      {/* Detail */}
      {student?.loading && <EmptyState size="sm" message="Loading student..." />}
      {student && !student.loading && <StudentDetail student={student} club={club} today={today} />}
    </div>
  );
}

function StudentDetail({ student, club, today }: { student: LookupStudent; club?: string; today: string }) {
  const events = club ? student.events.filter((e) => e.club === club) : student.events;
  const clubs = club ? student.clubs.filter((c) => c.name === club) : student.clubs;
  const scopedClub = clubs[0];

  const past = events.filter((e) => isCounted(e, today));
  const countOf = (status: AttendanceStatus) => past.filter((e) => pastStatus(e) === status).length;
  const attended = countOf("Present") + countOf("Late");
  // Newest first: upcoming events on top, then the most recent past ones
  const listed = [...events].reverse();

  const details = [
    { label: "Email", value: student.email || "None" },
    { label: "Student ID", value: student.studentId ?? "None" },
    { label: "Grad Class", value: student.gradYear === null ? "None" : String(student.gradYear) },
    { label: "Member Group", value: scopedClub?.group ?? "None" },
  ];

  return (
    <div className="student-lookup-detail">
      {/* Header */}
      <BannerHeader
        eyebrow={[
          student.gradYear !== null && `Class Of ${student.gradYear}`,
          student.leftSchool && "Left School",
          !club && student.email,
          club && scopedClub?.exec && "Student Exec",
          club && scopedClub?.inactive && "Inactive Member",
        ]
          .filter(Boolean)
          .join(" · ")}
        title={fullName(student)}
      />

      {club && (
        <div className="student-lookup-facts">
          {details.map((d) => (
            <div key={d.label}>
              <div className="student-lookup-fact-label">{d.label}</div>
              <div className="student-lookup-fact-value">{d.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Stats */}
      <div className="student-lookup-stats">
        <StatCard label="Attended" value={`${attended} of ${past.length}`} tone="solid" />
        <StatCard label="Late" value={String(countOf("Late"))} />
        <StatCard label="Excused" value={String(countOf("Excused"))} />
        <StatCard label="Missed" value={String(countOf("Absent"))} />
      </div>

      {/* Club affiliations (school-wide view only) */}
      {!club && (
        <section>
          <SectionHead>Club Affiliations</SectionHead>
          <div className="student-lookup-list">
            {clubs.map((c) => (
              <ListRow
                key={c.name}
                title={c.name}
                titleSize="lg"
                density="roomy"
                subtitle={[
                  c.group ?? "No Member Group",
                  attendedLine(
                    events.filter((e) => e.club === c.name && !e.outreach),
                    today,
                  ),
                ].join(" · ")}
                trailing={
                  (c.exec || c.inactive) && (
                    <>
                      {c.inactive && <Badge tone="info">Inactive</Badge>}
                      {c.exec && (
                        <Badge tone="info" filled icon={false}>
                          Student Exec
                        </Badge>
                      )}
                    </>
                  )
                }
              />
            ))}
            {clubs.length === 0 && <EmptyState size="sm" message="Not in any clubs." />}
          </div>
        </section>
      )}

      {/* Event attendance */}
      <section>
        <SectionHead>Event Attendance</SectionHead>
        <div className="student-lookup-list">
          {listed.map((e) => {
            const upcoming = e.date >= today;
            const status = upcoming ? e.status : pastStatus(e);
            return (
              <ListRow
                key={`${e.outreach ? "outreach" : "rrc"}-${e.id}`}
                title={e.name}
                inlineMeta={[club ? undefined : e.club, e.outreach && "Royals Outreach", formatDate(e.date)]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={
                  status ? (
                    <Badge tone={STATUS_TONES[status]}>{status}</Badge>
                  ) : (
                    <Badge tone="info" icon={false}>
                      Upcoming
                    </Badge>
                  )
                }
              />
            );
          })}
          {listed.length === 0 && <EmptyState size="sm" message="No required events yet." />}
        </div>
      </section>
    </div>
  );
}
