"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ErrorState, MarketCard } from "@/components/ui";
import { percent } from "@/lib/format";
import type { CallerRow, MarketView } from "@/lib/types";

export function CallersScreen() {
  const [rows, setRows] = useState<CallerRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/leaderboard", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "leaderboard failed");
        setRows(body.leaderboard);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "leaderboard failed"));
  }, []);

  return (
    <div>
      <p className="kicker">ON CHAIN</p>
      <h1 className="page-title">Callers</h1>
      <p className="lede">Hit rate is how often a resolved market paid YES. The handle is read from the market name.</p>
      {error ? <ErrorState message={error} /> : null}
      {!rows && !error ? <div className="skeleton h-16" /> : null}
      {rows ? (
        <>
          <table className="table callers-table">
            <thead>
              <tr><th>#</th><th>caller</th><th>hit rate</th><th>record</th><th>calls</th><th>volume</th></tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.handle}>
                  <td>{index + 1}</td>
                  <td><Link href={`/callers/${row.handle}`}>@{row.handle}</Link></td>
                  <td>{row.hitRate == null ? "n/a" : `${Math.round(row.hitRate * 100)}%`}</td>
                  <td>{row.hits}/{row.resolved}</td>
                  <td>{row.calls}</td>
                  <td>{row.volume.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="caller-cards">
            {rows.map((row, index) => (
              <li key={row.handle}>
                <Link href={`/callers/${row.handle}`}>
                  <span>{index + 1}</span>
                  <b>@{row.handle}</b>
                  <span>{row.hitRate == null ? "n/a" : `${Math.round(row.hitRate * 100)}%`}</span>
                </Link>
                <p>{row.hits}/{row.resolved} held · {row.calls} calls · {row.volume.toFixed(1)} mUSDC</p>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

export function CallerProfile({ handle }: { handle: string }) {
  const [markets, setMarkets] = useState<MarketView[] | null>(null);
  const [row, setRow] = useState<CallerRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/leaderboard", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "could not load this caller");
        const name = decodeURIComponent(handle).replace(/^@/, "");
        setRow((body.leaderboard as CallerRow[]).find((caller) => caller.handle.toLowerCase() === name.toLowerCase()) || null);
        setMarkets((body.markets as MarketView[]).filter((market) => market.handle.toLowerCase() === name.toLowerCase()));
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "could not load this caller"));
  }, [handle]);

  const name = decodeURIComponent(handle).replace(/^@/, "");
  return (
    <div>
      <p className="kicker"><Link href="/callers">Callers</Link></p>
      <h1 className="page-title">@{name}</h1>
      {error ? <ErrorState message={error} /> : null}
      {row ? (
        <div className="stat-grid" style={{ marginBottom: 24 }}>
          <div className="stat"><b>{row.hitRate == null ? "n/a" : `${Math.round(row.hitRate * 100)}%`}</b><span>hit rate</span></div>
          <div className="stat"><b>{row.hits}/{row.resolved}</b><span>held / settled</span></div>
          <div className="stat"><b>{row.calls}</b><span>calls</span></div>
          <div className="stat"><b>{row.volume.toFixed(1)}</b><span>volume mUSDC</span></div>
        </div>
      ) : null}
      {!markets && !error ? <div className="skeleton h-16" /> : null}
      {markets && markets.length === 0 ? <p className="note">No markets under that handle.</p> : null}
      <div className="market-grid">
        {(markets || []).map((market, index) => <MarketCard key={market.marketPda} market={market} index={index} />)}
      </div>
      {markets && markets[0] ? <p className="note" style={{ marginTop: 12 }}>Latest yes price {percent(markets[0].yesPrice)}.</p> : null}
    </div>
  );
}
