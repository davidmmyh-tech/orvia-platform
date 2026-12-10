import { Inter, IBM_Plex_Sans_Arabic, Space_Grotesk } from "next/font/google";

/** Brand fonts, shared by both root layouts. Each sets a CSS variable used in globals.css. */
export const displayFont = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--next-display",
  display: "swap",
});

export const bodyFont = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--next-body",
  display: "swap",
});

export const arabicFont = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--next-arabic",
  display: "swap",
});

export const fontVariables = `${displayFont.variable} ${bodyFont.variable} ${arabicFont.variable}`;
