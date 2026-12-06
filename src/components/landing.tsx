"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Helmet } from "@/components/figures";
import { CardSkeleton, EmptyState, ErrorState, MarketCard } from "@/components/ui";
import type { CallerRow, MarketView } from "@/lib/types";

export function Landing() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [markets, setMarkets] = useState<MarketView[] | null>(null);
  const [board, setBoard] = useState<CallerRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    setError(null);
    fetch("/api/home", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "could not load markets");
        setMarkets(body.markets);
        setBoard(body.leaderboard);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "could not load markets"));
  }

  useEffect(() => {
    load();
  }, []);

  const featured = (markets || []).filter((market) => market.status === "open").slice(0, 3);
  const callers = (board || []).slice(0, 4);

  return (
    <div>
      <section className="hero">
        <p className="kicker">A TEST FOR EVERY PRICE CALL</p>
        <h1>Paste a call. Trade whether it hits.</h1>
        <p className="lede">
          Elenchos turns a line like &quot;SOL 70 by Friday&quot; into a YES/NO market on the PREDICT pm-AMM. Back it, fade it, and keep the score.
        </p>
        <form
          className="paste"
          onSubmit={(event) => {
            event.preventDefault();
            const query = text.trim() ? `?text=${encodeURIComponent(text.trim())}` : "";
            router.push(`/create${query}`);
          }}
        >
          <label className="paste-box">
            <span>paste a tweet</span>
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="SOL 70 by Friday"
              aria-label="Price call"
            />
          </label>
          <button className="btn btn-solid" type="submit">
            <Helmet /> Test the claim
          </button>
        </form>
      </section>

      <section className="steps" aria-label="How it works">
        <article className="step">
          <b>01</b>
          <h2>Paste</h2>
          <p className="note">Drop in the text, or a tweet URL. We read the coin, the line, and the deadline.</p>
        </article>
        <article className="step">
          <b>02</b>
          <h2>Trade</h2>
          <p className="note">The pm-AMM prices it from the first second. YES backs the call. NO fades it.</p>
        </article>
        <article className="step">
          <b>03</b>
          <h2>Settle</h2>
          <p className="note">After the deadline, candles say if the price touched. Winners claim. The handle stays on chain.</p>
        </article>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Live markets</h2>
          <a href="/markets">All markets</a>
        </div>
        {error ? <ErrorState message={error} onRetry={load} /> : null}
        {!markets && !error ? (
          <div className="grid-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} />)}</div>
        ) : null}
        {markets && featured.length === 0 ? (
          <EmptyState title="No open calls yet" body="Paste one and it shows up here as soon as the keeper signs it." href="/create" action="New call" />
        ) : null}
        <div className="grid-3">
          {featured.map((market, index) => <MarketCard key={market.marketPda} market={market} index={index} />)}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Hall of callers</h2>
          <a href="/callers">Full list</a>
        </div>
        <div className="panel">
          {callers.length === 0 && board ? <p className="note">Hit rate shows up once a call is settled.</p> : null}
          {callers.map((caller, index) => (
            <a className="caller-row" key={caller.handle} href={`/callers/${caller.handle}`}>
              <span>{index + 1}</span>
              <b>@{caller.handle}</b>
              <span>{caller.hitRate == null ? "open book" : `${Math.round(caller.hitRate * 100)}% hit`}</span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
