"use client";

import { mapAnchorError } from "@pm-amm/sdk";
import { PublicKey } from "@solana/web3.js";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useBurnerWallet } from "@/lib/burner/useBurnerWallet";
import { Stamp, PriceBars } from "@/components/ui";
import { countdown, explorerAccount, explorerTx, formatUsd, percent, shortKey } from "@/lib/format";
import type { MarketView, Side } from "@/lib/types";

const AMOUNTS = [5, 10, 25, 50];

interface Quote {
  outputTokens: number;
  feeUsdc: number;
  minOutMicro: number;
  priceAfter: number;
  amountMicro: number;
}

interface Candle {
  time: number;
  close: number;
  high: number;
  low: number;
}

function linePath(values: number[], width: number, height: number): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - ((value - min) / span) * (height - 8) - 4;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

function messageOf(error: unknown): string {
  const mapped = mapAnchorError(error);
  const raw = mapped?.msg || (error instanceof Error ? error.message : "the transaction failed");
  if (/429|rate limit/i.test(raw)) return "devnet is busy. wait a few seconds and try again.";
  if (/insufficient|debit/i.test(raw)) return "the burner needs a little sol for fees. reload in a moment.";
  return raw.length > 180 ? `${raw.slice(0, 180)}…` : raw;
}

function BurnerSetup({
  status,
  error,
  balances,
  pubkey,
}: {
  status: string;
  error: string | null;
  balances: { sol: number; usdc: number } | null;
  pubkey: string;
}) {
  if (status === "error") return <p className="note">{error || "the burner could not get funded"}</p>;
  if (status === "ready" && balances) {
    return (
      <p className="note">
        burner {pubkey} · {balances.usdc.toFixed(2)} mUSDC · {balances.sol.toFixed(3)} SOL
      </p>
    );
  }
  const step = status === "funding" ? 1 : 0;
  const labels = ["wallet in this browser", "test mUSDC from the faucet", "a little SOL for fees"];
  return (
    <div className="setup" aria-live="polite">
      <div className="setup-track"><div className="setup-bar" /></div>
      <p className="note">{labels[step]}</p>
      <ol>
        <li data-on="true">1 wallet</li>
        <li data-on={step >= 1}>2 funds</li>
        <li>3 ready</li>
      </ol>
    </div>
  );
}

export function MarketScreen({ id }: { id: string }) {
  const wallet = useBurnerWallet({
    storageKey: "elenchos",
    rpc: process.env.NEXT_PUBLIC_SOLANA_RPC_URL,
  });
  const [market, setMarket] = useState<MarketView | null>(null);
  const [position, setPosition] = useState<{ yes: number; no: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [side, setSide] = useState<Side>("yes");
  const [amount, setAmount] = useState(10);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [trading, setTrading] = useState(false);
  const [tx, setTx] = useState<string | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [spot, setSpot] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  async function load(owner?: string) {
    const query = owner ? `?owner=${owner}` : "";
    const response = await fetch(`/api/markets/${id}${query}`, { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "market missing");
    setMarket(body.market);
    setPosition(body.position);
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("side");
    if (q === "yes" || q === "no") setSide(q);
  }, []);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    load(wallet.publicKey?.toBase58())
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "market missing");
      });
    const timer = window.setInterval(() => {
      load(wallet.publicKey?.toBase58()).catch(() => undefined);
    }, 10000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [id, wallet.publicKey]);

  useEffect(() => {
    if (wallet.status !== "ready" || !wallet.publicKey) return;
    if ((wallet.balances?.sol ?? 0) >= 0.004) return;
    const pubkey = wallet.publicKey.toBase58();
    const refresh = wallet.refresh;
    let cancelled = false;
    (async () => {
      for (let attempt = 0; attempt < 3 && !cancelled; attempt += 1) {
        try {
          const response = await fetch("/api/sponsor", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ wallet: pubkey }),
          });
          const body = await response.json().catch(() => null);
          await refresh();
          if (body?.funded) return;
        } catch {
          // try again
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [wallet.status, wallet.publicKey, wallet.balances?.sol, wallet.refresh]);

  useEffect(() => {
    if (!market || market.status !== "open") return;
    const handle = window.setTimeout(() => {
      fetch(`/api/markets/${id}/quote`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ side, amount }),
      })
        .then(async (response) => {
          const body = await response.json();
          if (!response.ok) throw new Error(body.error || "no quote");
          setQuote(body.quote);
        })
        .catch(() => setQuote(null));
    }, 250);
    return () => window.clearTimeout(handle);
  }, [id, side, amount, market?.yesPrice, market?.status, market]);

  useEffect(() => {
    fetch(`/api/markets/${id}/candles`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (response.ok) {
          setCandles(body.candles || []);
          setSpot(body.spot);
        }
      })
      .catch(() => undefined);
  }, [id]);

  async function trade() {
    if (!wallet.client || !market || !quote) return;
    setTrading(true);
    setError(null);
    try {
      const signature = await wallet.client.send.swap(
        new PublicKey(market.marketPda),
        side === "yes" ? "usdcToYes" : "usdcToNo",
        quote.amountMicro,
        quote.minOutMicro,
      );
      setTx(signature);
      await wallet.refresh();
      await load(wallet.publicKey?.toBase58());
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setTrading(false);
    }
  }

  async function resolveNow() {
    setTrading(true);
    setError(null);
    try {
      const response = await fetch(`/api/markets/${id}/resolve`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "resolve failed");
      setTx(body.signature || null);
      setMarket(body.market);
    } catch (err) {
      setError(err instanceof Error ? err.message : "resolve failed");
    } finally {
      setTrading(false);
    }
  }

  async function claim() {
    if (!wallet.client || !market) return;
    setTrading(true);
    setError(null);
    try {
      const signature = await wallet.client.send.claimWinnings(new PublicKey(market.marketPda));
      setTx(signature);
      await wallet.refresh();
      await load(wallet.publicKey?.toBase58());
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setTrading(false);
    }
  }

  if (!market) {
    return <p className="note">{error || "opening the market…"}</p>;
  }

  const stamp = market.winningSide === "yes" ? "HELD" : market.winningSide === "no" ? "REFUTED" : null;
  const decayNow = market.decay.findIndex((point) => point.t >= now / 1000);

  return (
    <div>
        <p className="note">
        <Link href="/markets">markets</Link> / <Link href={`/callers/${market.handle}`}>@{market.handle}</Link>
      </p>
      <div className="market-page">
        <section className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <p className="kicker">@{market.handle}{market.verified ? " · from the tweet" : market.seed ? " · seeded example" : ""}</p>
            {stamp ? <Stamp kind={stamp} inline /> : null}
          </div>
          <h1>{market.question}</h1>
          <p className="note">{market.tweetText}</p>
          <p className="note">
            {market.status === "open" ? `${countdown(market.endTs, now)} left` : market.status === "pending" ? "deadline passed, waiting on the keeper" : "settled"}
            {spot ? ` · ${market.asset} spot ${formatUsd(spot)}` : ""}
            {" · "}
            <a href={explorerAccount(market.marketPda)}>explorer</a>
          </p>
          <div style={{ marginTop: 16 }}><PriceBars yes={market.yesPrice} no={market.noPrice} /></div>
          <div className="charts">
            <div className="chart panel">
              <p>liquidity left · L = L0 × √(time left)</p>
              <svg viewBox="0 0 240 120" role="img" aria-label="Liquidity decay">
                <path d={linePath(market.decay.map((point) => point.ratio), 240, 120)} fill="none" stroke="#C4622D" strokeWidth="2" />
                {decayNow > 0 ? (
                  <circle
                    cx={(Math.min(decayNow, market.decay.length - 1) / (market.decay.length - 1)) * 240}
                    cy={120 - market.decay[Math.min(decayNow, market.decay.length - 1)].ratio * 112 - 4}
                    r="3.5"
                    fill="#CEA958"
                  />
                ) : null}
              </svg>
            </div>
            <div className="chart panel">
              <p>price if you buy this much</p>
              <svg viewBox="0 0 240 120" role="img" aria-label="Price curve">
                <path d={linePath(market.curve.map((point) => point.yesPrice), 240, 120)} fill="none" stroke="#7d9a52" strokeWidth="2" />
                <path d={linePath(market.curve.map((point) => point.noPrice), 240, 120)} fill="none" stroke="#9a4036" strokeWidth="2" />
              </svg>
            </div>
            <div className="chart panel" style={{ gridColumn: "1 / -1" }}>
              <p>{market.asset} since the market opened, target {formatUsd(market.target)}</p>
              <svg viewBox="0 0 480 120" role="img" aria-label="Price history">
                {candles.length > 1 ? (
                  <>
                    <path d={linePath(candles.map((candle) => candle.close), 480, 120)} fill="none" stroke="#CEA958" strokeWidth="2" />
                    {(() => {
                      const values = candles.map((candle) => candle.close).concat(market.target);
                      const min = Math.min(...values);
                      const max = Math.max(...values);
                      const span = max - min || 1;
                      const y = 120 - ((market.target - min) / span) * 112 - 4;
                      return <line x1="0" x2="480" y1={y} y2={y} stroke="#C4622D" strokeDasharray="4 4" />;
                    })()}
                  </>
                ) : (
                  <text x="8" y="24" fill="#cbbfa6" fontSize="12">waiting on the first candles</text>
                )}
              </svg>
            </div>
          </div>
          {market.resolution ? (
            <p className="note" style={{ marginTop: 10 }}>
              Coinbase high {formatUsd(market.resolution.high)}, low {formatUsd(market.resolution.low)}.
              {market.resolution.touched ? " The line was touched." : " The line was not touched."}
              {" "}Candle size {market.resolution.granularity}s.
            </p>
          ) : (
            <p className="note" style={{ marginTop: 10 }}>
              YES if any candle high (for an above call) or low (for a below call) reaches the target between open and the deadline.
            </p>
          )}
        </section>

        <aside className="panel">
          <h2>{side === "yes" ? "Back the call" : "Fade the call"}</h2>
          <BurnerSetup status={wallet.status} error={wallet.error} balances={wallet.balances} pubkey={wallet.publicKey ? shortKey(wallet.publicKey.toBase58()) : ""} />
          {position ? (
            <p className="note">you hold {position.yes.toFixed(2)} YES and {position.no.toFixed(2)} NO</p>
          ) : null}
          <div className="dir-toggle amounts">
            <button type="button" data-on={side === "yes"} onClick={() => setSide("yes")}>YES</button>
            <button type="button" data-on={side === "no"} onClick={() => setSide("no")}>NO</button>
          </div>
          <div className="amounts">
            {AMOUNTS.map((preset) => (
              <button key={preset} type="button" data-on={amount === preset} onClick={() => setAmount(preset)}>
                {preset}
              </button>
            ))}
          </div>
          <label className="field">
            mUSDC
            <input
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(Number(event.target.value))}
            />
          </label>
          {quote ? (
            <p className="note" style={{ marginTop: 8 }}>
              about {quote.outputTokens.toFixed(2)} {side.toUpperCase()} after a {quote.feeUsdc.toFixed(2)} mUSDC fee (2%).
              price after {percent(side === "yes" ? quote.priceAfter : 1 - quote.priceAfter)}.
            </p>
          ) : null}
          {error ? <p className="warn">{error}</p> : null}
          {market.status === "open" ? (
            <button className="solid-button" type="button" disabled={trading || wallet.status !== "ready" || !quote} onClick={trade}>
              {trading ? "Sending…" : side === "yes" ? "Back it" : "Fade it"}
            </button>
          ) : null}
          {market.status === "pending" ? (
            <button className="solid-button" type="button" disabled={trading} onClick={resolveNow}>
              {trading ? "Checking price…" : "Resolve now"}
            </button>
          ) : null}
          {market.resolved && position && ((market.winningSide === "yes" && position.yes > 0) || (market.winningSide === "no" && position.no > 0)) ? (
            <button className="solid-button" type="button" disabled={trading || wallet.status !== "ready"} onClick={claim}>
              {trading ? "Claiming…" : "Claim"}
            </button>
          ) : null}
          {tx ? (
            <p className="tx note">
              <a href={explorerTx(tx)}>transaction</a>
            </p>
          ) : null}
          <p className="note" style={{ marginTop: 12 }}>
            Play money on devnet. The burner key stays in this browser. The 2% fee splits between the protocol and the keeper.
          </p>
        </aside>
      </div>
    </div>
  );
}
