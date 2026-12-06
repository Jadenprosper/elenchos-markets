import { get, put } from "@vercel/blob";
import fs from "fs";
import path from "path";
import type { CallRecord } from "./types";

const FILE = path.join(process.cwd(), "data", "calls.json");
const REDIS_KEY = "elenchos:calls";
const BLOB_PATH = "elenchos/calls.json";

let cache: { at: number; rows: CallRecord[] } | null = null;

function redisConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url, token };
}

function blobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function readSeed(): CallRecord[] {
  try {
    const raw = fs.readFileSync(FILE, "utf8");
    const parsed = JSON.parse(raw) as CallRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFile(rows: CallRecord[]): void {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(rows, null, 2));
  fs.renameSync(tmp, FILE);
}

async function redisCommand(command: string[]): Promise<unknown> {
  const cfg = redisConfig();
  if (!cfg) throw new Error("redis is not configured");
  const response = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`redis ${response.status}`);
  const body = (await response.json()) as { result?: unknown; error?: string };
  if (body.error) throw new Error(body.error);
  return body.result;
}

async function readRedis(): Promise<CallRecord[] | null> {
  const raw = await redisCommand(["GET", REDIS_KEY]);
  if (typeof raw !== "string" || !raw) return null;
  const parsed = JSON.parse(raw) as CallRecord[];
  return Array.isArray(parsed) ? parsed : null;
}

async function writeRedis(rows: CallRecord[]): Promise<void> {
  await redisCommand(["SET", REDIS_KEY, JSON.stringify(rows)]);
}

async function readBlob(): Promise<CallRecord[] | null> {
  const result = await get(BLOB_PATH, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  const text = await new Response(result.stream).text();
  if (!text) return null;
  const parsed = JSON.parse(text) as CallRecord[];
  return Array.isArray(parsed) ? parsed : null;
}

async function writeBlob(rows: CallRecord[]): Promise<void> {
  await put(BLOB_PATH, JSON.stringify(rows), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
}

export async function listCalls(): Promise<CallRecord[]> {
  if (cache && Date.now() - cache.at < 3000) return cache.rows;
  let rows: CallRecord[];
  if (redisConfig()) {
    try {
      const stored = await readRedis();
      if (stored && stored.length > 0) {
        rows = stored;
      } else {
        rows = readSeed();
        if (rows.length > 0) await writeRedis(rows).catch(() => undefined);
      }
    } catch {
      rows = readSeed();
    }
  } else if (blobEnabled()) {
    try {
      const stored = await readBlob();
      if (stored && stored.length > 0) {
        rows = stored;
      } else {
        rows = readSeed();
        if (rows.length > 0) await writeBlob(rows).catch(() => undefined);
      }
    } catch {
      rows = readSeed();
    }
  } else {
    rows = readSeed();
  }
  cache = { at: Date.now(), rows };
  return rows;
}

export async function getCall(marketPda: string): Promise<CallRecord | null> {
  const rows = await listCalls();
  return rows.find((call) => call.marketPda === marketPda) ?? null;
}

export async function upsertCall(record: CallRecord): Promise<void> {
  const next = (await listCalls()).filter((call) => call.marketPda !== record.marketPda);
  next.push(record);
  cache = { at: Date.now(), rows: next };
  if (redisConfig()) {
    await writeRedis(next);
    return;
  }
  if (blobEnabled()) {
    await writeBlob(next);
    return;
  }
  try {
    writeFile(next);
  } catch {
    // Local disk can be read-only. The in-memory copy still serves this process.
  }
}
