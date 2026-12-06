"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/markets", label: "Markets" },
  { href: "/callers", label: "Callers" },
  { href: "/stats", label: "Stats" },
  { href: "/about", label: "About" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="topbar">
      <Link href="/" className="brand" aria-label="Elenchos home">
        <span className="brand-word">ELENCHOS</span>
        <span className="brand-greek">ΕΛΕΓΧΟΣ</span>
      </Link>
      <nav className="nav-links" aria-label="Primary">
        {LINKS.map((link) => {
          const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link key={link.href} href={link.href} data-active={active}>
              {link.label}
            </Link>
          );
        })}
      </nav>
      <Link className="btn btn-solid" href="/create">New call</Link>
    </header>
  );
}

const PROGRAM_ID = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";

export function SiteFooter() {
  return (
    <footer className="footer">
      <div>
        <div>
          devnet · pm-AMM{" "}
          <a
            className="program-id"
            href={`https://solscan.io/account/${PROGRAM_ID}?cluster=devnet`}
            title={PROGRAM_ID}
          >
            <span className="program-full">{PROGRAM_ID}</span>
            <span className="program-short">GV1F…N16y</span>
          </a>
        </div>
        <div>Resolution is run by our keeper. That is how this program settles today.</div>
      </div>
      <nav aria-label="Footer">
        <Link href="/markets">Markets</Link>
        <Link href="/create">New call</Link>
        <Link href="/about">Trust</Link>
      </nav>
    </footer>
  );
}
