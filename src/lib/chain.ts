import { AnchorProvider, Wallet } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { estimateSwapOutput, i80f48ToNumber, priceFromReserves } from "@pm-amm/sdk/math";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { Connection, Keypair, PublicKey, type ParsedTransactionWithMeta } from "@solana/web3.js";
import { decodeName } from "./format";

export const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
export const RPC_URL = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
export const FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";
export const DEPOSIT_USDC = 20;

let connection: Connection | null = null;
let readClient: PmAmmClient | null = null;
let keeperClient: PmAmmClient | null = null;
let keeperKey: Keypair | null = null;

export function getConnection(): Connection {
  if (!connection) connection = new Connection(RPC_URL, "confirmed");
  return connection;
}

export function getReadClient(): PmAmmClient {
  if (!readClient) readClient = PmAmmClient.readOnly(getConnection(), PROGRAM_ID, USDC_MINT);
  return readClient;
}

export function loadKeeper(): Keypair {
  if (keeperKey) return keeperKey;
  const raw = process.env.KEEPER_SECRET_KEY;
  if (!raw) throw new Error("KEEPER_SECRET_KEY is not set. The keeper creates and resolves markets.");
  const parsed = JSON.parse(raw) as number[];
  if (!Array.isArray(parsed) || parsed.length < 64) throw new Error("KEEPER_SECRET_KEY should be a JSON byte array");
  keeperKey = Keypair.fromSecretKey(Uint8Array.from(parsed));
  return keeperKey;
}

export function keeperPubkey(): PublicKey {
  return loadKeeper().publicKey;
}

export function getKeeperClient(): PmAmmClient {
  if (keeperClient) return keeperClient;
  const key = loadKeeper();
  const provider = new AnchorProvider(getConnection(), new Wallet(key), { commitment: "confirmed" });
  keeperClient = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  return keeperClient;
}

export interface OnchainMarket {
  marketPda: string;
  marketId: string;
  name: string;
  authority: string;
  startTs: number;
  endTs: number;
  resolved: boolean;
  winningSide: number;
  initialPriceBps: number;
  lZero: number;
  reserveYes: number;
  reserveNo: number;
  lEff: number;
  yesPrice: number;
}

function asNumber(value: { toNumber?: () => number; toString: () => string } | number): number {
  if (typeof value === "number") return value;
  if (value.toNumber) {
    try {
      return value.toNumber();
    } catch {
      return Number(value.toString());
    }
  }
  return Number(value.toString());
}

export function readMarketState(account: {
  lZero: { toString(): string };
  reserveYes: { toString(): string };
  reserveNo: { toString(): string };
  endTs: { toNumber?: () => number; toString: () => string };
  resolved?: boolean;
  winningSide?: number;
}): { lZero: number; reserveYes: number; reserveNo: number; lEff: number; yesPrice: number } {
  const now = Math.floor(Date.now() / 1000);
  const endTs = asNumber(account.endTs);
  const lZero = i80f48ToNumber(account.lZero);
  const remaining = account.resolved ? 0 : Math.max(endTs - now, 0);
  const lEff = lZero * Math.sqrt(Math.max(remaining, 1));
  const reserveYes = i80f48ToNumber(account.reserveYes);
  const reserveNo = i80f48ToNumber(account.reserveNo);
  let yesPrice = priceFromReserves(reserveYes, reserveNo, lEff);
  if (account.resolved) {
    yesPrice = account.winningSide === 1 ? 1 : 0;
  }
  if (!Number.isFinite(yesPrice)) yesPrice = 0.5;
  return { lZero, reserveYes, reserveNo, lEff, yesPrice };
}

export async function fetchMarketAccount(idOrPda: string) {
  const client = getReadClient();
  const pda = /^\d+$/.test(idOrPda) ? client.marketPda(Number(idOrPda)) : new PublicKey(idOrPda);
  const account = await client.fetchMarket(pda);
  if (!account) return null;
  return { pda, account };
}

export async function fetchKeeperMarkets() {
  const client = getReadClient();
  const authority = keeperPubkey().toBase58();
  const rows = await client.fetchAllMarkets(443);
  return rows
    .filter((row) => row.account.authority.toBase58() === authority)
    .map((row) => {
      const state = readMarketState(row.account);
      return {
        marketPda: row.publicKey.toBase58(),
        marketId: row.account.marketId.toString(),
        name: decodeName(row.account.name),
        authority: row.account.authority.toBase58(),
        startTs: asNumber(row.account.startTs),
        endTs: asNumber(row.account.endTs),
        resolved: Boolean(row.account.resolved),
        winningSide: Number(row.account.winningSide),
        initialPriceBps: Number(row.account.initialPriceBps),
        ...state,
      } satisfies OnchainMarket;
    });
}

export async function outcomeBalances(owner: string, marketPda: string): Promise<{ yes: number; no: number }> {
  const client = getReadClient();
  const ownerKey = new PublicKey(owner);
  const market = new PublicKey(marketPda);
  const read = async (mint: PublicKey) => {
    const ata = getAssociatedTokenAddressSync(mint, ownerKey);
    try {
      const balance = await getConnection().getTokenAccountBalance(ata);
      return Number(balance.value.uiAmount ?? 0);
    } catch {
      return 0;
    }
  };
  const [yes, no] = await Promise.all([read(client.yesMint(market)), read(client.noMint(market))]);
  return { yes, no };
}

export function quoteSwap(reserveYes: number, reserveNo: number, lEff: number, amountUsdc: number, side: "yes" | "no") {
  const amountMicro = Math.round(amountUsdc * 1_000_000);
  const estimate = estimateSwapOutput(reserveYes, reserveNo, lEff, amountMicro * 0.98, side);
  return {
    amountUsdc,
    amountMicro,
    feeUsdc: amountUsdc * 0.02,
    outputTokens: estimate.output / 1_000_000,
    // The float quote ignores a bit of the on-chain rounding, and a thin pool near
    // expiry moves fast. 15% of slack keeps a real swap from dying on slippage.
    minOutMicro: Math.max(1, Math.floor(estimate.output * 0.85)),
    priceAfter: estimate.priceAfter,
    priceImpact: estimate.priceImpact,
  };
}

export interface TradeStat {
  volume: number;
  trades: number;
  traders: string[];
  fees: number;
}

function ownerOf(tx: ParsedTransactionWithMeta): string | null {
  const key = tx.transaction.message.accountKeys[0];
  if (!key) return null;
  return typeof key === "string" ? key : key.pubkey.toBase58();
}

function usdcDelta(tx: ParsedTransactionWithMeta, owner: string): number {
  const mint = USDC_MINT.toBase58();
  const pre = tx.meta?.preTokenBalances?.find((row) => row.owner === owner && row.mint === mint);
  const post = tx.meta?.postTokenBalances?.find((row) => row.owner === owner && row.mint === mint);
  if (!pre && !post) return 0;
  const before = Number(pre?.uiTokenAmount.uiAmount ?? 0);
  const after = Number(post?.uiTokenAmount.uiAmount ?? 0);
  return after - before;
}

export async function tradesForMarkets(pdas: string[]): Promise<Map<string, TradeStat>> {
  const connection = getConnection();
  const out = new Map<string, TradeStat>();
  await Promise.all(
    pdas.map(async (pda) => {
      const stat: TradeStat = { volume: 0, trades: 0, traders: [], fees: 0 };
      try {
        const signatures = await connection.getSignaturesForAddress(new PublicKey(pda), { limit: 60 });
        const ok = signatures.filter((row) => !row.err).map((row) => row.signature);
        const traders = new Set<string>();
        for (let i = 0; i < ok.length; i += 20) {
          const chunk = ok.slice(i, i + 20);
          const txs = await connection.getParsedTransactions(chunk, {
            maxSupportedTransactionVersion: 0,
            commitment: "confirmed",
          });
          for (const tx of txs) {
            if (!tx || tx.meta?.err) continue;
            const logs = tx.meta?.logMessages ?? [];
            if (!logs.some((line) => line.includes("Instruction: Swap"))) continue;
            const owner = ownerOf(tx);
            if (!owner) continue;
            const delta = usdcDelta(tx, owner);
            if (!delta) continue;
            const gross = delta < 0 ? Math.abs(delta) : Math.abs(delta) / 0.98;
            stat.volume += gross;
            stat.fees += gross * 0.02;
            stat.trades += 1;
            traders.add(owner);
          }
        }
        stat.traders = [...traders];
      } catch {
        // Leave zeros. A flaky devnet RPC should not blank the rest of the page.
      }
      out.set(pda, stat);
    }),
  );
  return out;
}
