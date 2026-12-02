import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Crosshair, Flag, Loader2 } from 'lucide-react';
import { RawCandle, Timeframe, TimeframeTradePlan, UniverseAssetItem } from '../types';
import { calcEMASeries } from '../utils/technicalAnalysis';
import { formatAssetPrice, formatPercent } from '../utils/format';

interface InteractiveChartProps {
  asset: UniverseAssetItem;
  candles: RawCandle[];
  loading?: boolean;
  timeframe: Timeframe;
  activePlan?: TimeframeTradePlan;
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

export const InteractiveChart: React.FC<InteractiveChartProps> = ({
  asset,
  candles,
  loading = false,
  timeframe,
  activePlan,
  onTimeframeChange,
  onHoverPrice,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [boxWidth, setBoxWidth] = useState<number>(640);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showEMA, setShowEMA] = useState<boolean>(true);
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

  const chartH = boxWidth < 460 ? 240 : 290;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 32;
  const padBottom = 32;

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
    const startOffset = Math.max(0, candles.length - sliced.length);
    const ema20Slice = fullEma20.slice(startOffset);
    const ema50Slice = fullEma50.slice(startOffset);

    const prices = sliced.map((c) => c.close);
    const periodLow = Math.min(...prices);
    const periodHigh = Math.max(...prices);
    const firstClose = sliced[0].close || 1;
    const lastClose = sliced[sliced.length - 1].close || firstClose;
    const periodChangePct = firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;

    let peakIdx = 0;
    let troughIdx = 0;
    for (let i = 1; i < prices.length; i++) {
      if (prices[i] > prices[peakIdx]) peakIdx = i;
      if (prices[i] < prices[troughIdx]) troughIdx = i;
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
    if (showEMA && sliced.length >= 10) extraLevels.push(...ema20Slice, ...ema50Slice);
    if (showSRInRange && asset.signal) {
      extraLevels.push(asset.signal.support1, asset.signal.resistance1);
    }
    if (showPlanInRange && activePlan) {
      extraLevels.push(activePlan.stopLoss, activePlan.takeProfit1);
    }

    const min = Math.min(...prices, ...(extraLevels.length ? extraLevels : prices));
    const max = Math.max(...prices, ...(extraLevels.length ? extraLevels : prices));
    const range = Math.max(max - min, min * (asset.category === 'FOREX' ? 0.0008 : 0.008));

    const usableW = Math.max(80, boxWidth - padLeft - padRight);
    const usableH = Math.max(80, chartH - padTop - padBottom);
    const toY = (val: number) => padTop + usableH - ((val - min) / range) * usableH;

    const coords = sliced.map((c, i) => ({
      x: padLeft + (i / Math.max(1, sliced.length - 1)) * usableW,
      y: toY(c.close),
      price: c.close,
      dateStr: c.dateStr,
      pctFromStart: firstClose > 0 ? ((c.close - firstClose) / firstClose) * 100 : 0,
      ema20: ema20Slice[i] ?? c.close,
      ema50: ema50Slice[i] ?? c.close,
    }));

    const pointsStr = coords.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
    const areaStr = `${coords[0].x.toFixed(1)},${chartH - padBottom + 14} ${pointsStr} ${coords[
      coords.length - 1
    ].x.toFixed(1)},${chartH - padBottom + 14}`;
    const ema20Str = coords
      .map((pt) => `${pt.x.toFixed(1)},${toY(pt.ema20).toFixed(1)}`)
      .join(' ');
    const ema50Str = coords
      .map((pt) => `${pt.x.toFixed(1)},${toY(pt.ema50).toFixed(1)}`)
      .join(' ');

    const isPositive = lastClose >= firstClose;
    const midIdx = Math.floor(coords.length / 2);

    // 3 crisp price grid levels
    const gridLevels = [max, (max + min) / 2, min].map((val) => ({
      val,
      y: toY(val),
    }));

    return {
      coords,
      pointsStr,
      areaStr,
      ema20Str,
      ema50Str,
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
    showEMA,
    showZones,
    showPlanOverlay,
    activePlan,
    isMultiYear,
    boxWidth,
    chartH,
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
    const relX = Math.max(
      0,
      Math.min(1, (clientX - rect.left - padLeft) / Math.max(1, rect.width - padLeft - padRight))
    );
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
  const shownPct = activePoint ? activePoint.pctFromStart : chartData.periodChangePct;

  return (
    <div className="select-none space-y-3">
      {/* Top Visual Bar: Period % Pill + Legend Dots + Icon-Only Chart Tools */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold tabular-nums ${
              shownPct >= 0
                ? 'bg-[#E8FBF0] text-[#008A33]'
                : 'bg-[#FFF0F2] text-[#E11D48]'
            }`}
          >
            <span>{timeframe}</span>
            <span>{formatPercent(shownPct)}</span>
          </span>

          {showEMA && (
            <span className="inline-flex items-center gap-2.5 text-[11px] font-bold text-[#64748B]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#0284C7]" />
                EMA20
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                EMA50
              </span>
            </span>
          )}
        </div>

        {/* Icon-Only Chart Tools */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowEMA((v) => !v)}
            title="แสดง/ซ่อนเส้น EMA 20 & 50"
            className={`w-8 h-8 rounded-full flex items-center justify-center border transition cursor-pointer ${
              showEMA
                ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
            }`}
          >
            <Activity className="w-4 h-4" />
          </button>

          {!isMultiYear && (
            <>
              <button
                type="button"
                onClick={() => setShowPlanOverlay((v) => !v)}
                title="แสดง/ซ่อนโซนแผนเทรด AI (Entry / TP / SL)"
                className={`w-8 h-8 rounded-full flex items-center justify-center border transition cursor-pointer ${
                  showPlanOverlay
                    ? 'bg-[#E8FBF0] border-[#A7F3D0] text-[#009939]'
                    : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
                }`}
              >
                <Flag className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setShowZones((v) => !v)}
                title="แสดง/ซ่อนแนวรับ-แนวต้าน"
                className={`w-8 h-8 rounded-full flex items-center justify-center border transition cursor-pointer ${
                  showZones
                    ? 'bg-[#111111] border-[#111111] text-[#5DF591]'
                    : 'bg-[#F4F6FA] border-[#EAEEF4] text-[#94A3B8] hover:text-[#111111]'
                }`}
              >
                <Crosshair className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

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

          {/* AI Plan Entry Band + TP/SL Dotted Lines */}
          {chartData.showPlanInRange &&
            chartData.entryTopY !== null &&
            chartData.entryBotY !== null && (
              <rect
                x={padLeft}
                y={Math.min(chartData.entryTopY, chartData.entryBotY)}
                width={boxWidth - padLeft - padRight}
                height={Math.max(4, Math.abs(chartData.entryBotY - chartData.entryTopY))}
                fill="#5DF591"
                fillOpacity="0.16"
              />
            )}
          {chartData.showPlanInRange && chartData.tp1Y !== null && (
            <line
              x1={padLeft}
              y1={chartData.tp1Y}
              x2={boxWidth - padRight}
              y2={chartData.tp1Y}
              stroke="#00B843"
              strokeOpacity="0.5"
              strokeWidth="1.3"
              strokeDasharray="5 4"
            />
          )}
          {chartData.showPlanInRange && chartData.slY !== null && (
            <line
              x1={padLeft}
              y1={chartData.slY}
              x2={boxWidth - padRight}
              y2={chartData.slY}
              stroke="#EB3B5A"
              strokeOpacity="0.5"
              strokeWidth="1.3"
              strokeDasharray="5 4"
            />
          )}

          {/* Support / Resistance Dotted Lines */}
          {chartData.showSRInRange && chartData.resistanceY !== null && (
            <line
              x1={padLeft}
              y1={chartData.resistanceY}
              x2={boxWidth - padRight}
              y2={chartData.resistanceY}
              stroke="rgba(225, 29, 72, 0.4)"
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

          <polygon points={chartData.areaStr} fill={`url(#${gradId})`} />

          {showEMA && chartData.coords.length >= 10 && (
            <>
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeOpacity="0.7"
                strokeWidth="1.6"
                points={chartData.ema50Str}
              />
              <polyline
                fill="none"
                stroke="#0284C7"
                strokeOpacity="0.85"
                strokeWidth="1.6"
                points={chartData.ema20Str}
              />
            </>
          )}

          <polyline
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={chartData.pointsStr}
          />

          {/* True Circular Peak & Valley Dots */}
          {chartData.peakPt && !activePoint && (
            <circle
              cx={chartData.peakPt.x}
              cy={chartData.peakPt.y}
              r="4.5"
              fill="#00B843"
              stroke="var(--kairo-svg-stroke-white)"
              strokeWidth="2"
            />
          )}
          {chartData.troughPt && !activePoint && (
            <circle
              cx={chartData.troughPt.x}
              cy={chartData.troughPt.y}
              r="4.5"
              fill="var(--kairo-svg-danger)"
              stroke="var(--kairo-svg-stroke-white)"
              strokeWidth="2"
            />
          )}

          {/* Crisp Circular Live End-Point Dot */}
          {chartData.lastPt && !activePoint && (
            <g>
              <circle
                cx={chartData.lastPt.x}
                cy={chartData.lastPt.y}
                r="9"
                fill={strokeColor}
                fillOpacity="0.2"
              />
              <circle
                cx={chartData.lastPt.x}
                cy={chartData.lastPt.y}
                r="4.8"
                fill={strokeColor}
                stroke="var(--kairo-svg-stroke-white)"
                strokeWidth="2.2"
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
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="6"
                fill={strokeColor}
                stroke="var(--kairo-svg-stroke-white)"
                strokeWidth="2.5"
              />
            </g>
          )}
        </svg>

        {/* Crisp Native HTML Badges for Peak High & Valley Low (Zero SVG Font Distortion!) */}
        {chartData.peakPt && !activePoint && (
          <div
            style={{
              left: `${Math.min(chartData.showPlanInRange ? 66 : 82, Math.max(18, (chartData.peakPt.x / boxWidth) * 100))}%`,
              top: Math.max(6, chartData.peakPt.y - 26),
            }}
            className="absolute -translate-x-1/2 px-2 py-0.5 rounded-full bg-white/95 border border-[#BBF7D0] text-[11px] font-black text-[#008531] shadow-2xs pointer-events-none whitespace-nowrap tabular-nums"
          >
            ▲ {formatAssetPrice(chartData.peakPt.price, asset)}
          </div>
        )}
        {chartData.troughPt && !activePoint && (
          <div
            style={{
              left: `${Math.min(chartData.showPlanInRange ? 66 : 82, Math.max(18, (chartData.troughPt.x / boxWidth) * 100))}%`,
              top: Math.min(chartH - 26, chartData.troughPt.y + 8),
            }}
            className="absolute -translate-x-1/2 px-2 py-0.5 rounded-full bg-white/95 border border-[#FECDD3] text-[11px] font-black text-[#E11D48] shadow-2xs pointer-events-none whitespace-nowrap tabular-nums"
          >
            ▼ {formatAssetPrice(chartData.troughPt.price, asset)}
          </div>
        )}

        {/* Crisp Floating Hover Tooltip */}
        {activePoint && (
          <div
            style={{
              left: `${Math.min(80, Math.max(20, (activePoint.x / boxWidth) * 100))}%`,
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

        {/* Floating TP / SL Edge Pills */}
        {chartData.showPlanInRange && activePlan && !activePoint && (
          <>
            <div className="absolute right-2 top-2 text-[11px] font-black px-2 py-0.5 rounded-full bg-[#E8FBF0]/95 text-[#008531] border border-[#BBF7D0] pointer-events-none tabular-nums">
              TP {formatAssetPrice(activePlan.takeProfit1, asset)}
            </div>
            <div className="absolute right-2 bottom-2 text-[11px] font-black px-2 py-0.5 rounded-full bg-[#FFF0F2]/95 text-[#E11D48] border border-[#FECDD3] pointer-events-none tabular-nums">
              SL {formatAssetPrice(activePlan.stopLoss, asset)}
            </div>
          </>
        )}
      </div>

      {/* Subtle Date Range Axis */}
      <div className="flex items-center justify-between text-[11px] font-semibold text-[#94A3B8] px-1 tabular-nums">
        <span>{chartData.startDate}</span>
        <span>{chartData.midDate}</span>
        <span>{chartData.endDate}</span>
      </div>

      {/* 11-Timeframe Selector Bar */}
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
              className={`shrink-0 sm:flex-1 min-w-[38px] py-1.5 px-2.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#111111] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#111111] hover:bg-white/80'
              }`}
            >
              {tf.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
