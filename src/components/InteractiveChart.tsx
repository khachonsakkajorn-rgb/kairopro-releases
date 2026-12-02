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

  // Chart Type (Line vs Candlestick OHLC) & Pro Indicator Overlays
  const [chartType, setChartType] = useState<'LINE' | 'CANDLE'>('CANDLE');
  const [showEma20, setShowEma20] = useState<boolean>(true);
  const [showEma50, setShowEma50] = useState<boolean>(true);
  const [showEma200, setShowEma200] = useState<boolean>(false);
  const [showBB, setShowBB] = useState<boolean>(false);
  const [showVolume, setShowVolume] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(false);
  const [showPlanOverlay, setShowPlanOverlay] = useState<boolean>(true);

  // Measure actual rendered container width for crisp 1:1 SVG pixel rendering (zero distortion!)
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

  const chartH = boxWidth < 460 ? 255 : 310;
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

    const fullCloses = candles.map((c) => c.close);
    const fullEma20 = calcEMASeries(fullCloses, 20);
    const fullEma50 = calcEMASeries(fullCloses, 50);
    const fullEma200 = calcEMASeries(fullCloses, 200);
    const fullBB = calcBollingerSeries(fullCloses, 20, 2);

    const startOffset = Math.max(0, candles.length - sliced.length);
    const ema20Slice = fullEma20.slice(startOffset);
    const ema50Slice = fullEma50.slice(startOffset);
    const ema200Slice = fullEma200.slice(startOffset);
    const bbUpperSlice = fullBB.upper.slice(startOffset);
    const bbLowerSlice = fullBB.lower.slice(startOffset);

    const prices = sliced.map((c) => c.close);
    const highs = sliced.map((c) => (c.high > 0 ? c.high : c.close));
    const lows = sliced.map((c) => (c.low > 0 ? c.low : c.close));
    const volumes = sliced.map((c) => Math.max(0, c.volume || 0));
    const maxVol = Math.max(0, ...volumes);
    const hasVolume = maxVol > 0;

    const periodLow = Math.min(...(chartType === 'CANDLE' ? lows : prices));
    const periodHigh = Math.max(...(chartType === 'CANDLE' ? highs : prices));
    const firstClose = sliced[0].close || 1;
    const lastClose = sliced[sliced.length - 1].close || firstClose;
    const periodChangePct = firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;

    let peakIdx = 0;
    let troughIdx = 0;
    for (let i = 1; i < sliced.length; i++) {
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
      showPlanOverlay &&
      Boolean(activePlan) &&
      !isMultiYear &&
      activePlan!.stopLoss >= periodLow * 0.72 &&
      activePlan!.takeProfit1 <= periodHigh * 1.35;

    const extraLevels: number[] = [];
    if (showEma20 && sliced.length >= 10) extraLevels.push(...ema20Slice);
    if (showEma50 && sliced.length >= 10) extraLevels.push(...ema50Slice);
    if (showEma200 && sliced.length >= 20) extraLevels.push(...ema200Slice);
    if (showBB && sliced.length >= 10) extraLevels.push(...bbUpperSlice, ...bbLowerSlice);
    if (showSRInRange && asset.signal) {
      extraLevels.push(asset.signal.support1, asset.signal.resistance1);
    }
    if (showPlanInRange && activePlan) {
      extraLevels.push(activePlan.stopLoss, activePlan.takeProfit1);
    }

    const min = Math.min(periodLow, ...(extraLevels.length ? extraLevels : [periodLow]));
    const max = Math.max(periodHigh, ...(extraLevels.length ? extraLevels : [periodHigh]));
    const range = Math.max(max - min, min * (asset.category === 'FOREX' ? 0.0008 : 0.008));

    const planZoneW =
      showPlanInRange && activePlan
        ? Math.min(120, Math.max(74, Math.round(boxWidth * 0.17)))
        : 0;
    const usableW = Math.max(80, boxWidth - padLeft - padRight - planZoneW);
    const usableH = Math.max(80, chartH - padTop - padBottom);
    const toY = (val: number) => padTop + usableH - ((val - min) / range) * usableH;

    const stepX = usableW / Math.max(1, sliced.length);
    const candleW = Math.max(2, Math.min(12, stepX * 0.68));
    const volAreaBottom = chartH - 8;
    const volMaxH = 34;

    const coords = sliced.map((c, i) => {
      const openPx = c.open > 0 ? c.open : c.close;
      const highPx = c.high > 0 ? Math.max(c.high, openPx, c.close) : Math.max(openPx, c.close);
      const lowPx = c.low > 0 ? Math.min(c.low, openPx, c.close) : Math.min(openPx, c.close);
      const isUpBar = c.close >= openPx;
      const x =
        sliced.length === 1
          ? padLeft + usableW / 2
          : padLeft + (i / (sliced.length - 1)) * usableW;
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
        bbUpper: bbUpperSlice[i] ?? c.close,
        bbLower: bbLowerSlice[i] ?? c.close,
      };
    });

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
      candleW,
      planZoneW,
      usableW,
      hasVolume,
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
    const activeW = Math.max(1, chartData.usableW);
    const relX = Math.max(0, Math.min(1, (clientX - rect.left - padLeft) / activeW));
    const idx = Math.round(relX * (chartData.coords.length - 1));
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
      {/* Top Toolbar: Period % + Line/Candlestick Switcher + Pro Indicator Overlays */}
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

        {/* Pro Indicator Toggle Pills (EMA 20 / 50 / 200 / BB / Vol / Plan / S-R) */}
        <div className="flex items-center gap-1 flex-wrap">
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
                title="แสดง/ซ่อนโซนแผนเทรด AI (Entry / TP / SL)"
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
                title="แสดง/ซ่อนแนวรับ-แนวต้าน"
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
                    ? 'bg-[#E8FBF0] text-[#008531]'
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

      {/* Live OHLCV Bar (TradingView-style readout for current or hovered candle) */}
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

      {/* True 1:1 Pixel-Ratio Chart Canvas (ZERO stretching, ZERO squished text!) */}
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

          {/* AI Visual Trade Plan Drawing (TradingView Long Position Box + Projection Arrow) */}
          {chartData.showPlanInRange &&
            activePlan &&
            chartData.entryTopY !== null &&
            chartData.entryBotY !== null &&
            chartData.tp1Y !== null &&
            chartData.slY !== null && (() => {
              const planX = padLeft + chartData.usableW + 6;
              const planW = Math.max(36, boxWidth - padRight - planX);
              const entryMidY = (chartData.entryTopY + chartData.entryBotY) / 2;
              const profitTop = Math.min(chartData.tp1Y, chartData.entryTopY);
              const profitH = Math.max(4, Math.abs(chartData.entryTopY - chartData.tp1Y));
              const riskTop = Math.min(chartData.entryBotY, chartData.slY);
              const riskH = Math.max(4, Math.abs(chartData.slY - chartData.entryBotY));
              const arrowStartX = chartData.lastPt ? chartData.lastPt.x : planX - 6;
              const arrowStartY = chartData.lastPt ? chartData.lastPt.y : entryMidY;
              const arrowMidX = planX + planW * 0.34;
              const arrowEndX = planX + planW * 0.84;
              const arrowEndY = chartData.tp1Y + 4;
              return (
                <g>
                  {/* Subtle Entry Zone Band across Candles */}
                  <rect
                    x={padLeft}
                    y={Math.min(chartData.entryTopY, chartData.entryBotY)}
                    width={boxWidth - padLeft - padRight}
                    height={Math.max(4, Math.abs(chartData.entryBotY - chartData.entryTopY))}
                    fill="#5DF591"
                    fillOpacity="0.11"
                  />

                  {/* Green Profit Reward Box (Entry -> TP1) in Future Zone */}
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

                  {/* Red Stop-Loss Risk Box (Entry -> SL) in Future Zone */}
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

                  {/* Beginner-Friendly Dashed AI Projection Path Arrow (Current -> Entry -> TP1) */}
                  <polyline
                    points={`${arrowStartX.toFixed(1)},${arrowStartY.toFixed(1)} ${arrowMidX.toFixed(
                      1
                    )},${entryMidY.toFixed(1)} ${arrowEndX.toFixed(1)},${arrowEndY.toFixed(1)}`}
                    fill="none"
                    stroke="#00C853"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Crisp Arrowhead pointing to TP1 */}
                  <circle cx={arrowEndX} cy={arrowEndY} r="3.5" fill="#00C853" />
                </g>
              );
            })()}

          {/* Support / Resistance Dotted Lines */}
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

          {/* Bottom Volume Histogram Bars */}
          {showVolume && chartData.hasVolume && (
            <g>
              {chartData.coords.map((pt, i) => (
                <rect
                  key={`vol-${i}`}
                  x={pt.x - chartData.candleW / 2}
                  y={pt.volY}
                  width={Math.max(1.5, chartData.candleW)}
                  height={pt.volH}
                  rx="1"
                  fill={pt.isUpBar ? '#00C853' : '#EB3B5A'}
                  fillOpacity={hoverIdx === i ? '0.65' : '0.26'}
                />
              ))}
            </g>
          )}

          {/* Line/Area Mode OR Candlestick OHLC Mode */}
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
                const bodyTop = Math.min(pt.openY, pt.y);
                const bodyH = Math.max(1.6, Math.abs(pt.y - pt.openY));
                const cColor = pt.isUpBar ? '#00C853' : '#EB3B5A';
                return (
                  <g key={`c-${i}`}>
                    <line
                      x1={pt.x}
                      y1={pt.highY}
                      x2={pt.x}
                      y2={pt.lowY}
                      stroke={cColor}
                      strokeWidth="1.25"
                    />
                    <rect
                      x={pt.x - chartData.candleW / 2}
                      y={bodyTop}
                      width={chartData.candleW}
                      height={bodyH}
                      rx={chartData.candleW >= 4 ? 1.2 : 0.5}
                      fill={cColor}
                      opacity={hoverIdx !== null && hoverIdx !== i ? 0.8 : 1}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* EMA Overlays (EMA 200 / EMA 50 / EMA 20) */}
          {showEma200 && chartData.coords.length >= 20 && (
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

          {/* Peak & Valley Dots (Line mode only so Candlestick stays ultra-crisp) */}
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
              left: `${Math.min(chartData.showPlanInRange ? 66 : 82, Math.max(18, (chartData.peakPt.x / boxWidth) * 100))}%`,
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
              left: `${Math.min(chartData.showPlanInRange ? 66 : 82, Math.max(18, (chartData.troughPt.x / boxWidth) * 100))}%`,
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

        {/* Floating Beginner-Friendly TP / Entry / SL Edge Pills */}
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
                className="absolute right-2 text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-white/95 text-[#008531] border border-[#A7F3D0] pointer-events-none shadow-2xs"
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
