import { ASSETS, type AssetSymbol } from "./types";

const PRODUCTS: Record<AssetSymbol, string> = {
  SOL: "SOL-USD",
  BTC: "BTC-USD",
  ETH: "ETH-USD",
  BONK: "BONK-USD",
  WIF: "WIF-USD",
  HYPE: "HYPE-USD",
};

export interface Candle {
  time: number;
  low: number;
  high: number;
  open: number;
  close: number;
}

export function isAsset(value: string): value is AssetSymbol {
  return (ASSETS as readonly string[]).includes(value);
}

export function productFor(asset: string): string {
  if (!isAsset(asset)) throw new Error(`${asset} is not on the coinbase list`);
  return PRODUCTS[asset];
}

async function coinbase(url: string): Promise<Response> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`coinbase ${response.status}`);
  return response;
}

export async function getSpot(asset: string): Promise<number> {
  const product = productFor(asset);
  const response = await coinbase(`https://api.exchange.coinbase.com/products/${product}/ticker`);
  const body = (await response.json()) as { price?: string };
  const price = Number(body.price);
  if (!(price > 0)) throw new Error(`coinbase returned a bad ${asset} price`);
  return price;
}

function granularityFor(spanSeconds: number): number {
  const choices = [60, 300, 900, 3600, 21600];
  for (const choice of choices) {
    if (spanSeconds / choice <= 280) return choice;
  }
  return 21600;
}

export async function getCandles(
  asset: string,
  startTs: number,
  endTs: number,
): Promise<{ candles: Candle[]; granularity: number }> {
  const product = productFor(asset);
  const start = Math.floor(startTs);
  const end = Math.max(start + 60, Math.floor(endTs));
  const granularity = granularityFor(end - start);
  const candles: Candle[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor < end && guard < 12) {
    guard += 1;
    const windowEnd = Math.min(end, cursor + granularity * 290);
    const url =
      `https://api.exchange.coinbase.com/products/${product}/candles` +
      `?granularity=${granularity}` +
      `&start=${encodeURIComponent(new Date(cursor * 1000).toISOString())}` +
      `&end=${encodeURIComponent(new Date(windowEnd * 1000).toISOString())}`;
    const response = await coinbase(url);
    const rows = (await response.json()) as number[][];
    if (!Array.isArray(rows)) throw new Error("coinbase candles came back in an unexpected shape");
    for (const row of rows) {
      const [time, low, high, open, close] = row;
      if (time >= start && time <= end) candles.push({ time, low, high, open, close });
    }
    if (windowEnd <= cursor) break;
    cursor = windowEnd;
  }
  candles.sort((a, b) => a.time - b.time);
  const deduped: Candle[] = [];
  for (const candle of candles) {
    if (deduped.length && deduped[deduped.length - 1].time === candle.time) continue;
    deduped.push(candle);
  }
  return { candles: deduped, granularity };
}
