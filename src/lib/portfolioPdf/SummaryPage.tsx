import { Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Styles } from "@react-pdf/renderer";
import { formatNumber } from "@/lib/formatHours";
import { monthName } from "@/lib/formatDate";
import { fullName } from "@/lib/personName";
import type { PortfolioHours, PortfolioSnapshot } from "@/lib/portfolio";
import {
  FOOTER_HEIGHT,
  HeaderBand,
  HoursValue,
  PageBackground,
  PageFooter,
  SectionTitle,
  type PortfolioPageInfo,
} from "@/lib/portfolioPdf/pageFrame";
import { colors, FONT, PAGE, px } from "@/lib/portfolioPdf/theme";

// Page 1, Official Service Portfolio: student info, Report Summary, Hours By Club, the top
// organizations and categories, and the Verification box with the QR code.

const CONTENT_WIDTH = PAGE.width - PAGE.side * 2;
const CLUB_GAP = px(12);
const CLUB_WIDTH = (CONTENT_WIDTH - CLUB_GAP * 2) / 3;
const TOP_GAP = px(12);

export const pageStyle = {
  backgroundColor: colors.paperTint,
  paddingTop: PAGE.top,
  paddingHorizontal: PAGE.side,
  paddingBottom: PAGE.bottom + FOOTER_HEIGHT + px(10),
  fontFamily: FONT,
  color: colors.navy,
};

const panel = { backgroundColor: "rgba(255, 255, 255, 0.85)", borderWidth: px(1.5), borderColor: colors.primaryBlue };

const styles = StyleSheet.create({
  page: pageStyle,

  // Student info
  info: { flexDirection: "row", marginTop: px(10), ...panel, backgroundColor: "rgba(255, 255, 255, 0.82)" },
  infoCell: { paddingVertical: px(7), paddingHorizontal: px(10), borderRightWidth: px(1), borderRightColor: colors.cellDivider },
  label: {
    fontSize: px(7.5),
    fontWeight: 700,
    letterSpacing: px(0.14 * 7.5),
    textTransform: "uppercase",
    color: colors.mutedText,
  },
  infoValue: { fontSize: px(11.5), fontWeight: 700, color: colors.navy, marginTop: px(1) },

  // Report Summary
  summary: { flexDirection: "row" },
  summaryBox: {
    flex: 1,
    ...panel,
    borderTopWidth: px(5),
    paddingVertical: px(8),
    paddingHorizontal: px(10),
  },
  summaryNumber: { fontSize: px(24), fontWeight: 800, lineHeight: 1.05, color: colors.primaryBlue },
  summaryLabel: { fontSize: px(8.5), fontWeight: 600, color: colors.slateText, marginTop: px(2) },

  // Hours By Club
  clubs: { flexDirection: "row", flexWrap: "wrap", marginBottom: px(4) },
  club: { width: CLUB_WIDTH, ...panel, marginBottom: px(12) },
  clubHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.primaryBlue,
    paddingVertical: px(8),
    paddingHorizontal: px(10),
    borderBottomWidth: px(3),
    borderBottomColor: colors.primaryRed,
  },
  clubName: { flex: 1, fontSize: px(11), fontWeight: 700, color: colors.white, marginRight: px(6) },
  clubHours: { fontSize: px(16), fontWeight: 800, color: colors.white, lineHeight: 1.5 },
  clubUnit: { fontSize: px(8), fontWeight: 600, color: colors.white, opacity: 0.8 },
  clubBody: { paddingTop: px(2), paddingBottom: px(4), paddingHorizontal: px(10) },
  categoryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: px(5),
    borderBottomWidth: px(1),
    borderBottomColor: colors.cellDivider,
    fontSize: px(9.5),
  },
  categoryName: { flex: 1, fontWeight: 600, marginRight: px(6) },
  categoryHours: { fontWeight: 700, color: colors.navy },

  // Top lists
  tops: { flexDirection: "row" },
  topColumn: { flex: 1 },
  topBox: { ...panel, backgroundColor: "rgba(255, 255, 255, 0.82)", paddingVertical: px(4), paddingHorizontal: px(10) },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: px(7),
    borderBottomWidth: px(1),
    borderBottomColor: colors.cellDivider,
  },
  rank: {
    width: px(18),
    height: px(18),
    borderRadius: px(9),
    marginRight: px(10),
    alignItems: "center",
    justifyContent: "center",
  },
  rankText: { fontSize: px(9), fontWeight: 800, lineHeight: 1 },
  topName: { flex: 1, fontSize: px(9.5), fontWeight: 600, marginRight: px(8) },
  topHours: { width: px(46), textAlign: "right", fontSize: px(10.5), fontWeight: 800, color: colors.navy },
  topEmpty: { paddingVertical: px(7), fontSize: px(9), color: colors.mutedText },

  // Verification
  verify: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: px(1.5),
    borderStyle: "dashed",
    borderColor: colors.primaryBlue,
    paddingVertical: px(9),
    paddingHorizontal: px(12),
    backgroundColor: "rgba(255, 255, 255, 0.88)",
  },
  qr: { width: px(86), height: px(86), marginRight: px(12) },
  verifyText: { flex: 1, fontSize: px(9), lineHeight: 1.55, color: colors.navy },
  verifyTitle: { fontSize: px(10.5), fontWeight: 700 },
  bold: { fontWeight: 700 },
});

// "Sep 2025 to Nov 2026" from the earliest and latest activity dates
function serviceDates(snapshot: PortfolioSnapshot) {
  if (!snapshot.serviceDates) return "Not Listed";
  const month = (iso: string) => `${monthName(Number(iso.slice(5, 7)) - 1)} ${iso.slice(0, 4)}`;
  const first = month(snapshot.serviceDates.first);
  const last = month(snapshot.serviceDates.last);
  return first === last ? first : `${first} to ${last}`;
}

function TopList({ title, items, empty, style }: { title: string; items: PortfolioHours[]; empty: string; style?: Styles[string] }) {
  return (
    <View style={[styles.topColumn, style ?? {}]} wrap={false}>
      <SectionTitle>{title}</SectionTitle>
      <View style={styles.topBox}>
        {items.length === 0 && <Text style={styles.topEmpty}>{empty}</Text>}
        {items.map((item, i) => (
          <View key={item.name} style={styles.topRow}>
            <View style={[styles.rank, { backgroundColor: i === 0 ? colors.primaryBlue : colors.blueHover }]}>
              <Text style={[styles.rankText, { color: i === 0 ? colors.white : colors.primaryBlue }]}>{i + 1}</Text>
            </View>
            <Text style={styles.topName}>{item.name}</Text>
            <Text style={styles.topHours}>
              <HoursValue hours={item.hours} />
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

type SummaryPageProps = {
  snapshot: PortfolioSnapshot;
  info: PortfolioPageInfo;
  /** PNG data URL of the QR code that opens /verify/[code]. */
  qrCode: string;
};

export default function SummaryPage({ snapshot, info, qrCode }: SummaryPageProps) {
  const { totals } = snapshot;
  const summary = [
    { value: totals.hours, label: "Approved service hours" },
    { value: totals.activities, label: "Service activities" },
    { value: totals.organizations, label: "Organizations served" },
    { value: totals.clubs, label: "Clubs" },
  ];

  return (
    <Page size="LETTER" style={styles.page}>
      <PageBackground logo={info.logo} />
      <HeaderBand title="Official Service Portfolio" info={info} />

      {/* Student info */}
      <View style={styles.info}>
        <View style={[styles.infoCell, { flex: 1.4 }]}>
          <Text style={styles.label}>Student</Text>
          <Text style={styles.infoValue}>{fullName(snapshot.student)}</Text>
        </View>
        <View style={[styles.infoCell, { flex: 1 }]}>
          <Text style={styles.label}>Graduation</Text>
          <Text style={styles.infoValue}>
            {snapshot.student.gradClass ? `Class Of ${snapshot.student.gradClass}` : "Not Listed"}
          </Text>
        </View>
        <View style={[styles.infoCell, { flex: 1.2, borderRightWidth: 0 }]}>
          <Text style={styles.label}>Service Dates</Text>
          <Text style={styles.infoValue}>{serviceDates(snapshot)}</Text>
        </View>
      </View>

      {/* Report Summary */}
      <SectionTitle>Report Summary</SectionTitle>
      <View style={styles.summary}>
        {summary.map((s, i) => {
          return (
            <View key={s.label} style={[styles.summaryBox, { borderTopColor: colors.primaryBlue, marginLeft: i === 0 ? 0 : px(8) }]}>
              <Text style={styles.summaryNumber}>{formatNumber(s.value)}</Text>
              <Text style={styles.summaryLabel}>{s.label}</Text>
            </View>
          );
        })}
      </View>

      {/* Hours By Club */}
      <SectionTitle>Hours By Club</SectionTitle>
      <View style={styles.clubs}>
        {snapshot.clubs.map((club, i) => (
          <View key={club.clubId} style={[styles.club, { marginLeft: i % 3 === 0 ? 0 : CLUB_GAP }]} wrap={false}>
            <View style={styles.clubHeader}>
              <Text style={styles.clubName}>{club.name}</Text>
              <Text style={styles.clubHours}>
                <HoursValue hours={club.hours} unitStyle={styles.clubUnit} />
              </Text>
            </View>
            <View style={styles.clubBody}>
              {club.categories.map((category) => (
                <View key={category.name} style={styles.categoryRow}>
                  <Text style={styles.categoryName}>{category.name}</Text>
                  <Text style={styles.categoryHours}>
                    <HoursValue hours={category.hours} />
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>

      {/* Top Organizations and Top Categories */}
      <View style={styles.tops}>
        <TopList title="Top Organizations" items={snapshot.topOrganizations} empty="No outside organizations." />
        <TopList title="Top Categories" items={snapshot.topCategories} empty="No categories." style={{ marginLeft: TOP_GAP }} />
      </View>

      {/* Verification */}
      <View wrap={false}>
        <SectionTitle>Verification</SectionTitle>
        <View style={styles.verify}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
          <Image src={qrCode} style={styles.qr} />
          <Text style={styles.verifyText}>
            <Text style={styles.verifyTitle}>Every hour in this portfolio has been approved.</Text>
            {"\n"}Each activity was approved by the club&apos;s sponsor or execs. When the service was with an outside
            organization, that organization&apos;s coordinator also confirmed it by email first. Scan the code or visit{" "}
            {info.siteHost}/verify and enter <Text style={styles.bold}>{info.code}</Text> to see the same record on
            Royals Outreach.
          </Text>
        </View>
      </View>

      <PageFooter info={info} />
    </Page>
  );
}
