import type { ReactNode } from "react";
import { Circle, Image, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import type { Styles } from "@react-pdf/renderer";
import { formatNumber } from "@/lib/formatHours";
import { colors, FONT, inch, PAGE, px } from "@/lib/portfolioPdf/theme";

// The parts every portfolio page shares, drawn from mockups/student/Service Portfolio Mockup.html:
// the wavy background, microtext, logo watermark with rings, the double frame, the navy header
// band and the footer. All of them are `fixed`, so a page that overflows repeats them.

export type ImageSource = { data: Buffer; format: "png" };

/** What every page needs to print the header and footer. */
export type PortfolioPageInfo = {
  code: string;
  /** "November 26, 2026" */
  issued: string;
  /** The site address without https://, e.g. "royalsoutreach.org". */
  siteHost: string;
  logo: ImageSource;
};

// Letter spacing in the mockup is in em; react-pdf wants points
const tracking = (em: number, cssFontSize: number) => px(em * cssFontSize);

// The mockup's page in CSS pixels, so the background paths can use its numbers as they are
const PAGE_CSS = { width: 816, height: 1056 };
const WAVE = { width: 240, height: 36 };
const MICRO = { width: 300, height: 14 };
const MICROTEXT = "ROYALS OUTREACH · VERIFIED SERVICE · HAMILTON SOUTHEASTERN · ";

// One wave row across the page, matching the mockup's 240 by 36 tile (Q30 up, then T repeats)
const wavePath = (y: number) => {
  let d = `M0 ${y} Q30 ${y - 16} 60 ${y}`;
  for (let x = 120; x <= PAGE_CSS.width + WAVE.width; x += 60) d += ` T${x} ${y}`;
  return d;
};
const WAVE_ROWS = Array.from({ length: Math.ceil(PAGE_CSS.height / WAVE.height) }, (_, i) => i * WAVE.height);
const MICRO_ROWS = Array.from({ length: Math.ceil(PAGE_CSS.height / MICRO.height) }, (_, i) => i * MICRO.height);
const MICRO_COLUMNS = Array.from({ length: Math.ceil(PAGE_CSS.width / MICRO.width) }, (_, i) => i * MICRO.width);

// Watermark center: 50% across, 54% down
const CENTER = { x: PAGE_CSS.width / 2, y: PAGE_CSS.height * 0.54 };
const RING_RADIUS = (7.6 * 96) / 2;
const LOGO_SIZE = 6.6;

// Widest first, as box-shadow paints them
const RING_BANDS = [
  { spread: 31, color: colors.primaryRed, opacity: 0.07 },
  { spread: 30, color: colors.primaryRed, opacity: 0.02 },
  { spread: 15, color: colors.primaryBlue, opacity: 0.08 },
  { spread: 14, color: colors.primaryBlue, opacity: 0.025 },
];

const FRAME_INSET = inch(0.28);

export const FOOTER_HEIGHT = px(30);

const styles = StyleSheet.create({
  fill: { position: "absolute", top: 0, left: 0, width: PAGE.width, height: PAGE.height },
  micro: {
    position: "absolute",
    fontFamily: "Helvetica",
    fontSize: px(5.5),
    letterSpacing: px(1),
    color: colors.primaryBlue,
    opacity: 0.028,
  },
  watermark: {
    position: "absolute",
    width: inch(LOGO_SIZE),
    height: inch(LOGO_SIZE),
    left: PAGE.width / 2 - inch(LOGO_SIZE / 2),
    top: PAGE.height * 0.54 - inch(LOGO_SIZE / 2),
    opacity: 0.07,
  },
  frameOuter: {
    position: "absolute",
    top: FRAME_INSET - px(4),
    left: FRAME_INSET - px(4),
    right: FRAME_INSET - px(4),
    bottom: FRAME_INSET - px(4),
    borderWidth: px(1),
    borderColor: colors.primaryBlue,
  },
  frame: {
    position: "absolute",
    top: FRAME_INSET,
    left: FRAME_INSET,
    right: FRAME_INSET,
    bottom: FRAME_INSET,
    borderWidth: px(2),
    borderColor: colors.primaryBlue,
  },
  frameInner: {
    position: "absolute",
    top: FRAME_INSET + px(7),
    left: FRAME_INSET + px(7),
    right: FRAME_INSET + px(7),
    bottom: FRAME_INSET + px(7),
    borderWidth: px(1),
    borderColor: "rgba(209, 15, 47, 0.55)",
  },

  // Header band
  bandWrap: { paddingBottom: px(8), position: "relative" },
  band: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.navy,
    paddingVertical: px(12),
    paddingHorizontal: px(16),
    borderBottomWidth: px(4),
    borderBottomColor: colors.primaryRed,
  },
  bandLine: { position: "absolute", left: 0, right: 0, bottom: 0, height: px(2), backgroundColor: colors.primaryBlue },
  bandLogo: {
    width: px(62),
    height: px(62),
    borderRadius: px(31),
    backgroundColor: colors.white,
    padding: px(2),
    marginRight: px(14),
  },
  bandTitle: {
    fontFamily: FONT,
    fontSize: px(23),
    fontWeight: 800,
    letterSpacing: tracking(0.02, 23),
    lineHeight: 1.05,
    color: colors.white,
  },
  bandSubtitle: {
    fontFamily: FONT,
    fontSize: px(9.5),
    fontWeight: 600,
    letterSpacing: tracking(0.16, 9.5),
    textTransform: "uppercase",
    color: colors.secondarySilver,
    marginTop: px(4),
  },
  bandDoc: {
    marginLeft: "auto",
    textAlign: "right",
    fontFamily: FONT,
    fontSize: px(8.5),
    lineHeight: 1.55,
    color: colors.navyBodyText,
  },
  bandCode: { fontSize: px(10), fontWeight: 700, letterSpacing: tracking(0.06, 10), color: colors.white },

  // Section title with the rule after it
  section: { flexDirection: "row", alignItems: "center", marginTop: px(14), marginBottom: px(6) },
  sectionText: {
    fontFamily: FONT,
    fontSize: px(10),
    fontWeight: 800,
    letterSpacing: tracking(0.16, 10),
    textTransform: "uppercase",
    color: colors.primaryRed,
    marginRight: px(8),
  },
  sectionRule: { flexGrow: 1, height: px(1.5), backgroundColor: colors.secondarySilver },

  // Footer
  footer: {
    position: "absolute",
    left: PAGE.side,
    right: PAGE.side,
    bottom: PAGE.bottom,
    height: FOOTER_HEIGHT,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    borderTopWidth: px(1),
    borderTopColor: colors.secondarySilver,
    paddingTop: px(6),
    fontFamily: FONT,
    fontSize: px(7.5),
    lineHeight: 1.5,
    color: colors.mutedText,
  },
  footerCode: { fontWeight: 700, color: colors.navy },
  pageCount: {
    position: "absolute",
    right: PAGE.side,
    bottom: PAGE.bottom + px(7.5 * 1.5),
    width: px(160),
    textAlign: "right",
    fontFamily: FONT,
    fontSize: px(7.5),
    color: colors.mutedText,
  },
  unit: { fontSize: px(7.5), fontWeight: 600, color: colors.mutedText },
});

/** Background, watermark and frame. Put it first on every page. */
export function PageBackground({ logo }: { logo: ImageSource }) {
  return (
    <>
      <View style={styles.fill} fixed>
        <Svg width={PAGE.width} height={PAGE.height} viewBox={`0 0 ${PAGE_CSS.width} ${PAGE_CSS.height}`}>
          {WAVE_ROWS.map((y) => (
            <Path key={`b${y}`} d={wavePath(y + 18)} fill="none" stroke={colors.primaryBlue} strokeOpacity={0.07} strokeWidth={1} />
          ))}
          {WAVE_ROWS.map((y) => (
            <Path key={`r${y}`} d={wavePath(y + 26)} fill="none" stroke={colors.primaryRed} strokeOpacity={0.045} strokeWidth={1} />
          ))}
        </Svg>
      </View>

      {/* Microtext */}
      <View style={styles.fill} fixed>
        {MICRO_ROWS.flatMap((y) =>
          MICRO_COLUMNS.map((x) => (
            <Text key={`${x}:${y}`} style={[styles.micro, { left: px(x), top: px(y + 3.5) }]}>
              {MICROTEXT}
            </Text>
          )),
        )}
      </View>

      {/* Rings around the watermark. The mockup's box-shadow spreads are filled rings drawn under
          one another, so each is a band from the circle out to its spread, and they stack. */}
      <View style={styles.fill} fixed>
        <Svg width={PAGE.width} height={PAGE.height} viewBox={`0 0 ${PAGE_CSS.width} ${PAGE_CSS.height}`}>
          {RING_BANDS.map((band) => (
            <Circle
              key={`${band.color}${band.spread}`}
              cx={CENTER.x}
              cy={CENTER.y}
              r={RING_RADIUS + band.spread / 2}
              fill="none"
              stroke={band.color}
              strokeOpacity={band.opacity}
              strokeWidth={band.spread}
            />
          ))}
          <Circle cx={CENTER.x} cy={CENTER.y} r={RING_RADIUS - 0.5} fill="none" stroke={colors.primaryBlue} strokeOpacity={0.1} strokeWidth={1} />
        </Svg>
      </View>

      {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt; the watermark is decoration */}
      <Image src={logo} style={styles.watermark} fixed />

      {/* Frame */}
      <View style={styles.frameOuter} fixed />
      <View style={styles.frame} fixed />
      <View style={styles.frameInner} fixed />
    </>
  );
}

/** The navy band at the top of each page. */
export function HeaderBand({ title, info }: { title: string; info: PortfolioPageInfo }) {
  return (
    <View style={styles.bandWrap} fixed>
      <View style={styles.band}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
        <Image src={info.logo} style={styles.bandLogo} />
        <View>
          <Text style={styles.bandTitle}>{title}</Text>
          <Text style={styles.bandSubtitle}>Royals Outreach · Hamilton Southeastern High School</Text>
        </View>
        <Text style={styles.bandDoc}>
          Document No.{"\n"}
          <Text style={styles.bandCode}>{info.code}</Text>
          {"\n"}Issued {info.issued}
        </Text>
      </View>
      <View style={styles.bandLine} />
    </View>
  );
}

/** Footer with the address, the verify line and the page count. */
export function PageFooter({ info }: { info: PortfolioPageInfo }) {
  return (
    <>
      <View style={styles.footer} fixed>
        <Text>
          Royals Outreach · Hamilton Southeastern High School · 12499 Olio Road, Fishers, IN 46037{"\n"}
          Verify this portfolio at {info.siteHost}/verify with code <Text style={styles.footerCode}>{info.code}</Text>
        </Text>
        <Text style={{ textAlign: "right" }}>
          {" \n"}Issued {info.issued}
        </Text>
      </View>
      {/* The page count sits over the blank first line on the right. react-pdf drops render text that
          has a line break and a line height, so it is one line of its own. */}
      <Text
        style={styles.pageCount}
        fixed
        render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
      />
    </>
  );
}

/** Red uppercase section title with a silver rule after it. */
export function SectionTitle({ children, style }: { children: ReactNode; style?: { marginTop?: number } }) {
  return (
    <View style={[styles.section, style ?? {}]} minPresenceAhead={px(60)}>
      <Text style={styles.sectionText}>{children}</Text>
      <View style={styles.sectionRule} />
    </View>
  );
}

/** A number of hours with a smaller "hrs" after it, as in the club cards and top lists. */
export function HoursValue({ hours, unitStyle }: { hours: number; unitStyle?: Styles[string] }) {
  return (
    <>
      {formatNumber(hours)}
      <Text style={[styles.unit, unitStyle ?? {}]}>{hours === 1 ? " hr" : " hrs"}</Text>
    </>
  );
}
