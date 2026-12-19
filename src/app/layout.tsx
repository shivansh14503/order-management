import type { Metadata } from "next";
import { Alkatra, Lato, Rammetto_One } from "next/font/google";
import "./globals.css";

const alkatra = Alkatra({
  variable: "--font-alkatra",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const lato = Lato({
  variable: "--font-lato",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const rammetto = Rammetto_One({
  variable: "--font-rammetto",
  subsets: ["latin"],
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
    <html lang="en-IN" className={`${alkatra.variable} ${lato.variable} ${rammetto.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
