import type { ReactNode } from "react";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./style.css";
import "./tailwind.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });
const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
});

export const metadata = {
  title: "AlgoGenome · Training workspace",
  description:
    "Explore competitive programming mastery, prerequisite evidence and personalised learning paths.",
};
/** Common shell for the learner workspace. */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-type="software"
      className={`${sans.variable} ${mono.variable} ${serif.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
