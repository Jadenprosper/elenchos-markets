import type { Direction } from "./types";

export const ANNUAL_VOL: Record<string, number> = {
  SOL: 0.85,
  BTC: 0.55,
  ETH: 0.7,
  BONK: 1.8,
  WIF: 1.5,
  HYPE: 1.1,
};

/** Abramowitz and Stegun 26.2.17. Good enough for an opening price, not a pricing library. */
export function normalCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const abs = Math.abs(x);
  const t = 1 / (1 + 0.2316419 * abs);
  const d = 0.3989422804014327 * Math.exp(-0.5 * abs * abs);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return sign === 1 ? 1 - p : p;
}

export function openingProbability(args: {
  spot: number;
  target: number;
  direction: Direction;
  secondsLeft: number;
  asset: string;
}): number {
  const { spot, target, direction, secondsLeft, asset } = args;
  if (!(spot > 0) || !(target > 0)) return 0.5;
  if (direction === "up" && spot >= target) return 0.9;
  if (direction === "down" && spot <= target) return 0.9;
  const sigma = ANNUAL_VOL[asset] ?? 0.9;
  const years = Math.max(secondsLeft, 300) / (365.25 * 24 * 3600);
  const d2 = (Math.log(spot / target) - 0.5 * sigma * sigma * years) / (sigma * Math.sqrt(years));
  const terminal = direction === "up" ? normalCdf(d2) : normalCdf(-d2);
  // A touch before the deadline is a bit more likely than finishing there.
  const touch = Math.min(0.95, Math.max(terminal, Math.min(0.95, terminal * 1.8)));
  return Math.min(0.95, Math.max(0.05, touch));
}

export function toBps(probability: number): number {
  return Math.max(100, Math.min(9900, Math.round(probability * 10000)));
}
