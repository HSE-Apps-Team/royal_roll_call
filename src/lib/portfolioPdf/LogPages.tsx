import { Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatHours, formatNumber } from "@/lib/formatHours";
import { plural } from "@/lib/plural";
import { groupPortfolioLog, type PortfolioSnapshot } from "@/lib/portfolio";
import { HeaderBand, PageBackground, PageFooter, SectionTitle, type PortfolioPageInfo } from "@/lib/portfolioPdf/pageFrame";
import { pageStyle } from "@/lib/portfolioPdf/SummaryPage";
import { colors, px } from "@/lib/portfolioPdf/theme";

// Page 2 onward, Service Log: every approved activity grouped by school year, newest first, then
// the hours added by clubs, then the total. The band and table header repeat on every page and a
// row never splits across pages.

const COLUMNS = { date: px(70), verified: px(130), hours: px(52) };

const cell = { paddingVertical: px(5), paddingHorizontal: px(8) };

const styles = StyleSheet.create({
  page: pageStyle,
  table: { backgroundColor: "rgba(255, 255, 255, 0.78)" },
  head: { flexDirection: "row", backgroundColor: colors.primaryBlue },
  th: {
    paddingVertical: px(6),
    paddingHorizontal: px(8),
    fontSize: px(7.5),
    fontWeight: 700,
    letterSpacing: px(0.12 * 7.5),
    textTransform: "uppercase",
    color: colors.white,
  },
  group: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: colors.blueHover,
    ...cell,
    borderBottomWidth: px(1.5),
    borderBottomColor: colors.primaryBlue,
  },
  groupText: {
    fontSize: px(8.5),
    fontWeight: 800,
    letterSpacing: px(0.12 * 8.5),
    textTransform: "uppercase",
    color: colors.primaryBlue,
  },
  row: { flexDirection: "row", borderBottomWidth: px(1), borderBottomColor: colors.cellDivider },
  td: { ...cell, fontSize: px(9), lineHeight: 1.4 },
  activity: { flex: 1 },
  bold: { fontWeight: 700 },
  chips: { flexDirection: "row", flexWrap: "wrap", marginTop: px(1) },
  chip: {
    fontSize: px(7.5),
    fontWeight: 700,
    lineHeight: 1.4,
    paddingVertical: px(1),
    paddingHorizontal: px(6),
    borderRadius: px(3),
    marginTop: px(1),
    marginRight: px(3),
    backgroundColor: colors.blueHover,
    color: colors.primaryBlue,
  },
  chipRed: { backgroundColor: colors.redTintSolid, color: colors.redText },
  verified: { width: COLUMNS.verified, fontSize: px(8.5) },
  hours: { width: COLUMNS.hours, textAlign: "right", fontWeight: 700 },
  totalWrap: { flexDirection: "row", justifyContent: "flex-end", marginTop: px(6) },
  total: {
    backgroundColor: colors.navy,
    color: colors.white,
    paddingVertical: px(6),
    paddingHorizontal: px(14),
    fontSize: px(10),
    fontWeight: 700,
    letterSpacing: px(0.06 * 10),
  },
});

// "2026-11-14" -> "11/14/2026"
const usDate = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;

function Chips({ club, category }: { club: string; category: string }) {
  return (
    <View style={styles.chips}>
      <Text style={styles.chip}>{club}</Text>
      <Text style={[styles.chip, styles.chipRed]}>{category}</Text>
    </View>
  );
}

type LogPagesProps = {
  snapshot: PortfolioSnapshot;
  info: PortfolioPageInfo;
};

export default function LogPages({ snapshot, info }: LogPagesProps) {
  const groups = groupPortfolioLog(snapshot);
  const entries = snapshot.log.length + snapshot.added.length;
  const hours = snapshot.totals.hours;
  let stripe = 0;
  // Every other row gets the light blue tint, counting the group rows as the mockup's table does
  const shade = () => (stripe++ % 2 === 1 ? { backgroundColor: "rgba(234, 241, 248, 0.55)" } : {});

  return (
    <Page size="LETTER" style={styles.page} wrap>
      <PageBackground logo={info.logo} />
      <HeaderBand title="Service Log" info={info} />

      <SectionTitle style={{ marginTop: px(8) }}>
        {`Approved Service Activities · ${plural(entries, "Entry", "Entries")} · ${formatNumber(hours)} ${hours === 1 ? "Hour" : "Hours"}`}
      </SectionTitle>

      <View style={styles.table}>
        {/* Header, repeated on every page */}
        <View style={styles.head} fixed>
          <Text style={[styles.th, { width: COLUMNS.date }]}>Date</Text>
          <Text style={[styles.th, styles.activity]}>Activity · Organization</Text>
          <Text style={[styles.th, { width: COLUMNS.verified }]}>Verified By</Text>
          <Text style={[styles.th, { width: COLUMNS.hours, textAlign: "right" }]}>Hours</Text>
        </View>

        {/* Body */}
        {groups.map((group) => (
          <View key={group.label}>
            <View style={[styles.group, shade()]} wrap={false} minPresenceAhead={px(40)}>
              <Text style={styles.groupText}>{group.label}</Text>
              <Text style={styles.groupText}>{formatHours(group.hours)}</Text>
            </View>

            {group.kind === "year"
              ? group.rows.map((row) => (
                  <View key={row.num} style={[styles.row, shade()]} wrap={false}>
                    <Text style={[styles.td, { width: COLUMNS.date }]}>{usDate(row.date)}</Text>
                    <View style={[styles.td, styles.activity]}>
                      <Text>
                        <Text style={styles.bold}>{row.opportunityName}</Text>
                        {row.orgName ? ` · ${row.orgName}` : ""}
                      </Text>
                      <Chips club={row.clubName} category={row.categoryName} />
                    </View>
                    <Text style={[styles.td, styles.verified]}>{row.verifiedBy}</Text>
                    <Text style={[styles.td, styles.hours]}>{formatHours(row.hours)}</Text>
                  </View>
                ))
              : group.rows.map((row) => (
                  <View key={`${row.clubId}:${row.categoryName}`} style={[styles.row, shade()]} wrap={false}>
                    <Text style={[styles.td, { width: COLUMNS.date }]} />
                    <View style={[styles.td, styles.activity]}>
                      <Text style={styles.bold}>Hours Added By Club</Text>
                      <Chips club={row.clubName} category={row.categoryName} />
                    </View>
                    <Text style={[styles.td, styles.verified]}>{row.verifiedBy}</Text>
                    <Text style={[styles.td, styles.hours]}>{formatHours(row.hours)}</Text>
                  </View>
                ))}
          </View>
        ))}
      </View>

      {/* Total */}
      <View style={styles.totalWrap} wrap={false}>
        <Text style={styles.total}>{`TOTAL APPROVED · ${formatNumber(hours)} ${hours === 1 ? "HOUR" : "HOURS"}`}</Text>
      </View>

      <PageFooter info={info} />
    </Page>
  );
}
