import { connection } from "next/server";
import { resolveDue } from "@/lib/markets";

export async function GET(request: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || header !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const results = await resolveDue();
    return Response.json({ results });
  } catch (error) {
    const message = error instanceof Error ? error.message : "cron failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
