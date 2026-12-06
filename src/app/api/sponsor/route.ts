import { connection } from "next/server";
import { LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { getConnection, loadKeeper } from "@/lib/chain";

const recent = new Map<string, number>();

export async function POST(request: Request) {
  await connection();
  const body = (await request.json().catch(() => null)) as { wallet?: string } | null;
  try {
    const dest = new PublicKey(String(body?.wallet || ""));
    const key = dest.toBase58();
    const last = recent.get(key) ?? 0;
    if (Date.now() - last < 60 * 60 * 1000) {
      return Response.json({ funded: false, reason: "this wallet was topped up recently" });
    }
    const conn = getConnection();
    const balance = await conn.getBalance(dest);
    if (balance >= 0.004 * LAMPORTS_PER_SOL) {
      return Response.json({ funded: false, reason: "wallet already has fee sol" });
    }
    const keeper = loadKeeper();
    const keeperBalance = await conn.getBalance(keeper.publicKey);
    if (keeperBalance < 0.22 * LAMPORTS_PER_SOL) {
      return Response.json({ funded: false, reason: "keeper is keeping its remaining sol for resolves" });
    }
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: keeper.publicKey,
        toPubkey: dest,
        lamports: 12_000_000,
      }),
    );
    const signature = await conn.sendTransaction(tx, [keeper]);
    await conn.confirmTransaction(signature, "confirmed");
    recent.set(key, Date.now());
    return Response.json({ funded: true, signature, sol: 0.012 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "sponsor failed";
    return Response.json({ funded: false, reason: message }, { status: 400 });
  }
}
