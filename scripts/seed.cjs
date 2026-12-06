/**
 * Creates the demo markets on devnet from the keeper in .env.local.
 * Devnet only. Never point this at a mainnet key.
 *
 *   node scripts/seed.cjs
 */
const fs = require("fs");
const path = require("path");
const { Connection, Keypair, PublicKey, LAMPORTS_PER_SOL } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { PmAmmClient } = require("@pm-amm/sdk");
const { i80f48ToNumber, priceFromReserves, estimateSwapOutput } = require("@pm-amm/sdk/math");

const RPC = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "data", "calls.json");

const VOL = { SOL: 0.85, BTC: 0.55, ETH: 0.7, BONK: 1.8, WIF: 1.5, HYPE: 1.1 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function loadKeeper() {
  const raw = fs.readFileSync(path.join(ROOT, ".env.local"), "utf8");
  const line = raw.split("\n").find((l) => l.startsWith("KEEPER_SECRET_KEY="));
  if (!line) throw new Error("KEEPER_SECRET_KEY missing");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(line.slice("KEEPER_SECRET_KEY=".length))));
}

function normalCdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp(-0.5 * x * x);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - p : p;
}

function openingBps(asset, spot, target, direction, seconds) {
  if (direction === "up" && spot >= target) return 9000;
  if (direction === "down" && spot <= target) return 9000;
  const sigma = VOL[asset] || 0.9;
  const T = Math.max(seconds, 300) / (365.25 * 24 * 3600);
  const d2 = (Math.log(spot / target) - 0.5 * sigma * sigma * T) / (sigma * Math.sqrt(T));
  const terminal = direction === "up" ? normalCdf(d2) : normalCdf(-d2);
  const touch = Math.min(0.95, Math.max(terminal, Math.min(0.95, terminal * 1.8)));
  const p = Math.min(0.95, Math.max(0.05, touch));
  return Math.max(100, Math.min(9900, Math.round(p * 10000)));
}

function compactTarget(n) {
  if (n >= 1000 && Math.abs(n - Math.round(n)) < 1e-6 && Math.round(n) % 1000 === 0) {
    const k = Math.round(n) / 1000;
    if (k >= 1000 && k % 1000 === 0) return `${k / 1000}m`;
    return `${k}k`;
  }
  if (n >= 100) return String(Math.round(n));
  if (n >= 1) {
    const rounded = Math.round(n * 100) / 100;
    return String(rounded);
  }
  return String(Number(n.toPrecision(3)));
}

function marketName(handle, asset, direction, target, deadline) {
  const h = handle.replace(/[^A-Za-z0-9_]/g, "").slice(0, 16) || "anon";
  const cmp = direction === "up" ? ">" : "<";
  const mon = MONTHS[deadline.getUTCMonth()];
  const day = String(deadline.getUTCDate()).padStart(2, "0");
  const name = `@${h} ${asset}${cmp}${compactTarget(target)} ${mon}${day}`;
  if (Buffer.byteLength(name) > 64) throw new Error(`name too long: ${name}`);
  if (Buffer.byteLength(name) < 1) throw new Error("empty name");
  return name;
}

async function spot(asset) {
  const res = await fetch(`https://api.exchange.coinbase.com/products/${asset}-USD/ticker`);
  if (!res.ok) throw new Error(`ticker ${asset} ${res.status}`);
  const body = await res.json();
  const price = Number(body.price);
  if (!(price > 0)) throw new Error(`bad ${asset} price`);
  return price;
}

function roundTo(n, step) {
  return Math.round(n / step) * step;
}

async function main() {
  const kp = loadKeeper();
  const conn = new Connection(RPC, "confirmed");
  const provider = new AnchorProvider(conn, new Wallet(kp), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  console.log("keeper", kp.publicKey.toBase58());
  const sol0 = (await conn.getBalance(kp.publicKey)) / LAMPORTS_PER_SOL;
  console.log("sol", sol0);
  if (sol0 < 0.2) throw new Error("keeper needs at least 0.2 SOL to seed markets");

  const [sol, btc, eth, wif, hype] = await Promise.all([
    spot("SOL"),
    spot("BTC"),
    spot("ETH"),
    spot("WIF"),
    spot("HYPE"),
  ]);
  console.log({ sol, btc, eth, wif, hype });

  const now = new Date();
  const friday = new Date(Date.UTC(2026, 11, 11, 23, 59, 59));
  const dec18 = new Date(Date.UTC(2026, 11, 18, 23, 59, 59));
  const dec20 = new Date(Date.UTC(2026, 11, 20, 23, 59, 59));
  const dec25 = new Date(Date.UTC(2026, 11, 25, 23, 59, 59));
  const dec31 = new Date(Date.UTC(2026, 11, 31, 23, 59, 59));
  const soon = (secs) => new Date(now.getTime() + secs * 1000);

  const solUp = sol * 1.25 < 70 * 1.4 && sol * 1.25 > 70 * 0.7 ? 70 : roundTo(sol * 1.25, 1);
  const solDown = Math.max(1, roundTo(sol * 0.87, 1));
  const btcUp = roundTo(btc * 1.18, 1000);
  const ethUp = roundTo(eth * 1.15, 10);
  const hypeUp = roundTo(hype * 1.22, 1);
  const wifUp = Number((wif * 1.35).toPrecision(3));

  const plans = [
    {
      handle: "cryptokid",
      asset: "SOL",
      direction: "up",
      target: solUp,
      deadline: friday,
      deposit: 20,
      tweetText: `SOL ${compactTarget(solUp)} by Friday`,
    },
    {
      handle: "onchainoracle",
      asset: "BTC",
      direction: "up",
      target: btcUp,
      deadline: dec25,
      deposit: 20,
      tweetText: `BTC to ${compactTarget(btcUp)} by Christmas`,
    },
    {
      handle: "sophiacalls",
      asset: "ETH",
      direction: "up",
      target: ethUp,
      deadline: dec18,
      deposit: 20,
      tweetText: `ETH ${compactTarget(ethUp)} by Dec 18`,
    },
    {
      handle: "delphipredator",
      asset: "SOL",
      direction: "down",
      target: solDown,
      deadline: dec20,
      deposit: 20,
      tweetText: `SOL under ${compactTarget(solDown)} by Dec 20`,
    },
    {
      handle: "hermespeaks",
      asset: "HYPE",
      direction: "up",
      target: hypeUp,
      deadline: dec31,
      deposit: 15,
      tweetText: `HYPE ${compactTarget(hypeUp)} by month end`,
    },
    {
      handle: "mythosmaker",
      asset: "WIF",
      direction: "up",
      target: wifUp,
      deadline: dec18,
      deposit: 15,
      tweetText: `WIF ${compactTarget(wifUp)} by Dec 18`,
    },
    {
      handle: "apollosinsight",
      asset: "SOL",
      direction: "up",
      target: Math.max(1, roundTo(sol * 0.92, 1)),
      deadline: soon(420),
      durationSecs: 420,
      deposit: 15,
      tweetText: `SOL holds above ${Math.max(1, roundTo(sol * 0.92, 1))} for the next few minutes`,
    },
    {
      handle: "mythosmaker",
      asset: "SOL",
      direction: "up",
      target: roundTo(sol * 1.45, 1),
      deadline: soon(360),
      durationSecs: 360,
      deposit: 15,
      tweetText: `SOL ${roundTo(sol * 1.45, 1)} in the next few minutes`,
    },
    {
      handle: "apollosinsight",
      asset: "BTC",
      direction: "up",
      target: roundTo(btc * 1.35, 1000),
      deadline: soon(420),
      durationSecs: 420,
      deposit: 15,
      tweetText: `BTC ${compactTarget(roundTo(btc * 1.35, 1000))} before this short one closes`,
    },
    {
      handle: "sophiacalls",
      asset: "ETH",
      direction: "down",
      target: roundTo(eth * 1.08, 1),
      deadline: soon(480),
      durationSecs: 480,
      deposit: 15,
      tweetText: `ETH under ${roundTo(eth * 1.08, 1)} on this short window`,
    },
  ];

  // Keep a SOL reserve so a later sponsor drip and resolves still fit.
  const existingRows = await client.fetchAllMarkets(443);
  const ours = existingRows.filter((row) => row.account.authority.toBase58() === kp.publicKey.toBase58());
  const byName = new Map();
  for (const row of ours) {
    const bytes = Uint8Array.from(row.account.name);
    const zero = bytes.indexOf(0);
    const name = new TextDecoder().decode(zero === -1 ? bytes : bytes.slice(0, zero)).trim();
    byName.set(name, row);
  }
  console.log("already on chain", byName.size);

  const records = [];
  for (const plan of plans) {
    const solNow = (await conn.getBalance(kp.publicKey)) / LAMPORTS_PER_SOL;
    if (solNow < 0.18) {
      console.log(`stopping early, ${solNow.toFixed(3)} SOL left`);
      break;
    }
    const seconds = plan.durationSecs || Math.floor((plan.deadline.getTime() - Date.now()) / 1000);
    if (seconds < 360) {
      console.log("skip, deadline too soon", plan.handle, plan.asset, seconds);
      continue;
    }
    const ratio = plan.target / (plan.asset === "SOL" ? sol : plan.asset === "BTC" ? btc : plan.asset === "ETH" ? eth : plan.asset === "WIF" ? wif : hype);
    if (ratio < 0.3 || ratio > 3) {
      console.log("skip, target out of range", plan, ratio);
      continue;
    }
    const spotNow =
      plan.asset === "SOL" ? sol : plan.asset === "BTC" ? btc : plan.asset === "ETH" ? eth : plan.asset === "WIF" ? wif : hype;
    const name = marketName(plan.handle, plan.asset, plan.direction, plan.target, plan.deadline);
    const bps = openingBps(plan.asset, spotNow, plan.target, plan.direction, seconds);
    const already = byName.get(name);
    if (already) {
      console.log("keep", name, already.publicKey.toBase58());
      records.push({
        marketPda: already.publicKey.toBase58(),
        marketId: already.account.marketId.toString(),
        name,
        handle: plan.handle,
        asset: plan.asset,
        target: plan.target,
        direction: plan.direction,
        deadline: new Date(already.account.endTs.toNumber() * 1000).toISOString(),
        endTs: already.account.endTs.toNumber(),
        startTs: already.account.startTs.toNumber(),
        tweetText: plan.tweetText,
        sourceUrl: null,
        verified: false,
        seed: true,
        spotAtCreate: spotNow,
        initialPriceBps: Number(already.account.initialPriceBps),
        signature: null,
        resolution: null,
      });
      continue;
    }
    console.log("create", name, "bps", bps, "secs", seconds, "deposit", plan.deposit);
    let created;
    try {
      created = await client.send.createMarket({
        name,
        durationSecs: seconds,
        initialPriceBps: bps,
        depositUsdc: plan.deposit,
      });
    } catch (error) {
      console.error("create failed", name, error.message || error);
      continue;
    }
    const market = new PublicKey(created.marketPda);
    const account = await client.fetchMarket(market);
    const endTs = account.endTs.toNumber();
    const startTs = account.startTs.toNumber();
    records.push({
      marketPda: created.marketPda,
      marketId: String(created.marketId),
      name,
      handle: plan.handle,
      asset: plan.asset,
      target: plan.target,
      direction: plan.direction,
      deadline: new Date(endTs * 1000).toISOString(),
      endTs,
      startTs,
      tweetText: plan.tweetText,
      sourceUrl: null,
      verified: false,
      seed: true,
      spotAtCreate: spotNow,
      initialPriceBps: bps,
      signature: created.signature,
      resolution: null,
    });
    console.log("  id", created.marketId, "pda", created.marketPda);
  }

  // A couple of real swaps so /stats is not an empty room.
  const tradable = records.filter((r) => r.endTs - Math.floor(Date.now() / 1000) > 600);
  for (const [index, record] of tradable.slice(0, 2).entries()) {
    try {
      const market = new PublicKey(record.marketPda);
      const account = await client.fetchMarket(market);
      const nowSec = Math.floor(Date.now() / 1000);
      const lEff = i80f48ToNumber(account.lZero) * Math.sqrt(Math.max(account.endTs.toNumber() - nowSec, 1));
      const x = i80f48ToNumber(account.reserveYes);
      const y = i80f48ToNumber(account.reserveNo);
      const side = index === 0 ? "yes" : "no";
      const direction = side === "yes" ? "usdcToYes" : "usdcToNo";
      const amount = index === 0 ? 12_000_000 : 8_000_000;
      const quote = estimateSwapOutput(x, y, lEff, amount * 0.98, side);
      const minOut = Math.floor(quote.output * 0.97);
      const sig = await client.send.swap(market, direction, amount, minOut);
      console.log("swap", direction, record.name, sig);
    } catch (error) {
      console.error("swap failed", record.name, error.message || error);
    }
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const existing = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : [];
  const merged = [
    ...existing.filter((row) => !records.some((r) => r.marketPda === row.marketPda)),
    ...records,
  ];
  fs.writeFileSync(OUT, JSON.stringify(merged, null, 2));
  const sol1 = (await conn.getBalance(kp.publicKey)) / LAMPORTS_PER_SOL;
  const ata = getAssociatedTokenAddressSync(USDC_MINT, kp.publicKey);
  let usdc = 0;
  try {
    usdc = Number((await conn.getTokenAccountBalance(ata)).value.uiAmount || 0);
  } catch {
    usdc = 0;
  }
  console.log(`done. markets ${records.length}. sol ${sol0.toFixed(3)} -> ${sol1.toFixed(3)}. mUSDC ${usdc}`);
  console.log(OUT);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
