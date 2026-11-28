import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { CLERK_ENABLED } from "@/lib/env";
import "./globals.css";

/** Brand UI face (petwealth-design skill). Exposed as --font-jakarta, which --font-sans points at. */
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-jakarta" });

export const metadata: Metadata = {
  title: { default: "Petwealth Admin", template: "%s · Petwealth Admin" },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const body = (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
  return CLERK_ENABLED ? (
    <ClerkProvider appearance={{ variables: { colorPrimary: "#0E4655", colorForeground: "#19242B", fontFamily: "inherit", borderRadius: "0.875rem" } }}>
      {body}
    </ClerkProvider>
  ) : (
    body
  );
}
