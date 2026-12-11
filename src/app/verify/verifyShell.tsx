import React from "react";
import AppHeader from "@/app/components/appHeader";
import SchoolFooter from "@/app/components/schoolFooter";
import LookupForm from "./lookupForm";
import "@/app/css/home.css";
import "@/app/css/verify.css";

type VerifyShellProps = {
  /** The number in the lookup box. */
  code?: string;
  /** The result under the lookup (Verified, Changed Since Issued or Not Found). */
  children?: React.ReactNode;
};

// The public Verify page frame: the homepage's blue nav, the lookup, the result and the HSE
// footer. Shared by /verify and /verify/[code]; no login.
export default function VerifyShell({ code, children }: VerifyShellProps) {
  return (
    <div className="home verify">
      <AppHeader variant="blue" links={[]} />

      <main>
        {/* Lookup */}
        <section className="verify-lookup">
          <div className="verify-wrap">
            <p className="home-label">Portfolio Check</p>
            <h1 className="verify-title">Verify A Service Portfolio</h1>
            <p className="verify-intro">Enter the document number printed at the bottom of a Royals Outreach portfolio.</p>
            <LookupForm key={code} defaultCode={code} />
          </div>
        </section>

        {/* Result */}
        {children && (
          <section className="verify-result">
            <div className="verify-wrap verify-result-inner">{children}</div>
          </section>
        )}
      </main>

      <SchoolFooter
        className="home-footer"
        lines={[
          { icon: "geo-alt-fill", text: "12499 Olio Road, Fishers, IN 46037" },
          { icon: "telephone-fill", text: "Office (317) 594-4190" },
          // TODO: real contact email (same as the homepage)
          { icon: "envelope-fill", text: "Questions? [email goes here]" },
        ]}
        bottom={
          <div className="home-footer-strip">
            <span>Royals Outreach · Hamilton Southeastern High School · Fishers, IN</span>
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
