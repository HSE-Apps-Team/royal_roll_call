import BannerHeader from "@/app/components/bannerHeader";
import SaveButton from "@/app/components/saveButton";
import StatCard from "@/app/components/statCard";
import SectionHead from "@/app/components/sectionHead";
import ListRow, { ListRowDate } from "@/app/components/listRow";
import EmptyState from "@/app/components/emptyState";
import EventDateBlock from "@/app/components/eventDateBlock";
import "bootstrap-icons/font/bootstrap-icons.css";
import "@/app/css/club.css";
import { canSee, hasPermission, type ClubRole, type ClubSection } from "@/lib/canSee";
import type { PermissionKey } from "@/lib/clubPermissions";
import { eventDateParts, eventTimeLine } from "@/lib/eventFormat";
import { percent } from "@/lib/percent";
import { plural } from "@/lib/plural";

import type { ClubOverview } from "@/actions/clubOverview";
import type { ClubEventSummary } from "@/actions/events";

type ClubOverviewUIProps = {
  clubId: number;
  overview: ClubOverview;
  role: ClubRole;
  /** A club exec's role permissions. */
  permissions: PermissionKey[];
};

const QUICK_ACTIONS: { label: string; icon: string; section: ClubSection }[] = [
  { label: "Plan An Event", icon: "calendar-plus", section: "events" },
  { label: "Manage Members", icon: "person-lines-fill", section: "members" },
  { label: "Member Groups", icon: "people", section: "groups" },
];

// "10:00 AM to 12:00 PM · Room C120", plus how many other times the event has
const firstTimeLine = (e: ClubEventSummary) => {
  const [first] = e.times;
  if (!first) return undefined;
  const more = e.times.length - 1;
  return more > 0 ? `${eventTimeLine(first)} · +${more} More` : eventTimeLine(first);
};

// "12 of 40 checked in"
const checkedInLine = (e: ClubEventSummary) => `${e.counts.Present + e.counts.Late} of ${e.total} checked in`;

export default function ClubOverviewUI({ clubId, overview, role, permissions }: ClubOverviewUIProps) {
  const { clubName, members, upcomingCount, recentAttendance, eventsToday, upcomingEvents } = overview;
  const href = (section: ClubSection) => `/club/${clubId}/${section}`;
  // Plan An Event needs Create And Edit Events, not just a look at Events
  const quickActions = QUICK_ACTIONS.filter((a) =>
    a.label === "Plan An Event" ? hasPermission(role, permissions, "manage_events") : canSee(a.section, role, permissions),
  );

  return (
    <div className="club-overview">
      {/* Header */}
      <BannerHeader eyebrow="Club Executive Panel" title={clubName} />

      {/* Events today */}
      {canSee("events", role, permissions) &&
        eventsToday.map((e) => (
          <div key={e.eventId} className="club-overview-today">
            <EventDateBlock date={e.date} today />
            <div className="club-overview-today-text">
              <div className="club-overview-today-eyebrow">
                <i className="bi bi-broadcast" aria-hidden="true" /> Event Today
              </div>
              <h2 className="club-overview-today-title">{e.name}</h2>
              <p className="club-muted-line">{[firstTimeLine(e), checkedInLine(e)].filter(Boolean).join(" · ")}</p>
            </div>
            <SaveButton size="sm" variant="danger" icon="clipboard-check" href={`${href("events")}/${e.eventId}`}>
              Take Attendance
              <span className="visually-hidden"> for {e.name}</span>
            </SaveButton>
          </div>
        ))}

      {/* Stats */}
      <div className="club-overview-stats">
        <StatCard tone="solid" label="Members" value={members.toLocaleString("en-US")} />
        {canSee("events", role, permissions) && (
          <>
            <StatCard label="Upcoming Events" value={upcomingCount} />
            <StatCard
              label={recentAttendance ? `Attendance, Last ${plural(recentAttendance.events, "Event")}` : "Recent Attendance"}
              value={recentAttendance ? `${percent(recentAttendance.attended, recentAttendance.expected)}%` : "None Yet"}
            />
          </>
        )}
      </div>

      {/* Quick actions */}
      {quickActions.length > 0 && (
        <section>
          <SectionHead>Quick Actions</SectionHead>
          <div className="club-overview-actions">
            {quickActions.map((a) => (
              <SaveButton key={a.section} size="sm" variant="secondary" icon={a.icon} href={href(a.section)}>
                {a.label}
              </SaveButton>
            ))}
          </div>
        </section>
      )}

      {/* Upcoming events */}
      {canSee("events", role, permissions) && (
        <section>
          <SectionHead
            action={
              <SaveButton size="sm" variant="ghost" iconRight="arrow-right" href={href("events")}>
                All Events
              </SaveButton>
            }
          >
            Upcoming Events
          </SectionHead>
          {upcomingEvents.length === 0 ? (
            <EmptyState
              size="sm"
              icon="calendar-check"
              message={eventsToday.length > 0 ? "No more events after today." : "No upcoming events."}
            />
          ) : (
            <ul className="club-overview-list">
              {upcomingEvents.map((e) => {
                const { mon, day } = eventDateParts(e.date);
                return (
                  <ListRow
                    key={e.eventId}
                    as="li"
                    leading={<ListRowDate variant="accent" month={mon} day={day} />}
                    title={e.name}
                    subtitle={firstTimeLine(e)}
                    meta={`${plural(e.total, "Member")} Required`}
                  />
                );
              })}
            </ul>
          )}
        </section>
      )}

    </div>
  );
}
