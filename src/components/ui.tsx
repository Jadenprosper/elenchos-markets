"use client";

import { motion, useReducedMotion, useSpring } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { figureFor, Laurel } from "@/components/figures";
import { countdown, formatShortDate, formatUsd, percent } from "@/lib/format";
import type { MarketView } from "@/lib/types";

export function Stamp({ kind, inline = false }: { kind: "HELD" | "REFUTED"; inline?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`stamp ${inline ? "stamp-inline" : ""} ${kind === "HELD" ? "is-held" : "is-refuted"}`}
      initial={reduce ? false : { scale: 1.55, opacity: 0, rotate: -26 }}
      animate={{ scale: 1, opacity: 1, rotate: -8 }}
      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 280, damping: 16 }}
    >
      {kind}
    </motion.div>
  );
}

export function PriceTicker({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const spring = useSpring(value, { stiffness: 70, damping: 18 });
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (reduce) {
      setShown(value);
      return;
    }
    spring.set(value);
  }, [reduce, spring, value]);
  useEffect(() => {
    if (reduce) return;
    return spring.on("change", (next) => setShown(next));
  }, [reduce, spring]);
  return <span className="ticker">{percent(shown)}</span>;
}

export function PriceBars({ yes, no }: { yes: number; no: number }) {
  return (
    <div className="bars">
      <div className="bar-row">
        <span>YES</span>
        <div className="bar yes">
          <motion.span initial={false} animate={{ width: `${Math.max(3, yes * 100)}%` }} transition={{ type: "spring", stiffness: 90, damping: 18 }} />
        </div>
        <PriceTicker value={yes} />
      </div>
      <div className="bar-row">
        <span>NO</span>
        <div className="bar no">
          <motion.span initial={false} animate={{ width: `${Math.max(3, no * 100)}%` }} transition={{ type: "spring", stiffness: 90, damping: 18 }} />
        </div>
        <PriceTicker value={no} />
      </div>
    </div>
  );
}

export function MarketCard({ market, index = 0 }: { market: MarketView; index?: number }) {
  const reduce = useReducedMotion();
  const settled = market.status === "settled";
  const stamp = market.winningSide === "yes" ? "HELD" : market.winningSide === "no" ? "REFUTED" : null;
  const line =
    market.direction === "up"
      ? `${market.asset} above ${formatUsd(market.target)}`
      : `${market.asset} under ${formatUsd(market.target)}`;
  return (
    <motion.article
      className="card"
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: reduce ? 0 : Math.min(index, 8) * 0.05, ease: [0.22, 1, 0.36, 1] }}
      whileHover={reduce ? undefined : { y: -4 }}
    >
      <Link href={`/markets/${market.marketId}`} className="card-link">
        <div className="card-top">
          <span className="meta">{formatShortDate(market.endTs)}</span>
          <div className="card-art">
            {figureFor(market.asset, settled)}
            {stamp ? <Stamp kind={stamp} /> : null}
          </div>
        </div>
        <div className="handle">
          <Laurel />
          <span>@{market.handle}</span>
        </div>
        <p className="call-line">{line}</p>
        <p className="meta">{market.status === "open" ? `${countdown(market.endTs)} left` : market.status === "pending" ? "ready to settle" : "settled"}</p>
        {settled ? null : <PriceBars yes={market.yesPrice} no={market.noPrice} />}
      </Link>
      {!settled && market.status === "open" ? (
        <div className="card-actions">
          <Link className="btn btn-ghost" href={`/markets/${market.marketId}?side=yes`}>Back it</Link>
          <Link className="btn btn-ghost" href={`/markets/${market.marketId}?side=no`}>Fade it</Link>
        </div>
      ) : (
        <Link className="btn btn-ghost" href={`/markets/${market.marketId}`}>
          {market.status === "pending" ? "Settle it" : "See the call"}
        </Link>
      )}
    </motion.article>
  );
}

export function CardSkeleton() {
  return (
    <div className="card skeleton-card" aria-hidden>
      <div className="skeleton h-16" />
      <div className="skeleton h-4 w-40" />
      <div className="skeleton h-4 w-56" />
      <div className="skeleton h-3" />
    </div>
  );
}

export function EmptyState({ title, body, href, action }: { title: string; body: string; href?: string; action?: string }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p>{body}</p>
      {href && action ? <Link className="btn btn-solid" href={href}>{action}</Link> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-box" role="alert">
      <p>{message}</p>
      {onRetry ? <button className="btn btn-ghost" type="button" onClick={onRetry}>Try again</button> : null}
    </div>
  );
}
