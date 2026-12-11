import path from "path";
import { Font } from "@react-pdf/renderer";
import { FONT } from "@/lib/portfolioPdf/theme";

// Poppins from src/app/assets/fonts (shipped with the route by outputFileTracingIncludes in
// next.config.ts). Registered once per server process.
const FONT_DIR = path.join(process.cwd(), "src", "app", "assets", "fonts");

const WEIGHTS = [
  { file: "Poppins-Regular.ttf", fontWeight: 400 },
  { file: "Poppins-Medium.ttf", fontWeight: 500 },
  { file: "Poppins-SemiBold.ttf", fontWeight: 600 },
  { file: "Poppins-Bold.ttf", fontWeight: 700 },
  { file: "Poppins-ExtraBold.ttf", fontWeight: 800 },
];

let registered = false;

export function registerPortfolioFonts() {
  if (registered) return;
  Font.register({
    family: FONT,
    fonts: WEIGHTS.map((w) => ({ src: path.join(FONT_DIR, w.file), fontWeight: w.fontWeight })),
  });
  // Names and organizations wrap at spaces; never break a word with a hyphen
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}
