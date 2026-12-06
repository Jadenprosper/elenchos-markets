import { PublicKey } from "@solana/web3.js";
import { mapAnchorError } from "@pm-amm/sdk";
import {
  DEPOSIT_USDC,
  fetchKeeperMarkets,
  fetchMarketAccount,
  getKeeperClient,
  keeperPubkey,
  outcomeBalances,
  quoteSwap,
  readMarketState,
  tradesForMarkets,
  type OnchainMarket,
  type TradeStat,
} from "./chain";
import { decodeName, marketName, parseMarketName, questionFor } from "./format";
import { openingProbability, toBps } from "./probability";
import { getCandles, getSpot, isAsset } from "./prices";
import { getCall, listCalls, upsertCall } from "./storage";
import type { CallRecord, CallerRow, CurvePoint, DecayPoint, Direction, MarketView, Side } from "./types";

let listCache: { at: number; markets: MarketView[] } | null = null;
let tradeCache: { at: number; stats: Map<string, TradeStat> } | null = null;

export function invalidateMarkets(): void {
  listCache = null;
  tradeCache = null;
}

function statusOf(market: { resolved: boolean; endTs: number }): MarketView["status"] {
  if (market.resolved) return "settled";
  if (market.endTs <= Math.floor(Date.now() / 1000)) return "pending";
  return "open";
}

function curveFor(reserveYes: number, reserveNo: number, lEff: number): CurvePoint[] {
  return [1, 2, 5, 10, 20, 40].map((usdc) => {
    const yes = quoteSwap(reserveYes, reserveNo, lEff, usdc, "yes");
    const no = quoteSwap(reserveYes, reserveNo, lEff, usdc, "no");
    return {
      usdc,
      yesPrice: Number.isFinite(yes.priceAfter) ? yes.priceAfter : 0,
      noPrice: Number.isFinite(no.priceAfter) ? 1 - no.priceAfter : 0,
    };
  });
}

function decayFor(startTs: number, endTs: number, lZero: number): DecayPoint[] {
  const span = Math.max(endTs - startTs, 1);
  const opening = lZero * Math.sqrt(span);
  const points: DecayPoint[] = [];
  for (let i = 0; i <= 24; i += 1) {
    const t = Math.round(startTs + (span * i) / 24);
    const remaining = Math.max(endTs - t, 0);
    const lEff = lZero * Math.sqrt(remaining);
    points.push({ t, remaining, ratio: opening > 0 ? lEff / opening : 0 });
  }
  return points;
}

async function viewFromChain(chain: OnchainMarket): Promise<MarketView> {
  const stored = await getCall(chain.marketPda);
  const parsed = parseMarketName(chain.name);
  const asset = stored?.asset || parsed?.asset || "SOL";
  const direction: Direction = stored?.direction || parsed?.direction || "up";
  const target = stored?.target || parsed?.target || 0;
  const handle = (stored?.handle || parsed?.handle || "anon").replace(/^@/, "");
  const winningSide: Side | null = !chain.resolved ? null : chain.winningSide === 1 ? "yes" : chain.winningSide === 2 ? "no" : null;
  const resolution = stored?.resolution ?? null;
  return {
    marketId: chain.marketId,
    marketPda: chain.marketPda,
    name: chain.name,
    handle,
    asset,
    target,
    direction,
    deadline: new Date(chain.endTs * 1000).toISOString(),
    endTs: chain.endTs,
    startTs: chain.startTs,
    resolved: chain.resolved,
    winningSide,
    yesPrice: chain.yesPrice,
    noPrice: 1 - chain.yesPrice,
    lZero: chain.lZero,
    lEff: chain.lEff,
    reserveYes: chain.reserveYes,
    reserveNo: chain.reserveNo,
    initialPriceBps: chain.initialPriceBps,
    tweetText: stored?.tweetText || chain.name,
    sourceUrl: stored?.sourceUrl ?? null,
    verified: Boolean(stored?.verified),
    seed: Boolean(stored?.seed),
    spotAtCreate: stored?.spotAtCreate ?? null,
    signature: stored?.signature ?? null,
    resolution: chain.resolved ? resolution : resolution,
    question: questionFor(asset, direction, target, chain.endTs),
    curve: curveFor(chain.reserveYes, chain.reserveNo, chain.lEff),
    decay: decayFor(chain.startTs, chain.endTs, chain.lZero),
    status: statusOf(chain),
  };
}

export async function listMarkets(force = false): Promise<MarketView[]> {
  if (!force && listCache && Date.now() - listCache.at < 12_000) return listCache.markets;
  const rows = await fetchKeeperMarkets();
  const markets = (await Promise.all(rows.map(viewFromChain))).sort((a, b) => {
      const rank = { open: 0, pending: 1, settled: 2 };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return a.endTs - b.endTs;
    });
  listCache = { at: Date.now(), markets };
  return markets;
}

export async function getMarket(id: string): Promise<MarketView | null> {
  const cached = listCache?.markets.find((market) => market.marketId === id || market.marketPda === id);
  if (cached && Date.now() - (listCache?.at ?? 0) < 8_000) return cached;
  const found = await fetchMarketAccount(id);
  if (!found) return null;
  if (found.account.authority.toBase58() !== keeperPubkey().toBase58()) return null;
  const state = readMarketState(found.account);
  const chain: OnchainMarket = {
    marketPda: found.pda.toBase58(),
    marketId: found.account.marketId.toString(),
    name: decodeName(found.account.name),
    authority: found.account.authority.toBase58(),
    startTs: found.account.startTs.toNumber(),
    endTs: found.account.endTs.toNumber(),
    resolved: Boolean(found.account.resolved),
    winningSide: Number(found.account.winningSide),
    initialPriceBps: Number(found.account.initialPriceBps),
    ...state,
  };
  return await viewFromChain(chain);
}

export function leaderboard(markets: MarketView[], volumes?: Map<string, TradeStat>): CallerRow[] {
  const byHandle = new Map<string, CallerRow>();
  for (const market of markets) {
    const row = byHandle.get(market.handle) ?? {
      handle: market.handle,
      calls: 0,
      resolved: 0,
      hits: 0,
      hitRate: null,
      volume: 0,
      verified: false,
    };
    row.calls += 1;
    if (market.verified) row.verified = true;
    if (market.resolved) {
      row.resolved += 1;
      if (market.winningSide === "yes") row.hits += 1;
    }
    row.volume += volumes?.get(market.marketPda)?.volume ?? 0;
    byHandle.set(market.handle, row);
  }
  const rows = [...byHandle.values()];
  for (const row of rows) {
    row.hitRate = row.resolved > 0 ? row.hits / row.resolved : null;
  }
  rows.sort((a, b) => {
    const ar = a.hitRate ?? -1;
    const br = b.hitRate ?? -1;
    if (br !== ar) return br - ar;
    if (b.resolved !== a.resolved) return b.resolved - a.resolved;
    return b.calls - a.calls;
  });
  return rows;
}

export async function tradeStats(markets: MarketView[]): Promise<Map<string, TradeStat>> {
  if (tradeCache && Date.now() - tradeCache.at < 45_000) return tradeCache.stats;
  const stats = await tradesForMarkets(markets.map((market) => market.marketPda));
  const trades = [...stats.values()].reduce((sum, stat) => sum + stat.trades, 0);
  const cachedTrades = tradeCache ? [...tradeCache.stats.values()].reduce((sum, stat) => sum + stat.trades, 0) : 0;
  // A rate-limited read comes back as zeros. Keep the last good count.
  if (trades === 0 && cachedTrades > 0) return tradeCache!.stats;
  tradeCache = { at: Date.now(), stats };
  return stats;
}

export interface CreateInput {
  handle: string;
  asset: string;
  direction: Direction;
  target: number;
  deadline: string;
  tweetText: string;
  sourceUrl?: string | null;
}

export async function createCallMarket(input: CreateInput): Promise<MarketView> {
  const handle = input.handle.replace(/^@/, "").trim();
  if (!/^[A-Za-z0-9_]{2,16}$/.test(handle)) {
    throw new Error("handle should be 2 to 16 letters, numbers, or underscores");
  }
  if (!isAsset(input.asset)) throw new Error("that coin is not on the list");
  if (input.direction !== "up" && input.direction !== "down") throw new Error("pick above or below");
  if (!(input.target > 0)) throw new Error("target has to be a price");
  const deadline = new Date(input.deadline);
  if (Number.isNaN(deadline.getTime())) throw new Error("that deadline does not parse");
  const seconds = Math.floor((deadline.getTime() - Date.now()) / 1000);
  if (seconds < 300) throw new Error("deadline has to be at least 5 minutes out");
  if (seconds > 30 * 24 * 3600) throw new Error("deadline has to be inside 30 days");
  // The program wants end time strictly more than 5 minutes ahead. A little padding
  // covers clock skew so a "5 minutes" click still lands.
  const durationSecs = Math.max(seconds, 360);
  const spot = await getSpot(input.asset);
  const ratio = input.target / spot;
  if (ratio < 0.3 || ratio > 3) {
    throw new Error(`target should sit between 0.3x and 3x of spot. ${input.asset} is about ${spot} right now.`);
  }
  const name = marketName(handle, input.asset, input.direction, input.target, deadline);
  const bps = toBps(
    openingProbability({
      spot,
      target: input.target,
      direction: input.direction,
      secondsLeft: seconds,
      asset: input.asset,
    }),
  );
  const client = getKeeperClient();
  let created: { marketId: number; marketPda: string; signature: string };
  try {
    created = await client.send.createMarket({
      name,
      durationSecs,
      initialPriceBps: bps,
      depositUsdc: DEPOSIT_USDC,
    });
  } catch (error) {
    const mapped = mapAnchorError(error);
    throw new Error(mapped?.msg || mapped?.name || (error instanceof Error ? error.message : "create failed"));
  }
  const fetched = await fetchMarketAccount(created.marketPda);
  const endTs = fetched ? fetched.account.endTs.toNumber() : Math.floor(deadline.getTime() / 1000);
  const startTs = fetched ? fetched.account.startTs.toNumber() : Math.floor(Date.now() / 1000);
  let verified = false;
  if (input.sourceUrl) {
    const tweet = await fetchTweet(input.sourceUrl).catch(() => null);
    if (tweet && tweet.handle.toLowerCase() === handle.toLowerCase()) verified = true;
  }
  const record: CallRecord = {
    marketPda: created.marketPda,
    marketId: String(created.marketId),
    name,
    handle,
    asset: input.asset,
    target: input.target,
    direction: input.direction,
    deadline: new Date(endTs * 1000).toISOString(),
    endTs,
    startTs,
    tweetText: input.tweetText.trim().slice(0, 500) || name,
    sourceUrl: input.sourceUrl || null,
    verified,
    seed: false,
    spotAtCreate: spot,
    initialPriceBps: bps,
    signature: created.signature,
    resolution: null,
  };
  await upsertCall(record);
  invalidateMarkets();
  const view = await getMarket(created.marketPda);
  if (!view) throw new Error("market landed, but the read came back empty");
  return view;
}

export async function quoteMarket(id: string, side: Side, amountUsdc: number) {
  if (!(amountUsdc > 0) || amountUsdc > 500) throw new Error("try an amount between 0 and 500 mUSDC");
  const market = await getMarket(id);
  if (!market) throw new Error("no market with that id");
  if (market.resolved || market.status !== "open") throw new Error("this market is not trading");
  const quote = quoteSwap(market.reserveYes, market.reserveNo, market.lEff, amountUsdc, side);
  return { marketId: market.marketId, marketPda: market.marketPda, side, ...quote, yesPrice: market.yesPrice };
}

export async function resolveMarket(id: string): Promise<{ market: MarketView; signature: string; already: boolean }> {
  const market = await getMarket(id);
  if (!market) throw new Error("no market with that id");
  if (market.resolved && market.winningSide) {
    return { market, signature: market.resolution?.signature || "", already: true };
  }
  const now = Math.floor(Date.now() / 1000);
  if (now < market.endTs) throw new Error("still open. resolution waits until the deadline.");
  const { candles, granularity } = await getCandles(market.asset, market.startTs, market.endTs);
  if (!candles.length) throw new Error("coinbase had no candles for that window, so nothing was resolved");
  let high = Number.NEGATIVE_INFINITY;
  let low = Number.POSITIVE_INFINITY;
  for (const candle of candles) {
    high = Math.max(high, candle.high);
    low = Math.min(low, candle.low);
  }
  const touched = market.direction === "up" ? high >= market.target : low <= market.target;
  const side: Side = touched ? "yes" : "no";
  const client = getKeeperClient();
  let signature = "";
  try {
    signature = await client.send.resolveMarket(new PublicKey(market.marketPda), side);
  } catch (error) {
    const mapped = mapAnchorError(error);
    throw new Error(mapped?.msg || mapped?.name || (error instanceof Error ? error.message : "resolve failed"));
  }
  const existing = await getCall(market.marketPda);
  const record: CallRecord = existing ?? {
    marketPda: market.marketPda,
    marketId: market.marketId,
    name: market.name,
    handle: market.handle,
    asset: market.asset,
    target: market.target,
    direction: market.direction,
    deadline: market.deadline,
    endTs: market.endTs,
    startTs: market.startTs,
    tweetText: market.tweetText,
    sourceUrl: market.sourceUrl,
    verified: market.verified,
    seed: market.seed,
    spotAtCreate: market.spotAtCreate,
    initialPriceBps: market.initialPriceBps,
    signature: market.signature,
    resolution: null,
  };
  record.resolution = {
    side,
    signature,
    resolvedAt: new Date().toISOString(),
    high,
    low,
    touched,
    granularity,
    source: "coinbase",
  };
  await upsertCall(record);
  invalidateMarkets();
  const fresh = await getMarket(market.marketPda);
  return { market: fresh ?? { ...market, resolved: true, winningSide: side, status: "settled", resolution: record.resolution }, signature, already: false };
}

export async function resolveDue(): Promise<{ id: string; side?: Side; signature?: string; error?: string; already?: boolean }[]> {
  const markets = await listMarkets(true);
  const now = Math.floor(Date.now() / 1000);
  const due = markets.filter((market) => !market.resolved && market.endTs <= now);
  const results = [];
  for (const market of due) {
    try {
      const resolved = await resolveMarket(market.marketId);
      results.push({
        id: market.marketId,
        side: resolved.market.winningSide ?? undefined,
        signature: resolved.signature,
        already: resolved.already,
      });
    } catch (error) {
      results.push({ id: market.marketId, error: error instanceof Error ? error.message : "resolve failed" });
    }
  }
  return results;
}

export async function balances(id: string, owner: string) {
  const market = await getMarket(id);
  if (!market) throw new Error("no market with that id");
  return outcomeBalances(owner, market.marketPda);
}

export async function fetchTweet(url: string): Promise<{ text: string; handle: string } | null> {
  const match = url.match(/https?:\/\/(?:www\.)?(?:x|twitter|fxtwitter|vxtwitter)\.com\/([A-Za-z0-9_]+)\/status\/(\d+)/i);
  if (!match) return null;
  const response = await fetch(`https://api.fxtwitter.com/${match[1]}/status/${match[2]}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { tweet?: { text?: string; author?: { screen_name?: string } } };
  const text = body.tweet?.text;
  if (!text) return null;
  return { text, handle: body.tweet?.author?.screen_name || match[1] };
}

export async function storedCount(): Promise<number> {
  return (await listCalls()).length;
}
