import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart2,
  CandlestickChart,
  Crosshair,
  Flag,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { RawCandle, Timeframe, TimeframeTradePlan, UniverseAssetItem } from '../types';
import type { LockedAIPlanRecord, LockedPlanLiveStatus } from '../engine/aiPlanLockStore';
import { calcEMASeries } from '../utils/technicalAnalysis';
import { formatAssetPrice, formatPercent } from '../utils/format';

interface InteractiveChartProps {
  asset: UniverseAssetItem;
  candles: RawCandle[];
  loading?: boolean;
  timeframe: Timeframe;
  activePlan?: TimeframeTradePlan;
  lockedPlanRecord?: LockedAIPlanRecord | null;
  planLiveStatus?: LockedPlanLiveStatus;
  planStatusLabel?: string;
  onForceRefreshPlan?: () => void;
  onTimeframeChange: (tf: Timeframe) => void;
  onHoverPrice?: (price: number | null, label: string | null) => void;
}

const TIMEFRAMES: { id: Timeframe; label: string }[] = [
  { id: '1D', label: '1D' },
  { id: '5D', label: '5D' },
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '6M', label: '6M' },
  { id: 'YTD', label: 'YTD' },
  { id: '1Y', label: '1Y' },
  { id: '3Y', label: '3Y' },
  { id: '5Y', label: '5Y' },
  { id: '10Y', label: '10Y' },
  { id: 'MAX', label: 'MAX' },
];

/**
 * Aggregates raw candles into true composite OHLCV candles when there are more bars
 * than can fit crisply without overlapping (e.g., 250-400 bars on 1Y/5Y/MAX or mobile).
 * Preserves 100% real Open (first), High (max), Low (min), Close (last), Volume (sum).
 */
function aggregateOHLCV(bars: RawCandle[], maxBars: number): RawCandle[] {
  if (bars.length <= maxBars || maxBars < 10) return bars;
  const out: RawCandle[] = [];
  for (let i = 0; i < maxBars; i++) {
    const startIdx = Math.floor((i * bars.length) / maxBars);
    const endIdx = Math.max(startIdx + 1, Math.floor(((i + 1) * bars.length) / maxBars));
    const chunk = bars.slice(startIdx, endIdx);
    if (chunk.length === 0) continue;
    const first = chunk[0];
    const last = chunk[chunk.length - 1];
    let hi = -Infinity;
    let lo = Infinity;
    let vol = 0;
    for (const b of chunk) {
      const o = b.open > 0 ? b.open : b.close;
      const h = b.high > 0 ? Math.max(b.high, o, b.close) : Math.max(o, b.close);
      const l = b.low > 0 ? Math.min(b.low, o, b.close) : Math.min(o, b.close);
      if (h > hi) hi = h;
      if (l < lo) lo = l;
      vol += Math.max(0, b.volume || 0);
    }
    const openVal = first.open > 0 ? first.open : first.close;
    out.push({
      time: last.time,
      dateStr: last.dateStr,
      open: openVal,
      high: Math.max(hi, openVal, last.close),
      low: Math.min(lo, openVal, last.close),
      close: last.close,
      volume: Math.round(vol),
    });
  }
  return out;
}

function calcBollingerSeries(closes: number[], period = 20, mult = 2) {
  const upper: number[] = [];
  const middle: number[] = [];
  const lower: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = closes.slice(start, i + 1);
    const mean = slice.reduce((s, v) => s + v, 0) / slice.length;
    const variance =
      slice.reduce((s, v) => s + (v - mean) * (v - mean), 0) / slice.length;
    const std = Math.sqrt(variance);
    middle.push(mean);
    upper.push(mean + mult * std);
    lower.push(mean - mult * std);
  }
  return { upper, middle, lower };
}

function formatVolShort(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '—';
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(Math.round(v));
}

interface TrendRay {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  p1x: number;
  p1y: number;
  p2x: number;
  p2y: number;
}

/**
 * Magic Chart Auto-Technical Detector (100% Mathematical — Zero Guessed Future Lines!)
 * Detects real Swing Highs & Swing Lows from actual OHLC candles and draws:
 * - Uptrend Support Ray (connecting rising swing lows)
 * - Downtrend Resistance Ray (connecting falling swing highs)
 * - Key Horizontal Resistance & Support from actual structural pivots
 */
function detectMagicTechnicalLines(
  coords: Array<{ x: number; high: number; low: number; highY: number; lowY: number }>,
  toY: (val: number) => number,
  rightEdgeX: number,
  padTop: number,
  maxPlotY: number
): {
  uptrendRay: TrendRay | null;
  downtrendRay: TrendRay | null;
  keyResistY: number | null;
  keySupportY: number | null;
} {
  const n = coords.length;
  if (n < 14) {
    return { uptrendRay: null, downtrendRay: null, keyResistY: null, keySupportY: null };
  }

  const win = n >= 55 ? 3 : 2;
  const swingHighs: number[] = [];
  const swingLows: number[] = [];

  for (let i = win; i < n - win; i++) {
    let isHigh = true;
    let isLow = true;
    for (let k = i - win; k <= i + win; k++) {
      if (k === i) continue;
      if (coords[k].high >= coords[i].high) isHigh = false;
      if (coords[k].low <= coords[i].low) isLow = false;
    }
    if (isHigh) swingHighs.push(i);
    if (isLow) swingLows.push(i);
  }

  const clampY = (y: number) => Math.max(padTop + 4, Math.min(maxPlotY - 4, y));

  // Build Uptrend Support Ray from the most recent pair of rising Swing Lows
  let uptrendRay: TrendRay | null = null;
  for (let idx = swingLows.length - 1; idx >= 1; idx--) {
    const i2 = swingLows[idx];
    const i1 = swingLows[idx - 1];
    if (i2 - i1 < 4) continue;
    const p1 = coords[i1];
    const p2 = coords[i2];
    if (p2.low > p1.low) {
      const slope = (p2.low - p1.low) / Math.max(1, p2.x - p1.x);
      const endVal = p2.low + slope * (rightEdgeX - p2.x);
      const endY = toY(endVal);
      if (endY >= padTop - 25 && endY <= maxPlotY + 25) {
        uptrendRay = {
          x1: p1.x,
          y1: p1.lowY,
          x2: rightEdgeX,
          y2: clampY(endY),
          p1x: p1.x,
          p1y: p1.lowY,
          p2x: p2.x,
          p2y: p2.lowY,
        };
        break;
      }
    }
  }

  // Build Downtrend Resistance Ray from the most recent pair of falling Swing Highs
  let downtrendRay: TrendRay | null = null;
  for (let idx = swingHighs.length - 1; idx >= 1; idx--) {
    const i2 = swingHighs[idx];
    const i1 = swingHighs[idx - 1];
    if (i2 - i1 < 4) continue;
    const p1 = coords[i1];
    const p2 = coords[i2];
    if (p2.high < p1.high) {
      const slope = (p2.high - p1.high) / Math.max(1, p2.x - p1.x);
      const endVal = p2.high + slope * (rightEdgeX - p2.x);
      const endY = toY(endVal);
      if (endY >= padTop - 25 && endY <= maxPlotY + 25) {
        downtrendRay = {
          x1: p1.x,
          y1: p1.highY,
          x2: rightEdgeX,
          y2: clampY(endY),
          p1x: p1.x,
          p1y: p1.highY,
          p2x: p2.x,
          p2y: p2.highY,
        };
        break;
      }
    }
  }

  // Key Horizontal Resistance (highest swing high in recent 65% of chart)
  const recentCut = Math.floor(n * 0.35);
  const recentHighs = swingHighs.filter((i) => i >= recentCut);
  const recentLows = swingLows.filter((i) => i >= recentCut);
  const keyResistIdx =
    recentHighs.length > 0
      ? recentHighs.reduce((best, i) => (coords[i].high > coords[best].high ? i : best), recentHighs[0])
      : null;
  const keySupportIdx =
    recentLows.length > 0
      ? recentLows.reduce((best, i) => (coords[i].low < coords[best].low ? i : best), recentLows[0])
      : null;

  return {
    uptrendRay,
    downtrendRay,
    keyResistY: keyResistIdx !== null ? coords[keyResistIdx].highY : null,
    keySupportY: keySupportIdx !== null ? coords[keySupportIdx].lowY : null,
  };
}

export const InteractiveChart: React.FC<InteractiveChartProps> = ({
  asset,
  candles,
  loading = false,
  timeframe,
  activePlan,
  lockedPlanRecord,
  planLiveStatus,
  planStatusLabel,
  onForceRefreshPlan,
  onTimeframeChange,
  onHoverPrice,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [boxWidth, setBoxWidth] = useState<number>(640);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Chart Type (Candlestick OHLC vs Line) & Pro Indicator Overlays
  const [chartType, setChartType] = useState<'LINE' | 'CANDLE'>('CANDLE');
  const [showMagicLines, setShowMagicLines] = useState<boolean>(true);
  const [showEma20, setShowEma20] = useState<boolean>(true);
  const [showEma50, setShowEma50] = useState<boolean>(true);
  const [showEma200, setShowEma200] = useState<boolean>(false);
  const [showBB, setShowBB] = useState<boolean>(false);
  const [showVolume, setShowVolume] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(false);
  const [showPlanOverlay, setShowPlanOverlay] = useState<boolean>(true);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      if (w > 120) setBoxWidth(w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const chartH = boxWidth < 460 ? 260 : 316;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 32;
  const padBottom = showVolume ? 54 : 32;

  const isMultiYear =
    timeframe === '3Y' || timeframe === '5Y' || timeframe === '10Y' || timeframe === 'MAX';

  const chartData = useMemo(() => {
    if (!candles || candles.length === 0) return null;

    let sliced = candles;
    if (timeframe === '1M' && candles.length > 26) sliced = candles.slice(-22);
    else if (timeframe === '3M' && candles.length > 70) sliced = candles.slice(-65);
    else if (timeframe === '6M' && candles.length > 136) sliced = candles.slice(-130);
    else if (timeframe === 'YTD') {
      const yr = `${new Date().getFullYear()}-`;
      const ytd = candles.filter((c) => c.dateStr.startsWith(yr));
      if (ytd.length >= 2) sliced = ytd;
    }

    if (sliced.length === 0) return null;

    const showPlanInRangePreview =
      showPlanOverlay &&
      Boolean(activePlan) &&
      !isMultiYear;

    const planZoneW =
      showPlanInRangePreview && activePlan
        ? Math.min(116, Math.max(72, Math.round(boxWidth * 0.16)))
        : 0;
    const usableW = Math.max(80, boxWidth - padLeft - padRight - planZoneW);

    // Aggregate candles smoothly only when slots would become < 5.5px wide (zero overlap, consistent spacing!)
    const maxVisibleCandles = Math.max(44, Math.floor(usableW / 5.5));
    const displayBars =
      chartType === 'CANDLE' && sliced.length > maxVisibleCandles
        ? aggregateOHLCV(sliced, maxVisibleCandles)
        : sliced;

    const closesForInd = displayBars.map((c) => c.close);
    const ema20Slice = calcEMASeries(closesForInd, Math.min(20, Math.max(5, Math.floor(displayBars.length / 3))));
    const ema50Slice = calcEMASeries(closesForInd, Math.min(50, Math.max(10, Math.floor(displayBars.length / 2))));
    const ema200Slice = calcEMASeries(closesForInd, Math.min(200, displayBars.length));
    const bbSeries = calcBollingerSeries(closesForInd, Math.min(20, Math.max(6, displayBars.length)), 2);

    const prices = displayBars.map((c) => c.close);
    const highs = displayBars.map((c) => (c.high > 0 ? Math.max(c.high, c.open || c.close, c.close) : c.close));
    const lows = displayBars.map((c) => (c.low > 0 ? Math.min(c.low, c.open || c.close, c.close) : c.close));
    const volumes = displayBars.map((c) => Math.max(0, c.volume || 0));
    const maxVol = Math.max(0, ...volumes);
    const hasVolume = maxVol > 0;

    const periodLow = Math.min(...(chartType === 'CANDLE' ? lows : prices));
    const periodHigh = Math.max(...(chartType === 'CANDLE' ? highs : prices));
    const firstClose = displayBars[0].close || 1;
    const lastClose = displayBars[displayBars.length - 1].close || firstClose;
    const periodChangePct = firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;

    let peakIdx = 0;
    let troughIdx = 0;
    for (let i = 1; i < displayBars.length; i++) {
      if ((chartType === 'CANDLE' ? highs[i] : prices[i]) > (chartType === 'CANDLE' ? highs[peakIdx] : prices[peakIdx])) {
        peakIdx = i;
      }
      if ((chartType === 'CANDLE' ? lows[i] : prices[i]) < (chartType === 'CANDLE' ? lows[troughIdx] : prices[troughIdx])) {
        troughIdx = i;
      }
    }

    const showSRInRange =
      showZones &&
      Boolean(asset.signal) &&
      !isMultiYear &&
      asset.signal.support1 >= periodLow * 0.7 &&
      asset.signal.resistance1 <= periodHigh * 1.3;

    const showPlanInRange =
      showPlanInRangePreview &&
      Boolean(activePlan) &&
      activePlan!.stopLoss >= periodLow * 0.72 &&
      activePlan!.takeProfit1 <= periodHigh * 1.35;

    const extraLevels: number[] = [];
    if (showEma20 && displayBars.length >= 10) extraLevels.push(...ema20Slice);
    if (showEma50 && displayBars.length >= 10) extraLevels.push(...ema50Slice);
    if (showEma200 && displayBars.length >= 16) extraLevels.push(...ema200Slice);
    if (showBB && displayBars.length >= 10) extraLevels.push(...bbSeries.upper, ...bbSeries.lower);
    if (showSRInRange && asset.signal) {
      extraLevels.push(asset.signal.support1, asset.signal.resistance1);
    }
    if (showPlanInRange && activePlan) {
      extraLevels.push(activePlan.stopLoss, activePlan.takeProfit1);
    }

    const min = Math.min(periodLow, ...(extraLevels.length ? extraLevels : [periodLow]));
    const max = Math.max(periodHigh, ...(extraLevels.length ? extraLevels : [periodHigh]));
    const range = Math.max(max - min, min * (asset.category === 'FOREX' ? 0.0008 : 0.008));

    const usableH = Math.max(80, chartH - padTop - padBottom);
    const toY = (val: number) => padTop + usableH - ((val - min) / range) * usableH;

    const slotW = usableW / Math.max(1, displayBars.length);
    const candleW = Math.max(3, Math.min(22, slotW * 0.72));
    const volAreaBottom = chartH - 8;
    const volMaxH = 34;

    const coords = displayBars.map((c, i) => {
      const openPx = c.open > 0 ? c.open : c.close;
      const highPx = c.high > 0 ? Math.max(c.high, openPx, c.close) : Math.max(openPx, c.close);
      const lowPx = c.low > 0 ? Math.min(c.low, openPx, c.close) : Math.min(openPx, c.close);
      const isUpBar = c.close >= openPx;
      const x = padLeft + (i + 0.5) * slotW;
      const vol = Math.max(0, c.volume || 0);
      const volH = hasVolume ? Math.max(2, (vol / maxVol) * volMaxH) : 0;

      return {
        x,
        y: toY(c.close),
        openY: toY(openPx),
        highY: toY(highPx),
        lowY: toY(lowPx),
        open: openPx,
        high: highPx,
        low: lowPx,
        price: c.close,
        volume: vol,
        volH,
        volY: volAreaBottom - volH,
        isUpBar,
        dateStr: c.dateStr,
        pctFromStart: firstClose > 0 ? ((c.close - firstClose) / firstClose) * 100 : 0,
        ema20: ema20Slice[i] ?? c.close,
        ema50: ema50Slice[i] ?? c.close,
        ema200: ema200Slice[i] ?? c.close,
        bbUpper: bbSeries.upper[i] ?? c.close,
        bbLower: bbSeries.lower[i] ?? c.close,
      };
    });

    const magicLines = showMagicLines
      ? detectMagicTechnicalLines(
          coords,
          toY,
          padLeft + usableW,
          padTop,
          padTop + usableH
        )
      : { uptrendRay: null, downtrendRay: null, keyResistY: null, keySupportY: null };

    const pointsStr = coords.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
    const areaStr = `${coords[0].x.toFixed(1)},${chartH - padBottom + 12} ${pointsStr} ${coords[
      coords.length - 1
    ].x.toFixed(1)},${chartH - padBottom + 12}`;
    const ema20Str = coords
      .map((pt) => `${pt.x.toFixed(1)},${toY(pt.ema20).toFixed(1)}`)
      .join(' ');
    const ema50Str = coords
      .map((pt) => `${pt.x.toFixed(1)},${toY(pt.ema50).toFixed(1)}`)
      .join(' ');
    const ema200Str = coords
      .map((pt) => `${pt.x.toFixed(1)},${toY(pt.ema200).toFixed(1)}`)
      .join(' ');
    const bbUpperStr = coords
      .map((pt) => `${pt.x.toFixed(1)},${toY(pt.bbUpper).toFixed(1)}`)
      .join(' ');
    const bbLowerStr = coords
      .map((pt) => `${pt.x.toFixed(1)},${toY(pt.bbLower).toFixed(1)}`)
      .join(' ');
    const bbPolyStr = [
      ...coords.map((pt) => `${pt.x.toFixed(1)},${toY(pt.bbUpper).toFixed(1)}`),
      ...[...coords].reverse().map((pt) => `${pt.x.toFixed(1)},${toY(pt.bbLower).toFixed(1)}`),
    ].join(' ');

    const isPositive = lastClose >= firstClose;
    const midIdx = Math.floor(coords.length / 2);

    const gridLevels = [max, (max + min) / 2, min].map((val) => ({
      val,
      y: toY(val),
    }));

    return {
      coords,
      slotW,
      candleW,
      planZoneW: showPlanInRange ? planZoneW : 0,
      usableW,
      hasVolume,
      magicLines,
      pointsStr,
      areaStr,
      ema20Str,
      ema50Str,
      ema200Str,
      bbUpperStr,
      bbLowerStr,
      bbPolyStr,
      isPositive,
      periodChangePct,
      peakPt: coords[peakIdx],
      troughPt: coords[troughIdx],
      lastPt: coords[coords.length - 1],
      startDate: coords[0]?.dateStr || '',
      midDate: coords[midIdx]?.dateStr || '',
      endDate: coords[coords.length - 1]?.dateStr || '',
      gridLevels,
      showSRInRange,
      supportY: showSRInRange && asset.signal ? toY(asset.signal.support1) : null,
      resistanceY: showSRInRange && asset.signal ? toY(asset.signal.resistance1) : null,
      showPlanInRange,
      tp1Y: showPlanInRange && activePlan ? toY(activePlan.takeProfit1) : null,
      slY: showPlanInRange && activePlan ? toY(activePlan.stopLoss) : null,
      entryTopY:
        showPlanInRange && activePlan
          ? toY(Math.max(activePlan.entryLow, activePlan.entryHigh))
          : null,
      entryBotY:
        showPlanInRange && activePlan
          ? toY(Math.min(activePlan.entryLow, activePlan.entryHigh))
          : null,
    };
  }, [
    candles,
    asset.signal,
    asset.category,
    timeframe,
    chartType,
    showMagicLines,
    showEma20,
    showEma50,
    showEma200,
    showBB,
    showVolume,
    showZones,
    showPlanOverlay,
    activePlan,
    isMultiYear,
    boxWidth,
    chartH,
    padBottom,
  ]);

  if (!chartData) {
    return (
      <div ref={wrapRef} className="h-64 flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#00B843]" />
      </div>
    );
  }

  const strokeColor = chartData.isPositive ? '#00C853' : '#EB3B5A';
  const fillStopColor = chartData.isPositive ? '#5DF591' : '#FDA4AF';
  const gradId = `dime-chart-${asset.symbol.replace(/[^a-zA-Z0-9]/g, '')}-${timeframe}-${
    chartData.isPositive ? 'up' : 'down'
  }`;

  const handlePointer = (clientX: number) => {
    if (!wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const rawIdx = Math.floor((clientX - rect.left - padLeft) / Math.max(1, chartData.slotW));
    const idx = Math.max(0, Math.min(chartData.coords.length - 1, rawIdx));
    setHoverIdx(idx);
    if (onHoverPrice && chartData.coords[idx]) {
      onHoverPrice(chartData.coords[idx].price, chartData.coords[idx].dateStr);
    }
  };

  const clearHover = () => {
    setHoverIdx(null);
    if (onHoverPrice) onHoverPrice(null, null);
  };

  const activePoint = hoverIdx !== null ? chartData.coords[hoverIdx] : null;
  const readoutPt = activePoint || chartData.lastPt;
  const shownPct = activePoint ? activePoint.pctFromStart : chartData.periodChangePct;

  return (
    <div className="select-none space-y-2.5">
      {/* Top Toolbar: Period % + Line/Candlestick Switcher + Magic Chart & Pro Indicators */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold tabular-nums ${
              shownPct >= 0
                ? 'bg-[#E8FBF0] text-[#008A33]'
                : 'bg-[#FFF0F2] text-[#E11D48]'
            }`}
          >
            <span>{timeframe}</span>
            <span>{formatPercent(shownPct)}</span>
          </span>

          {/* Line vs Candlestick Mode Switcher */}
          <div className="inline-flex bg-[#F4F6FA] border border-[#EAEEF4] p-0.5 rounded-full">
            <button
              type="button"
              onClick={() => setChartType('CANDLE')}
              title="กราฟแท่งเทียน (Candlestick OHLC)"
              className={`relative px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                chartType === 'CANDLE' ? 'text-white' : 'text-[#64748B] hover:text-[#111111]'
              }`}
            >
              {chartType === 'CANDLE' && (
                <motion.span
                  layoutId="kairo-chart-type-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                  className="absolute inset-0 rounded-full kairo-spring-pill"
                />
              )}
              <CandlestickChart className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">แท่งเทียน</span>
            </button>
            <button
              type="button"
              onClick={() => setChartType('LINE')}
              title="กราฟเส้น (Line / Area)"
              className={`relative px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                chartType === 'LINE' ? 'text-white' : 'text-[#64748B] hover:text-[#111111]'
              }`}
            >
              {chartType === 'LINE' && (
                <motion.span
                  layoutId="kairo-chart-type-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                  className="absolute inset-0 rounded-full kairo-spring-pill"
                />
              )}
              <TrendingUp className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">เส้น</span>
            </button>
          </div>
        </div>

        {/* Magic Chart Auto-Lines & Pro Indicator Toggle Pills */}
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setShowMagicLines((v) => !v)}
            title="เมจิกกราฟ: ตีเส้นแนวโน้ม (Trendline) และแนวรับ-แนวต้านสำคัญอัตโนมัติจากแท่งเทียนจริง"
            className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border transition cursor-pointer inline-flex items-center gap-1 ${
              showMagicLines
                ? 'bg-[#FFF9EB] border-[#FCD34D] text-[#B45309]'
                : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
            }`}
          >
            <Sparkles className="w-3 h-3 text-[#F59E0B]" />
            <span>Magic</span>
          </button>

          <button
            type="button"
            onClick={() => setShowEma20((v) => !v)}
            className={`px-2 py-1 rounded-full text-[10.5px] font-extrabold border transition cursor-pointer inline-flex items-center gap-1 ${
              showEma20
                ? 'bg-[#EFF6FF] border-[#7DD3FC] text-[#0284C7]'
                : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7]" />
            EMA20
          </button>

          <button
            type="button"
            onClick={() => setShowEma50((v) => !v)}
            className={`px-2 py-1 rounded-full text-[10.5px] font-extrabold border transition cursor-pointer inline-flex items-center gap-1 ${
              showEma50
                ? 'bg-[#FFF9EB] border-[#FCD34D] text-[#D97706]'
                : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
            EMA50
          </button>

          <button
            type="button"
            onClick={() => setShowEma200((v) => !v)}
            className={`px-2 py-1 rounded-full text-[10.5px] font-extrabold border transition cursor-pointer inline-flex items-center gap-1 ${
              showEma200
                ? 'bg-[#F3E8FF] border-[#D8B4FE] text-[#9333EA]'
                : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#A855F7]" />
            EMA200
          </button>

          <button
            type="button"
            onClick={() => setShowBB((v) => !v)}
            title="Bollinger Bands (20, 2σ)"
            className={`px-2 py-1 rounded-full text-[10.5px] font-extrabold border transition cursor-pointer inline-flex items-center gap-1 ${
              showBB
                ? 'bg-[#EFF6FF] border-[#38BDF8] text-[#0284C7]'
                : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
            }`}
          >
            BB
          </button>

          {chartData.hasVolume && (
            <button
              type="button"
              onClick={() => setShowVolume((v) => !v)}
              title="แสดง/ซ่อนปริมาณการซื้อขาย (Volume)"
              className={`px-2 py-1 rounded-full text-[10.5px] font-extrabold border transition cursor-pointer inline-flex items-center gap-1 ${
                showVolume
                  ? 'bg-[#E8FBF0] border-[#A7F3D0] text-[#009939]'
                  : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
              }`}
            >
              <BarChart2 className="w-3 h-3" />
              Vol
            </button>
          )}

          {!isMultiYear && (
            <>
              <button
                type="button"
                onClick={() => setShowPlanOverlay((v) => !v)}
                title="แสดง/ซ่อนโซนแผนเทรด AI (โซนซื้อเหลือง / เป้าขายเขียว / ตัดขาดทุนแดง)"
                className={`w-7 h-7 rounded-full flex items-center justify-center border transition cursor-pointer ${
                  showPlanOverlay
                    ? 'bg-[#E8FBF0] border-[#A7F3D0] text-[#009939]'
                    : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setShowZones((v) => !v)}
                title="แสดง/ซ่อนแนวรับ-แนวต้าน AI"
                className={`w-7 h-7 rounded-full flex items-center justify-center border transition cursor-pointer ${
                  showZones
                    ? 'kairo-spring-pill border-[#00C853] text-[#5DF591]'
                    : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Locked AI Plan Timestamp & Status Banner (Pro Non-Flip-Flop Indicator) */}
      {lockedPlanRecord && !isMultiYear && (
        <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] px-3 py-2 flex items-center justify-between gap-2 flex-wrap text-[11px]">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="inline-flex items-center gap-1 font-extrabold text-[#111111]">
              <Lock className="w-3 h-3 text-[#00B843] shrink-0" />
              <span>แผน AI ออกเมื่อ:</span>
              <span className="text-[#009939] tabular-nums">{lockedPlanRecord.createdDateThai}</span>
            </span>
            {lockedPlanRecord.revision > 1 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#EFF6FF] text-[#0284C7] text-[9.5px] font-black">
                ปรับแผน #{lockedPlanRecord.revision}
              </span>
            )}
            {planStatusLabel && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  planLiveStatus === 'TP1_HIT' || planLiveStatus === 'TP2_HIT'
                    ? 'bg-[#E8FBF0] text-[#009939]'
                    : planLiveStatus === 'WATCH_SL'
                    ? 'bg-[#FFF0F2] text-[#E11D48]'
                    : planLiveStatus === 'IN_ZONE'
                    ? 'bg-[#FFF9EB] text-[#B45309]'
                    : 'bg-white border border-[#EAEEF4] text-[#64748B]'
                }`}
              >
                {planStatusLabel}
              </span>
            )}
          </div>
          {onForceRefreshPlan && (
            <button
              type="button"
              onClick={onForceRefreshPlan}
              title="สั่งให้ AI วิเคราะห์โครงสร้างกราฟและออกแผนใหม่ทันที"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white hover:bg-[#F1F5F9] border border-[#EAEEF4] text-[10px] font-extrabold text-[#64748B] hover:text-[#111111] transition cursor-pointer shrink-0"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              <span>วิเคราะห์ใหม่</span>
            </button>
          )}
        </div>
      )}

      {/* Live OHLCV Bar */}
      {readoutPt && (
        <div className="flex items-center gap-3 flex-wrap text-[11px] font-bold text-[#64748B] px-1 tabular-nums">
          <span className="text-[#94A3B8]">{readoutPt.dateStr}</span>
          <span>
            O <strong className="text-[#111111]">{formatAssetPrice(readoutPt.open, asset)}</strong>
          </span>
          <span>
            H <strong className="text-[#009939]">{formatAssetPrice(readoutPt.high, asset)}</strong>
          </span>
          <span>
            L <strong className="text-[#E11D48]">{formatAssetPrice(readoutPt.low, asset)}</strong>
          </span>
          <span>
            C{' '}
            <strong className={readoutPt.isUpBar ? 'text-[#009939]' : 'text-[#E11D48]'}>
              {formatAssetPrice(readoutPt.price, asset)}
            </strong>
          </span>
          {chartData.hasVolume && readoutPt.volume > 0 && (
            <span>
              Vol <strong className="text-[#111111]">{formatVolShort(readoutPt.volume)}</strong>
            </span>
          )}
        </div>
      )}

      {/* True 1:1 Pixel-Ratio Chart Canvas */}
      <div
        ref={wrapRef}
        className="relative w-full rounded-2xl bg-[#FAFBFD] border border-[#EEF2F6] overflow-hidden cursor-crosshair touch-none"
        style={{ height: chartH }}
        onMouseMove={(e) => handlePointer(e.clientX)}
        onMouseLeave={clearHover}
        onTouchStart={(e) => e.touches[0] && handlePointer(e.touches[0].clientX)}
        onTouchMove={(e) => e.touches[0] && handlePointer(e.touches[0].clientX)}
        onTouchEnd={clearHover}
      >
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60 backdrop-blur-[1px]">
            <div className="w-9 h-9 rounded-full bg-white border border-[#E2E7EE] shadow-xs flex items-center justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-[#00B843]" />
            </div>
          </div>
        )}

        <svg
          width={boxWidth}
          height={chartH}
          viewBox={`0 0 ${boxWidth} ${chartH}`}
          className="block w-full h-full"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fillStopColor} stopOpacity="0.34" />
              <stop offset="96%" stopColor={fillStopColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Subtle Horizontal Grid Lines */}
          {chartData.gridLevels.map((g, idx) => (
            <line
              key={idx}
              x1={padLeft}
              y1={g.y}
              x2={boxWidth - padRight}
              y2={g.y}
              stroke="var(--kairo-svg-grid-fx)"
              strokeWidth="1"
            />
          ))}

          {/* Bollinger Bands Shaded Channel (20, 2σ) */}
          {showBB && chartData.coords.length >= 10 && (
            <g>
              <polygon points={chartData.bbPolyStr} fill="#38BDF8" fillOpacity="0.11" />
              <polyline
                fill="none"
                stroke="#38BDF8"
                strokeOpacity="0.65"
                strokeWidth="1.2"
                strokeDasharray="3 3"
                points={chartData.bbUpperStr}
              />
              <polyline
                fill="none"
                stroke="#38BDF8"
                strokeOpacity="0.65"
                strokeWidth="1.2"
                strokeDasharray="3 3"
                points={chartData.bbLowerStr}
              />
            </g>
          )}

          {/* AI Plan Zones: YELLOW Entry Zone + GREEN Profit Box + RED SL Box (Zero Fake Prediction Lines!) */}
          {chartData.showPlanInRange &&
            activePlan &&
            chartData.entryTopY !== null &&
            chartData.entryBotY !== null &&
            chartData.tp1Y !== null &&
            chartData.slY !== null && (() => {
              const planX = padLeft + chartData.usableW + 6;
              const planW = Math.max(36, boxWidth - padRight - planX);
              const entryY = Math.min(chartData.entryTopY, chartData.entryBotY);
              const entryH = Math.max(5, Math.abs(chartData.entryBotY - chartData.entryTopY));
              const profitTop = Math.min(chartData.tp1Y, entryY);
              const profitH = Math.max(4, Math.abs(entryY - chartData.tp1Y));
              const riskTop = Math.min(entryY + entryH, chartData.slY);
              const riskH = Math.max(4, Math.abs(chartData.slY - (entryY + entryH)));

              return (
                <g>
                  {/* YELLOW Entry Buy Zone Band across Chart */}
                  <rect
                    x={padLeft}
                    y={entryY}
                    width={boxWidth - padLeft - padRight}
                    height={entryH}
                    fill="#F59E0B"
                    fillOpacity="0.16"
                  />
                  <line
                    x1={padLeft}
                    y1={entryY}
                    x2={boxWidth - padRight}
                    y2={entryY}
                    stroke="#F59E0B"
                    strokeOpacity="0.5"
                    strokeWidth="1"
                    strokeDasharray="4 3"
                  />
                  <line
                    x1={padLeft}
                    y1={entryY + entryH}
                    x2={boxWidth - padRight}
                    y2={entryY + entryH}
                    stroke="#F59E0B"
                    strokeOpacity="0.5"
                    strokeWidth="1"
                    strokeDasharray="4 3"
                  />

                  {/* Green Profit Zone Box (Entry -> TP1) */}
                  <rect
                    x={planX}
                    y={profitTop}
                    width={planW}
                    height={profitH}
                    rx="6"
                    fill="#00C853"
                    fillOpacity="0.18"
                    stroke="#00C853"
                    strokeOpacity="0.45"
                    strokeWidth="1"
                  />

                  {/* Yellow Entry Zone Box in Plan Strip */}
                  <rect
                    x={planX}
                    y={entryY}
                    width={planW}
                    height={entryH}
                    rx="4"
                    fill="#F59E0B"
                    fillOpacity="0.28"
                    stroke="#F59E0B"
                    strokeOpacity="0.65"
                    strokeWidth="1"
                  />

                  {/* Red Stop-Loss Risk Box (Entry -> SL) */}
                  <rect
                    x={planX}
                    y={riskTop}
                    width={planW}
                    height={riskH}
                    rx="6"
                    fill="#EB3B5A"
                    fillOpacity="0.16"
                    stroke="#EB3B5A"
                    strokeOpacity="0.45"
                    strokeWidth="1"
                  />

                  {/* TP1 & SL Clean Horizontal Reference Lines */}
                  <line
                    x1={padLeft}
                    y1={chartData.tp1Y}
                    x2={boxWidth - padRight}
                    y2={chartData.tp1Y}
                    stroke="#00B843"
                    strokeOpacity="0.6"
                    strokeWidth="1.3"
                    strokeDasharray="5 4"
                  />
                  <line
                    x1={padLeft}
                    y1={chartData.slY}
                    x2={boxWidth - padRight}
                    y2={chartData.slY}
                    stroke="#EB3B5A"
                    strokeOpacity="0.6"
                    strokeWidth="1.3"
                    strokeDasharray="5 4"
                  />
                </g>
              );
            })()}

          {/* Magic Chart Real Auto-Drawn Trendlines & Structural Key S/R (100% Real Historical Pivots!) */}
          {showMagicLines && (
            <g>
              {chartData.magicLines.keyResistY !== null && (
                <line
                  x1={padLeft}
                  y1={chartData.magicLines.keyResistY}
                  x2={padLeft + chartData.usableW}
                  y2={chartData.magicLines.keyResistY}
                  stroke="#FB7185"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                  strokeDasharray="3 4"
                />
              )}
              {chartData.magicLines.keySupportY !== null && (
                <line
                  x1={padLeft}
                  y1={chartData.magicLines.keySupportY}
                  x2={padLeft + chartData.usableW}
                  y2={chartData.magicLines.keySupportY}
                  stroke="#38BDF8"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                  strokeDasharray="3 4"
                />
              )}
              {chartData.magicLines.uptrendRay && (
                <g>
                  <line
                    x1={chartData.magicLines.uptrendRay.x1}
                    y1={chartData.magicLines.uptrendRay.y1}
                    x2={chartData.magicLines.uptrendRay.x2}
                    y2={chartData.magicLines.uptrendRay.y2}
                    stroke="#00C853"
                    strokeOpacity="0.85"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                  <circle
                    cx={chartData.magicLines.uptrendRay.p1x}
                    cy={chartData.magicLines.uptrendRay.p1y}
                    r="3.2"
                    fill="#00C853"
                    stroke="var(--kairo-svg-stroke-white)"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={chartData.magicLines.uptrendRay.p2x}
                    cy={chartData.magicLines.uptrendRay.p2y}
                    r="3.2"
                    fill="#00C853"
                    stroke="var(--kairo-svg-stroke-white)"
                    strokeWidth="1.5"
                  />
                </g>
              )}
              {chartData.magicLines.downtrendRay && (
                <g>
                  <line
                    x1={chartData.magicLines.downtrendRay.x1}
                    y1={chartData.magicLines.downtrendRay.y1}
                    x2={chartData.magicLines.downtrendRay.x2}
                    y2={chartData.magicLines.downtrendRay.y2}
                    stroke="#EB3B5A"
                    strokeOpacity="0.85"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                  <circle
                    cx={chartData.magicLines.downtrendRay.p1x}
                    cy={chartData.magicLines.downtrendRay.p1y}
                    r="3.2"
                    fill="#EB3B5A"
                    stroke="var(--kairo-svg-stroke-white)"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={chartData.magicLines.downtrendRay.p2x}
                    cy={chartData.magicLines.downtrendRay.p2y}
                    r="3.2"
                    fill="#EB3B5A"
                    stroke="var(--kairo-svg-stroke-white)"
                    strokeWidth="1.5"
                  />
                </g>
              )}
            </g>
          )}

          {/* Extra AI Support / Resistance Toggle Lines */}
          {chartData.showSRInRange && chartData.resistanceY !== null && (
            <line
              x1={padLeft}
              y1={chartData.resistanceY}
              x2={boxWidth - padRight}
              y2={chartData.resistanceY}
              stroke="rgba(225, 29, 72, 0.45)"
              strokeWidth="1.3"
              strokeDasharray="3 4"
            />
          )}
          {chartData.showSRInRange && chartData.supportY !== null && (
            <line
              x1={padLeft}
              y1={chartData.supportY}
              x2={boxWidth - padRight}
              y2={chartData.supportY}
              stroke="rgba(0, 184, 67, 0.45)"
              strokeWidth="1.3"
              strokeDasharray="3 4"
            />
          )}

          {/* Bottom Volume Histogram Bars (Pixel-snapped dead center with candle) */}
          {showVolume && chartData.hasVolume && (
            <g>
              {chartData.coords.map((pt, i) => {
                const cx = Math.round(pt.x) + 0.5;
                const halfW = Math.max(1, Math.floor(chartData.candleW / 2));
                return (
                  <rect
                    key={`vol-${i}`}
                    x={cx - halfW}
                    y={pt.volY}
                    width={halfW * 2}
                    height={pt.volH}
                    rx="1"
                    fill={pt.isUpBar ? '#00C853' : '#EB3B5A'}
                    fillOpacity={hoverIdx === i ? '0.68' : '0.28'}
                  />
                );
              })}
            </g>
          )}

          {/* Line/Area Mode OR Crisp Pixel-Aligned Candlestick OHLC Mode */}
          {chartType === 'LINE' ? (
            <>
              <polygon points={chartData.areaStr} fill={`url(#${gradId})`} />
              <polyline
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={chartData.pointsStr}
              />
            </>
          ) : (
            <g>
              {chartData.coords.map((pt, i) => {
                const cx = Math.round(pt.x) + 0.5;
                const halfW = Math.max(1, Math.floor(chartData.candleW / 2));
                const rawH = Math.abs(pt.y - pt.openY);
                const isDoji = rawH < 1.5;
                const bodyTop = isDoji ? pt.y - 0.75 : Math.min(pt.openY, pt.y);
                const bodyH = isDoji ? 1.5 : rawH;
                const wickTop = Math.min(pt.highY, bodyTop);
                const wickBot = Math.max(pt.lowY, bodyTop + bodyH);
                const cColor = pt.isUpBar ? '#00C853' : '#EB3B5A';
                return (
                  <g key={`c-${i}`} opacity={hoverIdx !== null && hoverIdx !== i ? 0.78 : 1}>
                    <line
                      x1={cx}
                      y1={wickTop}
                      x2={cx}
                      y2={wickBot}
                      stroke={cColor}
                      strokeWidth="1.2"
                      shapeRendering="crispEdges"
                    />
                    <rect
                      x={cx - halfW}
                      y={bodyTop}
                      width={halfW * 2}
                      height={bodyH}
                      rx={halfW >= 3 ? 1 : 0}
                      fill={cColor}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* EMA Overlays (EMA 200 / EMA 50 / EMA 20) */}
          {showEma200 && chartData.coords.length >= 16 && (
            <polyline
              fill="none"
              stroke="#A855F7"
              strokeOpacity="0.8"
              strokeWidth="1.6"
              points={chartData.ema200Str}
            />
          )}
          {showEma50 && chartData.coords.length >= 10 && (
            <polyline
              fill="none"
              stroke="#F59E0B"
              strokeOpacity="0.8"
              strokeWidth="1.6"
              points={chartData.ema50Str}
            />
          )}
          {showEma20 && chartData.coords.length >= 10 && (
            <polyline
              fill="none"
              stroke="#0284C7"
              strokeOpacity="0.9"
              strokeWidth="1.6"
              points={chartData.ema20Str}
            />
          )}

          {/* Peak & Valley Dots (Line mode) */}
          {chartType === 'LINE' && chartData.peakPt && !activePoint && (
            <circle
              cx={chartData.peakPt.x}
              cy={chartData.peakPt.y}
              r="4.5"
              fill="#00B843"
              stroke="var(--kairo-svg-stroke-white)"
              strokeWidth="2"
            />
          )}
          {chartType === 'LINE' && chartData.troughPt && !activePoint && (
            <circle
              cx={chartData.troughPt.x}
              cy={chartData.troughPt.y}
              r="4.5"
              fill="var(--kairo-svg-danger)"
              stroke="var(--kairo-svg-stroke-white)"
              strokeWidth="2"
            />
          )}

          {/* Live End-Point Dot */}
          {chartData.lastPt && !activePoint && (
            <g>
              <circle
                cx={chartData.lastPt.x}
                cy={chartData.lastPt.y}
                r="8"
                fill={strokeColor}
                fillOpacity="0.2"
              />
              <circle
                cx={chartData.lastPt.x}
                cy={chartData.lastPt.y}
                r="4"
                fill={strokeColor}
                stroke="var(--kairo-svg-stroke-white)"
                strokeWidth="2"
              />
            </g>
          )}

          {/* Hover Crosshair */}
          {activePoint && (
            <g>
              <line
                x1={activePoint.x}
                y1={8}
                x2={activePoint.x}
                y2={chartH - 8}
                stroke="var(--kairo-svg-crosshair)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <line
                x1={padLeft}
                y1={activePoint.y}
                x2={boxWidth - padRight}
                y2={activePoint.y}
                stroke="var(--kairo-svg-crosshair)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="5.5"
                fill={activePoint.isUpBar ? '#00C853' : '#EB3B5A'}
                stroke="var(--kairo-svg-stroke-white)"
                strokeWidth="2.2"
              />
            </g>
          )}
        </svg>

        {/* Crisp Native HTML Badges for Peak High & Valley Low */}
        {chartData.peakPt && !activePoint && (
          <div
            style={{
              left: `${Math.min(chartData.showPlanInRange ? 64 : 82, Math.max(18, (chartData.peakPt.x / boxWidth) * 100))}%`,
              top: Math.max(6, (chartType === 'CANDLE' ? chartData.peakPt.highY : chartData.peakPt.y) - 24),
            }}
            className="absolute -translate-x-1/2 px-2 py-0.5 rounded-full bg-white/95 border border-[#BBF7D0] text-[10.5px] font-black text-[#008531] shadow-2xs pointer-events-none whitespace-nowrap tabular-nums"
          >
            ▲ {formatAssetPrice(chartType === 'CANDLE' ? chartData.peakPt.high : chartData.peakPt.price, asset)}
          </div>
        )}
        {chartData.troughPt && !activePoint && (
          <div
            style={{
              left: `${Math.min(chartData.showPlanInRange ? 64 : 82, Math.max(18, (chartData.troughPt.x / boxWidth) * 100))}%`,
              top: Math.min(chartH - (showVolume ? 48 : 26), (chartType === 'CANDLE' ? chartData.troughPt.lowY : chartData.troughPt.y) + 6),
            }}
            className="absolute -translate-x-1/2 px-2 py-0.5 rounded-full bg-white/95 border border-[#FECDD3] text-[10.5px] font-black text-[#E11D48] shadow-2xs pointer-events-none whitespace-nowrap tabular-nums"
          >
            ▼ {formatAssetPrice(chartType === 'CANDLE' ? chartData.troughPt.low : chartData.troughPt.price, asset)}
          </div>
        )}

        {/* Crisp Floating Hover Tooltip */}
        {activePoint && (
          <div
            style={{
              left: `${Math.min(78, Math.max(22, (activePoint.x / boxWidth) * 100))}%`,
            }}
            className="absolute top-2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#111111]/95 text-white text-[11px] font-extrabold shadow-md pointer-events-none whitespace-nowrap tabular-nums flex items-center gap-2"
          >
            <span className="text-[#94A3B8]">{activePoint.dateStr}</span>
            <span>{formatAssetPrice(activePoint.price, asset)}</span>
            <span className={activePoint.pctFromStart >= 0 ? 'text-[#5DF591]' : 'text-[#FDA4AF]'}>
              {formatPercent(activePoint.pctFromStart)}
            </span>
          </div>
        )}

        {/* Floating Beginner-Friendly TP (Green) / Entry (YELLOW) / SL (Red) Edge Pills */}
        {chartData.showPlanInRange && activePlan && !activePoint && (
          <>
            {chartData.tp1Y !== null && (
              <div
                style={{ top: Math.max(6, Math.min(chartH - 72, chartData.tp1Y - 12)) }}
                className="absolute right-2 text-[10px] font-black px-2 py-0.5 rounded-full bg-[#E8FBF0]/95 text-[#008531] border border-[#BBF7D0] pointer-events-none tabular-nums shadow-2xs"
              >
                เป้าขาย {formatAssetPrice(activePlan.takeProfit1, asset)}
              </div>
            )}
            {chartData.entryTopY !== null && chartData.entryBotY !== null && (
              <div
                style={{
                  top: Math.max(
                    30,
                    Math.min(chartH - 52, (chartData.entryTopY + chartData.entryBotY) / 2 - 10)
                  ),
                }}
                className="absolute right-2 text-[10px] font-black px-2 py-0.5 rounded-full bg-[#FFF9EB]/95 text-[#B45309] border border-[#FCD34D] pointer-events-none shadow-2xs"
              >
                โซนซื้อ
              </div>
            )}
            {chartData.slY !== null && (
              <div
                style={{ top: Math.max(54, Math.min(chartH - 26, chartData.slY - 10)) }}
                className="absolute right-2 text-[10px] font-black px-2 py-0.5 rounded-full bg-[#FFF0F2]/95 text-[#E11D48] border border-[#FECDD3] pointer-events-none tabular-nums shadow-2xs"
              >
                ตัดขาดทุน {formatAssetPrice(activePlan.stopLoss, asset)}
              </div>
            )}
          </>
        )}
      </div>

      {/* Subtle Date Range Axis */}
      <div className="flex items-center justify-between text-[11px] font-semibold text-[#94A3B8] px-1 tabular-nums">
        <span>{chartData.startDate}</span>
        <span>{chartData.midDate}</span>
        <span>{chartData.endDate}</span>
      </div>

      {/* 11-Timeframe Selector Bar with Sliding Spring Pill */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar bg-[#F4F6FA] p-1 rounded-2xl border border-[#EAEEF4]">
        {TIMEFRAMES.map((tf) => {
          const active = tf.id === timeframe;
          return (
            <button
              key={tf.id}
              type="button"
              onClick={() => {
                setHoverIdx(null);
                onTimeframeChange(tf.id);
              }}
              className={`relative shrink-0 sm:flex-1 min-w-[38px] py-1.5 px-2.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'text-white' : 'text-[#64748B] hover:text-[#111111]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="kairo-tf-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                  className="absolute inset-0 rounded-xl kairo-spring-pill shadow-xs"
                />
              )}
              <span className="relative z-10">{tf.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
