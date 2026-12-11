import "bootstrap-icons/font/bootstrap-icons.css";
import SectionHead from "@/app/components/sectionHead";
import { formatDate } from "@/lib/formatDate";
import { formatHours, formatNumber, roundHours } from "@/lib/formatHours";
import { fullName } from "@/lib/personName";
import { plural } from "@/lib/plural";
import { groupPortfolioLog, type PortfolioChanges, type PortfolioSnapshot } from "@/lib/portfolio";
import { schoolDateOf } from "@/lib/schoolDate";

// The Verify page results: Verified, Changed Since Issued and Not Found. See
// mockups/public/Verify Portfolio.dc.html.

/** The red box for a number that is badly formed or was never issued (one message for both). */
export function NotFound() {
  return (
    <div className="verify-banner verify-banner-red" role="alert">
      <i className="bi bi-x-octagon-fill verify-banner-icon" aria-hidden="true" />
      <div>
        <div className="verify-banner-heading">We Could Not Find That Portfolio</div>
        <p className="verify-banner-text">
          Check the document number and try again. It starts with RO and has 8 letters and numbers, like RO-7Q4K-2M9X.
          If it still does not work, the portfolio may not be real.
        </p>
      </div>
    </div>
  );
}

// The second line of the Changed notice, e.g. "The club no longer approves it, so it now counts
// for 0 hours. The portfolio says 41 hrs; the current record is 38 hrs."
function changeDetail(issued: PortfolioSnapshot, changes: PortfolioChanges) {
  const one = changes.changed.length === 1;
  const allGone = changes.changed.every((c) => c.currentHours === 0);
  const why = allGone
    ? one
      ? "The club no longer approves it, so it now counts for 0 hours."
      : "The club no longer approves them, so they now count for 0 hours."
    : "The club now approves fewer hours than the portfolio shows.";
  return `${why} The portfolio says ${formatHours(issued.totals.hours)}; the current record is ${formatHours(changes.currentHours)}.`;
}

type VerifyResultProps = {
  /** The snapshot as it was issued (the log keeps these hours). */
  issued: PortfolioSnapshot;
  /** The same snapshot with club and category totals lowered by what changed. */
  current: PortfolioSnapshot;
  changes: PortfolioChanges;
  createdAt: Date;
};

export default function VerifyResult({ issued, current, changes, createdAt }: VerifyResultProps) {
  const nowByNum = new Map(changes.changed.map((c) => [c.num, c.currentHours]));
  const changed = changes.changed.length > 0;
  const groups = groupPortfolioLog(issued).map((group) => ({
    ...group,
    hours:
      group.kind === "year"
        ? roundHours(group.rows.reduce((total, r) => total + (nowByNum.get(r.num) ?? r.hours), 0))
        : group.hours,
  }));

  return (
    <>
      {/* Verified */}
      <div className="verify-banner verify-banner-blue" role="status">
        <i className="bi bi-patch-check-fill verify-banner-icon" aria-hidden="true" />
        <div>
          <div className="verify-banner-label">Verified Record</div>
          <div className="verify-banner-heading">This portfolio is real and was issued by Royals Outreach.</div>
          <p className="verify-banner-text">
            Every hour below was approved by the club, and by the outside organization when there was one.
          </p>
        </div>
      </div>

      {/* Changed Since Issued */}
      {changed && (
        <div className="verify-notice" role="alert">
          <i className="bi bi-exclamation-triangle-fill verify-notice-icon" aria-hidden="true" />
          <div>
            <div className="verify-notice-heading">
              {plural(changes.changed.length, "activity", "activities")} changed after this portfolio was issued.
            </div>
            <p className="verify-notice-text">{changeDetail(issued, changes)}</p>
          </div>
        </div>
      )}

      {/* Student */}
      <dl className="verify-info">
        <div>
          <dt>Student</dt>
          <dd>{fullName(issued.student)}</dd>
        </div>
        <div>
          <dt>Graduation</dt>
          <dd>{issued.student.gradClass ? `Class Of ${issued.student.gradClass}` : "Not Listed"}</dd>
        </div>
        <div>
          <dt>Issued</dt>
          <dd>{formatDate(schoolDateOf(createdAt))}</dd>
        </div>
        <div className="verify-info-total">
          <dt>Approved Hours</dt>
          <dd>{formatHours(current.totals.hours)}</dd>
        </div>
      </dl>

      {/* Hours By Club */}
      <div>
        <SectionHead className="verify-section-head">Hours By Club</SectionHead>
        <div className="verify-clubs">
          {current.clubs.map((club) => (
            <section key={club.clubId} className="verify-club" aria-label={club.name}>
              <header className="verify-club-header">
                <h3 className="verify-club-name">{club.name}</h3>
                <span className="verify-club-hours">
                  {formatNumber(club.hours)}
                  <span className="verify-club-unit">{club.hours === 1 ? " hr" : " hrs"}</span>
                </span>
              </header>
              {club.categories.map((category) => (
                <div key={category.name} className="verify-club-row">
                  <span>{category.name}</span>
                  <b>{formatHours(category.hours)}</b>
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>

      {/* Service Log */}
      <div>
        <SectionHead className="verify-section-head">Service Log</SectionHead>
        <table className="verify-log">
          <thead>
            <tr>
              <th scope="col" className="verify-log-date">Date</th>
              <th scope="col">Activity · Organization</th>
              <th scope="col" className="verify-log-verified">Verified By</th>
              <th scope="col" className="verify-log-hours">Hours</th>
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.label}>
              <tr className="verify-log-group">
                <th scope="colgroup" colSpan={3}>
                  {group.label}
                </th>
                <td className="verify-log-hours">{formatHours(group.hours)}</td>
              </tr>

              {group.kind === "year"
                ? group.rows.map((row) => {
                    const now = nowByNum.get(row.num);
                    const isChanged = now !== undefined;
                    return (
                      <tr key={row.num} className={isChanged ? "verify-log-changed" : undefined}>
                        <td className="verify-log-date" data-label="Date">
                          {formatDate(row.date)}
                        </td>
                        <td data-label="Activity">
                          <div>
                            <b>{row.opportunityName}</b>
                            {row.orgName && ` · ${row.orgName}`}
                            <div className="verify-chips">
                              <span className="verify-chip">{row.clubName}</span>
                              <span className="verify-chip verify-chip-red">{row.categoryName}</span>
                              {isChanged && (
                                <span className="verify-chip verify-chip-alert">
                                  {now === 0 ? "No Longer Approved" : `Now ${formatHours(now)} Approved`}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="verify-log-verified" data-label="Verified By">
                          {row.verifiedBy}
                        </td>
                        <td className="verify-log-hours" data-label="Hours">
                          {isChanged ? <s>{formatHours(row.hours)}</s> : formatHours(row.hours)}
                        </td>
                      </tr>
                    );
                  })
                : group.rows.map((row) => (
                    <tr key={`${row.clubId}:${row.categoryName}`}>
                      <td className="verify-log-date" data-label="Date" />
                      <td data-label="Activity">
                        <div>
                          <b>Hours Added By Club</b>
                          <div className="verify-chips">
                            <span className="verify-chip">{row.clubName}</span>
                            <span className="verify-chip verify-chip-red">{row.categoryName}</span>
                          </div>
                        </div>
                      </td>
                      <td className="verify-log-verified" data-label="Verified By">
                        {row.verifiedBy}
                      </td>
                      <td className="verify-log-hours" data-label="Hours">
                        {formatHours(row.hours)}
                      </td>
                    </tr>
                  ))}
            </tbody>
          ))}
        </table>
        <p className="verify-footnote">
          This record shows the hours in the portfolio when it was issued. Hours approved later are not included; ask the
          student for a new portfolio to see them.
        </p>
      </div>
    </>
  );
}
