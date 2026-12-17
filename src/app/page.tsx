import Image from "next/image";
import Link from "next/link";
import "bootstrap-icons/font/bootstrap-icons.css";
import AppHeader from "./components/appHeader";
import Badge from "./components/badge";
import SchoolFooter from "./components/schoolFooter";
import madeByPhoto from "./assets/madeBy.jpg";
import royalRollCallLogo from "./assets/logo.png";
import "./css/home.css";

// The public front page: what Royal Roll Call does, and the way in to sign in (/login).

const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Signing In", href: "#signing-in" },
  { label: "Made At HSE", href: "#made-at-hse" },
];

const ROLES = [
  {
    title: "Students",
    number: "01",
    points: ["See every club you're in", "Know which events are required", "Check your own attendance"],
    preview: (
      <div className="home-role-preview">
        <div className="home-role-request">
          <span>
            Robotics <span className="home-role-request-meta">· Tue 3:30</span>
          </span>
          <Badge tone="approved">Present</Badge>
        </div>
        <div className="home-role-request">
          <span>
            Debate <span className="home-role-request-meta">· Thu 3:15</span>
          </span>
          <Badge tone="info">Required</Badge>
        </div>
      </div>
    ),
  },
  {
    title: "Club Execs",
    number: "02",
    points: ["Scan IDs at the door", "Plan meetings for the right groups", "Only see what your role allows"],
    preview: (
      <div className="home-role-preview">
        <div className="home-role-scan">
          <i className="bi bi-upc-scan" />
          <div className="home-role-scan-text">
            <span className="home-role-scan-count">18 / 24</span>
            checked in at General Meeting
          </div>
        </div>
      </div>
    ),
  },
  {
    title: "Staff",
    number: "03",
    points: ["Join your clubs in one click", "Invite outside coaches by email", "Export attendance to Excel"],
    preview: (
      <div className="home-role-preview">
        <div className="home-role-request">
          <span>
            Ms. Toph Beifong <span className="home-role-request-meta">· Sponsor</span>
          </span>
          <Badge tone="approved">HSE</Badge>
        </div>
        <div className="home-role-request">
          <span>
            Coach Wang Fire <span className="home-role-request-meta">· Volunteer</span>
          </span>
          <Badge tone="info">Invited</Badge>
        </div>
      </div>
    ),
  },
];

const STEPS = [
  {
    icon: "calendar-plus",
    title: "Plan",
    body: "Staff or execs create an event and pick which member groups are expected.",
    preview: (
      <div className="home-step-preview home-step-preview-form">
        <div className="home-step-field">Spring Showcase Rehearsal</div>
        <div className="home-step-form-row">
          <div className="home-step-field">Cast and Crew</div>
          <span className="home-step-submit">Create</span>
        </div>
      </div>
    ),
  },
  {
    icon: "upc-scan",
    title: "Scan",
    body: "At the door, scan student IDs or search by name to check people in.",
    preview: (
      <div className="home-step-preview home-step-preview-row home-step-preview-spread">
        <span className="home-step-request">Aang A. · Checked In</span>
        <i className="bi bi-check-circle-fill home-step-preview-check" />
      </div>
    ),
  },
  {
    icon: "list-check",
    title: "Mark",
    body: "Fix anyone late or excused, then mark the rest absent in one tap.",
    preview: (
      <div className="home-step-preview">
        <div className="home-step-segs">
          <span className="home-step-seg">Present</span>
          <span className="home-step-seg home-step-seg-on">Late</span>
          <span className="home-step-seg">Excused</span>
          <span className="home-step-seg">Absent</span>
        </div>
      </div>
    ),
  },
  {
    icon: "file-earmark-spreadsheet-fill",
    title: "Export",
    body: "Every event's attendance downloads to Excel for sponsors and coaches.",
    red: true,
    preview: (
      <div className="home-step-preview home-step-preview-row home-step-preview-red">
        <i className="bi bi-file-earmark-spreadsheet home-step-preview-icon" />
        <span className="home-step-file">Rehearsal Attendance.xlsx</span>
        <i className="bi bi-download home-step-preview-check" />
      </div>
    ),
  },
];

const SIGN_IN_WAYS = [
  {
    icon: "microsoft",
    title: "HSE Microsoft",
    text: "Students and HSE staff sign in with their school Microsoft account. Nothing new to remember.",
  },
  {
    icon: "envelope-paper-fill",
    title: "Email Invite",
    text: "Coaches and volunteers from outside HSE get an email invite from a club's staff and set their own password.",
    red: true,
  },
];

export default function HomePage() {
  return (
    <div className="home">
      <AppHeader links={NAV_LINKS} />

      <main>
        {/* Hero */}
        <section className="home-hero">
          <div className="home-hero-inner">
            <div className="home-hero-text">
              <p className="home-label">Hamilton Southeastern High School</p>
              <h1 className="home-hero-title">
                Every Royal
                <br />
                <span className="home-hero-title-red">counted.</span>
              </h1>
              <p className="home-hero-lead">
                Club rosters and event attendance for any HSE club, team or activity. Scan IDs at the door and know
                exactly who showed up.
              </p>
              <div className="home-buttons">
                <Link href="/login" className="home-btn home-btn-red">
                  <i className="bi bi-box-arrow-in-right" aria-hidden="true" />
                  Sign In
                </Link>
                <Link href="#how-it-works" className="home-btn home-btn-line">
                  How It Works
                </Link>
              </div>
              <div className="home-hero-counts">
                <span>
                  <i className="bi bi-upc-scan" aria-hidden="true" /> ID scanner check in
                </span>
                <span>
                  <i className="bi bi-people-fill" aria-hidden="true" /> Clubs, teams and activities
                </span>
              </div>
            </div>
            <div className="home-hero-logo-wrap">
              <div className="home-hero-circle" aria-hidden="true" />
              <Image
                src={royalRollCallLogo}
                alt="Royal Roll Call logo"
                className="home-hero-logo"
                sizes="(max-width: 900px) 260px, 400px"
                preload
              />
            </div>
          </div>
        </section>

        {/* Built For Every Royal */}
        <section id="features" className="home-section" aria-labelledby="features-title">
          <p className="home-label">The Roster</p>
          <h2 id="features-title" className="home-h2">
            Built for every Royal
          </h2>
          <div className="home-roles">
            {ROLES.map((role) => (
              <article key={role.title} className="home-role">
                <div className="home-role-head">
                  <h3 className="home-role-title">{role.title}</h3>
                  <span className="home-role-number" aria-hidden="true">
                    {role.number}
                  </span>
                </div>
                <div aria-hidden="true">{role.preview}</div>
                <ul className="home-role-points">
                  {role.points.map((point) => (
                    <li key={point} className="home-role-point">
                      <i className="bi bi-star-fill" aria-hidden="true" />
                      {point}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="home-section" aria-labelledby="how-title">
          <p className="home-label">The Play</p>
          <h2 id="how-title" className="home-h2">
            How it works
          </h2>
          <ol className="home-steps">
            {STEPS.map((step, i) => (
              <li key={step.title} className={`home-step ${step.red ? "home-step-red" : ""}`.trim()}>
                <div className="home-step-top">
                  <span className="home-step-icon" aria-hidden="true">
                    <i className={`bi bi-${step.icon}`} />
                  </span>
                  <span className="home-step-number">STEP {i + 1}</span>
                </div>
                <h3 className="home-step-title">{step.title}</h3>
                <p className="home-step-body">{step.body}</p>
                <div aria-hidden="true">{step.preview}</div>
              </li>
            ))}
          </ol>
        </section>

        {/* Sign In Your Way */}
        <section id="signing-in" className="home-why" aria-labelledby="signing-in-title">
          <div className="home-why-inner">
            <div>
              <p className="home-label">Signing In</p>
              <h2 id="signing-in-title" className="home-h2 home-why-title">
                One app for the whole sideline
              </h2>
              <p className="home-why-text">
                Not every coach has an HSE account. Royal Roll Call lets club staff bring in outside coaches and
                volunteers, who only see the clubs they&apos;re added to.
              </p>
            </div>
            <div className="home-why-facts">
              {SIGN_IN_WAYS.map((way) => (
                <div key={way.title} className={`home-why-fact ${way.red ? "home-why-fact-red" : ""}`.trim()}>
                  <span className="home-why-icon" aria-hidden="true">
                    <i className={`bi bi-${way.icon}`} />
                  </span>
                  <h3 className="home-why-fact-title">{way.title}</h3>
                  <span className="home-why-fact-text">{way.text}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Made At HSE */}
        <section id="made-at-hse" className="home-section home-made-section" aria-labelledby="made-title">
          <div className="home-made">
            <div className="home-made-stripe" aria-hidden="true" />
            <div className="home-made-photo">
              <Image
                src={madeByPhoto}
                alt="Nithik Sajja volunteering at Midwest Food Bank, carrying a tray of bread"
                fill
                placeholder="blur"
                quality={90}
                sizes="(max-width: 768px) 100vw, 320px"
              />
            </div>
            <div className="home-made-body">
              <h2 id="made-title" className="home-made-title">
                <span className="home-made-by">Made by</span>
                Nithik Sajja
              </h2>
              <p className="home-made-text">
                Built in HSE&apos;s <b>Software Development Capstone</b> class, where students team up to build real
                apps for real clients.
              </p>
              <div className="home-buttons">
                <a className="home-btn home-btn-red" href="https://nithiksajja.com" target="_blank" rel="noopener">
                  nithiksajja.com
                </a>
                <a className="home-btn home-btn-white" href="https://cs.hseapps.org" target="_blank" rel="noopener">
                  About The Class
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Ready line */}
        <p className="home-ready">
          Ready to take attendance?
          <Link href="/login" className="home-ready-link">
            Sign In <i className="bi bi-arrow-right" aria-hidden="true" />
          </Link>
        </p>
      </main>

      <SchoolFooter
        className="home-footer"
        lines={[
          { icon: "geo-alt-fill", text: "12499 Olio Road, Fishers, IN 46037" },
          { icon: "telephone-fill", text: "Office (317) 594-4190" },
        ]}
        bottom={
          <div className="home-footer-strip">
            <span>Royal Roll Call · Hamilton Southeastern High School · Fishers, IN</span>
            <span>
              Built by{" "}
              <a href="https://nithiksajja.com" target="_blank" rel="noopener">
                Nithik Sajja
              </a>{" "}
              in the{" "}
              <a href="https://cs.hseapps.org" target="_blank" rel="noopener">
                Software Development Capstone
              </a>
            </span>
          </div>
        }
      />
    </div>
  );
}
