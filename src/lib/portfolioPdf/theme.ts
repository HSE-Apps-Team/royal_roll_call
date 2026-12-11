// Colors and sizes for the portfolio PDF.
//
// react-pdf draws the PDF on the server with its own layout engine, not the browser, so it cannot
// read the CSS variables in src/app/css/globals.css. These are copies of those tokens under the
// same names. Keep them in step with globals.css: this is the one place hex values are allowed
// outside it.
export const colors = {
  primaryBlue: "#164998",
  primaryRed: "#d10f2f",
  secondarySilver: "#c8ccd3",
  white: "#ffffff",
  navy: "#0b264f",
  blueHover: "#eaf1f8",
  mutedText: "#5c6168",
  slateText: "#3d4a60",
  redTintSolid: "#fdecef",
  redText: "#a50c25",
  navyBodyText: "#dce6f7",
  cellDivider: "#dce2ec",
  paperTint: "#fbfcfe",
} as const;

// The mockup (mockups/student/Service Portfolio Mockup.html) is measured in CSS pixels at 96 per
// inch; react-pdf measures in points at 72 per inch.
export const px = (cssPixels: number) => cssPixels * 0.75;
export const inch = (inches: number) => inches * 72;

export const PAGE = {
  width: inch(8.5),
  height: inch(11),
  /** Space between the page edge and the content, as in the mockup's .content box. */
  top: inch(0.42),
  side: inch(0.5),
  bottom: inch(0.5),
} as const;

export const FONT = "Poppins";
