import type { RawCandle } from '../types';

export type CandleTimeframeKind = 'intraday' | 'daily' | 'weekly' | 'monthly';

export interface MergeLiveTickOptions {
  timeframeKind?: CandleTimeframeKind;
  maxJumpPct?: number;
}

/**
 * Sanitizes OHLCV candles across all timeframes (1D, 5D, 1M..MAX)
 * without amputating legitimate wicks or fabricating fake bodies:
 * - Removes invalid/non-positive bars
 * - Deduplicates timestamps & sorts strictly chronologically
 * - Enforces strict OHLC geometry: high >= max(open, close), low <= min(open, close)
 * - Repairs Yahoo Finance 24h Forex feeds where `open` is omitted (`open === close` with `high > low`)
 *   by restoring continuity from `prev.close` clamped strictly inside `[low, high]`.
 */
export function sanitizeCandles(
  raw: RawCandle[],
  dec = 4,
  isIntraday = false,
  isLongTerm = false,
  isForexContinuous = false
): RawCandle[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const byTime = new Map<number, RawCandle>();

  for (const c of raw) {
    if (!c || !Number.isFinite(c.close) || c.close <= 0) continue;
    const t = Math.floor(Number(c.time) || 0);
    if (t <= 0) continue;

    const close = c.close;
    const open = Number.isFinite(c.open) && c.open > 0 ? c.open : close;
    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);

    let high = Number.isFinite(c.high) && c.high > 0 ? Math.max(c.high, bodyMax) : bodyMax;
    let low = Number.isFinite(c.low) && c.low > 0 ? Math.min(c.low, bodyMin) : bodyMin;

    // Only guard against impossible feed-corruption spikes (never chop real volatile wicks!)
    const maxSpike = isLongTerm ? 15 : isIntraday ? 4 : 8;
    const minSpike = isLongTerm ? 0.05 : isIntraday ? 0.25 : 0.1;
    if (high > bodyMax * maxSpike) high = bodyMax;
    if (low < bodyMin * minSpike) low = bodyMin;

    const clean: RawCandle = {
      time: t,
      dateStr: c.dateStr || '',
      open: Number(open.toFixed(dec)),
      high: Number(Math.max(high, open, close).toFixed(dec)),
      low: Number(Math.min(low, open, close).toFixed(dec)),
      close: Number(close.toFixed(dec)),
      volume: Number.isFinite(c.volume) && c.volume > 0 ? Math.round(c.volume) : 0,
    };
    byTime.set(t, clean);
  }

  const sorted = Array.from(byTime.values()).sort((a, b) => a.time - b.time);

  // Yahoo Finance `=X` Forex feeds often copy `close` into `open` while preserving real `high`/`low`.
  // In a continuous 24h FX market, a candle's true open equals the previous candle's close (inside [low, high]).
  if (isForexContinuous) {
    for (let i = 1; i < sorted.length; i++) {
      const cur = sorted[i];
      const prev = sorted[i - 1];
      if (cur.open === cur.close && cur.high > cur.low && prev.close > 0) {
        const diffPct = Math.abs(cur.close - prev.close) / prev.close;
        if (diffPct > 0.00001 && diffPct < 0.05) {
          const restoredOpen = Math.min(cur.high, Math.max(cur.low, prev.close));
          cur.open = Number(restoredOpen.toFixed(dec));
          cur.high = Number(Math.max(cur.high, cur.open, cur.close).toFixed(dec));
          cur.low = Number(Math.min(cur.low, cur.open, cur.close).toFixed(dec));
        }
      }
    }
  }

  return sorted;
}

/**
 * Safely merges the latest live price tick into the rightmost candle:
 * - NEVER overwrites weekly (3Y/5Y), monthly (10Y/MAX), or intraday (1D/5D) open with today's daily open
 * - Only applies today's `dayOpen` when `timeframeKind === 'daily'` AND the latest bar is today
 * - Expands `high`/`low` mathematically to always enclose `[open, close]`
 */
export function mergeLiveTickIntoCandles(
  candles: RawCandle[],
  livePrice: number,
  dec: number,
  dayOpen?: number | null,
  dayHigh?: number | null,
  dayLow?: number | null,
  opts?: MergeLiveTickOptions
): RawCandle[] {
  if (candles.length === 0 || !Number.isFinite(livePrice) || livePrice <= 0) return candles;
  const last = candles[candles.length - 1];
  const maxJumpPct = opts?.maxJumpPct ?? 0.12;
  const timeframeKind: CandleTimeframeKind = opts?.timeframeKind ?? 'daily';

  const jumpPct = last.close > 0 ? Math.abs(livePrice - last.close) / last.close : 0;
  if (jumpPct > maxJumpPct) return candles;

  const px = Number(livePrice.toFixed(dec));
  const nowDt = new Date();
  const todayUtc = nowDt.toISOString().slice(0, 10);
  const todayLocal = new Date(nowDt.getTime() - nowDt.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const canApplyDailyStats =
    timeframeKind === 'daily' && (last.dateStr === todayUtc || last.dateStr === todayLocal);

  const mergedOpen =
    canApplyDailyStats &&
    typeof dayOpen === 'number' &&
    dayOpen > 0 &&
    Math.abs(dayOpen - px) / px < 0.25
      ? Number(dayOpen.toFixed(dec))
      : last.open;

  const mergedHigh = Number(
    Math.max(
      last.high,
      px,
      mergedOpen,
      canApplyDailyStats &&
        typeof dayHigh === 'number' &&
        dayHigh > 0 &&
        Math.abs(dayHigh - px) / px < 0.25
        ? dayHigh
        : px
    ).toFixed(dec)
  );

  const mergedLow = Number(
    Math.min(
      last.low,
      px,
      mergedOpen,
      canApplyDailyStats &&
        typeof dayLow === 'number' &&
        dayLow > 0 &&
        Math.abs(dayLow - px) / px < 0.25
        ? dayLow
        : px
    ).toFixed(dec)
  );

  const next = candles.slice();
  next[next.length - 1] = {
    ...last,
    open: mergedOpen,
    high: mergedHigh,
    low: mergedLow,
    close: px,
  };
  return next;
}
