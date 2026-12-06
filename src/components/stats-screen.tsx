"use client";

import { useEffect, useState } from "react";
import { ErrorState } from "@/components/ui";

interface Stats {
  keeper: string;
  programId: string;
  markets: number;
  resolved: number;
  open: number;
  traders: number;
  trades: number;
  volume: number;
  fees: number;
  creatorFees: number;
  updatedAt: string;
}

export function StatsScreen() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    setError(null);
    fetch("/api/stats", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "stats failed");
        setStats(body);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "stats failed"));
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div>
      <p className="kicker">TRACTION</p>
      <h1 className="page-title">Stats</h1>
      <p className="lede">
        These are Elenchos markets on the pm-AMM. Volume is mUSDC through swaps. Fees are the 2% on that flow. Half goes to the keeper.
      </p>
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!stats && !error ? (
        <div className="stat-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-16" />)}</div>
      ) : null}
      {stats ? (
        <>
          <div className="stat-grid">
            <div className="stat"><b>{stats.markets}</b><span>markets</span></div>
            <div className="stat"><b>{stats.open}</b><span>still open</span></div>
            <div className="stat"><b>{stats.resolved}</b><span>resolved</span></div>
            <div className="stat"><b>{stats.traders}</b><span>traders</span></div>
            <div className="stat"><b>{stats.trades}</b><span>trades</span></div>
            <div className="stat"><b>{stats.volume.toFixed(1)}</b><span>volume mUSDC</span></div>
            <div className="stat"><b>{stats.fees.toFixed(2)}</b><span>fees mUSDC</span></div>
            <div className="stat"><b>{stats.creatorFees.toFixed(2)}</b><span>keeper share</span></div>
          </div>
          <p className="note" style={{ marginTop: 16 }}>
            Program {stats.programId}. Keeper {stats.keeper}. Read at {stats.updatedAt}.
          </p>
        </>
      ) : null}
    </div>
  );
}
