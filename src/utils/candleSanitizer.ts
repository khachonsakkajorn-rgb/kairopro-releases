import type { RawCandle } from '../types';

/**
 * Sanitizes OHLCV candles across all timeframes (1D, 5D, 1M..MAX)
 * to prevent Yahoo/CNBC data glitches from distorting candlesticks:
 * - Removes invalid/non-positive bars
 * - Deduplicates timestamps & sorts chronologically
 * - Enforces strict OHLC math: high >= max(open, close), low <= min(open, close)
 * - Clamps impossible single-bar wick glitches (>35% intra-bar spike on non-MAX TFs)
 */
export function sanitizeCandles(
  raw: RawCandle[],
  dec = 4,
  isIntraday = false
): RawCandle[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const byTime = new Map<number, RawCandle>();

  for (const c of raw) {
    if (!c || !Number.isFinite(c.close) || c.close <= 0) continue;
    const t = Number(c.time) || 0;
    const close = c.close;
    const open = Number.isFinite(c.open) && c.open > 0 ? c.open : close;
    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);

    let high = Number.isFinite(c.high) && c.high > 0 ? Math.max(c.high, bodyMax) : bodyMax;
    let low = Number.isFinite(c.low) && c.low > 0 ? Math.min(c.low, bodyMin) : bodyMin;

    // Guard against Yahoo single-bar bad-tick wicks (e.g., 10x spike or 0.01 drop)
    const maxWickFactor = isIntraday ? 1.15 : 1.38;
    const minWickFactor = isIntraday ? 0.85 : 0.62;
    if (high > bodyMax * maxWickFactor) high = bodyMax;
    if (low < bodyMin * minWickFactor) low = bodyMin;

    const clean: RawCandle = {
      time: t,
      dateStr: c.dateStr || '',
      open: Number(open.toFixed(dec)),
      high: Number(high.toFixed(dec)),
      low: Number(low.toFixed(dec)),
      close: Number(close.toFixed(dec)),
      volume: Number.isFinite(c.volume) && c.volume > 0 ? Math.round(c.volume) : 0,
    };
    byTime.set(t, clean);
  }

  const sorted = Array.from(byTime.values()).sort((a, b) => a.time - b.time);

  // Fill any flat open on bar[i] where open === close && high === low using previous close
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const prev = sorted[i - 1];
    if (cur.open === cur.close && cur.high === cur.low && prev.close > 0) {
      const diffPct = Math.abs(cur.close - prev.close) / prev.close;
      if (diffPct > 0.0001 && diffPct < 0.25) {
        cur.open = prev.close;
        cur.high = Number(Math.max(cur.open, cur.close, cur.high).toFixed(dec));
        cur.low = Number(Math.min(cur.open, cur.close, cur.low).toFixed(dec));
      }
    }
  }

  return sorted;
}

/**
 * Safely merges today's live quote (price, open, dayHigh, dayLow) into the latest candle
 * without creating artificial Futures-vs-Spot price spikes (>2.5% jump).
 */
export function mergeLiveTickIntoCandles(
  candles: RawCandle[],
  livePrice: number,
  dec: number,
  dayOpen?: number | null,
  dayHigh?: number | null,
  dayLow?: number | null
): RawCandle[] {
  if (candles.length === 0 || !Number.isFinite(livePrice) || livePrice <= 0) return candles;
  const last = candles[candles.length - 1];
  const jumpPct = last.close > 0 ? Math.abs(livePrice - last.close) / last.close : 0;
  // Skip blind overwrite if Futures/Spot spread is > 2.5% to prevent fake giant spike candle
  if (jumpPct > 0.025) return candles;

  const px = Number(livePrice.toFixed(dec));
  const mergedOpen =
    typeof dayOpen === 'number' && dayOpen > 0 && Math.abs(dayOpen - px) / px < 0.25
      ? Number(dayOpen.toFixed(dec))
      : last.open;
  const mergedHigh = Number(
    Math.max(
      last.high,
      px,
      mergedOpen,
      typeof dayHigh === 'number' && dayHigh > 0 && Math.abs(dayHigh - px) / px < 0.25 ? dayHigh : px
    ).toFixed(dec)
  );
  const mergedLow = Number(
    Math.min(
      last.low,
      px,
      mergedOpen,
      typeof dayLow === 'number' && dayLow > 0 && Math.abs(dayLow - px) / px < 0.25 ? dayLow : px
    ).toFixed(dec)
  );

  candles[candles.length - 1] = {
    ...last,
    open: mergedOpen,
    high: mergedHigh,
    low: mergedLow,
    close: px,
  };
  return candles;
}
