import { connection } from "next/server";
import { balances, getMarket } from "@/lib/markets";

export async function GET(request: Request, ctx: RouteContext<"/api/markets/[id]">) {
  await connection();
  const { id } = await ctx.params;
  try {
    const market = await getMarket(id);
    if (!market) return Response.json({ error: "no market with that id" }, { status: 404 });
    const owner = new URL(request.url).searchParams.get("owner");
    const position = owner ? await balances(id, owner).catch(() => null) : null;
    return Response.json({ market, position });
  } catch (error) {
    const message = error instanceof Error ? error.message : "read failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
