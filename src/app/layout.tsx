import type { Metadata } from "next";
import { Inter, Oswald } from "next/font/google";
import { themeInitScript } from "@/lib/theme";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const oswald = Oswald({
  subsets: ["latin"],
  variable: "--font-oswald",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "FoleyPix Media",
    template: "%s · FoleyPix Media",
  },
  description:
    "Rent professional photography, videography, and production equipment from FoleyPix Media.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The init script runs before paint and mutates <html>, so React must not
    // complain about the extra class / inline style it adds.
    <html
      lang="en"
      className={`${inter.variable} ${oswald.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh">
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {children}
      </body>
    </html>
  );
}
