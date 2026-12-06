# Elenchos

Paste a crypto price call. Get a YES/NO market on the [PREDICT pm-AMM](https://predict-pm-amm.dev/). Anyone can back it or fade it. When the deadline passes, a keeper checks the price history and settles it. The caller's handle is on the market account, so the leaderboard is a hit rate read from the chain.

Built during the Solana Perps and Prediction Markets hackathon (December 2026). The whole trading engine is the pm-AMM program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` on devnet. There is no second price path and no mocked market.

The live site is at [elenchos-markets.vercel.app](https://elenchos-markets.vercel.app).

Elenchos (ἔλεγχος) is the Greek word for a test, the kind that holds a claim up and sees if it stands.

## What you can do

1. Paste something like `SOL 70 by Friday`, or a tweet URL.
2. Check the coin, the line, the direction, and the deadline. Edit any of them.
3. Create the market. The keeper signs `createMarket` with about 20 mUSDC of liquidity and an opening price from spot, target, and time left.
4. Buy YES (back the call) or NO (fade it) from a burner wallet. The app funds it with test mUSDC.
5. After the deadline, press **Resolve now**. The keeper reads Coinbase candles and calls `resolveMarket`. YES if the price touched the target, NO if it did not.
6. Winners press **Claim**.

A market created through the app on 5 Dec 2026:

- Account: https://solscan.io/account/7EEzmgcmVqd6VqC8wkEUuWQXGwiMNHqS9i8fryyXoCXU?cluster=devnet
- Create tx: https://solscan.io/tx/2isDzgQD89BuEmgWMLzVT9N4cw7EsAMziBRvAfuds8KXDJTbkVdR2b2AYPeXLW9ZUhzqzptLxWutkvim7SGpHfRt?cluster=devnet
- Name: `@elenchos SOL>60 Dec08`

## Why the pm-AMM

A price call is a small question with a date on it.

- **Order book.** Nobody is making a market on "SOL 70 by Friday". The book sits empty. The pm-AMM quotes from the first second, off the liquidity the keeper seeds.
- **LMSR and constant product.** They are not built for tokens that pay 1 or 0 at a known time. A constant-product pool does not get thinner just because Friday is close.
- **Parimutuel.** You can bet, but there is no live price and no way out before the end. Fading a call an hour later is a swap here.
- **pm-AMM.** Price stays between 0 and 1. Liquidity follows `L = L0 * sqrt(time left)`, so the pool thins into the deadline. The 2% fee on the USDC leg splits halfway to the protocol and halfway to the market creator (the keeper). YES/NO swaps are free.

The app calls `createMarket`, `swap`, `resolveMarket`, and `claimWinnings` from `@pm-amm/sdk`. The market page draws the price curve and the liquidity decay from `@pm-amm/sdk/math`. `/stats` counts traders, trades, volume, and fees from the program's swap transactions.

## Trust

Resolution is not trustless. The pm-AMM only lets the market authority resolve, and there is no oracle hook. Elenchos uses one devnet keeper key for every market, so that key can settle them. The rule is public and the button does not let you pick the side: YES if a Coinbase candle touched the target between open and the deadline, NO otherwise. For a call of "above", that is the candle high. For "below", the candle low. Longer windows use coarser candles (up to 6 hours) so a month-long call is a handful of requests. The high and low of a coarse candle still record a touch inside it.

The keeper key is devnet only. It lives in `KEEPER_SECRET_KEY` and is not in git. Do not reuse a wallet that has ever held real funds.

A handle typed into the box is whoever typed it. It is marked verified only when the server fetched a tweet URL and the author matched. Tweet fetching uses `api.fxtwitter.com` and is best effort.

## Run it

```bash
npm install
cp .env.example .env.local
# put a fresh devnet keypair JSON array in KEEPER_SECRET_KEY
# fund it with devnet SOL (the public RPC airdrop returns 410) and mUSDC:
# curl -X POST https://pm-amm-devnet.vercel.app/api/faucet \
#   -H 'content-type: application/json' \
#   -d '{"wallet":"<PUBKEY>"}'
npm run dev
```

Open http://localhost:3000. Pages: `/` (paste a call), `/markets`, `/markets/[id]`, `/create`, `/callers`, `/callers/[handle]`, `/stats`, `/about`. Old `/market/[id]`, `/leaderboard`, and `/why` redirect. The first visit creates a burner in `localStorage` under the key `elenchos` and asks the pm-AMM faucet for 1,000 mUSDC.

Seeded demo markets, if you want them again:

```bash
node scripts/seed.cjs
```

That script skips names the keeper already created.

## Environment variables

Every connection to Solana reads one of the two RPC variables. Put a Helius devnet URL in both and nothing else in the app needs to change. If either is unset, that side falls back to `https://api.devnet.solana.com`.

| Name | Required | What |
|---|---|---|
| `KEEPER_SECRET_KEY` | yes | JSON array of 64 secret key bytes. Devnet only. Creates and resolves markets. Never prefix with `NEXT_PUBLIC_`. |
| `SOLANA_RPC_URL` | yes on Vercel | Server RPC. The keeper, reads, quotes, and the resolver use this. |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | yes on Vercel | Browser RPC. Burner wallets use this and nothing else. |
| `CRON_SECRET` | yes on Vercel | `GET /api/cron/resolve` rejects the request unless `Authorization` is `Bearer <this value>`. Vercel sends that header for the cron. |
| `UPSTASH_REDIS_REST_URL` | no | Upstash Redis REST URL. Used first when this and the token are both set. |
| `UPSTASH_REDIS_REST_TOKEN` | no | Upstash Redis REST token. Pair it with the URL. |
| `BLOB_READ_WRITE_TOKEN` | no | Vercel Blob read-write token. Used when Upstash is unset. Call text and resolution records are one private JSON blob, read with the cache bypassed. |

Storage order is Upstash, then Blob, then `data/calls.json`. An empty Redis key or an empty blob is filled once from that file. With neither service configured, the API reads and writes the file, which is fine locally.

The **Resolve now** button is `POST /api/markets/[id]/resolve`. It does not use `CRON_SECRET`. The daily cron uses the same settlement rule for every expired market.

## Deploy

Hobby cron can run once a day. `vercel.json` schedules `GET /api/cron/resolve` at 15:00 UTC.

```bash
npx vercel
npx vercel env add KEEPER_SECRET_KEY production
npx vercel env add SOLANA_RPC_URL production
npx vercel env add NEXT_PUBLIC_SOLANA_RPC_URL production
npx vercel env add CRON_SECRET production
npx vercel env add UPSTASH_REDIS_REST_URL production
npx vercel env add UPSTASH_REDIS_REST_TOKEN production
npx vercel env add BLOB_READ_WRITE_TOKEN production
npx vercel --prod
```

Add the same variables to Preview if you want preview deploys to create and resolve. `NEXT_PUBLIC_SOLANA_RPC_URL` is baked in at build time, so set it before the production build. After the first deploy, open the project Cron Jobs tab and confirm the daily job is listed. A missing `CRON_SECRET` makes that route return 401, which is what you want until the secret is set.

## Architecture

- Next.js 16, TypeScript, App Router. Pages are a static shell. Live numbers come from `/api/*`, which read devnet.
- `@pm-amm/sdk` for reads, `send.createMarket`, `send.swap`, `send.resolveMarket`, `send.claimWinnings`.
- The burner kit from `sparkfun-labs/pm-amm` (`examples/burner-wallet`) is in `src/lib/burner`. Devnet only. The secret sits in `localStorage`.
- Coinbase public candles for spot and for resolution. No API key. Switchboard is shut down. Pyth's public price API now wants a key, so it is not a dependency.
- Opening odds are a lognormal touch-style estimate with a fixed annual volatility per coin, clamped to 5-95% and then to the program's 100-9900 bps range. If spot is already through the line, the market opens near 90%.
- `/stats` walks recent signatures on each of our market accounts and sums USDC balance changes on swap instructions.

Collateral on devnet is mock USDC `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`. The same program id is live on mainnet with real USDC. This app never points at mainnet.

## Built during the hackathon

All of this is new: the parser, the confirm step, the keeper, the Coinbase resolver, the leaderboard, the stats page, the pm-AMM explanation, and the Greek red-figure interface. Open source it stands on: the pm-AMM program and `@pm-amm/sdk` (MIT, Spark), the burner wallet kit from that repo, and Next.js.

Parser coverage is regex, not an LLM. It handles the shapes we kept seeing: `SOL 70 by Friday`, `$BTC to 50k by Dec 25`, `ETH 4k eow`, `SOL under 45 by month end`. Coins are SOL, BTC, ETH, BONK, WIF, and HYPE, because those have Coinbase USD books. A target has to sit between 0.3× and 3× spot, and the deadline between 5 minutes and 30 days. The confirm card is what stops a bad parse from becoming a bad market.

## Known limits

- The keeper can resolve a market as whatever it signs. The app does not, but the key can. Say so when you submit.
- The pm-AMM faucet was skipping its SOL drip while its reserve sat under 2 SOL (`solSkipped: "reserve"`). Burners still receive mUSDC. If a burner has under 0.004 SOL and the keeper still holds more than 0.22 SOL, `/api/sponsor` sends 0.012 devnet SOL so the first trade can pay rent. That pool is finite.
- Public devnet `requestAirdrop` returns HTTP 410. Fund the keeper some other way before you create markets. Rent is on the order of 0.03 SOL per market.
- Devnet RPC rate limits are real. Lists are cached for about 12 seconds, trade stats for about 45.
- A 20 mUSDC pool moves hard when someone trades 10. That is the AMM, not a bug. The market page shows the curve.
- Near expiry the float quote can sit a bit above the on-chain fill. Swaps ask for 15% slippage slack.
- Handles are not Sybil resistant. Two people can type the same name.
- No wallet-adapter, no mainnet, no custom program, no group markets.

## License

MIT. The pm-AMM SDK and program stay under their own license.
