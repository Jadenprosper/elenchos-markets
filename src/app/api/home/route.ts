import { connection } from "next/server";
import { leaderboard, listMarkets } from "@/lib/markets";
import { keeperPubkey } from "@/lib/chain";

export async function GET() {
  await connection();
  try {
    const markets = await listMarkets();
    return Response.json({
      markets,
      leaderboard: leaderboard(markets).slice(0, 8),
      keeper: keeperPubkey().toBase58(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "could not read markets";
    return Response.json({ error: message }, { status: 500 });
  }
}
