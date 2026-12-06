import { connection } from "next/server";
import { getMarket } from "@/lib/markets";
import { getCandles, getSpot } from "@/lib/prices";

export async function GET(_request: Request, ctx: RouteContext<"/api/markets/[id]/candles">) {
  await connection();
  const { id } = await ctx.params;
  try {
    const market = await getMarket(id);
    if (!market) return Response.json({ error: "no market with that id" }, { status: 404 });
    const end = Math.min(market.endTs, Math.floor(Date.now() / 1000));
    const [{ candles, granularity }, spot] = await Promise.all([
      getCandles(market.asset, market.startTs, Math.max(market.startTs + 60, end)),
      getSpot(market.asset).catch(() => null),
    ]);
    return Response.json({
      candles: candles.slice(-180),
      granularity,
      spot,
      target: market.target,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "candles failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
