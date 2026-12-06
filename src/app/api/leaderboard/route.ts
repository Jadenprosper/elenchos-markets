import { connection } from "next/server";
import { leaderboard, listMarkets, tradeStats } from "@/lib/markets";

export async function GET() {
  await connection();
  try {
    const markets = await listMarkets();
    const stats = await tradeStats(markets);
    return Response.json({ leaderboard: leaderboard(markets, stats), markets });
  } catch (error) {
    const message = error instanceof Error ? error.message : "leaderboard failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
