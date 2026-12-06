import type { Direction } from "./types";

const ASSET_RE = /\$?\b(SOL|BTC|ETH|BONK|WIF|HYPE)\b/i;

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

export interface RawParse {
  handle: string;
  asset: string | null;
  target: number | null;
  direction: Direction | null;
  /** True when the only direction word was a weak "to". Spot can override it. */
  directionWeak: boolean;
  deadline: string | null;
  warnings: string[];
}

function endOfUtcDay(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day, 23, 59, 59));
}

function monthIndex(name: string): number | null {
  const n = name.toLowerCase();
  if (n.startsWith("jan")) return 0;
  if (n.startsWith("feb")) return 1;
  if (n.startsWith("mar")) return 2;
  if (n.startsWith("apr")) return 3;
  if (n.startsWith("may")) return 4;
  if (n.startsWith("jun")) return 5;
  if (n.startsWith("jul")) return 6;
  if (n.startsWith("aug")) return 7;
  if (n.startsWith("sep")) return 8;
  if (n.startsWith("oct")) return 9;
  if (n.startsWith("nov")) return 10;
  if (n.startsWith("dec")) return 11;
  return null;
}

function dateWithMonth(month: number, day: number, year: number | null, now: Date): Date | null {
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  const y = year ?? now.getUTCFullYear();
  const date = endOfUtcDay(y, month, day);
  if (date.getUTCMonth() !== month) return null;
  if (year == null && date.getTime() < now.getTime() - 60_000) {
    return endOfUtcDay(y + 1, month, day);
  }
  return date;
}

function nextWeekday(target: number, now: Date): Date {
  const todayEnd = endOfUtcDay(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let add = (target - now.getUTCDay() + 7) % 7;
  if (add === 0 && now.getTime() > todayEnd.getTime()) add = 7;
  const next = new Date(todayEnd.getTime());
  next.setUTCDate(next.getUTCDate() + add);
  return endOfUtcDay(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate());
}

function blank(source: string, match: RegExpMatchArray): string {
  if (match.index === undefined) return source;
  return source.slice(0, match.index) + " ".repeat(match[0].length) + source.slice(match.index + match[0].length);
}

function findTarget(text: string, assetIndex: number): number | null {
  const re = /\$?\s*(\d+(?:\.\d+)?)\s*([kKmM])?/g;
  const hits: { value: number; index: number }[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    let value = Number(match[1]);
    const suffix = (match[2] || "").toLowerCase();
    if (suffix === "k") value *= 1000;
    if (suffix === "m") value *= 1_000_000;
    if (value > 0) hits.push({ value, index: match.index });
  }
  if (!hits.length) return null;
  const after = hits.filter((hit) => hit.index >= assetIndex);
  const pool = after.length ? after : hits;
  pool.sort((a, b) => Math.abs(a.index - assetIndex) - Math.abs(b.index - assetIndex));
  return pool[0].value;
}

export function parseCall(text: string, now = new Date()): RawParse {
  const warnings: string[] = [];
  const handle = text.match(/@([A-Za-z0-9_]{2,20})/)?.[1] ?? "";
  let working = text;
  let deadline: Date | null = null;

  const eom = working.match(/\b(?:eom|end of (?:the )?month|month end)\b/i);
  const eow = working.match(/\b(?:eow|end of (?:the )?week)\b/i);
  const tonight = working.match(/\btonight\b/i);
  const tomorrow = working.match(/\btomorrow\b/i);
  const iso = working.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  const monthDay = working.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(20\d{2}))?\b/i,
  );
  const dayMonth = working.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i,
  );
  const slash = working.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\b/);
  const weekday = working.match(
    /\b(?:next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)\b/i,
  );

  if (eom) {
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    const last = new Date(Date.UTC(year, month + 1, 0));
    deadline = endOfUtcDay(year, month, last.getUTCDate());
    if (deadline.getTime() < now.getTime()) {
      const next = new Date(Date.UTC(year, month + 2, 0));
      deadline = endOfUtcDay(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate());
    }
    working = blank(working, eom);
  } else if (eow) {
    deadline = nextWeekday(0, now);
    working = blank(working, eow);
  } else if (tonight) {
    deadline = endOfUtcDay(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    if (deadline.getTime() < now.getTime() + 5 * 60 * 1000) {
      const next = new Date(now.getTime() + 24 * 3600 * 1000);
      deadline = endOfUtcDay(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate());
    }
    working = blank(working, tonight);
  } else if (tomorrow) {
    const next = new Date(now.getTime() + 24 * 3600 * 1000);
    deadline = endOfUtcDay(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate());
    working = blank(working, tomorrow);
  } else if (iso) {
    deadline = dateWithMonth(Number(iso[2]) - 1, Number(iso[3]), Number(iso[1]), now);
    working = blank(working, iso);
  } else if (monthDay) {
    const month = monthIndex(monthDay[1]);
    if (month != null) deadline = dateWithMonth(month, Number(monthDay[2]), monthDay[3] ? Number(monthDay[3]) : null, now);
    working = blank(working, monthDay);
  } else if (dayMonth) {
    const month = monthIndex(dayMonth[2]);
    if (month != null) deadline = dateWithMonth(month, Number(dayMonth[1]), null, now);
    working = blank(working, dayMonth);
  } else if (slash) {
    deadline = dateWithMonth(Number(slash[1]) - 1, Number(slash[2]), slash[3] ? Number(slash[3]) : null, now);
    working = blank(working, slash);
  } else if (weekday) {
    const index = WEEKDAYS[weekday[1].toLowerCase()];
    if (index != null) deadline = nextWeekday(index, now);
    working = blank(working, weekday);
  }

  const assetMatch = working.match(ASSET_RE);
  const asset = assetMatch ? assetMatch[1].toUpperCase() : null;
  const target = findTarget(working, assetMatch?.index ?? 0);

  let direction: Direction | null = null;
  let directionWeak = false;
  if (/\b(under|below|beneath|dumps?|dumping|shorts?)\b|<|≤/i.test(text)) direction = "down";
  else if (/\b(above|over|hits?|past|breaks?|through)\b|>|≥/i.test(text)) direction = "up";
  else if (/\bto\b/i.test(text)) {
    direction = "up";
    directionWeak = true;
  }

  if (!asset) warnings.push("no coin in that text. pick one.");
  if (target == null) warnings.push("no target price in that text.");
  if (!deadline) warnings.push("no deadline in that text. set one below.");
  if (!handle) warnings.push("no @handle. add the caller.");

  return {
    handle,
    asset,
    target,
    direction,
    directionWeak,
    deadline: deadline ? deadline.toISOString() : null,
    warnings,
  };
}

export function inferDirection(
  direction: Direction | null,
  weak: boolean,
  spot: number | null,
  target: number | null,
): Direction | null {
  if (!(spot && target)) return direction;
  if (direction && !weak) return direction;
  if (target < spot * 0.98) return "down";
  if (target > spot * 1.02) return "up";
  return direction;
}
