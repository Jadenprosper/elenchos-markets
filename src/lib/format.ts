import type { Direction } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatUsd(n: number): string {
  if (!Number.isFinite(n)) return "$0";
  if (n >= 1000) {
    return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  }
  if (n >= 1) {
    return `$${n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 0 : 2 })}`;
  }
  return `$${Number(n.toPrecision(3))}`;
}

export function formatUsdCompact(n: number): string {
  if (n >= 1000 && Math.round(n) % 1000 === 0) {
    const k = Math.round(n) / 1000;
    if (k >= 1000 && k % 1000 === 0) return `$${k / 1000}m`;
    return `$${k}k`;
  }
  return formatUsd(n);
}

export function compactTarget(n: number): string {
  if (n >= 1000 && Math.abs(n - Math.round(n)) < 1e-6 && Math.round(n) % 1000 === 0) {
    const k = Math.round(n) / 1000;
    if (k >= 1000 && k % 1000 === 0) return `${k / 1000}m`;
    return `${k}k`;
  }
  if (n >= 100) return String(Math.round(n));
  if (n >= 1) return String(Math.round(n * 100) / 100);
  return String(Number(n.toPrecision(3)));
}

export function parseTargetToken(token: string): number | null {
  const match = token.match(/^([0-9]+(?:\.[0-9]+)?)([kKmM])?$/);
  if (!match) return null;
  let value = Number(match[1]);
  const suffix = (match[2] || "").toLowerCase();
  if (suffix === "k") value *= 1000;
  if (suffix === "m") value *= 1_000_000;
  return value > 0 ? value : null;
}

export function formatUtc(ts: number): string {
  const date = new Date(ts * 1000);
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  return `${DAYS[date.getUTCDay()]} ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${hh}:${mm} UTC`;
}

export function formatShortDate(ts: number): string {
  const date = new Date(ts * 1000);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

export function countdown(endTs: number, nowMs = Date.now()): string {
  const seconds = Math.floor(endTs - nowMs / 1000);
  if (seconds <= 0) return "closed";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m ${seconds % 60}s`;
}

export function percent(price: number): string {
  if (!Number.isFinite(price)) return "0%";
  const pct = price * 100;
  if (pct >= 10) return `${pct.toFixed(0)}%`;
  if (pct >= 1) return `${pct.toFixed(1)}%`;
  return `${pct.toFixed(1)}%`;
}

export function marketName(handle: string, asset: string, direction: Direction, target: number, deadline: Date): string {
  let h = handle.replace(/^@/, "").replace(/[^A-Za-z0-9_]/g, "").slice(0, 16);
  if (h.length < 2) h = "anon";
  const cmp = direction === "up" ? ">" : "<";
  const mon = MONTHS[deadline.getUTCMonth()];
  const day = String(deadline.getUTCDate()).padStart(2, "0");
  const bytes = (value: string) => new TextEncoder().encode(value).length;
  let name = `@${h} ${asset}${cmp}${compactTarget(target)} ${mon}${day}`;
  while (bytes(name) > 64 && h.length > 2) {
    h = h.slice(0, -1);
    name = `@${h} ${asset}${cmp}${compactTarget(target)} ${mon}${day}`;
  }
  if (bytes(name) > 64 || bytes(name) < 1) {
    throw new Error("that name does not fit in 64 bytes. shorten the handle.");
  }
  return name;
}

const NAME_RE = /^@([A-Za-z0-9_]{1,20})\s+([A-Z]{2,6})([<>])([0-9]+(?:\.[0-9]+)?[kKmM]?)\s+([A-Z][a-z]{2})(\d{2})$/;

export function parseMarketName(name: string): {
  handle: string;
  asset: string;
  direction: Direction;
  target: number;
} | null {
  const match = name.trim().match(NAME_RE);
  if (!match) return null;
  const target = parseTargetToken(match[4]);
  if (target == null) return null;
  return {
    handle: match[1],
    asset: match[2],
    direction: match[3] === "<" ? "down" : "up",
    target,
  };
}

export function questionFor(asset: string, direction: Direction, target: number, endTs: number): string {
  const verb = direction === "up" ? "touch or go past" : "touch or fall under";
  return `Will ${asset} ${verb} ${formatUsd(target)} by ${formatUtc(endTs)}?`;
}

export function decodeName(name: number[] | Uint8Array | Buffer): string {
  const bytes = Uint8Array.from(name as ArrayLike<number>);
  const zero = bytes.indexOf(0);
  const slice = zero === -1 ? bytes : bytes.slice(0, zero);
  return new TextDecoder().decode(slice).trim();
}

export function bnToString(value: { toString(): string } | number | string): string {
  return String(value);
}

export function explorerAccount(address: string): string {
  return `https://solscan.io/account/${address}?cluster=devnet`;
}

export function explorerTx(signature: string): string {
  return `https://solscan.io/tx/${signature}?cluster=devnet`;
}

export function referenceMarket(marketId: string): string {
  return `https://pm-amm-devnet.vercel.app/market/${marketId}`;
}

export function shortKey(value: string): string {
  if (value.length < 10) return value;
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}
