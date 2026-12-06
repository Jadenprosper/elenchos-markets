export const ASSETS = ["SOL", "BTC", "ETH", "BONK", "WIF", "HYPE"] as const;
export type AssetSymbol = (typeof ASSETS)[number];
export type Direction = "up" | "down";
export type Side = "yes" | "no";

export interface ResolutionRecord {
  side: Side;
  signature: string;
  resolvedAt: string;
  high: number;
  low: number;
  touched: boolean;
  granularity: number;
  source: "coinbase";
}

export interface CallRecord {
  marketPda: string;
  marketId: string;
  name: string;
  handle: string;
  asset: string;
  target: number;
  direction: Direction;
  deadline: string;
  endTs: number;
  startTs: number;
  tweetText: string;
  sourceUrl: string | null;
  verified: boolean;
  seed?: boolean;
  spotAtCreate: number | null;
  initialPriceBps: number;
  signature: string | null;
  resolution: ResolutionRecord | null;
}

export interface CurvePoint {
  usdc: number;
  yesPrice: number;
  noPrice: number;
}

export interface DecayPoint {
  t: number;
  remaining: number;
  ratio: number;
}

export interface MarketView {
  marketId: string;
  marketPda: string;
  name: string;
  handle: string;
  asset: string;
  target: number;
  direction: Direction;
  deadline: string;
  endTs: number;
  startTs: number;
  resolved: boolean;
  winningSide: Side | null;
  yesPrice: number;
  noPrice: number;
  lZero: number;
  lEff: number;
  reserveYes: number;
  reserveNo: number;
  initialPriceBps: number;
  tweetText: string;
  sourceUrl: string | null;
  verified: boolean;
  seed: boolean;
  spotAtCreate: number | null;
  signature: string | null;
  resolution: ResolutionRecord | null;
  question: string;
  curve: CurvePoint[];
  decay: DecayPoint[];
  status: "open" | "pending" | "settled";
}

export interface CallerRow {
  handle: string;
  calls: number;
  resolved: number;
  hits: number;
  hitRate: number | null;
  volume: number;
  verified: boolean;
}

export interface ParseBody {
  handle: string;
  asset: string | null;
  target: number | null;
  direction: Direction | null;
  deadline: string | null;
  tweetText: string;
  sourceUrl: string | null;
  verified: boolean;
  warnings: string[];
  spot: number | null;
  suggestedBps: number | null;
  error?: string;
}
