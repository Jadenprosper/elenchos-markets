"use client";

import { useMemo, useState } from "react";
import { CardSkeleton, EmptyState, ErrorState, MarketCard } from "@/components/ui";
import type { MarketView } from "@/lib/types";
import { useEffect } from "react";

type Tab = "open" | "soon" | "settled";
type Sort = "ending" | "newest" | "yes";

const HOUR = 12 * 3600;

function bucket(market: MarketView, now: number): Tab {
  if (market.status === "settled") return "settled";
  if (market.status === "pending" || market.endTs - now < HOUR) return "soon";
  return "open";
}

export function MarketsBrowser() {
  const [markets, setMarkets] = useState<MarketView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("open");
  const [sort, setSort] = useState<Sort>("ending");
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(0);

  function load() {
    setError(null);
    fetch("/api/home", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "could not load markets");
        setMarkets(body.markets);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "could not load markets"));
  }

  useEffect(() => {
    load();
    setNow(Math.floor(Date.now() / 1000));
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const counts = useMemo(() => {
    const base = { open: 0, soon: 0, settled: 0 };
    for (const market of markets || []) base[bucket(market, now)] += 1;
    return base;
  }, [markets, now]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = (markets || []).filter((market) => {
      if (bucket(market, now) !== tab) return false;
      if (!needle) return true;
      return `${market.handle} ${market.asset} ${market.name} ${market.tweetText}`.toLowerCase().includes(needle);
    });
    rows.sort((a, b) => {
      if (sort === "newest") return b.startTs - a.startTs;
      if (sort === "yes") return b.yesPrice - a.yesPrice;
      return a.endTs - b.endTs;
    });
    return rows;
  }, [markets, now, query, sort, tab]);

  return (
    <div>
      <p className="kicker">THE BOOK</p>
      <h1 className="page-title">Markets</h1>
      <p className="lede">Every card is a real pm-AMM market. YES means the call hits. NO means it does not.</p>
      <div className="toolbar">
        <div className="tabs" role="tablist">
          {([
            ["open", "Open"],
            ["soon", "Settling soon"],
            ["settled", "Resolved"],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" data-on={tab === id} onClick={() => setTab(id)}>
              {label} {markets ? counts[id] : ""}
            </button>
          ))}
        </div>
        <select className="search" aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
          <option value="ending">Ending soon</option>
          <option value="newest">Newest</option>
          <option value="yes">YES price</option>
        </select>
        <input className="search" placeholder="Search caller or coin" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search markets" />
      </div>
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!markets && !error ? <div className="market-grid">{[0, 1, 2].map((i) => <CardSkeleton key={i} />)}</div> : null}
      {markets && shown.length === 0 ? (
        <EmptyState
          title="Nothing in this tab"
          body={tab === "settled" ? "Settled calls land here with a HELD or REFUTED stamp." : "Try another tab, or paste a new call."}
          href="/create"
          action="New call"
        />
      ) : null}
      <div className="market-grid">
        {shown.map((market, index) => <MarketCard key={market.marketPda} market={market} index={index} />)}
      </div>
    </div>
  );
}
