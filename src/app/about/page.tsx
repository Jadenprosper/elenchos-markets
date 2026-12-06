export default function Page() {
  return (
    <div>
      <p className="kicker">THE ENGINE</p>
      <h1 className="page-title">Why the pm-AMM</h1>
      <p className="lede">
        A price call is a small question with a date on it. Elenchos does not keep a second book or a fake price. Every call is a pm-AMM market.
      </p>
      <div className="grid-2">
        <article className="panel">
          <h2>Order book</h2>
          <p className="note">Nobody is making a market on a single Friday call. The book would sit empty. The pm-AMM quotes from the first second, off the 20 mUSDC the keeper seeds.</p>
        </article>
        <article className="panel">
          <h2>LMSR and constant product</h2>
          <p className="note">Those curves are not built for tokens that pay 1 or 0 at a known time. A constant-product pool does not get thinner just because the deadline is close.</p>
        </article>
        <article className="panel">
          <h2>Parimutuel</h2>
          <p className="note">You can bet, but there is no live price and no way out before the end. Fading a call an hour later is a swap here.</p>
        </article>
        <article className="panel">
          <h2>pm-AMM</h2>
          <p className="note">Price stays between 0 and 1. Liquidity follows L = L0 times the square root of time left. The 2% fee splits between the protocol and the market creator, which here is the keeper.</p>
        </article>
      </div>
      <article className="panel" style={{ marginTop: 16 }}>
        <h2>How a call is settled</h2>
        <p className="note">
          After the deadline, the keeper reads Coinbase candles from the open until the end. YES if an above-call&apos;s high, or a below-call&apos;s low, touches the target. Otherwise NO. Longer windows use coarser candles. The high and low of a coarse candle still record a touch inside it.
        </p>
        <p className="note">
          Resolution is trusted. The pm-AMM only lets the market authority settle, and that authority is our devnet keeper. The button does not let you pick the side. The key is not a mainnet wallet, and it is not in the repo.
        </p>
        <p className="note">
          A handle you type is whoever typed it. It is marked from the tweet only when the server fetched the URL and the author matched.
        </p>
      </article>
    </div>
  );
}
