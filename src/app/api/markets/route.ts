import { connection } from "next/server";
import { createCallMarket } from "@/lib/markets";
import type { Direction } from "@/lib/types";

export async function POST(request: Request) {
  await connection();
  const body = (await request.json().catch(() => null)) as {
    handle?: string;
    asset?: string;
    direction?: Direction;
    target?: number;
    deadline?: string;
    tweetText?: string;
    sourceUrl?: string | null;
  } | null;
  if (!body) return Response.json({ error: "missing body" }, { status: 400 });
  try {
    const market = await createCallMarket({
      handle: String(body.handle || ""),
      asset: String(body.asset || ""),
      direction: body.direction === "down" ? "down" : "up",
      target: Number(body.target),
      deadline: String(body.deadline || ""),
      tweetText: String(body.tweetText || ""),
      sourceUrl: body.sourceUrl ?? null,
    });
    return Response.json({ market });
  } catch (error) {
    const message = error instanceof Error ? error.message : "create failed";
    return Response.json({ error: message }, { status: 400 });
  }
}
