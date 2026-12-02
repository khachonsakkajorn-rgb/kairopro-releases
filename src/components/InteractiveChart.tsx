import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CandlestickChart,
  Flag,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { RawCandle, Timeframe, TimeframeTradePlan, UniverseAssetItem } from '../types';
import type { LockedAIPlanRecord, LockedPlanLiveStatus } from '../engine/aiPlanLockStore';
import { calcEMASeries } from '../utils/technicalAnalysis';
import { formatAssetPrice, formatPercent, getAssetPriceDecimals } from '../utils/format';

import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type IPriceLine,
  type IPrimitivePaneRenderer,
  type IPrimitivePaneView,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type ISeriesPrimitive,
  type LineData,
  type SeriesAttachedParameter,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';

interface InteractiveChartProps {
  asset: UniverseAssetItem;
  candles: RawCandle[];
  loading?: boolean;
  loadingMoreHistory?: boolean;
  hasMoreHistory?: boolean;
  onLoadMoreHistory?: (oldestTimeSec: number) => void;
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
  const upper: (number | null)[] = [];
  const lower: (number | null)[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (i < period - 1) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += closes[j];
    const mean = sum / period;
    let varSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = closes[j] - mean;
      varSum += d * d;
    }
    const std = Math.sqrt(varSum / period);
    upper.push(mean + mult * std);
    lower.push(mean - mult * std);
  }
  return { upper, lower };
}

function formatThaiTimestamp(tSec: number, isIntraday: boolean): string {
  try {
    const d = new Date(tSec * 1000);
    if (isIntraday) {
      return d.toLocaleString('th-TH', {
        timeZone: 'Asia/Bangkok',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    }
    return d.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
    });
  } catch {
    return '';
  }
}

/**
 * Clean translucent Yellow Entry Zone painted behind candlesticks at 60fps.
 */
class EntryZoneBandPrimitive implements ISeriesPrimitive<Time> {
  private _series: ISeriesApi<'Candlestick' | 'Area'> | null = null;
  private _lowPrice: number;
  private _highPrice: number;
  private _isDark: boolean;
  private _label: string;

  constructor(lowPrice: number, highPrice: number, isDark: boolean, label = 'โซนเข้าซื้อ') {
    this._lowPrice = Math.min(lowPrice, highPrice);
    this._highPrice = Math.max(lowPrice, highPrice);
    this._isDark = isDark;
    this._label = label;
  }

  attached(param: SeriesAttachedParameter<Time>) {
    this._series = param.series as ISeriesApi<'Candlestick' | 'Area'>;
  }

  detached() {
    this._series = null;
  }

  paneViews(): readonly IPrimitivePaneView[] {
    const self = this;
    const renderer: IPrimitivePaneRenderer = {
      draw(target) {
        if (!self._series) return;
        const yHigh = self._series.priceToCoordinate(self._highPrice);
        const yLow = self._series.priceToCoordinate(self._lowPrice);
        if (yHigh === null || yLow === null) return;

        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          const top = Math.min(yHigh, yLow);
          const height = Math.max(2, Math.abs(yLow - yHigh));
          if (top + height < 0 || top > mediaSize.height) return;

          context.save();
          context.fillStyle = self._isDark
            ? 'rgba(250, 204, 21, 0.11)'
            : 'rgba(250, 204, 21, 0.17)';
          context.fillRect(0, top, mediaSize.width, height);

          context.strokeStyle = self._isDark
            ? 'rgba(250, 204, 21, 0.38)'
            : 'rgba(217, 119, 6, 0.42)';
          context.lineWidth = 1;
          context.setLineDash([4, 4]);
          context.beginPath();
          context.moveTo(0, top);
          context.lineTo(mediaSize.width, top);
          context.moveTo(0, top + height);
          context.lineTo(mediaSize.width, top + height);
          context.stroke();

          if (height >= 16) {
            context.setLineDash([]);
            context.font = '700 10px "Noto Sans Thai", system-ui, sans-serif';
            context.fillStyle = self._isDark ? 'rgba(253, 224, 71, 0.85)' : '#B45309';
            context.fillText(self._label, 10, top + Math.min(height - 4, 14));
          }
          context.restore();
        });
      },
    };

    return [
      {
        zOrder: () => 'bottom',
        renderer: () => renderer,
      },
    ];
  }
}

interface MagicOverlayData {
  resistanceRay: LineData<Time>[];
  supportRay: LineData<Time>[];
  resistanceLevel: number | null;
  supportLevel: number | null;
  markers: SeriesMarker<Time>[];
}

function computeMagicOverlays(bars: RawCandle[]): MagicOverlayData {
  const empty: MagicOverlayData = {
    resistanceRay: [],
    supportRay: [],
    resistanceLevel: null,
    supportLevel: null,
    markers: [],
  };
  if (bars.length < 14) return empty;

  const n = bars.length;
  const k = Math.max(2, Math.min(5, Math.floor(n / 18)));
  const pivotHighs: number[] = [];
  const pivotLows: number[] = [];

  for (let i = k; i < n - k; i++) {
    let isH = true;
    let isL = true;
    for (let j = i - k; j <= i + k; j++) {
      if (j === i) continue;
      if (bars[j].high >= bars[i].high) isH = false;
      if (bars[j].low <= bars[i].low) isL = false;
      if (!isH && !isL) break;
    }
    if (isH) pivotHighs.push(i);
    if (isL) pivotLows.push(i);
  }

  const lastIdx = n - 1;
  const periodHigh = Math.max(...bars.map((b) => b.high));
  const periodLow = Math.min(...bars.map((b) => b.low));
  const span = Math.max(1e-9, periodHigh - periodLow);

  const buildRay = (p1: number, p2: number, useHigh: boolean): LineData<Time>[] => {
    if (p2 <= p1) return [];
    const y1 = useHigh ? bars[p1].high : bars[p1].low;
    const y2 = useHigh ? bars[p2].high : bars[p2].low;
    const slope = (y2 - y1) / (p2 - p1);
    const yEnd = y1 + slope * (lastIdx - p1);
    if (yEnd > periodHigh + span * 0.45 || yEnd < periodLow - span * 0.45) {
      return [
        { time: bars[p1].time as UTCTimestamp, value: y1 },
        { time: bars[p2].time as UTCTimestamp, value: y2 },
      ];
    }
    return [
      { time: bars[p1].time as UTCTimestamp, value: y1 },
      { time: bars[lastIdx].time as UTCTimestamp, value: yEnd },
    ];
  };

  let resistanceRay: LineData<Time>[] = [];
  if (pivotHighs.length >= 2) {
    const p2 = pivotHighs[pivotHighs.length - 1];
    const earlier = pivotHighs.slice(0, -1).filter((idx) => p2 - idx >= Math.max(3, k));
    if (earlier.length > 0) {
      let p1 = earlier[earlier.length - 1];
      for (const idx of earlier) {
        if (bars[idx].high >= bars[p1].high) p1 = idx;
      }
      resistanceRay = buildRay(p1, p2, true);
    }
  }

  let supportRay: LineData<Time>[] = [];
  if (pivotLows.length >= 2) {
    const p2 = pivotLows[pivotLows.length - 1];
    const earlier = pivotLows.slice(0, -1).filter((idx) => p2 - idx >= Math.max(3, k));
    if (earlier.length > 0) {
      let p1 = earlier[earlier.length - 1];
      for (const idx of earlier) {
        if (bars[idx].low <= bars[p1].low) p1 = idx;
      }
      supportRay = buildRay(p1, p2, false);
    }
  }

  const lastPrice = bars[lastIdx].close;
  const aboveHighs = pivotHighs
    .map((i) => bars[i].high)
    .filter((v) => v >= lastPrice * 0.998)
    .sort((a, b) => a - b);
  const belowLows = pivotLows
    .map((i) => bars[i].low)
    .filter((v) => v <= lastPrice * 1.002)
    .sort((a, b) => b - a);

  const resistanceLevel = aboveHighs[0] ?? (periodHigh > lastPrice * 1.003 ? periodHigh : null);
  const supportLevel = belowLows[0] ?? (periodLow < lastPrice * 0.997 ? periodLow : null);

  const rawMarkers: { time: number; marker: SeriesMarker<Time> }[] = [];
  for (const idx of pivotHighs.slice(-2)) {
    rawMarkers.push({
      time: bars[idx].time,
      marker: {
        time: bars[idx].time as UTCTimestamp,
        position: 'aboveBar',
        color: '#F43F5E',
        shape: 'arrowDown',
        text: 'สูง',
      },
    });
  }
  for (const idx of pivotLows.slice(-2)) {
    rawMarkers.push({
      time: bars[idx].time,
      marker: {
        time: bars[idx].time as UTCTimestamp,
        position: 'belowBar',
        color: '#00C853',
        shape: 'arrowUp',
        text: 'ต่ำ',
      },
    });
  }
  rawMarkers.sort((a, b) => a.time - b.time);

  return {
    resistanceRay,
    supportRay,
    resistanceLevel,
    supportLevel,
    markers: rawMarkers.map((m) => m.marker),
  };
}

export const InteractiveChart: React.FC<InteractiveChartProps> = ({
  asset,
  candles,
  loading = false,
  loadingMoreHistory = false,
  hasMoreHistory = true,
  onLoadMoreHistory,
  timeframe,
  activePlan,
  lockedPlanRecord,
  planLiveStatus,
  planStatusLabel,
  onForceRefreshPlan,
  onTimeframeChange,
  onHoverPrice,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const toolsPopoverRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<'Candlestick'> | ISeriesApi<'Area'> | null>(null);
  const volSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ema200SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbUpperSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbLowerSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const magicResSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const magicSupSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const entryPrimitiveRef = useRef<EntryZoneBandPrimitive | null>(null);
  const lastMetaRef = useRef<{
    assetId: string;
    timeframe: Timeframe;
    chartType: 'CANDLE' | 'LINE';
    count: number;
    firstTime: number;
    lastTime: number;
  } | null>(null);
  const barByTimeRef = useRef<Map<number, RawCandle>>(new Map());
  const oldestTimeRef = useRef<number>(0);
  const suppressBackfillUntilRef = useRef<number>(0);
  const onHoverRef = useRef(onHoverPrice);
  onHoverRef.current = onHoverPrice;
  const backfillStateRef = useRef({
    loading: false,
    loadingMore: false,
    hasMore: true,
    onLoadMore: onLoadMoreHistory,
  });
  backfillStateRef.current = {
    loading,
    loadingMore: loadingMoreHistory,
    hasMore: hasMoreHistory,
    onLoadMore: onLoadMoreHistory,
  };

  // Clean, calm defaults: Real Candlesticks + subtle Volume + Yellow AI Plan (EMA/BB/Magic 1 tap away!)
  const [chartType, setChartType] = useState<'CANDLE' | 'LINE'>('CANDLE');
  const [showEMA, setShowEMA] = useState<boolean>(false);
  const [showBB, setShowBB] = useState<boolean>(false);
  const [showVolume, setShowVolume] = useState<boolean>(true);
  const [showPlanOverlay, setShowPlanOverlay] = useState<boolean>(true);
  const [showMagicOverlay, setShowMagicOverlay] = useState<boolean>(false);
  const [showToolsMenu, setShowToolsMenu] = useState<boolean>(false);
  const [hoveredCandle, setHoveredCandle] = useState<RawCandle | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  const isIntraday = timeframe === '1D' || timeframe === '5D';
  const decimals = useMemo(() => getAssetPriceDecimals(asset), [asset]);

  // Close indicator popover when clicking outside
  useEffect(() => {
    if (!showToolsMenu) return;
    const onDown = (e: MouseEvent) => {
      if (toolsPopoverRef.current && !toolsPopoverRef.current.contains(e.target as Node)) {
        setShowToolsMenu(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [showToolsMenu]);

  // Sync light/dark theme dynamically
  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    syncTheme();
    const mo = new MutationObserver(syncTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);

  // Prepare 100% real, strictly sorted FULL candles + FULL-HISTORY indicators
  const prepared = useMemo(() => {
    if (!candles || candles.length === 0) {
      return {
        visibleBars: [] as RawCandle[],
        initialWindowCount: 0,
        ema20: [] as LineData<Time>[],
        ema50: [] as LineData<Time>[],
        ema200: [] as LineData<Time>[],
        bbUpper: [] as LineData<Time>[],
        bbLower: [] as LineData<Time>[],
        hasVolume: false,
        periodChangePct: 0,
        rangeLabel: '',
      };
    }

    const unique: RawCandle[] = [];
    let lastT = -1;
    for (const c of candles) {
      const t = Math.floor(Number(c.time) || 0);
      if (t <= 0 || !Number.isFinite(c.close) || c.close <= 0) continue;
      const safeT = t <= lastT ? lastT + 1 : t;
      lastT = safeT;
      unique.push({ ...c, time: safeT });
    }

    const fullCloses = unique.map((c) => c.close);
    const fullEma20 = fullCloses.length >= 20 ? calcEMASeries(fullCloses, 20) : [];
    const fullEma50 = fullCloses.length >= 50 ? calcEMASeries(fullCloses, 50) : [];
    const fullEma200 = fullCloses.length >= 200 ? calcEMASeries(fullCloses, 200) : [];
    const fullBB = calcBollingerSeries(fullCloses, 20, 2);

    const ema20: LineData<Time>[] = [];
    const ema50: LineData<Time>[] = [];
    const ema200: LineData<Time>[] = [];
    const bbUpper: LineData<Time>[] = [];
    const bbLower: LineData<Time>[] = [];

    for (let i = 0; i < unique.length; i++) {
      const t = unique[i].time as UTCTimestamp;
      if (i >= 19 && fullEma20[i] > 0) ema20.push({ time: t, value: fullEma20[i] });
      if (i >= 49 && fullEma50[i] > 0) ema50.push({ time: t, value: fullEma50[i] });
      if (i >= 199 && fullEma200[i] > 0) ema200.push({ time: t, value: fullEma200[i] });
      if (fullBB.upper[i] !== null) bbUpper.push({ time: t, value: fullBB.upper[i]! });
      if (fullBB.lower[i] !== null) bbLower.push({ time: t, value: fullBB.lower[i]! });
    }

    const isCrypto = asset.category === 'CRYPTO';
    let initialWindowCount = unique.length;
    if (timeframe === '1M') initialWindowCount = Math.min(unique.length, isCrypto ? 30 : 22);
    else if (timeframe === '3M') initialWindowCount = Math.min(unique.length, isCrypto ? 90 : 65);
    else if (timeframe === '6M') initialWindowCount = Math.min(unique.length, isCrypto ? 180 : 130);
    else if (timeframe === '1Y') initialWindowCount = Math.min(unique.length, isCrypto ? 365 : 260);
    else if (timeframe === 'YTD') {
      const yearPrefix = `${new Date().getFullYear()}-`;
      const firstYtd = unique.findIndex((c) => c.dateStr.startsWith(yearPrefix));
      initialWindowCount =
        firstYtd >= 0 && unique.length - firstYtd >= 2
          ? unique.length - firstYtd
          : Math.min(unique.length, 22);
    }

    const windowStart = Math.max(0, unique.length - initialWindowCount);
    const hasVolume = unique.some((b) => b.volume > 0);
    const firstWindowBar = unique[windowStart];
    const lastBar = unique[unique.length - 1];
    const firstPrice = firstWindowBar?.open || firstWindowBar?.close || 1;
    const lastPrice = lastBar?.close || firstPrice;
    const periodChangePct = firstPrice > 0 ? ((lastPrice - firstPrice) / firstPrice) * 100 : 0;

    const firstYear = unique[0] ? new Date(unique[0].time * 1000).getFullYear() : 0;
    const lastYear = lastBar ? new Date(lastBar.time * 1000).getFullYear() : 0;
    const rangeLabel =
      firstYear > 0 && lastYear > 0
        ? firstYear === lastYear
          ? `${lastYear}`
          : `${firstYear}–${lastYear}`
        : '';

    return {
      visibleBars: unique,
      initialWindowCount,
      ema20,
      ema50,
      ema200,
      bbUpper,
      bbLower,
      hasVolume,
      periodChangePct,
      rangeLabel,
    };
  }, [candles, timeframe, asset.category]);

  const magicData = useMemo(() => {
    if (!showMagicOverlay) return null;
    const windowSlice = prepared.visibleBars.slice(
      -Math.max(65, Math.min(260, prepared.initialWindowCount || 130))
    );
    return computeMagicOverlays(windowSlice);
  }, [showMagicOverlay, prepared.visibleBars, prepared.initialWindowCount]);

  useEffect(() => {
    const map = new Map<number, RawCandle>();
    for (const b of prepared.visibleBars) map.set(b.time, b);
    barByTimeRef.current = map;
    oldestTimeRef.current = prepared.visibleBars[0]?.time || 0;
  }, [prepared.visibleBars]);

  // 1) Mount TradingView lightweight-charts once on persistent container
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      width: Math.max(280, el.clientWidth || 640),
      height: 350,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#141416' : '#FFFFFF' },
        textColor: isDark ? '#8E929B' : '#64748B',
        fontFamily: '"Plus Jakarta Sans", "Noto Sans Thai", system-ui, sans-serif',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.045)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isDark ? 'rgba(148,163,184,0.35)' : 'rgba(15,23,42,0.25)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#27272A' : '#111111',
        },
        horzLine: {
          color: isDark ? 'rgba(148,163,184,0.35)' : 'rgba(15,23,42,0.25)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#27272A' : '#111111',
        },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.1, bottom: 0.18 },
      },
      timeScale: {
        borderVisible: false,
        rightOffset: 5,
        barSpacing: 8,
        minBarSpacing: 2.5,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    chartRef.current = chart;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        if (w > 120) chart.applyOptions({ width: w });
      }
    });
    ro.observe(el);

    chart.subscribeCrosshairMove((param) => {
      if (!param || !param.time || typeof param.time !== 'number') {
        setHoveredCandle(null);
        onHoverRef.current?.(null, null);
        return;
      }
      const bar = barByTimeRef.current.get(param.time);
      if (bar) {
        setHoveredCandle(bar);
        onHoverRef.current?.(bar.close, bar.dateStr);
      }
    });

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (!range) return;
      const st = backfillStateRef.current;
      if (
        range.from < 18 &&
        oldestTimeRef.current > 0 &&
        !st.loading &&
        !st.loadingMore &&
        st.hasMore &&
        st.onLoadMore &&
        Date.now() > suppressBackfillUntilRef.current
      ) {
        st.onLoadMore(oldestTimeRef.current);
      }
    });

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      volSeriesRef.current = null;
      ema20SeriesRef.current = null;
      ema50SeriesRef.current = null;
      ema200SeriesRef.current = null;
      bbUpperSeriesRef.current = null;
      bbLowerSeriesRef.current = null;
      magicResSeriesRef.current = null;
      magicSupSeriesRef.current = null;
      markersPluginRef.current = null;
      priceLinesRef.current = [];
      entryPrimitiveRef.current = null;
      lastMetaRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 2) Theme & axis sync
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#141416' : '#FFFFFF' },
        textColor: isDark ? '#8E929B' : '#64748B',
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.045)' },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.1, bottom: showVolume && prepared.hasVolume ? 0.2 : 0.08 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: isIntraday,
        secondsVisible: false,
      },
      localization: {
        timeFormatter: (t: Time) =>
          typeof t === 'number' ? formatThaiTimestamp(t, isIntraday) : String(t),
      },
    });
  }, [isDark, isIntraday, showVolume, prepared.hasVolume]);

  // 3) Create series cleanly when switching Candlestick <-> Line
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const removeIfPresent = (s: ISeriesApi<any> | null) => {
      if (s) {
        try {
          chart.removeSeries(s);
        } catch {
          // ignore
        }
      }
    };
    removeIfPresent(mainSeriesRef.current);
    removeIfPresent(volSeriesRef.current);
    removeIfPresent(ema20SeriesRef.current);
    removeIfPresent(ema50SeriesRef.current);
    removeIfPresent(ema200SeriesRef.current);
    removeIfPresent(bbUpperSeriesRef.current);
    removeIfPresent(bbLowerSeriesRef.current);
    removeIfPresent(magicResSeriesRef.current);
    removeIfPresent(magicSupSeriesRef.current);
    markersPluginRef.current = null;
    priceLinesRef.current = [];
    entryPrimitiveRef.current = null;
    lastMetaRef.current = null;

    const minMove = Number((1 / Math.pow(10, decimals)).toFixed(decimals));
    const priceFormat = { type: 'price' as const, precision: decimals, minMove };

    if (chartType === 'CANDLE') {
      mainSeriesRef.current = chart.addSeries(CandlestickSeries, {
        upColor: '#00C853',
        downColor: '#F43F5E',
        borderUpColor: '#00C853',
        borderDownColor: '#F43F5E',
        wickUpColor: '#00C853',
        wickDownColor: '#F43F5E',
        priceFormat,
      });
    } else {
      const up = prepared.periodChangePct >= 0;
      mainSeriesRef.current = chart.addSeries(AreaSeries, {
        lineColor: up ? '#00C853' : '#F43F5E',
        topColor: up ? 'rgba(0, 200, 83, 0.22)' : 'rgba(244, 63, 94, 0.22)',
        bottomColor: up ? 'rgba(0, 200, 83, 0.01)' : 'rgba(244, 63, 94, 0.01)',
        lineWidth: 2,
        priceFormat,
      });
    }

    volSeriesRef.current = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.84, bottom: 0 },
    });

    ema20SeriesRef.current = chart.addSeries(LineSeries, {
      color: '#F59E0B',
      lineWidth: 1,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });
    ema50SeriesRef.current = chart.addSeries(LineSeries, {
      color: '#0EA5E9',
      lineWidth: 1,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });
    ema200SeriesRef.current = chart.addSeries(LineSeries, {
      color: '#8B5CF6',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });
    bbUpperSeriesRef.current = chart.addSeries(LineSeries, {
      color: 'rgba(148, 163, 184, 0.55)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });
    bbLowerSeriesRef.current = chart.addSeries(LineSeries, {
      color: 'rgba(148, 163, 184, 0.55)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });
    magicResSeriesRef.current = chart.addSeries(LineSeries, {
      color: 'rgba(244, 63, 94, 0.85)',
      lineWidth: 2,
      lineStyle: LineStyle.Solid,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });
    magicSupSeriesRef.current = chart.addSeries(LineSeries, {
      color: 'rgba(0, 200, 83, 0.85)',
      lineWidth: 2,
      lineStyle: LineStyle.Solid,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });

    if (mainSeriesRef.current) {
      markersPluginRef.current = createSeriesMarkers(mainSeriesRef.current, []);
    }
  }, [chartType, decimals]); // eslint-disable-line react-hooks/exhaustive-deps

  // 4) Sync OHLCV data (live tick `.update()`, zero-jump left prepend, or initial fit)
  useEffect(() => {
    const chart = chartRef.current;
    const main = mainSeriesRef.current;
    if (!chart || !main) return;

    const bars = prepared.visibleBars;
    if (bars.length === 0) {
      main.setData([]);
      volSeriesRef.current?.setData([]);
      ema20SeriesRef.current?.setData([]);
      ema50SeriesRef.current?.setData([]);
      ema200SeriesRef.current?.setData([]);
      bbUpperSeriesRef.current?.setData([]);
      bbLowerSeriesRef.current?.setData([]);
      magicResSeriesRef.current?.setData([]);
      magicSupSeriesRef.current?.setData([]);
      markersPluginRef.current?.setMarkers([]);
      lastMetaRef.current = null;
      return;
    }

    const firstT = bars[0].time;
    const lastBar = bars[bars.length - 1];
    const prev = lastMetaRef.current;
    const isSameView =
      prev !== null &&
      prev.assetId === asset.id &&
      prev.timeframe === timeframe &&
      prev.chartType === chartType;

    if (
      isSameView &&
      prev.count === bars.length &&
      prev.firstTime === firstT &&
      prev.lastTime === lastBar.time
    ) {
      if (chartType === 'CANDLE') {
        (main as ISeriesApi<'Candlestick'>).update({
          time: lastBar.time as UTCTimestamp,
          open: lastBar.open,
          high: lastBar.high,
          low: lastBar.low,
          close: lastBar.close,
        });
      } else {
        (main as ISeriesApi<'Area'>).update({
          time: lastBar.time as UTCTimestamp,
          value: lastBar.close,
        });
      }
      if (showVolume && prepared.hasVolume && volSeriesRef.current) {
        volSeriesRef.current.update({
          time: lastBar.time as UTCTimestamp,
          value: lastBar.volume,
          color:
            lastBar.close >= lastBar.open
              ? 'rgba(0, 200, 83, 0.18)'
              : 'rgba(244, 63, 94, 0.18)',
        });
      }
      return;
    }

    const isLeftPrepend = isSameView && firstT < prev.firstTime && bars.length > prev.count;
    const prevRange = isLeftPrepend ? chart.timeScale().getVisibleLogicalRange() : null;
    const addedLeft = isLeftPrepend ? bars.length - prev.count : 0;

    lastMetaRef.current = {
      assetId: asset.id,
      timeframe,
      chartType,
      count: bars.length,
      firstTime: firstT,
      lastTime: lastBar.time,
    };

    if (chartType === 'CANDLE') {
      const candleData: CandlestickData<Time>[] = bars.map((b) => ({
        time: b.time as UTCTimestamp,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }));
      (main as ISeriesApi<'Candlestick'>).setData(candleData);
    } else {
      const up = prepared.periodChangePct >= 0;
      (main as ISeriesApi<'Area'>).applyOptions({
        lineColor: up ? '#00C853' : '#F43F5E',
        topColor: up ? 'rgba(0, 200, 83, 0.22)' : 'rgba(244, 63, 94, 0.22)',
        bottomColor: up ? 'rgba(0, 200, 83, 0.01)' : 'rgba(244, 63, 94, 0.01)',
      });
      const areaData: LineData<Time>[] = bars.map((b) => ({
        time: b.time as UTCTimestamp,
        value: b.close,
      }));
      (main as ISeriesApi<'Area'>).setData(areaData);
    }

    if (volSeriesRef.current) {
      if (showVolume && prepared.hasVolume) {
        const volData: HistogramData<Time>[] = bars.map((b) => ({
          time: b.time as UTCTimestamp,
          value: b.volume,
          color:
            b.close >= b.open ? 'rgba(0, 200, 83, 0.18)' : 'rgba(244, 63, 94, 0.18)',
        }));
        volSeriesRef.current.setData(volData);
      } else {
        volSeriesRef.current.setData([]);
      }
    }

    ema20SeriesRef.current?.setData(showEMA ? prepared.ema20 : []);
    ema50SeriesRef.current?.setData(showEMA ? prepared.ema50 : []);
    ema200SeriesRef.current?.setData(showEMA ? prepared.ema200 : []);
    bbUpperSeriesRef.current?.setData(showBB ? prepared.bbUpper : []);
    bbLowerSeriesRef.current?.setData(showBB ? prepared.bbLower : []);

    suppressBackfillUntilRef.current = Date.now() + 260;
    if (isLeftPrepend && prevRange) {
      chart.timeScale().setVisibleLogicalRange({
        from: prevRange.from + addedLeft,
        to: prevRange.to + addedLeft,
      });
    } else if (prepared.initialWindowCount > 0 && prepared.initialWindowCount < bars.length) {
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, bars.length - prepared.initialWindowCount),
        to: bars.length + 3,
      });
    } else {
      chart.timeScale().fitContent();
    }
  }, [prepared, asset.id, timeframe, chartType, showVolume, showEMA, showBB]);

  // 5) Toggle indicators without resetting viewport
  useEffect(() => {
    ema20SeriesRef.current?.setData(showEMA ? prepared.ema20 : []);
    ema50SeriesRef.current?.setData(showEMA ? prepared.ema50 : []);
    ema200SeriesRef.current?.setData(showEMA ? prepared.ema200 : []);
    bbUpperSeriesRef.current?.setData(showBB ? prepared.bbUpper : []);
    bbLowerSeriesRef.current?.setData(showBB ? prepared.bbLower : []);
    if (volSeriesRef.current) {
      if (showVolume && prepared.hasVolume) {
        volSeriesRef.current.setData(
          prepared.visibleBars.map((b) => ({
            time: b.time as UTCTimestamp,
            value: b.volume,
            color:
              b.close >= b.open ? 'rgba(0, 200, 83, 0.18)' : 'rgba(244, 63, 94, 0.18)',
          }))
        );
      } else {
        volSeriesRef.current.setData([]);
      }
    }
  }, [showEMA, showBB, showVolume]); // eslint-disable-line react-hooks/exhaustive-deps

  // 6) Clean, Non-Overlapping Overlays (Yellow Entry Zone + TP1 + SL, optional Magic Trendlines)
  useEffect(() => {
    const main = mainSeriesRef.current;
    if (!main) return;

    for (const pl of priceLinesRef.current) {
      try {
        main.removePriceLine(pl);
      } catch {
        // ignore
      }
    }
    priceLinesRef.current = [];

    if (entryPrimitiveRef.current) {
      try {
        main.detachPrimitive(entryPrimitiveRef.current);
      } catch {
        // ignore
      }
      entryPrimitiveRef.current = null;
    }

    if (showMagicOverlay && magicData && prepared.visibleBars.length >= 14) {
      magicResSeriesRef.current?.setData(magicData.resistanceRay);
      magicSupSeriesRef.current?.setData(magicData.supportRay);
      markersPluginRef.current?.setMarkers(magicData.markers);

      // Show S/R price labels cleanly only when AI Plan is off so price axis stays crisp & clutter-free
      if (!showPlanOverlay) {
        if (magicData.resistanceLevel !== null) {
          priceLinesRef.current.push(
            main.createPriceLine({
              price: magicData.resistanceLevel,
              color: 'rgba(244, 63, 94, 0.5)',
              lineWidth: 1,
              lineStyle: LineStyle.Dotted,
              axisLabelVisible: true,
              title: 'แนวต้าน',
            })
          );
        }
        if (magicData.supportLevel !== null) {
          priceLinesRef.current.push(
            main.createPriceLine({
              price: magicData.supportLevel,
              color: 'rgba(0, 200, 83, 0.5)',
              lineWidth: 1,
              lineStyle: LineStyle.Dotted,
              axisLabelVisible: true,
              title: 'แนวรับ',
            })
          );
        }
      }
    } else {
      magicResSeriesRef.current?.setData([]);
      magicSupSeriesRef.current?.setData([]);
      markersPluginRef.current?.setMarkers([]);
    }

    if (showPlanOverlay && activePlan && prepared.visibleBars.length >= 2) {
      const zoneLabel =
        activePlan.action === 'EXIT'
          ? 'แนวรับเฝ้าระวัง'
          : activePlan.action === 'WAIT'
          ? 'โซนรอรับ'
          : 'โซนเข้าซื้อ';
      const tpLabel = activePlan.action === 'EXIT' ? 'แนวต้านรีบาวด์' : 'เป้าขาย';

      if (activePlan.entryLow > 0 && activePlan.entryHigh > 0) {
        const prim = new EntryZoneBandPrimitive(
          activePlan.entryLow,
          activePlan.entryHigh,
          isDark,
          zoneLabel
        );
        main.attachPrimitive(prim);
        entryPrimitiveRef.current = prim;
      }

      if (activePlan.takeProfit1 > 0) {
        priceLinesRef.current.push(
          main.createPriceLine({
            price: activePlan.takeProfit1,
            color: '#00C853',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: tpLabel,
          })
        );
      }

      if (activePlan.stopLoss > 0) {
        priceLinesRef.current.push(
          main.createPriceLine({
            price: activePlan.stopLoss,
            color: '#F43F5E',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: 'ตัดขาดทุน',
          })
        );
      }
    }
  }, [
    showMagicOverlay,
    magicData,
    showPlanOverlay,
    activePlan,
    isDark,
    chartType,
    prepared.visibleBars.length,
  ]);

  const handleResetZoom = () => {
    const chart = chartRef.current;
    if (!chart) return;
    const total = prepared.visibleBars.length;
    suppressBackfillUntilRef.current = Date.now() + 260;
    if (prepared.initialWindowCount > 0 && prepared.initialWindowCount < total) {
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, total - prepared.initialWindowCount),
        to: total + 3,
      });
    } else {
      chart.timeScale().fitContent();
    }
  };

  const activeExtraCount = (showEMA ? 1 : 0) + (showBB ? 1 : 0);
  const hoverChgPct =
    hoveredCandle && hoveredCandle.open > 0
      ? ((hoveredCandle.close - hoveredCandle.open) / hoveredCandle.open) * 100
      : 0;

  return (
    <div className="space-y-3 select-none">
      {/* Row 1: Calm, Minimal Control Bar (Only 3 clear controls!) */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {/* Candle / Line Toggle */}
        <div className="inline-flex items-center rounded-xl bg-[#F4F6FA] p-0.5 border border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => setChartType('CANDLE')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
              chartType === 'CANDLE'
                ? 'bg-[#111111] text-white shadow-xs'
                : 'text-[#64748B] hover:text-[#111111]'
            }`}
          >
            <CandlestickChart className="w-3.5 h-3.5" />
            <span>แท่งเทียน</span>
          </button>
          <button
            type="button"
            onClick={() => setChartType('LINE')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
              chartType === 'LINE'
                ? 'bg-[#111111] text-white shadow-xs'
                : 'text-[#64748B] hover:text-[#111111]'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>เส้น</span>
          </button>
        </div>

        {/* Right: AI Plan + Magic + Compact Indicators Popover */}
        <div className="flex items-center gap-1.5">
          {activePlan && (
            <button
              type="button"
              onClick={() => setShowPlanOverlay((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                showPlanOverlay
                  ? 'bg-[#FFF9EB] border-[#F59E0B] text-[#B45309]'
                  : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#111111]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>แผน AI</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowMagicOverlay((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
              showMagicOverlay
                ? 'bg-[#F3E8FF] border-[#C084FC] text-[#7E22CE]'
                : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#111111]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Magic</span>
          </button>

          <div ref={toolsPopoverRef} className="relative">
            <button
              type="button"
              onClick={() => setShowToolsMenu((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                showToolsMenu || activeExtraCount > 0
                  ? 'bg-[#111111] border-[#111111] text-white'
                  : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#111111]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>ตัวชี้วัด</span>
              {activeExtraCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#5DF591] text-[#111111] text-[10px] font-black">
                  {activeExtraCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {showToolsMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-2 w-56 rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_16px_40px_rgba(15,23,42,0.16)] p-2 z-30 space-y-1"
                >
                  <button
                    type="button"
                    onClick={() => setShowEMA((v) => !v)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F4F6FA] text-xs font-bold text-[#111111] transition cursor-pointer"
                  >
                    <span>เส้นค่าเฉลี่ย (EMA 20/50/200)</span>
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        showEMA ? 'bg-[#00C853]' : 'bg-[#CBD5E1]'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBB((v) => !v)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F4F6FA] text-xs font-bold text-[#111111] transition cursor-pointer"
                  >
                    <span>กรอบความผันผวน (BB)</span>
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        showBB ? 'bg-[#00C853]' : 'bg-[#CBD5E1]'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowVolume((v) => !v)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F4F6FA] text-xs font-bold text-[#111111] transition cursor-pointer"
                  >
                    <span>ปริมาณซื้อขาย (Volume)</span>
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        showVolume ? 'bg-[#00C853]' : 'bg-[#CBD5E1]'
                      }`}
                    />
                  </button>
                  <div className="border-t border-[#F1F5F9] my-1 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        handleResetZoom();
                        setShowToolsMenu(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-[#F4F6FA] text-xs font-bold text-[#64748B] hover:text-[#111111] transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>รีเซ็ตระยะซูมกราฟ</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Row 2: Single Whisper-Quiet Status Line (Swaps smoothly to Thai OHLC when hovering a candle!) */}
      <div className="flex items-center justify-between gap-2 min-h-[24px] px-1 text-[11px] tabular-nums">
        {hoveredCandle ? (
          <div className="flex items-center gap-x-3 gap-y-0.5 flex-wrap font-bold text-[#475569]">
            <span className="text-[#94A3B8]">
              {formatThaiTimestamp(hoveredCandle.time, isIntraday)}
            </span>
            <span>
              เปิด <strong className="text-[#111111]">{formatAssetPrice(hoveredCandle.open, asset)}</strong>
            </span>
            <span>
              สูง <strong className="text-[#00A83E]">{formatAssetPrice(hoveredCandle.high, asset)}</strong>
            </span>
            <span>
              ต่ำ <strong className="text-[#E11D48]">{formatAssetPrice(hoveredCandle.low, asset)}</strong>
            </span>
            <span>
              ปิด{' '}
              <strong className={hoveredCandle.close >= hoveredCandle.open ? 'text-[#00A83E]' : 'text-[#E11D48]'}>
                {formatAssetPrice(hoveredCandle.close, asset)} ({formatPercent(hoverChgPct)})
              </strong>
            </span>
          </div>
        ) : lockedPlanRecord && activePlan ? (
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="inline-flex items-center gap-1 font-semibold text-[#64748B]">
              <Lock className="w-3 h-3 text-[#00A83E]" />
              <span>แผน AI เมื่อ {lockedPlanRecord.createdDateThai}</span>
            </span>
            {planStatusLabel && (
              <span
                className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                  planLiveStatus === 'WATCH_SL'
                    ? 'bg-[#FFF1F3] text-[#E11D48]'
                    : planLiveStatus === 'TP1_HIT' || planLiveStatus === 'TP2_HIT'
                    ? 'bg-[#EEFCF3] text-[#047857]'
                    : 'bg-[#FFF9EB] text-[#B45309]'
                }`}
              >
                {planStatusLabel}
              </span>
            )}
            {onForceRefreshPlan && (
              <button
                type="button"
                onClick={onForceRefreshPlan}
                title="วิเคราะห์แผน AI ใหม่"
                className="inline-flex items-center gap-1 text-[10px] font-bold text-[#94A3B8] hover:text-[#111111] transition cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>อัปเดตแผน</span>
              </button>
            )}
          </div>
        ) : (
          <span className="text-[#94A3B8] font-medium">
            ลากกราฟไปทางซ้ายเพื่อดูราคาย้อนหลังได้ไม่จำกัด
          </span>
        )}

        <div className="text-[11px] font-extrabold shrink-0">
          <span className="text-[#94A3B8] mr-1">{timeframe}</span>
          <span className={prepared.periodChangePct >= 0 ? 'text-[#00A83E]' : 'text-[#E11D48]'}>
            {formatPercent(prepared.periodChangePct)}
          </span>
        </div>
      </div>

      {/* Main Clean TradingView Canvas (Uncluttered, Zero Permanent Overlay Pills!) */}
      <div className="relative w-full h-[350px] rounded-2xl border border-[#EAEEF4] bg-white overflow-hidden">
        <div ref={containerRef} className="w-full h-full" />

        {/* Subtle Transient Pill ONLY while loading older history or when reached full listing start */}
        {!loading && loadingMoreHistory && (
          <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 dark:bg-[#1C1C1F]/90 border border-[#E2E8F0] text-[10px] font-bold text-[#00A83E] shadow-xs backdrop-blur-xs">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>กำลังโหลดข้อมูลจริงย้อนหลัง...</span>
            </span>
          </div>
        )}

        {!loading && !loadingMoreHistory && !hasMoreHistory && prepared.visibleBars.length > 0 && (
          <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-[#1C1C1F]/80 border border-[#E2E8F0] text-[10px] font-semibold text-[#94A3B8] backdrop-blur-xs">
              ครบข้อมูลจริงตั้งแต่ปี {prepared.rangeLabel}
            </span>
          </div>
        )}

        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-white/75 dark:bg-[#141416]/75 backdrop-blur-[2px]">
            <Loader2 className="w-6 h-6 text-[#00C853] animate-spin" />
            <span className="text-xs font-bold text-[#64748B]">กำลังโหลดกราฟ ({timeframe})...</span>
          </div>
        )}

        {!loading && prepared.visibleBars.length === 0 && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 px-6 text-center bg-white/90 dark:bg-[#141416]/90">
            <CandlestickChart className="w-7 h-7 text-[#94A3B8]" />
            <div className="text-xs font-extrabold text-[#111111]">
              ยังไม่มีข้อมูลแท่งเทียนสำหรับไทม์เฟรม {timeframe}
            </div>
            <div className="text-[11px] font-medium text-[#64748B]">
              ลองสลับไปดูไทม์เฟรม 1M, 3M หรือ 1Y แทนครับ
            </div>
          </div>
        )}
      </div>

      {/* Simple 3-Chip Plain-Thai Plan Summary (Action-Aware & 100% Identical to AI Plan!) */}
      {showPlanOverlay && activePlan && (
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-[#FFF9EB] border border-[#FDE68A] px-2.5 py-2">
            <div className="text-[10px] font-bold text-[#B45309]">
              {activePlan.action === 'EXIT'
                ? 'แนวรับเฝ้าระวัง'
                : activePlan.action === 'WAIT'
                ? 'โซนรอรับ'
                : 'โซนเข้าซื้อ'}
            </div>
            <div className="text-xs font-black text-[#111111] tabular-nums mt-0.5 truncate">
              {formatAssetPrice(activePlan.entryLow, asset)} – {formatAssetPrice(activePlan.entryHigh, asset)}
            </div>
          </div>
          <div className="rounded-xl bg-[#EEFCF3] border border-[#BBF7D0] px-2.5 py-2">
            <div className="text-[10px] font-bold text-[#047857]">
              {activePlan.action === 'EXIT' ? 'แนวต้านรีบาวด์' : 'เป้าทำกำไร'}
            </div>
            <div className="text-xs font-black text-[#00A83E] tabular-nums mt-0.5 truncate">
              {formatAssetPrice(activePlan.takeProfit1, asset)}
            </div>
          </div>
          <div className="rounded-xl bg-[#FFF1F3] border border-[#FECDD3] px-2.5 py-2">
            <div className="text-[10px] font-bold text-[#BE123C]">จุดตัดขาดทุน</div>
            <div className="text-xs font-black text-[#E11D48] tabular-nums mt-0.5 truncate">
              {formatAssetPrice(activePlan.stopLoss, asset)}
            </div>
          </div>
        </div>
      )}

      {/* Clean Timeframe Bar */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar">
        {TIMEFRAMES.map((tf) => {
          const active = timeframe === tf.id;
          return (
            <button
              key={tf.id}
              type="button"
              onClick={() => onTimeframeChange(tf.id)}
              className={`relative px-3 py-1.5 rounded-xl text-xs font-extrabold transition shrink-0 cursor-pointer ${
                active ? 'text-white' : 'text-[#64748B] hover:text-[#111111]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="kairo-tf-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="kairo-spring-pill absolute inset-0 rounded-xl shadow-xs"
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
