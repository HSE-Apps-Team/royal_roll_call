import { readFile } from "fs/promises";
import path from "path";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { appUrl } from "@/lib/email";
import { fullName } from "@/lib/personName";
import type { PortfolioSnapshot } from "@/lib/portfolio";
import { schoolDateOf } from "@/lib/schoolDate";
import { registerPortfolioFonts } from "@/lib/portfolioPdf/fonts";
import LogPages from "@/lib/portfolioPdf/LogPages";
import type { ImageSource, PortfolioPageInfo } from "@/lib/portfolioPdf/pageFrame";
import SummaryPage from "@/lib/portfolioPdf/SummaryPage";
import { colors } from "@/lib/portfolioPdf/theme";

// The Official Service Portfolio PDF, built only from an issued snapshot so a re-download is the
// same document. See mockups/student/Service Portfolio Mockup.pdf.

type PortfolioDocumentProps = {
  snapshot: PortfolioSnapshot;
  info: PortfolioPageInfo;
  qrCode: string;
};

export default function PortfolioDocument({ snapshot, info, qrCode }: PortfolioDocumentProps) {
  const name = fullName(snapshot.student);
  return (
    <Document
      title={`${name} Service Portfolio`}
      author="Royals Outreach"
      subject={`Official Service Portfolio ${info.code}`}
      creator="Royals Outreach"
      producer="Royals Outreach"
      language="en-US"
    >
      <SummaryPage snapshot={snapshot} info={info} qrCode={qrCode} />
      <LogPages snapshot={snapshot} info={info} />
    </Document>
  );
}

let logo: Promise<ImageSource> | null = null;
const loadLogo = () =>
  (logo ??= readFile(path.join(process.cwd(), "src", "app", "assets", "logo.png")).then((data) => ({
    data,
    format: "png" as const,
  })));

// "2026-11-26" -> "November 26, 2026"
const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

// The PDF for an issued portfolio. The QR code and site address come from appUrl() now, so an
// old download still points at the current site.
export async function renderPortfolioPdf({
  code,
  createdAt,
  snapshot,
}: {
  code: string;
  createdAt: Date;
  snapshot: PortfolioSnapshot;
}): Promise<Buffer> {
  registerPortfolioFonts();
  const site = appUrl();
  const [logoImage, qrCode] = await Promise.all([
    loadLogo(),
    QRCode.toDataURL(`${site}/verify/${code}`, {
      margin: 0,
      width: 344,
      errorCorrectionLevel: "M",
      color: { dark: colors.navy, light: colors.white },
    }),
  ]);
  const info: PortfolioPageInfo = {
    code,
    issued: longDate(schoolDateOf(createdAt)),
    siteHost: site.replace(/^https?:\/\//, ""),
    logo: logoImage,
  };
  return renderToBuffer(<PortfolioDocument snapshot={snapshot} info={info} qrCode={qrCode} />);
}
