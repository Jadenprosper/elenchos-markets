"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ASSETS, type Direction } from "@/lib/types";
import { formatUsd, percent } from "@/lib/format";

interface ParseResponse {
  handle: string;
  asset: string | null;
  target: number | null;
  direction: Direction | null;
  deadline: string | null;
  tweetText: string;
  sourceUrl: string | null;
  warnings: string[];
  spot: number | null;
  suggestedBps: number | null;
  error?: string;
}

function splitUtc(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "23:59" };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: "", time: "23:59" };
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
}

export function CreateFlow({ initialText }: { initialText: string }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParseResponse | null>(null);
  const [handle, setHandle] = useState("");
  const [asset, setAsset] = useState("SOL");
  const [direction, setDirection] = useState<Direction>("up");
  const [target, setTarget] = useState("");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("23:59");

  const deadlineIso = useMemo(() => {
    if (!day || !time) return "";
    const date = new Date(`${day}T${time}:00Z`);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString();
  }, [day, time]);

  async function parse(raw: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/parse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: raw }),
      });
      const body = (await response.json()) as ParseResponse;
      if (!response.ok) throw new Error(body.error || "could not read that");
      setParsed(body);
      setHandle(body.handle || "");
      if (body.asset) setAsset(body.asset);
      if (body.direction) setDirection(body.direction);
      if (body.target) setTarget(String(body.target));
      const when = splitUtc(body.deadline);
      setDay(when.date);
      setTime(when.time);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "could not read that");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (initialText.trim()) void parse(initialText);
    // only on first arrival from the hero
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function create() {
    setBusy(true);
    setError(null);
    setStep(3);
    try {
      const response = await fetch("/api/markets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          handle,
          asset,
          direction,
          target: Number(target),
          deadline: deadlineIso,
          tweetText: parsed?.tweetText || text,
          sourceUrl: parsed?.sourceUrl || null,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "create failed");
      router.push(`/markets/${body.market.marketId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "create failed");
      setStep(2);
      setBusy(false);
    }
  }

  return (
    <div>
      <p className="kicker">NEW CALL</p>
      <h1 className="page-title">Test a claim</h1>
      <div className="stepper" aria-label="Create steps">
        <span data-on={step === 1}>1 Paste</span>
        <span data-on={step === 2}>2 Confirm</span>
        <span data-on={step === 3}>3 On chain</span>
      </div>
      {error ? <p className="error-box">{error}</p> : null}
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={reduce ? false : { opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? undefined : { opacity: 0, x: -12 }}
          transition={{ duration: 0.28 }}
        >
          {step === 1 ? (
            <form
              className="panel"
              onSubmit={(event) => {
                event.preventDefault();
                void parse(text);
              }}
            >
              <h2>Paste the call</h2>
              <p className="note">Text or a tweet URL. You will check the fields before anything is signed.</p>
              <label className="field" style={{ marginTop: 14 }}>
                the call
                <input value={text} onChange={(event) => setText(event.target.value)} placeholder="SOL 70 by Friday" />
              </label>
              <button className="btn btn-solid" type="submit" disabled={busy || !text.trim()} style={{ marginTop: 14 }}>
                {busy ? "Reading…" : "Read it"}
              </button>
            </form>
          ) : null}
          {step === 2 && parsed ? (
            <div className="panel">
              <h2>Check it</h2>
              <p className="note">
                {parsed.spot ? `${asset} is about ${formatUsd(parsed.spot)}. ` : ""}
                YES means the price touches the line before the deadline.
                {parsed.suggestedBps ? ` This would open near ${percent(parsed.suggestedBps / 10000)} yes.` : ""}
              </p>
              {parsed.warnings.filter((warning) => !warning.startsWith("no @handle")).map((warning) => (
                <p key={warning} className="note">{warning}</p>
              ))}
              <div className="fields">
                <label className="field">handle<input value={handle} onChange={(event) => setHandle(event.target.value.replace(/^@/, ""))} placeholder="your name" /></label>
                <label className="field">coin
                  <select value={asset} onChange={(event) => setAsset(event.target.value)}>{ASSETS.map((item) => <option key={item}>{item}</option>)}</select>
                </label>
                <label className="field">line
                  <span className="choice">
                    <button type="button" data-on={direction === "up"} onClick={() => setDirection("up")}>above</button>
                    <button type="button" data-on={direction === "down"} onClick={() => setDirection("down")}>below</button>
                  </span>
                </label>
                <label className="field">target<input inputMode="decimal" value={target} onChange={(event) => setTarget(event.target.value)} /></label>
                <label className="field">day, UTC<input type="date" value={day} onChange={(event) => setDay(event.target.value)} /></label>
                <label className="field">time, UTC<input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-ghost" type="button" onClick={() => setStep(1)}>Back</button>
                <button className="btn btn-solid" type="button" disabled={busy || !deadlineIso || !target || !handle} onClick={() => void create()}>
                  Create the market
                </button>
              </div>
              <p className="note" style={{ marginTop: 10 }}>The keeper signs this and seeds about 20 mUSDC.</p>
            </div>
          ) : null}
          {step === 3 ? (
            <div className="panel">
              <h2>Signing on devnet</h2>
              <p className="note">The keeper is opening the market. This usually takes a few seconds.</p>
              <div className="setup-track" style={{ marginTop: 16 }}><div className="setup-bar" /></div>
            </div>
          ) : null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
