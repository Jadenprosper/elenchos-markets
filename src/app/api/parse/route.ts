import { connection } from "next/server";
import { inferDirection, parseCall } from "@/lib/parse";
import { openingProbability, toBps } from "@/lib/probability";
import { getSpot, isAsset } from "@/lib/prices";
import { fetchTweet } from "@/lib/markets";

export async function POST(request: Request) {
  await connection();
  const body = (await request.json().catch(() => null)) as { text?: string } | null;
  const raw = String(body?.text || "").trim();
  if (!raw) return Response.json({ error: "paste a call first" }, { status: 400 });
  if (raw.length > 2000) return Response.json({ error: "that is too long to be a call" }, { status: 400 });

  let text = raw;
  let sourceUrl: string | null = null;
  let verified = false;
  let fetchedHandle: string | null = null;
  if (/^https?:\/\//i.test(raw)) {
    sourceUrl = raw;
    const tweet = await fetchTweet(raw);
    if (!tweet) {
      return Response.json(
        { error: "could not read that tweet. paste the text instead." },
        { status: 422 },
      );
    }
    text = tweet.text;
    fetchedHandle = tweet.handle;
    verified = true;
  }

  const parsed = parseCall(text);
  if (fetchedHandle && !parsed.handle) parsed.handle = fetchedHandle;
  let spot: number | null = null;
  if (parsed.asset && isAsset(parsed.asset)) {
    try {
      spot = await getSpot(parsed.asset);
    } catch {
      spot = null;
    }
  }
  const direction = inferDirection(parsed.direction, parsed.directionWeak, spot, parsed.target);
  let suggestedBps: number | null = null;
  if (spot && parsed.target && direction && parsed.deadline) {
    const seconds = Math.floor((new Date(parsed.deadline).getTime() - Date.now()) / 1000);
    if (seconds > 0) {
      suggestedBps = toBps(
        openingProbability({
          spot,
          target: parsed.target,
          direction,
          secondsLeft: seconds,
          asset: parsed.asset || "SOL",
        }),
      );
    }
  }

  return Response.json({
    handle: parsed.handle,
    asset: parsed.asset,
    target: parsed.target,
    direction,
    deadline: parsed.deadline,
    tweetText: text,
    sourceUrl,
    verified,
    warnings: parsed.warnings,
    spot,
    suggestedBps,
  });
}
