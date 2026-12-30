import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// The same font files snobite.in serves; see src/fonts/README.md.
const alkatra = localFont({
  variable: "--font-alkatra",
  src: "../fonts/alkatra-latin.woff2",
  weight: "400 700",
});

// Only for the ₹ sign and accented letters, so browsers fetch it when a page needs it.
const alkatraExt = localFont({
  variable: "--font-alkatra-ext",
  src: "../fonts/alkatra-latin-ext.woff2",
  weight: "400 700",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+1E00-1E9F, U+20A0-20AB, U+20AD-20C4" }],
});

const lato = localFont({
  variable: "--font-lato",
  src: [
    { path: "../fonts/lato-400.woff2", weight: "400" },
    { path: "../fonts/lato-700.woff2", weight: "700" },
  ],
});

const rammetto = localFont({
  variable: "--font-rammetto",
  src: "../fonts/rammetto-one.woff2",
  weight: "400",
});

export const metadata: Metadata = {
  title: {
    default: "SnoBite Partner Portal",
    template: "%s · SnoBite Partner Portal",
  },
  description: "Order your own brand of SnoBite freeze-dried fruit.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${alkatra.variable} ${alkatraExt.variable} ${lato.variable} ${rammetto.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
