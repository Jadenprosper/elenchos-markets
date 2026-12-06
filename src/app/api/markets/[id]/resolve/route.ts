import { connection } from "next/server";
import { resolveMarket } from "@/lib/markets";

export async function POST(_request: Request, ctx: RouteContext<"/api/markets/[id]/resolve">) {
  await connection();
  const { id } = await ctx.params;
  try {
    const result = await resolveMarket(id);
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "resolve failed";
    return Response.json({ error: message }, { status: 400 });
  }
}
