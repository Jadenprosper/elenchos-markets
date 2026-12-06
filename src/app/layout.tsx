import type { Metadata } from "next";
import { Cinzel, EB_Garamond, Outfit } from "next/font/google";
import { Suspense } from "react";
import { DustField } from "@/components/dust-field";
import { PageEnter } from "@/components/page-enter";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import "./globals.css";

const cinzel = Cinzel({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-cinzel" });
const garamond = EB_Garamond({ subsets: ["latin", "greek"], weight: ["500", "600"], variable: "--font-garamond" });
const outfit = Outfit({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-outfit" });

export const metadata: Metadata = {
  title: "Elenchos",
  description: "Paste a crypto price call. Trade whether it hits, on the PREDICT pm-AMM.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${cinzel.variable} ${garamond.variable} ${outfit.variable}`}>
      <body>
        <DustField />
        <div className="site">
          <div className="meander-rule" aria-hidden />
          <Suspense fallback={<div className="topbar" />}>
            <SiteHeader />
          </Suspense>
          <main className="page">
            <Suspense fallback={null}>
              <PageEnter>{children}</PageEnter>
            </Suspense>
          </main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
