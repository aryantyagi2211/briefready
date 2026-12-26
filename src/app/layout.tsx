import type { Metadata } from "next";
import { Caveat_Brush, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const caveatBrush = Caveat_Brush({
  weight: "400",
  variable: "--font-caveat-brush",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "BriefReady — Quote-Verified Project Briefs",
  description:
    "Turn vague English or Hinglish client requests into quote-verified, editable, copyable project briefs. Zero login required.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${caveatBrush.variable} h-full antialiased`}
    >
      <body className="paper-canvas min-h-full flex flex-col font-sans text-slate-900">
        {children}
      </body>
    </html>
  );
}
