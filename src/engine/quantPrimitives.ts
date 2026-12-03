import { RawCandle } from '../types';

export function safeNum(val: unknown, fallback: number | null = null): number | null {
  if (val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function emaSeries(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const out = [values[0]];
  for (let i = 1; i < values.length; i++) {
    out.push(values[i] * k + out[out.length - 1] * (1 - k));
  }
  return out;
}

export function sma(values: number[], period: number): number | null {
  if (values.length < period || period <= 0) return null;
  let s = 0;
  for (let i = values.length - period; i < values.length; i++) s += values[i];
  return s / period;
}

export function pstdev(values: number[]): number {
  if (values.length <= 1) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return Math.sqrt(variance);
}

export function computeRsi(closes: number[], period = 14): number[] {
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

export function computeStochRsi(rsis: number[], period = 14): number {
  if (rsis.length < period) return 50;
  const w = rsis.slice(-period);
  const lo = Math.min(...w);
  const hi = Math.max(...w);
  if (hi - lo < 1e-6) return 50;
  return clamp(((rsis[rsis.length - 1] - lo) / (hi - lo)) * 100, 0, 100);
}

export function computeMacd(closes: number[]): [number, number, number, number] {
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

export function computeAtrSeries(
  highs: number[],
  lows: number[],
  closes: number[],
  period = 14
): number[] {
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
  let atr =
    trs.slice(0, Math.min(period, trs.length)).reduce((a, b) => a + b, 0) /
    Math.min(period, trs.length);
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
 * Wilder's ADX(14), +DI(14), and -DI(14) for trend-regime classification.
 */
export function computeAdx(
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

export function computeCmf(candles: RawCandle[], period = 20): number {
  const slice = candles.slice(-period);
  let mfvSum = 0;
  let volSum = 0;
  for (const c of slice) {
    if (c.volume <= 0) continue;
    const rng = c.high - c.low;
    const mult = rng > 1e-9 ? (c.close - c.low - (c.high - c.close)) / rng : 0;
    mfvSum += mult * c.volume;
    volSum += c.volume;
  }
  return volSum > 0 ? clamp(mfvSum / volSum, -1, 1) : 0;
}

export function computeChoppiness(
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

export function computeEfficiencyRatio(closes: number[], period = 14): number {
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

export function computeRollingZScore(values: number[], window: number): number {
  if (values.length < 5) return 0;
  const w = values.slice(-Math.min(values.length, window));
  const mean = w.reduce((a, b) => a + b, 0) / w.length;
  const std = pstdev(w);
  if (std <= 1e-9) return 0;
  return Number(clamp((values[values.length - 1] - mean) / std, -3.5, 3.5).toFixed(2));
}

export function computeRollingVwap(candles: RawCandle[], period = 20): number | null {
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

export function computeObvSlope(candles: RawCandle[], period = 14): number {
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

export function detectStructuralLevels(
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
    .filter((v) => v <= currentPrice * 1.0005)
    .sort((a, b) => b - a);

  const swingResistances = swingHighs
    .map((x) => x.val)
    .filter((v) => v >= currentPrice * 0.9995)
    .sort((a, b) => a - b);

  return { swingSupports, swingResistances, poc, val, vah, structureBias };
}

export function computeBollinger(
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

export function linearRegressionSlopeR2(values: number[]): [number, number] {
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

export function detectPriceActionSignals(
  candles: RawCandle[],
  vwap20: number | null
): Array<[string, string, number]> {
  if (candles.length < 4) return [];
  const out: Array<[string, string, number]> = [];
  const c1 = candles[candles.length - 3];
  const c2 = candles[candles.length - 2];
  const c3 = candles[candles.length - 1];

  const r3 = Math.max(c3.high - c3.low, 1e-9);
  const closePos3 = (c3.close - c3.low) / r3;
  const net3DayPct = c1.open > 0 ? ((c3.close - c1.open) / c1.open) * 100 : 0;

  if (c3.close > c2.close && c2.close > c1.close && closePos3 >= 0.68 && net3DayPct >= 0.8) {
    out.push(['แรงซื้อดันราคาปิดระดับสูงต่อเนื่อง', 'โมเมนตัมฝั่งซื้อคุมทิศทาง 3 วันติด', 6]);
  } else if (c3.close < c2.close && c2.close < c1.close && closePos3 <= 0.32 && net3DayPct <= -0.8) {
    out.push(['แรงขายกดดันราคาปิดใกล้โลว์ต่อเนื่อง', 'แรงขายยังคุมตลาด กดราคาปิดใกล้จุดต่ำ', -6]);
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

export function fmtPrice(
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
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return val < 0 ? `-${sym}${formatted}` : `${sym}${formatted}`;
}

/**
 * Selects the tightest institutional BBO Mid price across all Swissquote liquidity desks
 * using the freshest timestamp and narrowest positive Ask-Bid spread (elite/prime tier).
 */
export function pickTightestSwissquoteMid(
  sqJson: unknown
): { mid: number; spread: number; ts: number } | null {
  if (!Array.isArray(sqJson) || sqJson.length === 0) return null;
  let maxTs = 0;
  for (const desk of sqJson) {
    const t = typeof desk?.ts === 'number' ? desk.ts : 0;
    if (t > maxTs) maxTs = t;
  }

  let best: { mid: number; spread: number; ts: number } | null = null;
  for (const desk of sqJson) {
    const t = typeof desk?.ts === 'number' ? desk.ts : 0;
    if (maxTs > 0 && t > 0 && maxTs - t > 4000) continue;
    const profiles = Array.isArray(desk?.spreadProfilePrices) ? desk.spreadProfilePrices : [];
    for (const p of profiles) {
      const bid = typeof p?.bid === 'number' ? p.bid : 0;
      const ask = typeof p?.ask === 'number' ? p.ask : 0;
      if (bid > 0 && ask >= bid) {
        const spread = ask - bid;
        const mid = (bid + ask) / 2;
        if (!best || spread < best.spread) {
          best = { mid, spread, ts: t };
        }
      }
    }
  }
  return best;
}
