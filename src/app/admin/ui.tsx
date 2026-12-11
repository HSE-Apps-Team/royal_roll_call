import Link from "next/link";
import "bootstrap-icons/font/bootstrap-icons.css";
import BannerHeader from "@/app/components/bannerHeader";
import StatCard from "@/app/components/statCard";
import SectionHead from "@/app/components/sectionHead";
import EmptyState from "@/app/components/emptyState";
import { formatTime } from "@/lib/formatTime";
import { plural } from "@/lib/plural";
import type { AdminHome } from "@/actions/adminHome";
import "@/app/css/adminHome.css";

type AdminHomeUIProps = {
  adminName: string;
  home: AdminHome;
};

export default function AdminHomeUI({ adminName, home }: AdminHomeUIProps) {
  return (
    <div className="admin-home">
      <BannerHeader eyebrow="Admin" title={`Welcome, ${adminName}!`} />

      {/* School totals for this school year */}
      <div className="admin-home-stats">
        <StatCard tone="solid" label={`Check Ins ${home.schoolYear}`} value={home.checkIns.toLocaleString("en-US")} icon="check-circle" />
        <StatCard label="Attendance Rate" value={home.attendanceRate === null ? "None yet" : `${home.attendanceRate}%`} icon="graph-up" />
        <StatCard label="Clubs" value={home.clubs.toLocaleString("en-US")} icon="people" />
        <StatCard label="Students In Clubs" value={home.studentsInClubs.toLocaleString("en-US")} icon="person" />
      </div>

      <div className="admin-home-row">
        <section>
          <SectionHead>Check Ins By Month</SectionHead>
          <MonthChart months={home.months} />
        </section>

        <section>
          <SectionHead>Today&apos;s Events</SectionHead>
          {home.today.length === 0 ? (
            <EmptyState size="sm" message="No club events are scheduled today." />
          ) : (
            <ul className="admin-home-list">
              {home.today.map((e) => (
                <li key={e.eventId} className="admin-home-list-row">
                  <Link href={`/club/${e.clubId}/events/${e.eventId}`} className="admin-home-list-link">
                    <span className="admin-home-list-main">
                      <span className="admin-home-list-name">{e.name}</span>
                      <span className="admin-home-list-meta">
                        {e.clubName}
                        {e.start && ` · ${formatTime(e.start)}`}
                      </span>
                    </span>
                    <span className="admin-home-list-value">{plural(e.checkIns, "check in")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="admin-home-row admin-home-row-even">
        <section>
          <SectionHead>Clubs By Attendance Rate</SectionHead>
          {home.clubLeaders.length === 0 ? (
            <EmptyState size="sm" message="Clubs show up here once they take attendance." />
          ) : (
            <ol className="admin-home-list">
              {home.clubLeaders.map((c, i) => (
                <li key={c.clubId} className="admin-home-list-row admin-home-rank-row">
                  <span className="admin-home-rank">{i + 1}</span>
                  <span className="admin-home-list-main">
                    <span className="admin-home-list-name">{c.clubName}</span>
                    <span className="admin-home-list-meta">{plural(c.checkIns, "check in")}</span>
                  </span>
                  <span className="admin-home-list-value">{c.rate}%</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section>
          <SectionHead>Most Check Ins</SectionHead>
          {home.studentLeaders.length === 0 ? (
            <EmptyState size="sm" message="Students show up here once they check in to events." />
          ) : (
            <ol className="admin-home-list">
              {home.studentLeaders.map((s, i) => (
                <li key={s.studentId} className="admin-home-list-row admin-home-rank-row">
                  <span className="admin-home-rank">{i + 1}</span>
                  <span className="admin-home-list-main">
                    <span className="admin-home-list-name">{s.name}</span>
                    <span className="admin-home-list-meta">ID {s.studentId}</span>
                  </span>
                  <span className="admin-home-list-value">{s.checkIns}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

// One series, so one color and no legend. Labels sit only on the busiest month and this month;
// every bar has a tooltip, and the table underneath is what screen readers get.
function MonthChart({ months }: { months: AdminHome["months"] }) {
  const max = Math.max(0, ...months.map((m) => m.checkIns));
  const busiest = months.findIndex((m) => m.checkIns === max && max > 0);
  const last = months.length - 1;

  return (
    <div className="admin-chart">
      <div className="admin-chart-plot" aria-hidden="true">
        {months.map((m, i) => {
          const pct = max ? (m.checkIns / max) * 100 : 0;
          const labeled = (i === busiest || i === last) && m.checkIns > 0;
          return (
            <div key={m.month} className="admin-chart-col" title={`${m.label}: ${plural(m.checkIns, "check in")}`}>
              <div className="admin-chart-bar-area">
                {labeled && <span className="admin-chart-value">{m.checkIns}</span>}
                <div className="admin-chart-bar" style={{ height: `${pct}%` }} />
              </div>
              <span className="admin-chart-label">{m.label}</span>
            </div>
          );
        })}
      </div>
      <table className="visually-hidden">
        <caption>Check ins by month this school year</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Check Ins</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month}>
              <td>{m.label}</td>
              <td>{m.checkIns}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {max === 0 && <p className="admin-chart-empty">No check ins yet this school year.</p>}
    </div>
  );
}
