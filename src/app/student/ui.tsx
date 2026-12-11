"use client";

import BannerHeader from "@/app/components/bannerHeader";
import SaveButton from "@/app/components/saveButton";
import SectionHead from "@/app/components/sectionHead";
import ClubCard from "@/app/components/clubCard";
import Badge from "@/app/components/badge";
import MyEventRow from "@/app/components/myEventRow";
import EmptyState from "@/app/components/emptyState";
import "@/app/css/student.css";
import { fullName } from "@/lib/personName";

import type { CurrentStudent, StudentClub } from "@/actions/student";
import type { MyEvent } from "@/actions/events";

type StudentHomeUIProps = {
  student: CurrentStudent | null;
  /** Active memberships, by club name, then Royals Outreach's. */
  clubs: StudentClub[];
  /** Required club events, soonest first. */
  events: MyEvent[];
  /** The school's date, ISO ("2026-11-25"). */
  today: string;
};

// TODO: show each club's logo once logos are uploaded; clubs have no icon of their own
const CLUB_ICON = "people";

const EVENT_COUNT = 3;

export default function StudentHomeUI({ student, clubs, events, today }: StudentHomeUIProps) {
  // The Club Executive Panel is only for this app's clubs
  const execClubs = clubs.filter((c) => c.isExec && !c.outreach);
  const nextEvents = events.filter((e) => e.date >= today).slice(0, EVENT_COUNT);

  return (
    <div className="student-home">
      {/* Banner */}
      <BannerHeader
        eyebrow={student?.gradClass ? `Class Of ${student.gradClass}` : null}
        title={student ? `Welcome, ${fullName(student)}!` : "Welcome!"}
      />

      {/* Required Club Events */}
      <section>
        <SectionHead
          action={
            <SaveButton size="sm" icon="calendar-check" href="/student/events">
              My Events
            </SaveButton>
          }
        >
          Required Club Events
        </SectionHead>
        {nextEvents.length === 0 ? (
          <EmptyState size="sm" message="You have no required club events coming up." />
        ) : (
          <div>
            {nextEvents.map((e) => (
              <MyEventRow key={`${e.source}-${e.eventId}`} event={e} today={today} />
            ))}
          </div>
        )}
      </section>

      {/* Exec Clubs */}
      {execClubs.length > 0 && (
        <section>
          <SectionHead>Exec Clubs</SectionHead>
          <div className="student-home-exec">
            {execClubs.map((club) => (
              <ClubCard
                key={club.clubId}
                name={club.clubName}
                icon={CLUB_ICON}
                actions={
                  <SaveButton size="sm" icon="box-arrow-up-right" href={`/club/${club.clubId}`}>
                    Club Executive Panel
                  </SaveButton>
                }
              />
            ))}
          </div>
        </section>
      )}

      {/* My Clubs */}
      <section>
        <SectionHead>My Clubs</SectionHead>
        {clubs.length === 0 ? (
          <EmptyState
            icon="people"
            title="You Are Not In Any Clubs Yet"
            message="Your club sponsor adds you to their club, then it shows up here."
          />
        ) : (
          <div className="student-home-clubs">
            {clubs.map((club) => (
              <ClubCard
                key={`${club.outreach ? "outreach" : "rrc"}-${club.clubId}`}
                name={club.clubName}
                icon={CLUB_ICON}
                meta={[club.outreach && "Royals Outreach", club.groupName].filter(Boolean).join(" · ") || undefined}
              >
                {club.isExec && (
                  <div>
                    <Badge tone="info" filled icon={false}>
                      Student Exec
                    </Badge>
                  </div>
                )}
              </ClubCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
