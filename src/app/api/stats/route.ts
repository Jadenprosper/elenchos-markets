import { connection } from "next/server";
import { keeperPubkey } from "@/lib/chain";
import { listMarkets, tradeStats } from "@/lib/markets";

export async function GET() {
  await connection();
  try {
    const markets = await listMarkets();
    const stats = await tradeStats(markets);
    const traders = new Set<string>();
    let volume = 0;
    let fees = 0;
    let trades = 0;
    for (const stat of stats.values()) {
      volume += stat.volume;
      fees += stat.fees;
      trades += stat.trades;
      for (const trader of stat.traders) traders.add(trader);
    }
    const resolved = markets.filter((market) => market.resolved).length;
    return Response.json({
      keeper: keeperPubkey().toBase58(),
      programId: "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y",
      cluster: "devnet",
      markets: markets.length,
      resolved,
      open: markets.filter((market) => market.status === "open").length,
      traders: traders.size,
      trades,
      volume,
      fees,
      creatorFees: fees / 2,
      protocolFees: fees / 2,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "stats failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
