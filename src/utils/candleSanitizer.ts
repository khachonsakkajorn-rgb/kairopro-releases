import type { RawCandle } from '../types';

/**
 * Sanitizes OHLCV candles across all timeframes (1D, 5D, 1M..MAX)
 * to ensure 100% mathematically valid candlesticks:
 * - Removes invalid/non-positive bars
 * - Deduplicates timestamps & sorts chronologically
 * - Enforces strict OHLC math: high >= max(open, close), low <= min(open, close)
 * - Clamps only impossible bad-tick spikes without chopping real long-term wicks
 */
export function sanitizeCandles(
  raw: RawCandle[],
  dec = 4,
  isIntraday = false,
  isLongTerm = false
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

    // Only clamp impossible data-corruption ticks (never chop real monthly/volatile wicks!)
    const maxWickFactor = isLongTerm ? 3.5 : isIntraday ? 1.25 : 1.75;
    const minWickFactor = isLongTerm ? 0.25 : isIntraday ? 0.78 : 0.45;
    if (high > bodyMax * maxWickFactor) high = bodyMax;
    if (low < bodyMin * minWickFactor) low = bodyMin;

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

  // Fill completely flat missing-open bar using previous close only if modest continuous move
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const prev = sorted[i - 1];
    if (cur.open === cur.close && cur.high === cur.low && prev.close > 0) {
      const diffPct = Math.abs(cur.close - prev.close) / prev.close;
      if (diffPct > 0.00005 && diffPct < 0.08) {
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
