import { connection } from "next/server";
import { quoteMarket } from "@/lib/markets";
import type { Side } from "@/lib/types";

export async function POST(request: Request, ctx: RouteContext<"/api/markets/[id]/quote">) {
  await connection();
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { side?: Side; amount?: number } | null;
  const side = body?.side === "no" ? "no" : "yes";
  try {
    const quote = await quoteMarket(id, side, Number(body?.amount));
    return Response.json({ quote });
  } catch (error) {
    const message = error instanceof Error ? error.message : "quote failed";
    return Response.json({ error: message }, { status: 400 });
  }
}
