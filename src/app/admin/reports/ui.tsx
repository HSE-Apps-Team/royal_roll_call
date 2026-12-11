"use client";

import { useState } from "react";
import "bootstrap-icons/font/bootstrap-icons.css";
import PageTitle from "@/app/components/pageTitle";
import SectionHead from "@/app/components/sectionHead";
import Tabs from "@/app/components/tabs";
import Switch from "@/app/components/switch";
import SaveButton from "@/app/components/saveButton";
import { useToast } from "@/app/context/ToastContext";
import { getAllTables, getReportData } from "@/actions/reports";
import { downloadSheets, type ExportFormat } from "@/lib/excel";
import { QUICK_REPORTS, buildQuickReport, tableSheets, type QuickReport } from "@/lib/reports";
import { schoolToday } from "@/lib/schoolDate";
import "@/app/css/reports.css";

const FORMATS: ExportFormat[] = ["Excel", "CSV"];

type ReportsUIProps = {
  /** Royals Outreach's database is set up, so its history can be merged into the reports. */
  outreachLinked?: boolean;
};

export default function ReportsUI({ outreachLinked = false }: ReportsUIProps) {
  const { showToast } = useToast();
  const [format, setFormat] = useState<ExportFormat>("Excel");
  // Royal Roll Call only unless turned on
  const [combined, setCombined] = useState(false);
  /** The report being exported, so its button shows progress and the rest wait. */
  const [busy, setBusy] = useState<string | null>(null);

  const exportQuick = async (quick: QuickReport) => {
    setBusy(quick.name);
    try {
      // Export All Tables is always this app's own database
      const withOutreach = combined && quick.source !== "tables";
      let sheets;
      let missedOutreach = false;
      if (quick.source === "tables") {
        sheets = tableSheets(await getAllTables());
      } else {
        const data = await getReportData({ includeOutreach: withOutreach });
        missedOutreach = withOutreach && !data.outreachIncluded;
        sheets = buildQuickReport(quick.name, data);
      }
      const suffix = withOutreach && !missedOutreach ? " With Outreach" : "";
      const fileName = await downloadSheets(sheets, `${quick.name}${suffix} ${schoolToday()}`, format);
      const as = fileName.endsWith(".zip") ? "a ZIP of CSV files" : format;
      if (missedOutreach) {
        showToast(`${quick.name} exported without Royals Outreach, which could not be reached.`, "warning");
      } else {
        showToast(`${quick.name} exported as ${as}.`, "success");
      }
    } catch {
      showToast(`Could not export ${quick.name}. Please try again.`, "danger");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="reports-page">
      <PageTitle align="left" subtitle="Export club, staff and attendance data in one click.">
        Reports
      </PageTitle>

      <section>
        <div className="reports-head">
          <SectionHead className="reports-head-title">Quick Reports</SectionHead>
          <div className="reports-controls">
            <span className="reports-control-label">Format</span>
            <Tabs tabs={FORMATS} value={format} onChange={(v) => setFormat(v as ExportFormat)} ariaLabel="File Format" />
            {outreachLinked && (
              <Switch label="Include Royals Outreach" checked={combined} onChange={setCombined} />
            )}
          </div>
        </div>

        <div className="reports-groups">
          {QUICK_REPORTS.map((group) => (
            <div key={group.name}>
              <div className="reports-group-name">{group.name}</div>
              <div className="reports-grid">
                {group.items.map((quick) => (
                  <div key={quick.name} className="reports-row">
                    <div className="reports-row-icon" aria-hidden="true">
                      <i className={`bi bi-${quick.icon}`} />
                    </div>
                    <div className="reports-row-text">
                      <div className="reports-row-name">{quick.name}</div>
                      <div className="reports-row-desc">{quick.desc}</div>
                    </div>
                    <SaveButton
                      size="sm"
                      variant="secondary"
                      icon="download"
                      disabled={busy !== null}
                      onClick={() => void exportQuick(quick)}
                    >
                      {busy === quick.name ? "Exporting..." : "Export"}
                    </SaveButton>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
