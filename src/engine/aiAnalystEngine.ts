import {
  AIAnalysisReport,
  InstitutionalReport,
  MarketDetailSnapshot,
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
 * Real Walk-Forward No-Lookahead Historical Backtest on the asset's actual 1Y candles.
 * Tests our core pullback-in-uptrend / oversold-confluence setup with 1.5x ATR SL and 2.8x ATR TP1.
 */
function runHistoricalSignalBacktest(
  candles: RawCandle[]
): { trades: number; winRatePct: number; expectancyR: number } | null {
  const n = candles.length;
  if (n < 75) return null;

  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const e20 = emaSeries(closes, 20);
  const e50 = emaSeries(closes, 50);
  const rsis = computeRsi(closes, 14);
  const atrs = computeAtrSeries(highs, lows, closes, 14);

  let wins = 0;
  let totalR = 0;
  let trades = 0;
  let i = 52;

  while (i < n - 12) {
    const p = closes[i];
    const atr = Math.max(atrs[i], p * 0.004);
    const trendOk = p >= e50[i] * 0.985 && e20[i] >= e50[i] * 0.992;
    const dipOk = rsis[i] >= 32 && rsis[i] <= 56 && p <= e20[i] * 1.022;
    const oversoldBounce = rsis[i] <= 34 && closes[i] > candles[i].open;

    if ((trendOk && dipOk) || oversoldBounce) {
      const sl = p - atr * 1.55;
      const tp = p + atr * 2.75;
      const risk = Math.max(p - sl, 1e-6);
      let outcomeR: number | null = null;
      let exitBar = i + 1;

      for (let j = i + 1; j < Math.min(n, i + 22); j++) {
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
      i = exitBar + 2; // cooldown before next trade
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

function detectCandlestickPatterns(candles: RawCandle[]): Array<[string, string, number]> {
  if (candles.length < 3) return [];
  const out: Array<[string, string, number]> = [];
  const c1 = candles[candles.length - 3];
  const c2 = candles[candles.length - 2];
  const c3 = candles[candles.length - 1];

  const body = (c: RawCandle) => Math.abs(c.close - c.open);
  const rng = (c: RawCandle) => Math.max(c.high - c.low, 1e-9);

  const b3 = body(c3);
  const r3 = rng(c3);
  const upperWick3 = c3.high - Math.max(c3.open, c3.close);
  const lowerWick3 = Math.min(c3.open, c3.close) - c3.low;
  const bull3 = c3.close > c3.open;
  const bear3 = c3.close < c3.open;

  const b2 = body(c2);
  const bull2 = c2.close > c2.open;
  const bear2 = c2.close < c2.open;

  if (bear2 && bull3 && c3.open <= c2.close * 1.003 && c3.close >= c2.open && b3 > b2 * 1.05) {
    out.push(['Bullish Engulfing', 'แท่งเขียวกลืนกินแท่งแดงก่อนหน้า แรงซื้อกลับชัดเจน', 8]);
  } else if (bull2 && bear3 && c3.open >= c2.close * 0.997 && c3.close <= c2.open && b3 > b2 * 1.05) {
    out.push(['Bearish Engulfing', 'แท่งแดงกลืนกินแท่งเขียวก่อนหน้า ระวังแรงขายทำกำไร', -8]);
  }

  if (lowerWick3 >= b3 * 2 && upperWick3 <= b3 * 0.6 && b3 / r3 <= 0.35) {
    out.push(['Hammer (แท่งค้อนรับอยู่)', 'ไส้เทียนล่างยาว สะท้อนแรงช้อนซื้อที่แนวรับ', 6]);
  } else if (upperWick3 >= b3 * 2 && lowerWick3 <= b3 * 0.6 && b3 / r3 <= 0.35) {
    out.push(['Shooting Star (ไส้บนยาว)', 'แรงขายกดลงจากจุดสูงสุดระหว่างวัน ระวังแนวต้าน', -6]);
  } else if (b3 / r3 >= 0.78) {
    if (bull3) out.push(['Bullish Marubozu', 'แท่งเขียวเต็มแท่ง แรงซื้อคุมตลาดชัดเจน', 6]);
    else out.push(['Bearish Marubozu', 'แท่งแดงเต็มแท่ง แรงขายกดดันต่อเนื่อง', -6]);
  } else if (b3 / r3 <= 0.12) {
    out.push(['Doji (รอเลือกทาง)', 'แรงซื้อและขายสมดุลกัน ใกล้จุดเปลี่ยนทิศทาง', 0]);
  }

  if (c3.close > c2.close && c2.close > c1.close && bull3 && bull2) {
    out.push(['แรงส่งขาขึ้นต่อเนื่อง', 'ราคาปิดยกตัวขึ้นติดต่อกัน 3 แท่ง', 4]);
  } else if (c3.close < c2.close && c2.close < c1.close && bear3 && bear2) {
    out.push(['แรงขายกดดันต่อเนื่อง', 'ราคาปิดปรับลงติดต่อกัน 3 แท่ง', -4]);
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
  let e20: number;
  let e50: number;
  let s200: number;
  let rsi14: number;
  let stochRsi = 50;
  let macdH: number;
  let macdPrevH: number;
  let bbWidth: number;
  let atr14: number;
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
    const e20Arr = emaSeries(closes, 20);
    const e50Arr = emaSeries(closes, 50);
    e20 = e20Arr[e20Arr.length - 1];
    e50 = e50Arr[e50Arr.length - 1];
    const fallbackEma = emaSeries(closes, Math.min(closes.length, 100));
    s200 = sma(closes, 200) ?? fallbackEma[fallbackEma.length - 1];
    const rsis = computeRsi(closes, 14);
    rsi14 = rsis[rsis.length - 1];
    stochRsi = computeStochRsi(rsis, 14);
    [, , macdH, macdPrevH] = computeMacd(closes);
    [, , , , bbWidth] = computeBollinger(closes, 20);
    const atrArr = computeAtrSeries(highs, lows, closes, 14);
    atr14 = atrArr[atrArr.length - 1] || 0;
    adxData = computeAdx(highs, lows, closes, 14);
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
    e20 = safeNum(sig?.ema20, price) || price;
    e50 = safeNum(sig?.ema50, price) || price;
    s200 = safeNum(sig?.sma200, price) || price;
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

  // Market Regime via ADX + DI
  const isStrongUptrend = adxData.adx >= 23 && adxData.plusDi > adxData.minusDi;
  const isStrongDowntrend = adxData.adx >= 23 && adxData.minusDi > adxData.plusDi;
  const isChoppyRange = adxData.adx < 18;

  // Structural Pivots + Volume Profile POC + Walk-Forward Historical Backtest
  const struct = hasCandles
    ? detectStructuralLevels(candles, price)
    : { swingSupports: [], swingResistances: [], poc: null, val: null, vah: null, structureBias: 'NEUTRAL' as const };
  const backtest = hasCandles ? runHistoricalSignalBacktest(candles) : null;

  const candlePatterns = hasCandles ? detectCandlestickPatterns(candles) : [];
  const chartPatterns: string[] = [];
  let techScore = 50;

  // 1. Structural Trend & ADX Regime Scoring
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

  if (s200 > 0) techScore += price > s200 ? 8 : -8;
  if (slope20 > 0.12 && r2_20 >= 0.45) techScore += 6;
  else if (slope20 < -0.12 && r2_20 >= 0.45) techScore -= 6;

  // Anti-chasing penalty if overextended > 2.2 ATR above EMA20
  if (extFromEma20Atr > 2.2) {
    techScore -= 8;
    chartPatterns.push('ราคาวิ่งห่าง EMA20 มาก (ระวังย่อ)');
  } else if (price >= e50 && extFromEma20Atr >= -0.8 && extFromEma20Atr <= 0.7) {
    techScore += 7;
    chartPatterns.push('ย่อทดสอบแนวรับ EMA20');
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

  for (const [patName, , delta] of candlePatterns) {
    chartPatterns.push(patName);
    techScore += delta;
  }
  techScore = clamp(Math.round(techScore), 15, 96);

  // 2. Momentum, StochRSI & Smart-Money Volume (CMF + RVOL)
  let momScore = 50;
  if (rsi14 >= 42 && rsi14 <= 64) momScore += 12;
  else if (rsi14 >= 30 && rsi14 < 42) momScore += 8;
  else if (rsi14 < 30) {
    momScore += 5;
    chartPatterns.push(`RSI ขายมากเกินไป (${rsi14.toFixed(0)})`);
  } else if (rsi14 > 72) {
    momScore -= 14;
    chartPatterns.push(`RSI ตึงตัว (${rsi14.toFixed(0)})`);
  }

  if (stochRsi <= 22 && price >= e50) momScore += 6;
  else if (stochRsi >= 88 && rsi14 >= 66) momScore -= 6;

  if (macdH > 0 && macdH >= macdPrevH) momScore += 14;
  else if (macdH > 0) momScore += 6;
  else if (macdH < 0 && macdH > macdPrevH) momScore += 4;
  else momScore -= 12;

  if (!isForex) {
    if (cmf20 >= 0.08) {
      momScore += 8;
      chartPatterns.push('กระแสเงินทุนไหลเข้า (CMF+)');
    } else if (cmf20 <= -0.1) {
      momScore -= 8;
    }
    if (volRatio >= 1.4 && changePct > 0) momScore += 8;
    else if (volRatio >= 1.4 && changePct < 0) momScore -= 8;
  }
  if (accRatio >= 1.35) momScore += 6;
  else if (accRatio <= 0.72) momScore -= 6;
  momScore = clamp(Math.round(momScore), 15, 96);

  // 3. Dedicated Asset-Class Macro / Fundamental / Flow Pillar
  const isCrypto = category === 'CRYPTO';
  const isGold = category === 'GOLD';
  const isEtf = category === 'US_ETF';
  const pe = safeNum(item.peRatio);
  const divY = safeNum(item.divYield);
  const roe = safeNum(item.roe);
  const revG = safeNum(item.revenueGrowthYoY);
  const dte = safeNum(item.debtToEquity);
  const target1y = safeNum(item.targetPrice1Y);
  const upsidePct = target1y && price > 0 ? ((target1y - price) / price) * 100 : null;
  const fxCarry = isForex ? getForexMacroCarry(symbol) : null;
  const fxClock = isForex ? getForexGlobalClockSummary() : null;

  let fundScore = 55;
  const fundNotes: string[] = [];

  if (isForex && fxCarry) {
    // Pure FX Macro Engine: Central Bank Carry Differential + ADX Trend Regime (ZERO Equity P/E pollution!)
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
    // Pure Crypto Engine: 24/7 Liquidity Flow, Squeeze Breakout & Drawdown Mean-Reversion
    fundScore = 52;
    if (bbWidth < 7.5 && price >= e20) {
      fundScore += 14;
      fundNotes.push('Bollinger Squeeze บีบตัวรอเลือกทางฝั่งขึ้น (Breakout Setup)');
    }
    if (ddFrom60h <= -22 && rsi14 <= 46) {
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
    // Pure Commodities & Metals Engine: Demand Zone + Safe-Haven Breakout
    fundScore = 54;
    if (price > e50 && price >= s200) {
      fundScore += 12;
      fundNotes.push('โครงสร้างสินค้าโภคภัณฑ์แข็งแกร่งเหนือ EMA50/SMA200');
    }
    if (ddFrom60h <= -8 && rsi14 <= 45) {
      fundScore += 10;
      fundNotes.push(`ย่อพักฐานเข้าโซน Demand (${ddFrom60h.toFixed(1)}% จาก High)`);
    }
    if (struct.poc && price >= struct.poc * 0.985 && price <= struct.poc * 1.03) {
      fundScore += 6;
      fundNotes.push(`ยืนเหนือโซนสะสมหลัก POC ${fp(struct.poc)}`);
    }
  } else {
    // Equities & ETFs Quantitative Valuation Engine
    if (pe !== null && pe > 0) {
      if (pe <= 16) {
        fundScore += 12;
        fundNotes.push(`P/E ${pe.toFixed(1)}x (มูลค่าคุ้มค่า)`);
      } else if (pe <= 30) {
        fundScore += 5;
        fundNotes.push(`P/E ${pe.toFixed(1)}x (ระดับเหมาะสม)`);
      } else if (pe > 50) {
        fundScore -= 8;
        fundNotes.push(`P/E ${pe.toFixed(1)}x (พรีเมียมสูง)`);
      } else {
        fundNotes.push(`P/E ${pe.toFixed(1)}x`);
      }
    }
    if (upsidePct !== null) {
      if (upsidePct >= 18) {
        fundScore += 14;
        fundNotes.push(`อัพไซด์เป้านักวิเคราะห์ +${upsidePct.toFixed(1)}%`);
      } else if (upsidePct >= 6) {
        fundScore += 7;
        fundNotes.push(`อัพไซด์เป้า 1 ปี +${upsidePct.toFixed(1)}%`);
      } else if (upsidePct < -5) {
        fundScore -= 10;
        fundNotes.push(`ราคาเกินเป้านักวิเคราะห์ (${upsidePct.toFixed(1)}%)`);
      }
    }
    if (roe !== null && roe >= 15) {
      fundScore += 8;
      fundNotes.push(`ROE แกร่ง ${roe.toFixed(1)}%`);
    }
    if (revG !== null) {
      if (revG >= 15) {
        fundScore += 8;
        fundNotes.push(`รายได้โต +${revG.toFixed(1)}% YoY`);
      } else if (revG < -5) {
        fundScore -= 8;
      }
    }
    if (divY !== null && divY >= (isEtf ? 2.5 : 3.5)) {
      fundScore += 6;
      fundNotes.push(`ปันผลเด่น ${divY.toFixed(2)}%`);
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
  sentScore = clamp(Math.round(sentScore), 20, 95);

  // Backtest Edge Bonus/Penalty (calibrates conviction from real historical expectancy!)
  let edgeDelta = 0;
  if (backtest) {
    if (backtest.expectancyR >= 0.4 && backtest.winRatePct >= 55) edgeDelta = 5;
    else if (backtest.expectancyR <= -0.25 && backtest.winRatePct < 42) edgeDelta = -5;
  }

  // Dedicated Asset-Class Conviction Weighting
  const rawWeightedConviction = isForex
    ? techScore * 0.44 + momScore * 0.34 + fundScore * 0.12 + sentScore * 0.1
    : isCrypto
    ? techScore * 0.4 + momScore * 0.44 + fundScore * 0.06 + sentScore * 0.1
    : isGold
    ? techScore * 0.42 + momScore * 0.33 + fundScore * 0.12 + sentScore * 0.13
    : isEtf
    ? techScore * 0.34 + momScore * 0.22 + fundScore * 0.3 + sentScore * 0.14
    : techScore * 0.36 + momScore * 0.25 + fundScore * 0.24 + sentScore * 0.15;

  const conviction = clamp(Math.round(rawWeightedConviction) + edgeDelta, 18, 96);

  // 5. Structural Pivot & Volume-Profile Anchored Entry / SL / TP1 / TP2
  const rPx = (v: number) => Number(v.toFixed(pxDec));
  const minFloor = pxDec >= 4 ? 0.0001 : 0.01;

  // Anchor primary structural support & resistance STRICTLY from real OHLC Fractal Pivots + Volume Profile
  const nearestSwingSup = struct.swingSupports[0] ?? low20;
  const deeperSwingSup = struct.swingSupports[1] ?? Math.min(nearestSwingSup - safeAtr * 1.2, low20);
  const nearestSwingRes = struct.swingResistances[0] ?? high20;
  const higherSwingRes = struct.swingResistances[1] ?? Math.max(nearestSwingRes + safeAtr * 1.8, high20);

  // Demand zone anchor (prefer real Swing Support / EMA20 / Volume POC / VAL below current price)
  const demandCandidates = [nearestSwingSup, e20, struct.poc, struct.val].filter(
    (v): v is number => v !== null && v > price * 0.84 && v <= price * 1.005
  );
  const bestDemand = demandCandidates.length
    ? Math.max(...demandCandidates)
    : price - safeAtr * 0.7;

  // Single-Source-of-Truth Trade Plan Builder:
  // 1) Computes final structure-grounded prices FIRST (no fake R:R inflation overriding real resistance!)
  // 2) Applies honest Quality Gate
  // 3) Formats plain-Thai action-aware steps AFTER final prices & action are locked -> 100% consistent everywhere!
  const buildInstitutionalPlan = (
    horizon: TradeHorizon,
    labelThai: string,
    timeframeHint: string,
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

    // Anti-stop-hunt SL strictly below entry zone with structural & ATR clearance
    const slV = rPx(Math.max(minFloor, Math.min(rawSl, eLo - safeAtr * 0.55)));
    const midEntry = (eLo + eHi) / 2;
    const initRef = rawAction === 'ENTRY' ? price : midEntry;

    // Ground TP1 & TP2 strictly on real chart resistance (no artificial 1.85x inflation!)
    const tp1V = rPx(Math.max(rawTp1, initRef + safeAtr * 0.75));
    const tp2V = rPx(Math.max(rawTp2, tp1V + safeAtr * 1.1));

    const initRisk = Math.max(minFloor, initRef - slV);
    const initRr = Number((Math.max(minFloor, tp1V - initRef) / initRisk).toFixed(2));

    // Honest Quality Gate: Downgrade reckless ENTRY if strong downtrend, overextended, or real R:R < 1.5
    let finalAction: SignalAction = rawAction;
    if (finalAction === 'ENTRY') {
      const blockedByDowntrend = isStrongDowntrend && rsiDiv !== 'BULLISH' && horizon !== 'LONG';
      const blockedByOverext = extFromEma20Atr > 2.15 || rsi14 >= 69;
      const blockedByRr = initRr < 1.5;
      if (blockedByDowntrend || blockedByOverext || blockedByRr) {
        finalAction = 'WAIT';
      }
    }

    // Recompute final R:R consistently using the FINAL action's true reference entry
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
        : `ยกเลิกแผนทันทีหากแท่งปิดหลุดแนวตัดขาดทุน ${fp(slV)}`;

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
    };
  };

  const atrPips = isForex ? Math.round(atr14 / Math.max(pipSize, 1e-6)) : 0;

  // 1) SHORT-TERM PLAN (1D – 1M)
  const shortScore = clamp(Math.round(momScore * 0.52 + techScore * 0.48) + edgeDelta, 18, 95);
  const shortRawAction: SignalAction =
    rsi14 >= 71 || (isStrongDowntrend && rsi14 > 42) || shortScore < 42
      ? 'EXIT'
      : shortScore >= 64 && (price >= e20 * 0.985 || rsiDiv === 'BULLISH')
      ? 'ENTRY'
      : 'WAIT';
  const shortTrend = isStrongUptrend
    ? `ขาขึ้นแรง (ADX ${Math.round(adxData.adx)})`
    : isStrongDowntrend
    ? `ขาลงแรง (ADX ${Math.round(adxData.adx)})`
    : isChoppyRange
    ? 'แกว่งออกข้างในกรอบ'
    : price >= e20
    ? 'โมเมนตัมบวกระยะสั้น'
    : 'พักตัวระยะสั้น';

  const shortELo =
    shortRawAction === 'ENTRY'
      ? Math.max(bestDemand, price - safeAtr * 0.45)
      : Math.min(bestDemand, price - safeAtr * 0.45);
  const shortEHi =
    shortRawAction === 'ENTRY'
      ? price * (isForex ? 1.001 : 1.003)
      : Math.min(price * 0.996, Math.max(shortELo + safeAtr * 0.45, Math.min(e20, price * 0.996)));
  const shortSl = Math.min(shortELo, nearestSwingSup) - safeAtr * 0.75;
  const shortTp1 = Math.max(nearestSwingRes, price + safeAtr * 1.4);
  const shortTp2 = Math.max(higherSwingRes, shortTp1 + safeAtr * 1.4);
  const sDist = Math.max(safeAtr, shortTp1 - (shortELo + shortEHi) / 2);
  const sDaysLo = clamp(Math.round(sDist / Math.max(safeAtr * 0.65, 1e-9)), 2, 7);
  const sDaysHi = clamp(Math.round(sDist / Math.max(safeAtr * 0.28, 1e-9)), sDaysLo + 2, 14);

  const shortPlan = buildInstitutionalPlan(
    'SHORT',
    isForex ? 'ระยะสั้น (M15–H1)' : 'ระยะสั้น (Day / Swing)',
    '1D – 1M',
    shortScore,
    shortRawAction,
    shortTrend,
    shortELo,
    shortEHi,
    shortTp1,
    shortTp2,
    shortSl,
    isForex ? `ประมาณ ${sDaysLo}–${sDaysHi} วัน` : `ประมาณ ${sDaysLo}–${sDaysHi} วันทำการ`,
    isForex
      ? `อิงโครงสร้างระยะสั้น EMA20 (${fp(e20)}) และความผันผวน ~${atrPips} pips/วัน`
      : `วิเคราะห์ระยะสั้นจากแนวรับ-แนวต้านจริง, EMA20 (${fp(e20)}) และโมเมนตัมล่าสุด`,
    ({ finalAction, eLo, eHi, tp1, tp2, sl, slPips, tp1Pips }) => ({
      durationBasisThai: isForex
        ? `Forex ATR ~${atrPips} pips/วัน • ระยะ SL ~${slPips} pips / เป้า ~${tp1Pips} pips`
        : `อิงแนวรับ-แนวต้าน Swing จริง และอัตราแกว่งตัวเฉลี่ย ${fp(safeAtr)}/วัน`,
      planStepsThai:
        finalAction === 'EXIT'
          ? [
              `แนวโน้มระยะสั้นยังอ่อนแรง หลีกเลี่ยงการรีบเข้าซื้อสวนเทรนด์`,
              `หากมีสถานะอยู่ จับตาแนวรับสำคัญ ${fp(sl)} หากหลุดควรลดความเสี่ยงทันที`,
              `กรณีราคาดีดรีบาวด์เข้าใกล้แนวต้าน ${fp(tp1)} พิจารณาแบ่งขายทำกำไร/ลดพอร์ต`,
            ]
          : finalAction === 'WAIT'
          ? [
              `ยังไม่ควรไล่ราคา รอราคาถอยลงมาทดสอบโซนรับ ${fp(eLo)} – ${fp(eHi)} ก่อนค่อยเข้า`,
              `เมื่อเข้าในโซนได้แล้ว วางเป้าแบ่งทำกำไรที่ ${fp(tp1)} (เป้าถัดไป ${fp(tp2)})`,
              `คุมความเสี่ยงเคร่งครัด ตัดขาดทุนทันทีหากหลุด ${fp(sl)}${isForex ? ` (~${slPips} pips)` : ''}`,
            ]
          : [
              `ทยอยแบ่งเข้าซื้อในโซนได้เปรียบ ${fp(eLo)} – ${fp(eHi)}`,
              `แบ่งล็อกกำไร 50% ที่เป้าแรก ${fp(tp1)}${isForex ? ` (+${tp1Pips} pips)` : ''} แล้วเลื่อน SL มาที่ทุนเพื่อลุ้น ${fp(tp2)}`,
              `ตั้งตัดขาดทุนอย่างมีวินัยที่ ${fp(sl)}${isForex ? ` (~${slPips} pips)` : ''}`,
            ],
    })
  );

  // 2) MEDIUM-TERM PLAN (3M – 1Y) — 100% pure OHLC structural anchors (zero stale scanner `sig` mix!)
  const medScore = conviction;
  const medRawAction: SignalAction =
    rsi14 >= 72 || (price < e50 && price < s200 && medScore < 43) || medScore < 40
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
  const medSl = Math.min(medELo, deeperSwingSup) - safeAtr * 0.9;
  const medTp1 = Math.max(nearestSwingRes, price + safeAtr * 2.2);
  const medTp2 = Math.max(higherSwingRes, medTp1 + safeAtr * 2.0);
  const mDist = Math.max(safeAtr * 2.0, medTp1 - (medELo + medEHi) / 2);
  const mWeeksLo = clamp(Math.round(mDist / Math.max(safeAtr * 0.4, 1e-9) / 5), 2, 6);
  const mWeeksHi = clamp(Math.round(mDist / Math.max(safeAtr * 0.18, 1e-9) / 5), mWeeksLo + 2, 14);

  const medPlan = buildInstitutionalPlan(
    'MEDIUM',
    isForex ? 'ระยะกลาง (H4 – D1)' : 'ระยะกลาง (Swing / Position)',
    '3M – 1Y',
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
      ? `ผสานทิศทางดอกเบี้ย Carry กับโครงสร้าง EMA50 (${fp(e50)}) และ SMA200 (${fp(s200)})`
      : `วิเคราะห์จากฐานแนวรับ-แนวต้านจริง, EMA50 (${fp(e50)}) / SMA200 (${fp(s200)}) และกระแสเงินทุน`,
    ({ finalAction, eLo, eHi, tp1, tp2, sl, slPips, tp1Pips }) => ({
      durationBasisThai: isForex
        ? `Swing Forex ระยะ SL ~${slPips} pips • เป้า +${tp1Pips} pips`
        : `ประเมินจากแนวรับ-แนวต้านจริง และความผันผวน ~${annVol.toFixed(0)}%/ปี`,
      planStepsThai:
        finalAction === 'EXIT'
          ? [
              `โครงสร้างระยะกลางยังอยู่ใต้แรงขาย — ชะลอการเข้าซื้อใหม่และรอดูการสร้างฐานเหนือแนวรับ ${fp(eLo)}`,
              `หากถืออยู่แล้ว คุมความเสี่ยงเคร่งครัดหากราคาปิดหลุด ${fp(sl)}`,
              `หากมีการดีดตัวกลับใกล้แนวต้าน ${fp(tp1)} ใช้เป็นจังหวะปรับลดสัดส่วนเพื่อความปลอดภัย`,
            ]
          : finalAction === 'WAIT'
          ? [
              `รอราคาพักตัวลงมาในโซนได้เปรียบ ${fp(eLo)} – ${fp(eHi)} แล้วค่อยทยอยแบ่งซื้อ 2 ไม้`,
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

  // 3) LONG-TERM PLAN (3Y – MAX)
  const longScore = isForex
    ? clamp(Math.round(fundScore * 0.45 + techScore * 0.4 + sentScore * 0.15), 20, 96)
    : isCrypto || isGold
    ? clamp(Math.round(techScore * 0.55 + momScore * 0.3 + sentScore * 0.15), 20, 96)
    : clamp(Math.round(fundScore * 0.5 + techScore * 0.3 + sentScore * 0.2), 20, 96);
  const longRawAction: SignalAction =
    longScore >= 62 && rsi14 < 73 ? 'ENTRY' : longScore < 40 && price < s200 ? 'EXIT' : 'WAIT';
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
      ? `ดูแนวโน้มใหญ่เทียบ SMA200 (${fp(s200)}) และทิศทางดอกเบี้ยธนาคารกลาง`
      : `เน้นลงทุนตามแนวโน้มใหญ่เทียบ SMA200 (${fp(s200)}) และพื้นฐานระยะยาว`,
    ({ finalAction, eLo, eHi, tp1, tp2, sl }) => ({
      durationBasisThai: isForex
        ? 'อิงรอบดอกเบี้ยนโยบายธนาคารกลางและเส้นแนวโน้ม SMA200'
        : 'อิงแนวโน้มระยะยาวเหนือ/ใต้ SMA200 และโครงสร้างราคาจริง',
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

  const candleNote = candlePatterns.length
    ? ` โมเมนตัมราคาล่าสุดเกิดรูปแบบ ${candlePatterns[0][0]} (${candlePatterns[0][1]})`
    : '';
  const pocNote = struct.poc ? ` จุดสะสมวอลุ่มหลัก (POC) อยู่ที่ ${fp(struct.poc)}` : '';
  const btNote = backtest
    ? ` • สถิติย้อนหลัง 1 ปี (${backtest.trades} สัญญาณ): โอกาสชนะ ${backtest.winRatePct}% (Expectancy ${backtest.expectancyR >= 0 ? '+' : ''}${backtest.expectancyR}R)`
    : '';

  const atrLabel = isForex ? `ATR ${fp(atr14)}/วัน ≈ ${atrPips} pips` : `ATR ${fp(atr14)}/วัน`;

  const chartAnalysisThai = `กราฟของ ${displaySym} ${trendDesc} โดยมี ${rsiDesc}, ${macdDesc} และความผันผวน ~${annVol.toFixed(
    0
  )}%/ปี (${atrLabel})${pocNote}${candleNote}${btNote}`;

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

  const summaryThai = `AI ประเมิน ${displaySym} (${name}) จากกราฟจริง ${candles.length} แท่ง ได้คะแนนรวม ${conviction}/100 — ${trendDesc}${extSummary} ด้านพื้นฐาน: ${fundSummary} ขณะที่ข่าวล่าสุดมีโทน${newsTone} (บวก ${posNews.length} / ลบ ${negNews.length})${btNote}`;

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
  if (annVol >= 45) {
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
