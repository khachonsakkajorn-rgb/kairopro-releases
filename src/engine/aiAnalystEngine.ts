import {
  AIAnalysisReport,
  InstitutionalReport,
  MarketDetailSnapshot,
  MarketRegimeCode,
  NewsArticleItem,
  RawCandle,
  SignalAction,
  TimeframeTradePlan,
  TradeHorizon,
  UniverseAssetItem,
} from '../types';
import { getForexMacroCarry } from './assetClassQuant';
import { getForexGlobalClockSummary } from '../utils/forexZones';

function safeNum(val: unknown, fallback: number | null = null): number | null {
  if (val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function emaSeries(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const out = [values[0]];
  for (let i = 1; i < values.length; i++) {
    out.push(values[i] * k + out[out.length - 1] * (1 - k));
  }
  return out;
}

function sma(values: number[], period: number): number | null {
  if (values.length < period || period <= 0) return null;
  let s = 0;
  for (let i = values.length - period; i < values.length; i++) s += values[i];
  return s / period;
}

function computeRsi(closes: number[], period = 14): number[] {
  if (closes.length < period + 1) return closes.map(() => 50);
  const gains: number[] = [];
  const losses: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    gains.push(Math.max(diff, 0));
    losses.push(Math.max(-diff, 0));
  }

  let avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const rsis: number[] = Array(period).fill(50);

  for (let i = period; i < gains.length; i++) {
    avgGain = (avgGain * (period - 1) + gains[i]) / period;
    avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
    if (avgLoss === 0) {
      rsis.push(100);
    } else {
      const rs = avgGain / avgLoss;
      rsis.push(100 - 100 / (1 + rs));
    }
  }
  return rsis;
}

function computeStochRsi(rsis: number[], period = 14): number {
  if (rsis.length < period) return 50;
  const w = rsis.slice(-period);
  const lo = Math.min(...w);
  const hi = Math.max(...w);
  if (hi - lo < 1e-6) return 50;
  return clamp(((rsis[rsis.length - 1] - lo) / (hi - lo)) * 100, 0, 100);
}

function computeMacd(closes: number[]): [number, number, number, number] {
  if (closes.length < 26) return [0, 0, 0, 0];
  const e12 = emaSeries(closes, 12);
  const e26 = emaSeries(closes, 26);
  const macdLine = e12.map((v, i) => v - e26[i]);
  const sigLine = emaSeries(macdLine, 9);
  const last = macdLine.length - 1;
  const hist = macdLine[last] - sigLine[last];
  const prevHist = macdLine.length >= 2 ? macdLine[last - 1] - sigLine[last - 1] : hist;
  return [macdLine[last], sigLine[last], hist, prevHist];
}

function computeAtrSeries(highs: number[], lows: number[], closes: number[], period = 14): number[] {
  if (closes.length === 0) return [];
  if (closes.length < 2) return [0];
  const trs: number[] = [highs[0] - lows[0]];
  for (let i = 1; i < closes.length; i++) {
    trs.push(
      Math.max(
        highs[i] - lows[i],
        Math.abs(highs[i] - closes[i - 1]),
        Math.abs(lows[i] - closes[i - 1])
      )
    );
  }
  const out: number[] = [];
  let atr = trs.slice(0, Math.min(period, trs.length)).reduce((a, b) => a + b, 0) / Math.min(period, trs.length);
  for (let i = 0; i < trs.length; i++) {
    if (i < period) {
      out.push(atr);
    } else {
      atr = (atr * (period - 1) + trs[i]) / period;
      out.push(atr);
    }
  }
  return out;
}

/**
 * Wilder's ADX(14), +DI(14), and -DI(14) for genuine trend-regime classification.
 */
function computeAdx(
  highs: number[],
  lows: number[],
  closes: number[],
  period = 14
): { adx: number; plusDi: number; minusDi: number } {
  const n = closes.length;
  if (n < period * 2 + 1) return { adx: 20, plusDi: 20, minusDi: 20 };

  const trs: number[] = [];
  const plusDms: number[] = [];
  const minusDms: number[] = [];

  for (let i = 1; i < n; i++) {
    const upMove = highs[i] - highs[i - 1];
    const dnMove = lows[i - 1] - lows[i];
    plusDms.push(upMove > dnMove && upMove > 0 ? upMove : 0);
    minusDms.push(dnMove > upMove && dnMove > 0 ? dnMove : 0);
    trs.push(
      Math.max(
        highs[i] - lows[i],
        Math.abs(highs[i] - closes[i - 1]),
        Math.abs(lows[i] - closes[i - 1])
      )
    );
  }

  let smTr = trs.slice(0, period).reduce((a, b) => a + b, 0);
  let smPlus = plusDms.slice(0, period).reduce((a, b) => a + b, 0);
  let smMinus = minusDms.slice(0, period).reduce((a, b) => a + b, 0);

  const dxs: number[] = [];
  let lastPlusDi = 20;
  let lastMinusDi = 20;

  for (let i = period; i < trs.length; i++) {
    smTr = smTr - smTr / period + trs[i];
    smPlus = smPlus - smPlus / period + plusDms[i];
    smMinus = smMinus - smMinus / period + minusDms[i];
    const pDi = smTr > 0 ? (smPlus / smTr) * 100 : 0;
    const mDi = smTr > 0 ? (smMinus / smTr) * 100 : 0;
    lastPlusDi = pDi;
    lastMinusDi = mDi;
    const diSum = pDi + mDi;
    dxs.push(diSum > 0 ? (Math.abs(pDi - mDi) / diSum) * 100 : 0);
  }

  if (dxs.length < period) {
    return { adx: 20, plusDi: lastPlusDi, minusDi: lastMinusDi };
  }
  let adx = dxs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < dxs.length; i++) {
    adx = (adx * (period - 1) + dxs[i]) / period;
  }
  return { adx, plusDi: lastPlusDi, minusDi: lastMinusDi };
}

/**
 * Chaikin Money Flow (20) — measures real institutional accumulation (+1) vs distribution (-1).
 */
function computeCmf(candles: RawCandle[], period = 20): number {
  const slice = candles.slice(-period);
  let mfvSum = 0;
  let volSum = 0;
  for (const c of slice) {
    if (c.volume <= 0) continue;
    const rng = c.high - c.low;
    const mult = rng > 1e-9 ? ((c.close - c.low) - (c.high - c.close)) / rng : 0;
    mfvSum += mult * c.volume;
    volSum += c.volume;
  }
  return volSum > 0 ? clamp(mfvSum / volSum, -1, 1) : 0;
}

/**
 * Choppiness Index (CHOP 14): < 38.2 = Strong Directional Trend, > 61.8 = Choppy Sideways Range.
 */
function computeChoppiness(
  highs: number[],
  lows: number[],
  closes: number[],
  period = 14
): number {
  const n = closes.length;
  if (n < period + 2) return 50;
  let atrSum = 0;
  let hiMax = -Infinity;
  let loMin = Infinity;
  for (let i = n - period; i < n; i++) {
    const tr = Math.max(
      highs[i] - lows[i],
      Math.abs(highs[i] - closes[i - 1]),
      Math.abs(lows[i] - closes[i - 1])
    );
    atrSum += Math.max(tr, 0);
    if (highs[i] > hiMax) hiMax = highs[i];
    if (lows[i] < loMin) loMin = lows[i];
  }
  const span = Math.max(hiMax - loMin, 1e-9);
  if (atrSum <= 0) return 50;
  const raw = (100 * Math.log10(atrSum / span)) / Math.log10(period);
  return clamp(Number(raw.toFixed(1)), 15, 85);
}

/**
 * Kaufman Efficiency Ratio (0..1): higher = cleaner trend displacement, lower = noisy whipsaw.
 */
function computeEfficiencyRatio(closes: number[], period = 14): number {
  const n = closes.length;
  if (n < period + 1) return 0.35;
  const net = Math.abs(closes[n - 1] - closes[n - 1 - period]);
  let path = 0;
  for (let i = n - period; i < n; i++) {
    path += Math.abs(closes[i] - closes[i - 1]);
  }
  if (path <= 1e-9) return 0.35;
  return Number(clamp(net / path, 0, 1).toFixed(2));
}

/**
 * Rolling Statistical Z-Score for normalized cross-asset comparison across horizons.
 */
function computeRollingZScore(values: number[], window: number): number {
  if (values.length < 5) return 0;
  const w = values.slice(-Math.min(values.length, window));
  const mean = w.reduce((a, b) => a + b, 0) / w.length;
  const std = pstdev(w);
  if (std <= 1e-9) return 0;
  return Number(clamp((values[values.length - 1] - mean) / std, -3.5, 3.5).toFixed(2));
}

/**
 * Rolling 20-bar VWAP anchor (falls back to equal-weight typical price if volume feed is 0, e.g., FX).
 */
function computeRollingVwap(candles: RawCandle[], period = 20): number | null {
  const slice = candles.slice(-period);
  if (slice.length === 0) return null;
  let pvSum = 0;
  let vSum = 0;
  let tpSum = 0;
  for (const c of slice) {
    const tp = (c.high + c.low + c.close) / 3;
    tpSum += tp;
    if (c.volume > 0) {
      pvSum += tp * c.volume;
      vSum += c.volume;
    }
  }
  return vSum > 0 ? pvSum / vSum : tpSum / slice.length;
}

/**
 * Normalized On-Balance Volume (OBV) slope over recent bars (> 0 = net accumulation).
 */
function computeObvSlope(candles: RawCandle[], period = 14): number {
  const slice = candles.slice(-(period + 1));
  if (slice.length < 6) return 0;
  let obv = 0;
  const series: number[] = [0];
  let volTotal = 0;
  for (let i = 1; i < slice.length; i++) {
    const v = Math.max(0, slice[i].volume);
    volTotal += v;
    if (slice[i].close > slice[i - 1].close) obv += v;
    else if (slice[i].close < slice[i - 1].close) obv -= v;
    series.push(obv);
  }
  if (volTotal <= 0) return 0;
  const avgVol = volTotal / (slice.length - 1);
  if (avgVol <= 0) return 0;
  const deltaPerBar = (series[series.length - 1] - series[0]) / Math.max(1, series.length - 1);
  return Number(clamp(deltaPerBar / avgVol, -2, 2).toFixed(2));
}

/**
 * Structural 5-bar Fractal Swing Highs & Swing Lows + Volume Profile Point of Control (POC).
 */
function detectStructuralLevels(
  candles: RawCandle[],
  currentPrice: number
): {
  swingSupports: number[];
  swingResistances: number[];
  poc: number | null;
  val: number | null;
  vah: number | null;
  structureBias: 'BOS_BULL' | 'BOS_BEAR' | 'NEUTRAL';
} {
  const recent = candles.slice(-90);
  const n = recent.length;
  const swingLows: Array<{ idx: number; val: number }> = [];
  const swingHighs: Array<{ idx: number; val: number }> = [];

  for (let i = 2; i < n - 2; i++) {
    const lo = recent[i].low;
    const hi = recent[i].high;
    if (
      lo <= recent[i - 1].low &&
      lo <= recent[i - 2].low &&
      lo <= recent[i + 1].low &&
      lo <= recent[i + 2].low
    ) {
      swingLows.push({ idx: i, val: lo });
    }
    if (
      hi >= recent[i - 1].high &&
      hi >= recent[i - 2].high &&
      hi >= recent[i + 1].high &&
      hi >= recent[i + 2].high
    ) {
      swingHighs.push({ idx: i, val: hi });
    }
  }

  let structureBias: 'BOS_BULL' | 'BOS_BEAR' | 'NEUTRAL' = 'NEUTRAL';
  if (swingHighs.length >= 2 && swingLows.length >= 2) {
    const h1 = swingHighs[swingHighs.length - 2].val;
    const h2 = swingHighs[swingHighs.length - 1].val;
    const l1 = swingLows[swingLows.length - 2].val;
    const l2 = swingLows[swingLows.length - 1].val;
    if (h2 > h1 && l2 > l1) structureBias = 'BOS_BULL';
    else if (h2 < h1 && l2 < l1) structureBias = 'BOS_BEAR';
  }

  // Volume Profile POC / Value Area (24 price buckets)
  let poc: number | null = null;
  let val: number | null = null;
  let vah: number | null = null;
  const totalVol = recent.reduce((acc, c) => acc + Math.max(0, c.volume), 0);
  if (totalVol > 0 && n >= 15) {
    const minP = Math.min(...recent.map((c) => c.low));
    const maxP = Math.max(...recent.map((c) => c.high));
    const span = maxP - minP;
    if (span > 1e-6) {
      const bins = 24;
      const volBins = new Array<number>(bins).fill(0);
      for (const c of recent) {
        const tp = (c.high + c.low + c.close) / 3;
        const bi = clamp(Math.floor(((tp - minP) / span) * bins), 0, bins - 1);
        volBins[bi] += c.volume;
      }
      let pocBin = 0;
      for (let b = 1; b < bins; b++) {
        if (volBins[b] > volBins[pocBin]) pocBin = b;
      }
      const binPrice = (b: number) => minP + ((b + 0.5) / bins) * span;
      poc = binPrice(pocBin);

      // Expand around POC until 70% of volume is captured (Value Area)
      let loB = pocBin;
      let hiB = pocBin;
      let accV = volBins[pocBin];
      const targetV = totalVol * 0.7;
      while (accV < targetV && (loB > 0 || hiB < bins - 1)) {
        const leftV = loB > 0 ? volBins[loB - 1] : -1;
        const rightV = hiB < bins - 1 ? volBins[hiB + 1] : -1;
        if (rightV >= leftV && hiB < bins - 1) {
          hiB++;
          accV += volBins[hiB];
        } else if (loB > 0) {
          loB--;
          accV += volBins[loB];
        } else {
          break;
        }
      }
      val = binPrice(loB);
      vah = binPrice(hiB);
    }
  }

  const swingSupports = swingLows
    .map((x) => x.val)
    .filter((v) => v < currentPrice * 0.997)
    .sort((a, b) => b - a); // nearest below price first

  const swingResistances = swingHighs
    .map((x) => x.val)
    .filter((v) => v > currentPrice * 1.003)
    .sort((a, b) => a - b); // nearest above price first

  return { swingSupports, swingResistances, poc, val, vah, structureBias };
}

/**
 * Independent Horizon Walk-Forward Backtest (SHORT / MEDIUM / LONG) on the asset's real history.
 * Calibrates horizon-specific win-rate and risk-adjusted expectancy (EV in R-multiples).
 */
function runHorizonBacktest(
  candles: RawCandle[],
  mode: TradeHorizon
): { trades: number; winRatePct: number; expectancyR: number } | null {
  const n = candles.length;
  const minBars = mode === 'LONG' ? 110 : 65;
  if (n < minBars) return null;

  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const e8 = emaSeries(closes, 8);
  const e20 = emaSeries(closes, 20);
  const e50 = emaSeries(closes, 50);
  const rsis = computeRsi(closes, 14);
  const atrs = computeAtrSeries(highs, lows, closes, 14);

  const slMult = mode === 'SHORT' ? 1.2 : mode === 'MEDIUM' ? 1.65 : 2.5;
  const tpMult = mode === 'SHORT' ? 2.15 : mode === 'MEDIUM' ? 3.0 : 4.8;
  const maxHold = mode === 'SHORT' ? 10 : mode === 'MEDIUM' ? 24 : 52;

  let wins = 0;
  let totalR = 0;
  let trades = 0;
  let i = mode === 'LONG' ? 60 : 52;

  while (i < n - Math.min(12, Math.floor(maxHold / 2))) {
    const p = closes[i];
    const atr = Math.max(atrs[i], p * 0.004);
    let trigger = false;

    if (mode === 'SHORT') {
      const fastMomentumPullback = e8[i] > e20[i] && p >= e20[i] * 0.99 && p <= e8[i] * 1.015 && rsis[i] <= 62;
      const meanReversionSnap = rsis[i] <= 34 && closes[i] > closes[i - 1];
      trigger = fastMomentumPullback || meanReversionSnap;
    } else if (mode === 'MEDIUM') {
      const trendOk = p >= e50[i] * 0.985 && e20[i] >= e50[i] * 0.992;
      const dipOk = rsis[i] >= 33 && rsis[i] <= 57 && p <= e20[i] * 1.025;
      const divergedBounce = rsis[i] <= 32 && closes[i] > candles[i].open;
      trigger = (trendOk && dipOk) || divergedBounce;
    } else {
      const macroSlice = closes.slice(Math.max(0, i - 100), i + 1);
      const smaMacro = macroSlice.reduce((a, b) => a + b, 0) / macroSlice.length;
      const aboveMacroDip = p >= smaMacro * 0.97 && rsis[i] <= 50;
      const deepValueBounce = p <= smaMacro * 0.92 && rsis[i] <= 36 && closes[i] > closes[i - 1];
      trigger = aboveMacroDip || deepValueBounce;
    }

    if (trigger) {
      const sl = p - atr * slMult;
      const tp = p + atr * tpMult;
      const risk = Math.max(p - sl, 1e-6);
      let outcomeR: number | null = null;
      let exitBar = i + 1;

      for (let j = i + 1; j < Math.min(n, i + maxHold); j++) {
        exitBar = j;
        if (lows[j] <= sl) {
          outcomeR = -1.0;
          break;
        }
        if (highs[j] >= tp) {
          outcomeR = (tp - p) / risk;
          break;
        }
      }
      if (outcomeR === null) {
        outcomeR = (closes[exitBar] - p) / risk;
      }
      trades += 1;
      if (outcomeR > 0) wins += 1;
      totalR += outcomeR;
      i = exitBar + (mode === 'SHORT' ? 1 : 2);
    } else {
      i += 1;
    }
  }

  if (trades < 3) return null;
  return {
    trades,
    winRatePct: Math.round((wins / trades) * 100),
    expectancyR: Number((totalR / trades).toFixed(2)),
  };
}

function pstdev(values: number[]): number {
  if (values.length <= 1) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return Math.sqrt(variance);
}

function computeBollinger(
  closes: number[],
  period = 20
): [number, number, number, number, number] {
  if (closes.length < 5) {
    const c = closes[closes.length - 1] ?? 0;
    return [c, c, c, 0.5, 0];
  }
  const w = closes.length >= period ? closes.slice(-period) : closes;
  const mid = w.reduce((a, b) => a + b, 0) / w.length;
  const std = pstdev(w);
  const upper = mid + 2 * std;
  const lower = mid - 2 * std;
  const bandW = mid > 0 ? ((upper - lower) / mid) * 100 : 0;
  const pctB = upper > lower ? (closes[closes.length - 1] - lower) / (upper - lower) : 0.5;
  return [upper, mid, lower, pctB, bandW];
}

function linearRegressionSlopeR2(values: number[]): [number, number] {
  const n = values.length;
  if (n < 5) return [0, 0];
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  if (meanY === 0) return [0, 0];
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    const dy = values[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return [0, 0];
  const slope = num / denX;
  const r2 = (num * num) / (denX * denY);
  const slopePct = (slope / meanY) * 100;
  return [slopePct, r2];
}

/**
 * Pure Price-Action & Volume Impulse Signals (candle-free terminology matching real-time curve).
 */
function detectPriceActionSignals(
  candles: RawCandle[],
  vwap20: number | null
): Array<[string, string, number]> {
  if (candles.length < 4) return [];
  const out: Array<[string, string, number]> = [];
  const c1 = candles[candles.length - 3];
  const c2 = candles[candles.length - 2];
  const c3 = candles[candles.length - 1];

  const r3 = Math.max(c3.high - c3.low, 1e-9);
  const closePos3 = (c3.close - c3.low) / r3; // 0 = closed at low, 1 = closed at high
  const net3DayPct = c1.open > 0 ? ((c3.close - c1.open) / c1.open) * 100 : 0;

  if (c3.close > c2.close && c2.close > c1.close && closePos3 >= 0.68 && net3DayPct >= 1.2) {
    out.push(['แรงซื้อดันราคาปิดระดับสูงต่อเนื่อง', 'โมเมนตัมฝั่งซื้อคุมทิศทาง 3 วันติด', 6]);
  } else if (c3.close < c2.close && c2.close < c1.close && closePos3 <= 0.32 && net3DayPct <= -1.2) {
    out.push(['แรงขายกดดันราคาปิดใกล้โลว์ต่อเนื่อง', 'แรงขายยังคุมตลาด ควรรอดูฐาน', -6]);
  }

  if (vwap20 && c2.close < vwap20 && c3.close > vwap20 * 1.001) {
    out.push(['ราคาตัดกลับยืนเหนือ VWAP 20D', 'ต้นทุนเฉลี่ยสถาบันระยะสั้นเปลี่ยนเป็นแนวรับ', 6]);
  } else if (vwap20 && c2.close > vwap20 && c3.close < vwap20 * 0.999) {
    out.push(['ราคาหลุดต่ำกว่า VWAP 20D', 'แรงซื้อระยะสั้นต่ำกว่าต้นทุนเฉลี่ยรอบ 20 วัน', -5]);
  }

  if (closePos3 >= 0.78 && c3.low < c2.low && c3.close > c2.high) {
    out.push(['ดีดกลับแรงจากจุดต่ำสุด (Demand Rejection)', 'มีแรงช้อนรับกลับขึ้นปิดเหนือจุดสูงวันก่อน', 7]);
  } else if (closePos3 <= 0.22 && c3.high > c2.high && c3.close < c2.low) {
    out.push(['แรงขายสวนจากยอดสูง (Supply Rejection)', 'ราคาถูกกดปิดต่ำกว่าโลว์วันก่อน', -7]);
  }

  return out.slice(0, 2);
}

function fmtPrice(
  val: number,
  currency: string,
  category: string,
  symbol: string,
  decimals: number
): string {
  if (category === 'FOREX') {
    const prefix = symbol.toUpperCase().endsWith('THB') ? '฿' : '';
    const formatted = Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return val < 0 ? `-${prefix}${formatted}` : `${prefix}${formatted}`;
  }
  const sym = currency === 'THB' ? '฿' : '$';
  const formatted = Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return val < 0 ? `-${sym}${formatted}` : `${sym}${formatted}`;
}

/**
 * 100% Standalone Institutional-Grade Quant & Chart AI Analyst Engine (Zero API Key / Zero Server).
 * Combines ADX/DI regime detection, Fractal Swing Pivots, Volume Profile POC/VA, CMF smart-money flow,
 * StochRSI, RSI Divergence, Walk-Forward Historical Backtest Win-Rate, and Positive-Expectancy R:R gating.
 */
export function runOnDeviceAIAnalyst(payload: {
  item: UniverseAssetItem;
  candles: RawCandle[];
  news: NewsArticleItem[];
  holders: InstitutionalReport;
  marketSnapshot?: MarketDetailSnapshot | null;
}): AIAnalysisReport {
  const { item, news = [], holders, marketSnapshot } = payload;
  const rawCandles = payload.candles || [];
  const symbol = item.symbol || 'N/A';
  const category = item.category || '';
  const isForex = category === 'FOREX';
  const isCrypto = category === 'CRYPTO';
  const isGold = category === 'GOLD';
  const isEtf = category === 'US_ETF';
  const displaySym =
    isForex && symbol.length === 6 ? `${symbol.slice(0, 3)}/${symbol.slice(3)}` : symbol;
  const name = item.name || displaySym;
  const currency = item.currency || 'USD';
  let price = safeNum(item.price, 0) || 0;
  const pxDec =
    typeof item.priceDecimals === 'number'
      ? item.priceDecimals
      : isForex
      ? symbol.toUpperCase().endsWith('JPY')
        ? 3
        : Math.abs(price) >= 500
        ? 0
        : Math.abs(price) >= 20
        ? 2
        : 4
      : 2;
  const pipSize =
    safeNum(item.pipSize, symbol.toUpperCase().endsWith('JPY') ? 0.01 : 0.0001) || 0.0001;
  const fp = (v: number) => fmtPrice(v, currency, category, symbol, pxDec);
  const changePct = safeNum(item.changePercent, 0) || 0;
  const sig = item.signal;

  // Sanitize candles & drop flat-duplicate trailing bar
  const candles: RawCandle[] = [];
  for (const c of rawCandles) {
    const cl = safeNum(c.close);
    if (cl === null || cl <= 0) continue;
    const op = safeNum(c.open, cl) || cl;
    const hi = safeNum(c.high, Math.max(op, cl)) || Math.max(op, cl);
    const lo = safeNum(c.low, Math.min(op, cl)) || Math.min(op, cl);
    const vol = safeNum(c.volume, 0) || 0;
    candles.push({
      time: c.time || 0,
      dateStr: c.dateStr || '',
      open: op,
      high: hi,
      low: lo,
      close: cl,
      volume: vol,
    });
  }

  while (candles.length >= 2) {
    const lastC = candles[candles.length - 1];
    const prevC = candles[candles.length - 2];
    const isFlat =
      Math.abs(lastC.high - lastC.low) < 1e-9 && Math.abs(lastC.open - lastC.close) < 1e-9;
    const sameAsPrev = Math.abs(lastC.close - prevC.close) < 1e-9;
    if (isFlat && sameAsPrev && lastC.volume === 0) candles.pop();
    else break;
  }

  if (price <= 0 && candles.length > 0) {
    price = candles[candles.length - 1].close;
  } else if (price > 0 && candles.length > 0) {
    const lastC = candles[candles.length - 1];
    if (Math.abs(lastC.close - price) > 1e-6) {
      lastC.close = price;
      if (price > lastC.high) lastC.high = price;
      if (price < lastC.low) lastC.low = price;
    }
  }

  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const vols = candles.map((c) => c.volume);

  const hasCandles = closes.length >= 20;
  let e8: number;
  let e20: number;
  let e50: number;
  let s200: number;
  let s200Prev20: number;
  let rsi14: number;
  let stochRsi = 50;
  let macdH: number;
  let macdPrevH: number;
  let bbWidth: number;
  let atr14: number;
  let atrExpansionRatio = 1.0;
  let chop14 = 50;
  let effRatio14 = 0.35;
  let vwap20: number | null = null;
  let obvSlope14 = 0;
  let zShort = 0;
  let zMed = 0;
  let zLong = 0;
  let slope20: number;
  let r2_20: number;
  let volRatio: number;
  let accRatio: number;
  let cmf20 = 0;
  let adxData = { adx: 20, plusDi: 20, minusDi: 20 };
  let high20: number;
  let low20: number;
  let ddFrom60h: number;
  let annVol: number;
  let rsiDiv: 'BULLISH' | 'BEARISH' | null = null;

  if (hasCandles) {
    const e8Arr = emaSeries(closes, 8);
    const e20Arr = emaSeries(closes, 20);
    const e50Arr = emaSeries(closes, 50);
    e8 = e8Arr[e8Arr.length - 1];
    e20 = e20Arr[e20Arr.length - 1];
    e50 = e50Arr[e50Arr.length - 1];
    const fallbackEma = emaSeries(closes, Math.min(closes.length, 100));
    s200 = sma(closes, 200) ?? fallbackEma[fallbackEma.length - 1];
    s200Prev20 =
      closes.length >= 220
        ? sma(closes.slice(0, -20), 200) ?? s200
        : fallbackEma[Math.max(0, fallbackEma.length - 21)];
    const rsis = computeRsi(closes, 14);
    rsi14 = rsis[rsis.length - 1];
    stochRsi = computeStochRsi(rsis, 14);
    [, , macdH, macdPrevH] = computeMacd(closes);
    [, , , , bbWidth] = computeBollinger(closes, 20);
    const atrArr = computeAtrSeries(highs, lows, closes, 14);
    atr14 = atrArr[atrArr.length - 1] || 0;
    if (atrArr.length >= 25) {
      const sortedAtrs = [...atrArr.slice(-45, -1)].sort((a, b) => a - b);
      const medAtr = sortedAtrs[Math.floor(sortedAtrs.length / 2)] || atr14;
      atrExpansionRatio = medAtr > 1e-9 ? atr14 / medAtr : 1.0;
    }
    adxData = computeAdx(highs, lows, closes, 14);
    chop14 = computeChoppiness(highs, lows, closes, 14);
    effRatio14 = computeEfficiencyRatio(closes, 14);
    vwap20 = computeRollingVwap(candles, 20);
    obvSlope14 = isForex ? 0 : computeObvSlope(candles, 14);
    zShort = computeRollingZScore(closes, 10);
    zMed = computeRollingZScore(closes, 40);
    zLong = computeRollingZScore(closes, Math.min(200, closes.length));
    cmf20 = isForex ? 0 : computeCmf(candles, 20);
    [slope20, r2_20] = linearRegressionSlopeR2(closes.slice(-20));

    const validVols = vols.slice(-21, -1).filter((v) => v > 0);
    const avgVol20 = validVols.length ? validVols.reduce((a, b) => a + b, 0) / validVols.length : 0;
    const latestVol = vols[vols.length - 1] || 0;
    volRatio = avgVol20 > 0 && latestVol > 0 ? latestVol / avgVol20 : 1;

    let upVol = 0;
    let dnVol = 0;
    for (let i = Math.max(1, candles.length - 10); i < candles.length; i++) {
      if (candles[i].close >= candles[i - 1].close) upVol += candles[i].volume;
      else dnVol += candles[i].volume;
    }
    accRatio = upVol + dnVol > 0 ? upVol / Math.max(dnVol, 1) : 1;

    high20 = Math.max(...highs.slice(-20));
    low20 = Math.min(...lows.slice(-20));
    const high60 = Math.max(...(highs.length >= 60 ? highs.slice(-60) : highs));
    ddFrom60h = high60 > 0 ? ((price - high60) / high60) * 100 : 0;

    const rets: number[] = [];
    for (let i = Math.max(1, closes.length - 30); i < closes.length; i++) {
      if (closes[i - 1] > 0) rets.push((closes[i] - closes[i - 1]) / closes[i - 1]);
    }
    annVol = rets.length > 2 ? pstdev(rets) * Math.sqrt(252) * 100 : 25;

    if (closes.length >= 22 && rsis.length >= 22) {
      const prevMinP = Math.min(...closes.slice(-20, -6));
      const curMinP = Math.min(...closes.slice(-6));
      const prevMinR = Math.min(...rsis.slice(-20, -6));
      const curMinR = Math.min(...rsis.slice(-6));
      if (curMinP < prevMinP * 0.992 && curMinR > prevMinR + 3.2 && rsi14 < 50) {
        rsiDiv = 'BULLISH';
      }
      const prevMaxP = Math.max(...closes.slice(-20, -6));
      const curMaxP = Math.max(...closes.slice(-6));
      const prevMaxR = Math.max(...rsis.slice(-20, -6));
      const curMaxR = Math.max(...rsis.slice(-6));
      if (curMaxP > prevMaxP * 1.008 && curMaxR < prevMaxR - 3.2 && rsi14 > 58) {
        rsiDiv = 'BEARISH';
      }
    }
  } else {
    e8 = price;
    e20 = safeNum(sig?.ema20, price) || price;
    e50 = safeNum(sig?.ema50, price) || price;
    s200 = safeNum(sig?.sma200, price) || price;
    s200Prev20 = s200;
    rsi14 = safeNum(sig?.rsi14, 50) || 50;
    macdH = safeNum(sig?.macdHistogram, 0) || 0;
    macdPrevH = macdH;
    bbWidth = 8;
    atr14 = safeNum(sig?.atr14, price * 0.02) || price * 0.02;
    slope20 = price >= e20 ? 0.15 : -0.15;
    r2_20 = 0.4;
    volRatio = safeNum(sig?.volumeRatio, 1) || 1;
    accRatio = 1;
    high20 = price * 1.05;
    low20 = price * 0.95;
    ddFrom60h = 0;
    annVol = 26;
  }

  const safeAtr = Math.max(atr14, price * (isForex ? 0.0035 : 0.012));
  const extFromEma20Atr = (price - e20) / Math.max(safeAtr, 1e-6);

  // Market Regime Classification Engine (ADX + Choppiness + ATR Expansion Shock)
  const isStrongUptrend = adxData.adx >= 22 && adxData.plusDi > adxData.minusDi;
  const isStrongDowntrend = adxData.adx >= 22 && adxData.minusDi > adxData.plusDi;
  const isVolShock = atrExpansionRatio >= 1.65 || annVol >= (isForex ? 22 : isCrypto ? 95 : 58);
  const isChoppyRange = chop14 >= 58 || adxData.adx < 18;
  const isTrendingClean = !isChoppyRange && (chop14 <= 44 || adxData.adx >= 24);

  const regimeCode: MarketRegimeCode = isVolShock
    ? 'HIGH_VOL_STRESS'
    : isTrendingClean
    ? 'TRENDING'
    : isChoppyRange
    ? 'RANGING'
    : 'TRANSITION';

  const regimeLabelThai =
    regimeCode === 'HIGH_VOL_STRESS'
      ? `ผันผวนสูงผิดปกติ (ATR ${atrExpansionRatio.toFixed(1)}x)`
      : regimeCode === 'TRENDING'
      ? isStrongUptrend
        ? `เทรนด์ขาขึ้นชัด (ADX ${Math.round(adxData.adx)})`
        : isStrongDowntrend
        ? `เทรนด์ขาลงชัด (ADX ${Math.round(adxData.adx)})`
        : `มีแนวโน้มชัด (CHOP ${chop14.toFixed(0)})`
      : regimeCode === 'RANGING'
      ? `ไซด์เวย์แกว่งในกรอบ (CHOP ${chop14.toFixed(0)})`
      : `ช่วงเปลี่ยนผ่าน / สะสมพลัง`;

  // Real Event & Surprise Guards (Next Earnings Proximity + Quarterly EPS Beat Streak)
  const nowSec = Math.floor(Date.now() / 1000);
  const earningsDaysAway =
    !isForex && item.nextEarningsTs && item.nextEarningsTs > nowSec
      ? Math.max(0, Math.round((item.nextEarningsTs - nowSec) / 86400))
      : null;
  const isNearEarnings = earningsDaysAway !== null && earningsDaysAway <= 10;

  const epsHistory = (marketSnapshot?.quarterlyEps || []).filter(
    (q) => q.type === 'PreviousQuarter' && q.earnings !== null && q.consensus !== null
  );
  let epsBeatStreak = 0;
  for (let qi = epsHistory.length - 1; qi >= 0; qi--) {
    const q = epsHistory[qi];
    if ((q.earnings as number) > (q.consensus as number)) {
      if (epsBeatStreak < 0) break;
      epsBeatStreak += 1;
    } else if ((q.earnings as number) < (q.consensus as number)) {
      if (epsBeatStreak > 0) break;
      epsBeatStreak -= 1;
    } else {
      break;
    }
  }

  // Structural Pivots + Volume Profile POC + Independent 3-Horizon Walk-Forward Backtests
  const struct = hasCandles
    ? detectStructuralLevels(candles, price)
    : { swingSupports: [], swingResistances: [], poc: null, val: null, vah: null, structureBias: 'NEUTRAL' as const };
  const shortBt = hasCandles ? runHorizonBacktest(candles, 'SHORT') : null;
  const medBt = hasCandles ? runHorizonBacktest(candles, 'MEDIUM') : null;
  const longBt = hasCandles ? runHorizonBacktest(candles, 'LONG') : null;

  const priceActionSignals = hasCandles ? detectPriceActionSignals(candles, vwap20) : [];
  const chartPatterns: string[] = [];
  let techScore = 50;

  // 1. Structural Trend, Choppiness & Multi-EMAs Scoring
  if (price > e20 && e20 > e50) {
    techScore += isStrongUptrend ? 20 : 15;
    chartPatterns.push(
      isStrongUptrend ? `ขาขึ้นแข็งแกร่ง (ADX ${Math.round(adxData.adx)})` : 'โครงสร้างขาขึ้น (EMA20 > EMA50)'
    );
  } else if (price > e50) {
    techScore += 8;
    chartPatterns.push('ยืนเหนือเส้น EMA50');
  } else if (price < e20 && e20 < e50) {
    techScore -= isStrongDowntrend ? 20 : 15;
    chartPatterns.push(
      isStrongDowntrend ? `ขาลงแรง (ADX ${Math.round(adxData.adx)})` : 'โครงสร้างขาลง (ต่ำกว่า EMA20/50)'
    );
  } else {
    techScore -= 4;
  }

  if (struct.structureBias === 'BOS_BULL') {
    techScore += 6;
    chartPatterns.push('ยก High ยก Low (BOS ขาขึ้น)');
  } else if (struct.structureBias === 'BOS_BEAR') {
    techScore -= 6;
  }

  if (s200 > 0) {
    techScore += price > s200 ? 8 : -8;
    if (s200 > s200Prev20 * 1.003) techScore += 3;
  }
  if (slope20 > 0.12 && r2_20 >= 0.45) techScore += 6;
  else if (slope20 < -0.12 && r2_20 >= 0.45) techScore -= 6;
  if (effRatio14 >= 0.48 && price > e20) techScore += 4;

  // Anti-chasing penalty if overextended > 2.1 ATR or Z > 1.9
  if (extFromEma20Atr > 2.15 || zShort > 1.9) {
    techScore -= 8;
    chartPatterns.push('ราคาวิ่งตึงห่างค่าเฉลี่ยมาก (ระวังย่อ)');
  } else if (price >= e50 && extFromEma20Atr >= -0.8 && extFromEma20Atr <= 0.7) {
    techScore += 7;
    chartPatterns.push('ย่อทดสอบโซนรับ EMA20');
  }

  if (hasCandles) {
    if (price >= high20 * 0.992 && adxData.plusDi > adxData.minusDi) {
      chartPatterns.push('Breakout จุดสูงสุด 20 วัน');
      techScore += 5;
    }
    if (bbWidth < 6.5) chartPatterns.push('Bollinger Squeeze (บีบตัวรอระเบิด)');
    if (rsiDiv === 'BULLISH') {
      chartPatterns.push('Bullish RSI Divergence');
      techScore += 9;
    } else if (rsiDiv === 'BEARISH') {
      chartPatterns.push('Bearish RSI Divergence');
      techScore -= 9;
    }
  }

  for (const [patName, , delta] of priceActionSignals) {
    chartPatterns.push(patName);
    techScore += delta;
  }
  techScore = clamp(Math.round(techScore), 15, 96);

  // 2. Momentum, Z-Score & Institutional Flow (CMF + OBV Slope + RVOL)
  let momScore = 50;
  if (rsi14 >= 42 && rsi14 <= 64) momScore += 12;
  else if (rsi14 >= 30 && rsi14 < 42) momScore += 8;
  else if (rsi14 < 30) {
    momScore += 6;
    chartPatterns.push(`RSI ขายมากเกินไป (${rsi14.toFixed(0)})`);
  } else if (rsi14 > 72) {
    momScore -= 14;
    chartPatterns.push(`RSI ตึงตัว (${rsi14.toFixed(0)})`);
  }

  if (stochRsi <= 22 && (price >= e50 || isChoppyRange)) momScore += 6;
  else if (stochRsi >= 88 && rsi14 >= 66) momScore -= 6;

  if (macdH > 0 && macdH >= macdPrevH) momScore += 13;
  else if (macdH > 0) momScore += 6;
  else if (macdH < 0 && macdH > macdPrevH) momScore += 5;
  else momScore -= 11;

  if (!isForex) {
    if (cmf20 >= 0.08) {
      momScore += 7;
      chartPatterns.push('กระแสเงินทุนไหลเข้า (CMF+)');
    } else if (cmf20 <= -0.1) {
      momScore -= 7;
    }
    if (obvSlope14 >= 0.25) momScore += 5;
    else if (obvSlope14 <= -0.25) momScore -= 5;
    if (volRatio >= 1.4 && changePct > 0) momScore += 7;
    else if (volRatio >= 1.4 && changePct < 0) momScore -= 7;
  }
  if (accRatio >= 1.35) momScore += 5;
  else if (accRatio <= 0.72) momScore -= 5;
  momScore = clamp(Math.round(momScore), 15, 96);

  // 3. Dedicated Asset-Class Macro / Fundamental / Quality Engine (using Net Margin, 52W, EPS Beats!)
  const pe = safeNum(item.peRatio);
  const divY = safeNum(item.divYield);
  const roe = safeNum(item.roe);
  const netMargin = safeNum(item.netMargin);
  const revG = safeNum(item.revenueGrowthYoY);
  const dte = safeNum(item.debtToEquity);
  const target1y = safeNum(item.targetPrice1Y);
  const lo52 = safeNum(item.low52w, 0) || 0;
  const hi52 = safeNum(item.high52w, 0) || 0;
  const range52PosPct =
    hi52 > lo52 && price > 0 ? clamp(((price - lo52) / (hi52 - lo52)) * 100, 0, 100) : null;
  const upsidePct = target1y && price > 0 ? ((target1y - price) / price) * 100 : null;
  const fxCarry = isForex ? getForexMacroCarry(symbol) : null;
  const fxClock = isForex ? getForexGlobalClockSummary() : null;

  let fundScore = 55;
  const fundNotes: string[] = [];

  if (isForex && fxCarry) {
    fundScore = fxCarry.carryScore;
    if (isStrongUptrend) fundScore += 8;
    else if (isStrongDowntrend) fundScore -= 8;
    if (fxClock?.isOverlap) {
      fundScore += 4;
      fundNotes.push(`สภาพคล่องสูง (${fxClock.activeZonesLabelThai})`);
    }
    fundNotes.push(fxCarry.noteThai);
    chartPatterns.push(
      fxCarry.rateDiff >= 0.75
        ? `Carry บวก (${fxCarry.base} > ${fxCarry.quote} +${fxCarry.rateDiff.toFixed(1)}%)`
        : fxCarry.rateDiff <= -0.75
        ? `Swap ลบ (${fxCarry.base} < ${fxCarry.quote})`
        : `นโยบาย ${fxCarry.base}/${fxCarry.quote} สมดุล`
    );
  } else if (isCrypto) {
    fundScore = 52;
    if (bbWidth < 7.5 && price >= e20) {
      fundScore += 14;
      fundNotes.push('Bollinger Squeeze บีบตัวรอเลือกทางฝั่งขึ้น (Breakout Setup)');
    }
    if (ddFrom60h <= -20 && rsi14 <= 46) {
      fundScore += 12;
      fundNotes.push(`ย่อฐานจาก High 60D (${ddFrom60h.toFixed(1)}%) เข้าโซนสะสมรอบใหม่`);
    } else if (ddFrom60h >= -3 && rsi14 >= 68) {
      fundScore -= 10;
    }
    if (accRatio >= 1.3 || volRatio >= 1.4) {
      fundScore += 8;
      fundNotes.push(`กระแสวอลุ่ม 24/7 สะสมเด่น (${accRatio.toFixed(2)}x)`);
    }
  } else if (isGold) {
    fundScore = 54;
    if (price > e50 && price >= s200) {
      fundScore += 12;
      fundNotes.push('โครงสร้างสินค้าโภคภัณฑ์แข็งแกร่งเหนือ EMA50/SMA200');
    }
    if (ddFrom60h <= -7 && rsi14 <= 45) {
      fundScore += 10;
      fundNotes.push(`ย่อพักฐานเข้าโซน Demand (${ddFrom60h.toFixed(1)}% จาก High)`);
    }
    if (struct.poc && price >= struct.poc * 0.985 && price <= struct.poc * 1.03) {
      fundScore += 6;
      fundNotes.push(`ยืนเหนือโซนสะสมหลัก POC ${fp(struct.poc)}`);
    }
  } else {
    if (pe !== null && pe > 0) {
      if (pe <= 16) {
        fundScore += 11;
        fundNotes.push(`P/E ${pe.toFixed(1)}x (มูลค่าคุ้มค่า)`);
      } else if (pe <= 30) {
        fundScore += 5;
        fundNotes.push(`P/E ${pe.toFixed(1)}x (ระดับเหมาะสม)`);
      } else if (pe > 55) {
        fundScore -= 8;
        fundNotes.push(`P/E ${pe.toFixed(1)}x (พรีเมียมสูง)`);
      } else {
        fundNotes.push(`P/E ${pe.toFixed(1)}x`);
      }
    }
    if (upsidePct !== null) {
      if (upsidePct >= 18) {
        fundScore += 12;
        fundNotes.push(`อัพไซด์เป้านักวิเคราะห์ +${upsidePct.toFixed(1)}%`);
      } else if (upsidePct >= 6) {
        fundScore += 6;
        fundNotes.push(`อัพไซด์เป้า 1 ปี +${upsidePct.toFixed(1)}%`);
      } else if (upsidePct < -5) {
        fundScore -= 9;
        fundNotes.push(`ราคาเกินเป้านักวิเคราะห์ (${upsidePct.toFixed(1)}%)`);
      }
    }
    if (roe !== null && roe >= 15) {
      fundScore += 7;
      fundNotes.push(`ROE แกร่ง ${roe.toFixed(1)}%`);
    }
    if (netMargin !== null) {
      if (netMargin >= 18) {
        fundScore += 6;
        fundNotes.push(`อัตรากำไรสุทธิสูง ${netMargin.toFixed(1)}%`);
      } else if (netMargin < 0) {
        fundScore -= 7;
      }
    }
    if (revG !== null) {
      if (revG >= 15) {
        fundScore += 7;
        fundNotes.push(`รายได้โต +${revG.toFixed(1)}% YoY`);
      } else if (revG < -5) {
        fundScore -= 7;
      }
    }
    if (epsBeatStreak >= 2) {
      fundScore += 6;
      fundNotes.push(`กำไรชนะคาดการณ์ ${epsBeatStreak} ไตรมาสติด`);
    } else if (epsBeatStreak <= -2) {
      fundScore -= 6;
      fundNotes.push(`กำไรต่ำกว่าคาด ${Math.abs(epsBeatStreak)} ไตรมาสติด`);
    }
    if (divY !== null && divY >= (isEtf ? 2.5 : 3.5)) {
      fundScore += 5;
      fundNotes.push(`ปันผลเด่น ${divY.toFixed(2)}%`);
    }
    if (range52PosPct !== null && range52PosPct <= 35 && (roe === null || roe >= 10)) {
      fundScore += 5;
    }
    if (isEtf && ddFrom60h <= -8 && price >= s200 * 0.96) {
      fundScore += 8;
      fundNotes.push('จังหวะย่อ DCA ดัชนีระยะยาว');
    }
    if (dte !== null && dte > 180) fundScore -= 6;
  }
  fundScore = clamp(Math.round(fundScore), 20, 96);

  // 4. News Sentiment & Institutional Flow
  const posNews = news.filter((n) => n.sentiment === 'POSITIVE');
  const negNews = news.filter((n) => n.sentiment === 'NEGATIVE');
  const gurus = holders?.gurus || [];
  const insts = holders?.topInstitutions || [];
  const guruUp = gurus.filter((g) => g.changeDirection === 'UP').length;
  const guruDn = gurus.filter((g) => g.changeDirection === 'DOWN').length;

  let sentScore = 55;
  sentScore += Math.min(18, posNews.length * 6);
  sentScore -= Math.min(18, negNews.length * 6);
  sentScore += (guruUp - guruDn) * 6;
  if (item.tvRecommend !== null) sentScore += Math.round(clamp(item.tvRecommend, -1, 1) * 5);
  sentScore = clamp(Math.round(sentScore), 20, 95);

  const edgeDeltaFor = (bt: { winRatePct: number; expectancyR: number } | null) => {
    if (!bt) return 0;
    if (bt.expectancyR >= 0.4 && bt.winRatePct >= 55) return 5;
    if (bt.expectancyR <= -0.25 && bt.winRatePct < 42) return -5;
    return 0;
  };
  const edgeDelta = edgeDeltaFor(medBt);

  // Regime-Adaptive Composite Weighting
  const techW = isTrendingClean ? 0.42 : isChoppyRange ? 0.30 : 0.36;
  const momW = isTrendingClean ? 0.28 : isChoppyRange ? 0.36 : 0.26;
  const fundW = isForex ? 0.14 : isCrypto ? 0.10 : isGold ? 0.16 : isEtf ? 0.28 : 0.24;
  const sentW = Math.max(0.08, 1 - techW - momW - fundW);

  const rawWeightedConviction =
    techScore * techW + momScore * momW + fundScore * fundW + sentScore * sentW;
  const conviction = clamp(Math.round(rawWeightedConviction) + edgeDelta, 18, 96);

  // 5. Structural Pivot & Volume-Profile Anchored Entry / SL / TP1 / TP2
  const rPx = (v: number) => Number(v.toFixed(pxDec));
  const minFloor = pxDec >= 4 ? 0.0001 : 0.01;

  const nearestSwingSup = struct.swingSupports[0] ?? low20;
  const deeperSwingSup = struct.swingSupports[1] ?? Math.min(nearestSwingSup - safeAtr * 1.2, low20);
  const nearestSwingRes = struct.swingResistances[0] ?? high20;
  const higherSwingRes = struct.swingResistances[1] ?? Math.max(nearestSwingRes + safeAtr * 1.8, high20);

  const demandCandidates = [nearestSwingSup, e20, vwap20, struct.poc, struct.val].filter(
    (v): v is number => v !== null && v > price * 0.84 && v <= price * 1.005
  );
  const bestDemand = demandCandidates.length
    ? Math.max(...demandCandidates)
    : price - safeAtr * 0.7;

  // Volatility & Event Risk Scaling (Quarter-Kelly Capital Allocation)
  const riskScaleFactor =
    isVolShock || isNearEarnings ? 0.55 : isChoppyRange ? 0.75 : isTrendingClean ? 1.0 : 0.85;
  const riskMultiplierNoteThai = isNearEarnings
    ? `ใกล้งบใน ${earningsDaysAway} วัน (ลดขนาดไม้ 0.5x)`
    : isVolShock
    ? `ผันผวนสูงผิดปกติ (ลดขนาดไม้ 0.55x)`
    : isChoppyRange
    ? `ตลาดไซด์เวย์ (ลดขนาดไม้ 0.75x)`
    : `สภาวะปกติ (ขนาดไม้ 1.0x)`;

  const computeSuggestedAllocPct = (
    action: SignalAction,
    score: number,
    rr: number,
    bt: { winRatePct: number } | null
  ): number => {
    if (action === 'EXIT') return 0;
    const winP = bt ? clamp(bt.winRatePct / 100, 0.35, 0.78) : clamp(score / 100, 0.42, 0.72);
    const fullKelly = winP - (1 - winP) / Math.max(rr, 0.8);
    const quarterKelly = Math.max(0.02, fullKelly * 0.28) * riskScaleFactor;
    const basePct = action === 'WAIT' ? quarterKelly * 0.7 : quarterKelly;
    return clamp(Math.round(basePct * 100), 2, 18);
  };

  // Single-Source-of-Truth Institutional Plan Builder with Horizon-Specific Backtest & Kelly Sizing
  const buildInstitutionalPlan = (
    horizon: TradeHorizon,
    labelThai: string,
    timeframeHint: string,
    strategyTagThai: string,
    horizonBt: { trades: number; winRatePct: number; expectancyR: number } | null,
    hScore: number,
    rawAction: SignalAction,
    trendThai: string,
    hEntryLo: number,
    hEntryHi: number,
    rawTp1: number,
    rawTp2: number,
    rawSl: number,
    estimatedDurationThai: string,
    reasoningThai: string,
    buildCopy: (fin: {
      finalAction: SignalAction;
      eLo: number;
      eHi: number;
      tp1: number;
      tp2: number;
      sl: number;
      rr: number;
      slPips: number;
      tp1Pips: number;
    }) => { durationBasisThai: string; planStepsThai: string[] }
  ): TimeframeTradePlan => {
    const eLo = rPx(Math.max(minFloor, Math.min(hEntryLo, hEntryHi)));
    const eHi = rPx(Math.max(eLo + minFloor, Math.max(hEntryLo, hEntryHi)));

    // Anti-stop-hunt SL strictly below entry zone with volatility-adaptive clearance
    const slBuffer = horizon === 'SHORT' ? 0.45 : horizon === 'MEDIUM' ? 0.6 : 0.9;
    const slV = rPx(Math.max(minFloor, Math.min(rawSl, eLo - safeAtr * slBuffer)));
    const midEntry = (eLo + eHi) / 2;
    const initRef = rawAction === 'ENTRY' ? price : midEntry;

    const tp1MinAtr = horizon === 'SHORT' ? 0.7 : horizon === 'MEDIUM' ? 0.95 : 1.8;
    const tp1V = rPx(Math.max(rawTp1, initRef + safeAtr * tp1MinAtr));
    const tp2V = rPx(Math.max(rawTp2, tp1V + safeAtr * (horizon === 'LONG' ? 2.5 : 1.1)));

    const initRisk = Math.max(minFloor, initRef - slV);
    const initRr = Number((Math.max(minFloor, tp1V - initRef) / initRisk).toFixed(2));

    // Honest Multi-Gate Quality Filter
    let finalAction: SignalAction = rawAction;
    if (finalAction === 'ENTRY') {
      const blockedByDowntrend = isStrongDowntrend && rsiDiv !== 'BULLISH' && horizon !== 'LONG';
      const blockedByOverext = extFromEma20Atr > 2.1 || rsi14 >= 69 || zShort > 2.05;
      const blockedByRr = initRr < 1.45;
      const blockedByEarnings = horizon === 'SHORT' && earningsDaysAway !== null && earningsDaysAway <= 3;
      if (blockedByDowntrend || blockedByOverext || blockedByRr || blockedByEarnings) {
        finalAction = 'WAIT';
      }
    }

    const finalRef = finalAction === 'ENTRY' ? price : midEntry;
    const finalRisk = Math.max(minFloor, finalRef - slV);
    const hRr = Number((Math.max(minFloor, tp1V - finalRef) / finalRisk).toFixed(2));

    const slPips = isForex
      ? Math.max(8, Math.round(Math.abs(finalRef - slV) / Math.max(pipSize, 1e-6)))
      : 0;
    const tp1Pips = isForex
      ? Math.max(12, Math.round(Math.abs(tp1V - finalRef) / Math.max(pipSize, 1e-6)))
      : 0;

    const actionLabelThai =
      finalAction === 'ENTRY'
        ? 'เข้าซื้อสะสมได้'
        : finalAction === 'WAIT'
        ? 'รอจังหวะย่อรับ'
        : 'ชะลอ / ระวังแรงขาย';

    const { durationBasisThai, planStepsThai } = buildCopy({
      finalAction,
      eLo,
      eHi,
      tp1: tp1V,
      tp2: tp2V,
      sl: slV,
      rr: hRr,
      slPips,
      tp1Pips,
    });

    const invalidationThai =
      finalAction === 'EXIT'
        ? `แนวโน้มจะเริ่มฟื้นตัวก็ต่อเมื่อกลับมายืนเหนือ ${fp(tp1V)} ได้ชัดเจน (ระวังหลุดแนวรับ ${fp(slV)})`
        : `ยกเลิกแผนทันทีหากราคาปิดหลุดแนวตัดขาดทุน ${fp(slV)}`;

    const suggestedAllocPct = computeSuggestedAllocPct(finalAction, hScore, hRr, horizonBt);

    return {
      horizon,
      labelThai,
      timeframeHint,
      action: finalAction,
      actionLabelThai,
      convictionScore: clamp(Math.round(hScore), 15, 96),
      trendThai,
      entryLow: eLo,
      entryHigh: eHi,
      takeProfit1: tp1V,
      takeProfit2: tp2V,
      stopLoss: slV,
      riskReward: hRr,
      estimatedDurationThai,
      durationBasisThai,
      invalidationThai,
      reasoningThai,
      planStepsThai,
      strategyTagThai,
      winRatePct: horizonBt?.winRatePct ?? null,
      expectancyR: horizonBt?.expectancyR ?? null,
      backtestTrades: horizonBt?.trades,
      suggestedAllocPct,
      riskMultiplierNoteThai,
    };
  };

  const atrPips = isForex ? Math.round(atr14 / Math.max(pipSize, 1e-6)) : 0;

  // ════════════════════════════════════════════════════════════════
  // 1) SHORT-TERM ENGINE (1D – 1M): Regime-Switching Mean-Reversion vs Momentum Breakout
  // Uses EMA8/EMA20, Rolling VWAP, Z-Score (10D), Choppiness(14), StochRSI & RVOL
  // ════════════════════════════════════════════════════════════════
  const shortReversionEdge =
    isChoppyRange && zShort <= -0.9 && stochRsi <= 32 ? 12 : isChoppyRange && zShort >= 1.3 ? -10 : 0;
  const shortMomentumEdge =
    !isChoppyRange && e8 > e20 && vwap20 && price > vwap20 ? 10 : e8 < e20 ? -8 : 0;
  const shortScore = clamp(
    Math.round(momScore * 0.56 + techScore * 0.44 + shortReversionEdge + shortMomentumEdge) +
      edgeDeltaFor(shortBt),
    18,
    95
  );
  const shortStrategyTag =
    isVolShock
      ? 'คุมความผันผวน (Volatility Guard)'
      : isChoppyRange
      ? 'Mean-Reversion เด้งกรอบแนวรับ'
      : e8 > e20 && volRatio >= 1.2
      ? 'Momentum Breakout & VWAP'
      : 'Tactical Swing (EMA8/21 + Z-Score)';

  const shortRawAction: SignalAction =
    rsi14 >= 72 || zShort >= 2.1 || (isStrongDowntrend && rsiDiv !== 'BULLISH' && rsi14 > 40) || shortScore < 42
      ? 'EXIT'
      : shortScore >= 64 &&
        ((isChoppyRange && (zShort <= -0.8 || stochRsi <= 30)) ||
          (!isChoppyRange && (price >= e20 * 0.988 || rsiDiv === 'BULLISH')))
      ? 'ENTRY'
      : 'WAIT';

  const shortTrend = isChoppyRange
    ? `แกว่งในกรอบ (Z=${zShort >= 0 ? '+' : ''}${zShort.toFixed(1)})`
    : e8 > e20 && price >= (vwap20 || e20)
    ? `เร่งตัวระยะสั้นเหนือ EMA8/VWAP`
    : isStrongDowntrend
    ? `แรงขายกดดันระยะสั้น (ADX ${Math.round(adxData.adx)})`
    : 'พักตัวรอดูโมเมนตัม';

  const shortELo =
    shortRawAction === 'ENTRY'
      ? Math.max(bestDemand, price - safeAtr * 0.42)
      : Math.min(bestDemand, vwap20 || bestDemand, price - safeAtr * 0.45);
  const shortEHi =
    shortRawAction === 'ENTRY'
      ? price * (isForex ? 1.001 : 1.003)
      : Math.min(price * 0.996, Math.max(shortELo + safeAtr * 0.4, Math.min(e20, vwap20 || e20, price * 0.996)));
  const shortSl = Math.min(shortELo, nearestSwingSup) - safeAtr * (isVolShock ? 0.9 : 0.65);
  const shortTp1 = Math.max(nearestSwingRes, price + safeAtr * 1.35);
  const shortTp2 = Math.max(higherSwingRes, shortTp1 + safeAtr * 1.3);
  const sDist = Math.max(safeAtr, shortTp1 - (shortELo + shortEHi) / 2);
  const sDaysLo = clamp(Math.round(sDist / Math.max(safeAtr * 0.7, 1e-9)), 2, 6);
  const sDaysHi = clamp(Math.round(sDist / Math.max(safeAtr * 0.3, 1e-9)), sDaysLo + 2, 12);

  const shortPlan = buildInstitutionalPlan(
    'SHORT',
    isForex ? 'ระยะสั้น (M15–H1)' : 'ระยะสั้น (Tactical / Swing)',
    '1D – 1M',
    shortStrategyTag,
    shortBt,
    shortScore,
    shortRawAction,
    shortTrend,
    shortELo,
    shortEHi,
    shortTp1,
    shortTp2,
    shortSl,
    isForex ? `ประมาณ ${sDaysLo}–${sDaysHi} วัน` : `ประมาณ ${sDaysLo}–${sDaysHi} วันทำการ`,
    `กลยุทธ์ "${shortStrategyTag}" อิง EMA8 (${fp(e8)}), VWAP 20D (${fp(vwap20 || e20)}), Z-Score 10D (${zShort.toFixed(1)}) และ CHOP ${chop14.toFixed(0)}`,
    ({ finalAction, eLo, eHi, tp1, tp2, sl, slPips, tp1Pips }) => ({
      durationBasisThai: isForex
        ? `Forex ATR ~${atrPips} pips/วัน • ระยะ SL ~${slPips} pips / เป้า ~${tp1Pips} pips`
        : `อิงแนวรับ-แนวต้าน Swing ระยะสั้น • ATR ${fp(safeAtr)}/วัน • CHOP ${chop14.toFixed(0)}`,
      planStepsThai:
        finalAction === 'EXIT'
          ? [
              `โมเมนตัมระยะสั้นตึงตัวหรืออยู่ใต้ EMA8/VWAP — งดไล่ซื้อสวนจังหวะ`,
              `หากมีสถานะอยู่ เฝ้าระวังแนวรับตัดขาดทุน ${fp(sl)} อย่างเคร่งครัด`,
              `ถ้าราคาดีดเข้าใกล้แนวต้าน ${fp(tp1)} แนะนำทยอยล็อกกำไร/ลดความเสี่ยง`,
            ]
          : finalAction === 'WAIT'
          ? [
              `ตั้งจุดรอรับในโซนได้เปรียบ ${fp(eLo)} – ${fp(eHi)} (ใกล้แนวรับ/VWAP)`,
              `เมื่อได้ของแล้ว ตั้งเป้าทำกำไรแรกที่ ${fp(tp1)} และเป้าถัดไป ${fp(tp2)}`,
              `คุมขาดทุนไม่เกิน ${fp(sl)}${isForex ? ` (~${slPips} pips)` : ''} ทันทีเมื่อหลุดฐาน`,
            ]
          : [
              `ทยอยเข้าตามแผนระยะสั้นในโซน ${fp(eLo)} – ${fp(eHi)}`,
              `ล็อกกำไร 50% เมื่อถึง ${fp(tp1)}${isForex ? ` (+${tp1Pips} pips)` : ''} แล้วขยับ SL มาที่จุดคุ้มทุน`,
              `ตัดขาดทุนอัตโนมัติหากปิดต่ำกว่า ${fp(sl)}${isForex ? ` (~${slPips} pips)` : ''}`,
            ],
    })
  );

  // ════════════════════════════════════════════════════════════════
  // 2) MEDIUM-TERM ENGINE (3M – 1Y): Structure BOS + Volume Profile POC + CMF/OBV + Earnings Beats
  // ════════════════════════════════════════════════════════════════
  const medFlowBonus =
    (cmf20 >= 0.08 ? 5 : cmf20 <= -0.08 ? -5 : 0) +
    (obvSlope14 >= 0.25 ? 4 : obvSlope14 <= -0.25 ? -4 : 0) +
    (epsBeatStreak >= 2 ? 4 : epsBeatStreak <= -2 ? -4 : 0) -
    (isNearEarnings ? 4 : 0);
  const medScore = clamp(Math.round(conviction + medFlowBonus), 18, 96);
  const medStrategyTag = isNearEarnings
    ? `ระวังผันผวนก่อนงบ (${earningsDaysAway} วัน)`
    : struct.structureBias === 'BOS_BULL' && cmf20 > 0
    ? 'Break of Structure + เงินทุนไหลเข้า'
    : 'Swing Structure & Volume POC';

  const medRawAction: SignalAction =
    rsi14 >= 72 || (price < e50 && price < s200 && medScore < 44) || medScore < 40
      ? 'EXIT'
      : medScore >= 64
      ? 'ENTRY'
      : 'WAIT';
  const medTrend =
    price > e20 && e20 > e50
      ? `ขาขึ้นชัดเจน (ADX ${Math.round(adxData.adx)})`
      : price >= s200
      ? 'ย่อพักตัวในกรอบขาขึ้นใหญ่'
      : 'อ่อนแรงใต้เส้นค่าเฉลี่ยหลัก';

  const medELo = bestDemand;
  const medEHi =
    medRawAction === 'ENTRY'
      ? Math.max(medELo + safeAtr * 0.4, price * (isForex ? 1.001 : 1.004))
      : Math.min(price * 0.995, Math.max(medELo + safeAtr * 0.65, Math.min(e20, price * 0.995)));
  const medSl = Math.min(medELo, deeperSwingSup) - safeAtr * (isNearEarnings ? 1.1 : 0.9);
  const medTp1 = Math.max(nearestSwingRes, price + safeAtr * 2.2);
  const medTp2 = Math.max(higherSwingRes, medTp1 + safeAtr * 2.0);
  const mDist = Math.max(safeAtr * 2.0, medTp1 - (medELo + medEHi) / 2);
  const mWeeksLo = clamp(Math.round(mDist / Math.max(safeAtr * 0.4, 1e-9) / 5), 2, 6);
  const mWeeksHi = clamp(Math.round(mDist / Math.max(safeAtr * 0.18, 1e-9) / 5), mWeeksLo + 2, 14);

  const medPlan = buildInstitutionalPlan(
    'MEDIUM',
    isForex ? 'ระยะกลาง (H4 – D1)' : 'ระยะกลาง (Swing / Position)',
    '3M – 1Y',
    medStrategyTag,
    medBt,
    medScore,
    medRawAction,
    medTrend,
    medELo,
    medEHi,
    medTp1,
    medTp2,
    medSl,
    `ประมาณ ${mWeeksLo}–${mWeeksHi} สัปดาห์`,
    isForex
      ? `ผสานดอกเบี้ย Carry (${fxCarry?.rateDiff ?? 0}%) กับโครงสร้าง EMA50 (${fp(e50)}) และ SMA200 (${fp(s200)})`
      : `วิเคราะห์จากโครงสร้าง ${struct.structureBias}, Volume Profile${struct.poc ? ` (POC ${fp(struct.poc)})` : ''}, CMF/OBV และสถิติย้อนหลัง`,
    ({ finalAction, eLo, eHi, tp1, tp2, sl, slPips, tp1Pips }) => ({
      durationBasisThai: isForex
        ? `Swing Forex ระยะ SL ~${slPips} pips • เป้า +${tp1Pips} pips`
        : `อิงแนวรับ-แนวต้านจริงและความผันผวน ~${annVol.toFixed(0)}%/ปี${isNearEarnings ? ` (มีงบใน ${earningsDaysAway} วัน)` : ''}`,
      planStepsThai:
        finalAction === 'EXIT'
          ? [
              `โครงสร้างระยะกลางยังอยู่ใต้แรงขาย — ชะลอการเข้าใหม่และรอดูการสร้างฐานเหนือ ${fp(eLo)}`,
              `หากถืออยู่แล้ว คุมความเสี่ยงเคร่งครัดหากราคาปิดหลุด ${fp(sl)}`,
              `หากมีการดีดตัวกลับใกล้แนวต้าน ${fp(tp1)} ใช้เป็นจังหวะปรับลดสัดส่วนเพื่อความปลอดภัย`,
            ]
          : finalAction === 'WAIT'
          ? [
              `รอราคาพักตัวลงมาในโซนได้เปรียบ ${fp(eLo)} – ${fp(eHi)} แล้วแบ่งซื้อ 2 ไม้`,
              `วางเป้าทำกำไรแรกที่แนวต้าน ${fp(tp1)} (เป้าถัดไป ${fp(tp2)})`,
              `ตั้งจุดตัดขาดทุนที่ ${fp(sl)}${isForex ? ` (~${slPips} pips)` : ''} เพื่อปกป้องเงินต้น`,
            ]
          : [
              `ทยอยเข้าสะสม 2 ไม้ในโซนได้เปรียบ ${fp(eLo)} – ${fp(eHi)}`,
              `แบ่งล็อกกำไรครึ่งหนึ่งที่เป้า ${fp(tp1)}${isForex ? ` (+${tp1Pips} pips)` : ''} และปล่อยรันสู่ ${fp(tp2)}`,
              `ตั้งตัดขาดทุนที่ ${fp(sl)} หากหลุดฐาน Swing Low`,
            ],
    })
  );

  // ════════════════════════════════════════════════════════════════
  // 3) LONG-TERM ENGINE (3Y – MAX): Secular SMA200 Slope + Z200 Value + Quality + 13F Flow
  // ════════════════════════════════════════════════════════════════
  const secularUptrendBonus = s200 > s200Prev20 * 1.004 && price >= s200 ? 6 : price < s200 * 0.9 ? -6 : 0;
  const valueDiscountBonus =
    !isForex && zLong <= -0.8 && fundScore >= 60 ? 7 : zLong >= 2.1 ? -6 : 0;
  const longBaseScore = isForex
    ? fundScore * 0.45 + techScore * 0.40 + sentScore * 0.15
    : isCrypto || isGold
    ? techScore * 0.50 + momScore * 0.25 + fundScore * 0.10 + sentScore * 0.15
    : fundScore * 0.52 + techScore * 0.30 + sentScore * 0.18;

  const longScore = clamp(
    Math.round(longBaseScore + secularUptrendBonus + valueDiscountBonus) + edgeDeltaFor(longBt),
    20,
    96
  );
  const longRawAction: SignalAction =
    longScore >= 62 && rsi14 < 73 ? 'ENTRY' : longScore < 40 && price < s200 ? 'EXIT' : 'WAIT';
  const longStrategyTag = isForex
    ? longRawAction === 'EXIT'
      ? 'Macro Downtrend / ระวังสวนเทรนด์หลัก'
      : 'Macro Carry & นโยบายดอกเบี้ย'
    : longRawAction === 'EXIT'
    ? 'Capital Preservation (รอดูฐานเหนือ SMA200)'
    : zLong <= -0.8 && fundScore >= 62 && longScore >= 52
    ? 'Value Accumulation (DCA โซนส่วนลด)'
    : price >= s200
    ? 'Core Trend Compounding (ถือเติบโต)'
    : 'Wait Long Base (รอดูฐานเหนือ SMA200)';
  const longTrend =
    price >= s200 ? 'แนวโน้มใหญ่ขาขึ้น (เหนือ SMA200)' : 'กำลังสร้างฐานระยะยาว (ใต้ SMA200)';
  const longELo = Math.min(e50, s200, medELo) * (isForex ? 0.992 : 0.97);
  const longEHi = Math.max(Math.min(price, e50), medEHi);
  const longSl = longELo - safeAtr * 2.5;
  const longTp1 = Math.max(target1y || 0, higherSwingRes, price + safeAtr * 5.0);
  const longTp2 = longTp1 + safeAtr * 4.5;

  const longPlan = buildInstitutionalPlan(
    'LONG',
    isForex ? 'ระยะยาว (Macro W1)' : 'ระยะยาว (DCA / Core)',
    '3Y – MAX',
    longStrategyTag,
    longBt,
    longScore,
    longRawAction,
    longTrend,
    longELo,
    longEHi,
    longTp1,
    longTp2,
    longSl,
    isForex ? 'ประมาณ 3–9 เดือน' : 'ประมาณ 6–18 เดือน',
    isForex
      ? `ประเมินทิศทางดอกเบี้ยธนาคารกลาง (${fxCarry?.rateDiff ?? 0}%) เทียบแนวโน้มใหญ่ SMA200 (${fp(s200)})`
      : `เน้นคุณค่าและแนวโน้มใหญ่เหนือ SMA200 (${fp(s200)}), Z-Score ระยะยาว (${zLong.toFixed(1)}) และความแข็งแกร่งงบ`,
    ({ finalAction, eLo, eHi, tp1, tp2, sl }) => ({
      durationBasisThai: isForex
        ? 'อิงรอบดอกเบี้ยนโยบายธนาคารกลางและเส้นแนวโน้ม SMA200'
        : 'อิงแนวโน้มระยะยาวเหนือ/ใต้ SMA200, มูลค่าพื้นฐาน และผลประกอบการรายไตรมาส',
      planStepsThai:
        finalAction === 'EXIT'
          ? [
              `แนวโน้มระยะยาวยังต่ำกว่าเส้นหลัก SMA200 — รอให้ราคาสร้างฐานมั่นคงก่อนค่อยเริ่มสะสมใหม่`,
              `จับตาแนวรับสำคัญระยะยาวที่ ${fp(sl)} เพื่อจำกัดความเสียหายของพอร์ต`,
              `ประเมินพื้นฐานใหม่เมื่อราคาสามารถกลับมายืนเหนือ ${fp(tp1)}`,
            ]
          : [
              `ทยอยแบ่งไม้สะสม (DCA) เมื่อราคาย่อเข้าโซน ${fp(eLo)} – ${fp(eHi)}`,
              `ทบทวนและแบ่งทำกำไรเมื่อราคาขึ้นสู่เป้าระยะยาว ${fp(tp1)} – ${fp(tp2)}`,
              `ทบทวนแผนหากราคาปิดสัปดาห์หลุดแนวรับหลัก ${fp(sl)}`,
            ],
    })
  );

  // Verdict synchronized cleanly with the gated Medium-term institutional plan!
  const verdict =
    medPlan.action === 'ENTRY' && conviction >= 74
      ? '🟢 จังหวะเข้าซื้อโดดเด่น (High Conviction)'
      : medPlan.action === 'ENTRY'
      ? '🟢 ทยอยสะสมตามแนวรับ (Attractive Setup)'
      : medPlan.action === 'WAIT'
      ? '🟡 รอจังหวะย่อรับในโซนได้เปรียบ (Wait Pullback)'
      : '🔴 โครงสร้างอ่อนแรง / ระวังพักฐาน (Cautious)';

  const trendDesc =
    price > e20 && e20 > e50
      ? `อยู่ในแนวโน้มขาขึ้นชัดเจน (ราคา ${fp(price)} ยืนเหนือ EMA20 ที่ ${fp(e20)} และ EMA50 ที่ ${fp(e50)}, ADX ${Math.round(adxData.adx)})`
      : price >= e20 && price < e50
      ? `เริ่มฟื้นตัวยืนเหนือ EMA20 (${fp(e20)}) ได้แล้ว แต่ยังมีแนวต้านระยะกลางที่ EMA50 (${fp(e50)})`
      : price > e50 && price <= e20
      ? `ยังยืนเหนือแนวรับระยะกลาง EMA50 (${fp(e50)}) แม้ว่าระยะสั้นย่อตัวต่ำกว่า EMA20 (${fp(e20)})`
      : `เคลื่อนไหวต่ำกว่าทั้ง EMA20 (${fp(e20)}) และ EMA50 (${fp(e50)}) สะท้อนแรงขายที่ยังกดดัน (ADX ${Math.round(adxData.adx)})`;

  const extNotes: string[] = [];
  if (marketSnapshot?.preMarketPrice) extNotes.push(`ก่อนเปิด ${fp(marketSnapshot.preMarketPrice)}`);
  if (marketSnapshot?.postMarketPrice) extNotes.push(`หลังปิด ${fp(marketSnapshot.postMarketPrice)}`);
  if (marketSnapshot?.overnightPrice) extNotes.push(`นอกเวลา 24H ${fp(marketSnapshot.overnightPrice)}`);
  const extSummary = extNotes.length ? ` (ราคานอกเวลาล่าสุด: ${extNotes.join(' • ')})` : '';

  const rsiDesc =
    rsi14 > 70
      ? `RSI(14) อยู่ที่ ${rsi14.toFixed(1)} (ตึงตัว ระวังแรงขายทำกำไร)`
      : rsi14 < 35
      ? `RSI(14) อยู่ที่ ${rsi14.toFixed(1)} (เขตขายมากเกินไป ลุ้นรีบาวด์)`
      : `RSI(14) อยู่ที่ ${rsi14.toFixed(1)} (สมดุล ไม่ตึงตัว)`;

  const macdDesc =
    macdH > 0 && macdH >= macdPrevH
      ? 'MACD อยู่แดนบวกและแรงส่งกำลังเร่งตัว'
      : macdH > 0
      ? 'MACD อยู่แดนบวกแต่เริ่มชะลอตัว'
      : macdH > macdPrevH
      ? 'MACD เริ่มฟื้นตัวจากแดนลบ'
      : 'MACD ยังอยู่แดนลบ';

  const paNote = priceActionSignals.length
    ? ` โมเมนตัมราคาล่าสุด: ${priceActionSignals[0][0]} (${priceActionSignals[0][1]})`
    : '';
  const pocNote = struct.poc ? ` จุดสะสมวอลุ่มหลัก (POC) อยู่ที่ ${fp(struct.poc)}` : '';
  const btNote = medBt
    ? ` • สถิติย้อนหลัง 1 ปี (${medBt.trades} สัญญาณ): โอกาสชนะ ${medBt.winRatePct}% (Expectancy ${medBt.expectancyR >= 0 ? '+' : ''}${medBt.expectancyR}R)`
    : '';

  const atrLabel = isForex ? `ATR ${fp(atr14)}/วัน ≈ ${atrPips} pips` : `ATR ${fp(atr14)}/วัน`;

  const chartAnalysisThai = `กราฟของ ${displaySym} อยู่ในสภาวะ "${regimeLabelThai}" — ${trendDesc} โดยมี ${rsiDesc}, ${macdDesc} และความผันผวน ~${annVol.toFixed(
    0
  )}%/ปี (${atrLabel})${pocNote}${paNote}${btNote}`;

  const fundSummary = fundNotes.length
    ? fundNotes.slice(0, 3).join(' • ')
    : isForex
    ? `คู่เงินฟอเร็กซ์ขับเคลื่อนด้วยดอกเบี้ยธนาคารกลางและสภาพคล่องโลก (ATR เฉลี่ย ${atrPips} pips/วัน)`
    : 'ข้อมูลพื้นฐานอ้างอิงตามราคาตลาดล่าสุด';

  const newsTone =
    posNews.length > negNews.length
      ? 'เชิงบวกนำ'
      : negNews.length > posNews.length
      ? 'ระมัดระวัง'
      : 'เป็นกลาง';

  const summaryThai = `Quantum AI V3 ประเมิน ${displaySym} (${name}) จากข้อมูลราคาจริง ${candles.length} จุดข้อมูล ได้คะแนนรวม ${conviction}/100 [สภาวะ: ${regimeLabelThai}] — ${trendDesc}${extSummary} ด้านพื้นฐาน: ${fundSummary} ขณะที่ข่าวล่าสุดมีโทน${newsTone} (บวก ${posNews.length} / ลบ ${negNews.length})${btNote}`;

  const quantEdgeThai = [
    `สภาวะตลาด: ${regimeLabelThai}`,
    `สั้น ${shortPlan.convictionScore} (${shortPlan.winRatePct !== null && shortPlan.winRatePct !== undefined ? `Win ${shortPlan.winRatePct}%` : shortPlan.actionLabelThai})`,
    `กลาง ${medPlan.convictionScore} (${medPlan.winRatePct !== null && medPlan.winRatePct !== undefined ? `Win ${medPlan.winRatePct}%` : medPlan.actionLabelThai})`,
    `ยาว ${longPlan.convictionScore} (${longPlan.winRatePct !== null && longPlan.winRatePct !== undefined ? `Win ${longPlan.winRatePct}%` : longPlan.actionLabelThai})`,
  ].join(' • ');

  const catalystsFromNews =
    news.slice(0, 3).map((n) => n.title).filter(Boolean).length > 0
      ? news.slice(0, 3).map((n) => n.title)
      : [
          `ราคาปัจจุบัน ${fp(price)} (วันนี้ ${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%)`,
          `สัญญาณกราฟหลัก: ${chartPatterns[0] || 'แกว่งตัวในกรอบเทคนิค'}`,
        ];

  let guruInsightThai = '';
  if (isForex) {
    guruInsightThai =
      holders?.note ||
      `ตลาดฟอเร็กซ์ ${displaySym} ขับเคลื่อนโดยธนาคารกลางและสภาพคล่อง Interbank ระดับโลก ช่วงที่ราคาวิ่งชัดที่สุดคือ London/New York Overlap (19:00–23:00 น. เวลาไทย)`;
  } else if (gurus.length > 0) {
    const topG = gurus[0];
    const gName = topG.guruAlias || topG.ownerName || 'กองทุนหลัก';
    const gAct =
      topG.changeDirection === 'UP'
        ? 'ทยอยเพิ่มสัดส่วน'
        : topG.changeDirection === 'DOWN'
        ? 'ลดสัดส่วนบางส่วน'
        : 'ถือครองต่อเนื่อง';
    guruInsightThai = `รายงาน 13F ล่าสุดพบนักลงทุนระดับโลกอย่าง ${gName} ${gAct} (สถาบันถือครองรวม ${
      holders.institutionalPct || 'ระดับมีนัยสำคัญ'
    })`;
  } else if (insts.length > 0) {
    guruInsightThai = `ผู้ถือหุ้นสถาบันรายใหญ่ ได้แก่ ${insts[0].ownerName} (สัดส่วนสถาบันรวม ${
      holders.institutionalPct || 'ตามรายงานตลาด'
    })`;
  } else {
    guruInsightThai = `กระแสเงินทุนระยะ 10 วันล่าสุดมีสัดส่วนแรงซื้อ/แรงขายอยู่ที่ ${accRatio.toFixed(2)}x (${
      accRatio >= 1.15 ? 'ฝั่งสะสมได้เปรียบ' : accRatio <= 0.85 ? 'ฝั่งขายมากกว่า' : 'สมดุลกัน'
    })`;
  }

  const actionPlanThai =
    medPlan.action === 'ENTRY'
      ? `แบ่งไม้เข้าซื้อในโซนโครงสร้าง ${fp(medPlan.entryLow)} – ${fp(medPlan.entryHigh)} วางเป้าทำกำไรแรกที่ ${fp(
          medPlan.takeProfit1
        )} (เป้าถัดไป ${fp(medPlan.takeProfit2)}) และตั้งจุดคัดลอสอย่างมีวินัยที่ ${fp(
          medPlan.stopLoss
        )} (R:R ${medPlan.riskReward.toFixed(1)}x)`
      : medPlan.action === 'WAIT'
      ? `ยังไม่ควรไล่ราคา รอตั้งรับเมื่อย่อลงทดสอบแนวรับโครงสร้าง ${fp(medPlan.entryLow)} – ${fp(
          medPlan.entryHigh
        )} โดยมีจุดคุ้มครองความเสี่ยงที่ ${fp(medPlan.stopLoss)}`
      : `ชะลอการเข้าซื้อใหม่และรอดูฐานราคาให้ชัดก่อน หากมีของอยู่แล้วจับตาแนวรับสำคัญ ${fp(
          medPlan.stopLoss
        )}`;

  const riskFactors: string[] = [];
  if (isNearEarnings) {
    riskFactors.push(
      `ใกล้วันประกาศงบในอีก ${earningsDaysAway} วัน เสี่ยงราคาเปิดกระโดดแรง (Gap) — แนะนำลดขนาดไม้เหลือ ${riskMultiplierNoteThai}`
    );
  }
  if (isVolShock) {
    riskFactors.push(
      `ความผันผวนพุ่งสูงกว่าค่าเฉลี่ย (${atrExpansionRatio.toFixed(1)}x ATR) ควรลดขนาดไม้และวาง Stop-Loss กว้างขึ้น`
    );
  }
  if (isStrongDowntrend) {
    riskFactors.push(`แนวโน้มขาลงมีกำลัง (ADX ${Math.round(adxData.adx)}) ห้ามรีบสวนเทรนด์จนกว่าจะยืนสร้างฐานได้`);
  }
  if (extFromEma20Atr > 2.0) {
    riskFactors.push(`ราคาวิ่งห่างจากเส้น EMA20 มาก (+${extFromEma20Atr.toFixed(1)} ATR) เสี่ยงถูกขายทำกำไรระยะสั้น`);
  }
  if (isForex) {
    riskFactors.push('ระวังความผันผวนช่วงประกาศตัวเลขเศรษฐกิจสำคัญ (ดอกเบี้ยธนาคารกลาง, CPI, NFP)');
  }
  if (rsi14 > 70) {
    riskFactors.push(`RSI อยู่ที่ ${rsi14.toFixed(1)} อยู่ในโซนซื้อมากเกินไป มีโอกาสย่อพักฐาน`);
  }
  if (rsiDiv === 'BEARISH') {
    riskFactors.push('เกิด Bearish Divergence ระหว่างราคากับ RSI แรงส่งขาขึ้นเริ่มแผ่ว');
  }
  if (negNews.length > 0) {
    riskFactors.push(`มีข่าวเชิงลบที่ต้องติดตาม: ${negNews[0].title}`);
  }
  if (annVol >= 45 && !isVolShock) {
    riskFactors.push(`ความผันผวนสูง (${annVol.toFixed(0)}%/ปี) ควรลดขนาดไม้และเผื่อระยะ Stop-Loss`);
  }
  if (ddFrom60h <= -15) {
    riskFactors.push(`ราคาปรับฐานลงมาจากจุดสูงสุด 60 วันแล้ว ${ddFrom60h.toFixed(1)}% ยังมีแนวต้านด้านบนหนาแน่น`);
  }
  if (riskFactors.length === 0) {
    riskFactors.push(`หากราคาปิดหลุดแนวรับโครงสร้าง ${fp(medPlan.stopLoss)} โครงสร้างระยะสั้นจะเสียทรง`);
  }
  if (riskFactors.length === 1) {
    riskFactors.push(`บริหารขนาดไม้ให้เหมาะสม และล็อกกำไรบางส่วนเมื่อเข้าใกล้แนวต้าน ${fp(medPlan.takeProfit1)}`);
  }

  return {
    generatedAt: new Date().toISOString(),
    mode: 'QUANT_AI',
    convictionScore: conviction,
    verdictBadge: verdict,
    summaryThai,
    chartAnalysisThai,
    chartPatterns: chartPatterns.slice(0, 5),
    factorScores: {
      technical: techScore,
      momentum: momScore,
      fundamental: fundScore,
      sentiment: sentScore,
    },
    catalystsFromNews,
    guruInsightThai,
    actionPlanThai,
    riskFactors: riskFactors.slice(0, 3),
    timeframePlans: {
      SHORT: shortPlan,
      MEDIUM: medPlan,
      LONG: longPlan,
    },
    regime: {
      code: regimeCode,
      labelThai: regimeLabelThai,
      adx: Number(adxData.adx.toFixed(1)),
      choppiness: chop14,
      efficiencyRatio: effRatio14,
      annVolPct: Math.round(annVol),
      vwap20: vwap20 ? rPx(vwap20) : null,
      zShort,
      zMed,
      zLong,
      earningsDaysAway,
      epsBeatStreak,
    },
    quantEdgeThai,
    computedIndicators: {
      rsi14: Number(rsi14.toFixed(1)),
      ema20: rPx(e20),
      ema50: rPx(e50),
      sma200: rPx(s200),
      macdHistogram: Number(macdH.toFixed(4)),
      atr14: rPx(atr14),
      support1: rPx(nearestSwingSup),
      resistance1: rPx(nearestSwingRes),
      trendStatus:
        price > e20 && e20 > e50
          ? 'UPTREND'
          : price < e20 && e20 < e50
          ? 'DOWNTREND'
          : 'SIDEWAYS',
    },
  };
}
