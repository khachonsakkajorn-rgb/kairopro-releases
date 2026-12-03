import React, { useEffect, useRef, useState } from 'react';
import { formatAssetPrice, formatCurrency, getForexPipSize } from '../utils/format';
import { isLeveragedFxInstrument } from '../engine/forexAiEngine';
import {
  DividendPayoutRow,
  QuarterlyEpsRow,
  TechnicalSignal,
  UniverseAssetItem,
} from '../types';

/**
 * Compact circular SVG progress ring for AI / Signal score (0–100).
 * Always square 1:1 aspect ratio so the ring is never distorted.
 */
export const MiniScoreRing: React.FC<{
  score: number;
  size?: number;
  strokeWidth?: number;
}> = ({ score, size = 38, strokeWidth = 3.5 }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const color = clamped >= 65 ? '#00C853' : clamped >= 48 ? '#F59E0B' : '#EB3B5A';
  const fontSize = size <= 28 ? 'text-[10px]' : size <= 36 ? 'text-[11px]' : 'text-xs';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      title={`คะแนน AI ${clamped}/100`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 block">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--kairo-svg-track)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className={`absolute ${fontSize} font-black text-[#111111] tabular-nums leading-none`}>
        {clamped}
      </span>
    </div>
  );
};

/**
 * Precision CSS/HTML Trade Geometry Track (SL -> Entry Zone -> Current Price -> TP1 -> TP2).
 * Uses real mathematical % coordinates + circular pins + native crisp typography so it NEVER distorts or squishes text!
 */
export const TradeRangeTrackSVG: React.FC<{
  asset: UniverseAssetItem;
  currentPrice: number;
  stopLoss: number;
  entryLow: number;
  entryHigh: number;
  tp1: number;
  tp2?: number;
  direction?: 'LONG' | 'SHORT' | 'NEUTRAL';
  action?: 'ENTRY' | 'WAIT' | 'EXIT';
  compact?: boolean;
}> = ({
  asset,
  currentPrice,
  stopLoss,
  entryLow,
  entryHigh,
  tp1,
  direction,
  action,
  compact = false,
}) => {
  const prevPriceRef = useRef<number>(currentPrice);
  const watchBaseRef = useRef<number>(currentPrice);
  const lastAssetIdRef = useRef<string>(asset.id);
  const [tickFlash, setTickFlash] = useState<'UP' | 'DOWN' | null>(null);
  const [viewMode, setViewMode] = useState<'PLAN' | 'LIVE'>('PLAN');
  const [scrubPct, setScrubPct] = useState<number | null>(null);
  const [activeMarker, setActiveMarker] = useState<'SL' | 'ENTRY' | 'TP1' | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);

  // Reset watch baseline when switching to a different asset
  useEffect(() => {
    if (lastAssetIdRef.current !== asset.id) {
      lastAssetIdRef.current = asset.id;
      watchBaseRef.current = currentPrice;
      prevPriceRef.current = currentPrice;
      setScrubPct(null);
      setActiveMarker(null);
    } else if ((!watchBaseRef.current || watchBaseRef.current <= 0) && currentPrice > 0) {
      watchBaseRef.current = currentPrice;
    }
  }, [asset.id, currentPrice]);

  useEffect(() => {
    const prev = prevPriceRef.current;
    if (Number.isFinite(currentPrice) && Number.isFinite(prev) && currentPrice !== prev) {
      setTickFlash(currentPrice > prev ? 'UP' : 'DOWN');
      prevPriceRef.current = currentPrice;
      const t = setTimeout(() => setTickFlash(null), 700);
      return () => clearTimeout(t);
    }
    prevPriceRef.current = currentPrice;
  }, [currentPrice]);

  const vals = [stopLoss, entryLow, entryHigh, currentPrice, tp1].filter(
    (v) => Number.isFinite(v) && v > 0
  );
  if (vals.length < 5 || stopLoss <= 0 || tp1 <= 0 || currentPrice <= 0) return null;

  const isShort =
    direction === 'SHORT' ||
    (direction !== 'LONG' &&
      stopLoss > Math.max(entryLow, entryHigh) &&
      tp1 < Math.min(entryLow, entryHigh));

  const eMin = Math.min(entryLow, entryHigh);
  const eMax = Math.max(entryLow, entryHigh);
  const eMid = (eMin + eMax) / 2;

  // Unified Profit-Signed Axis: Left = Risk (SL), Center = Entry Zone, Right = Profit (TP1)
  // For LONG: higher price -> right; For SHORT: lower price -> right!
  const toAxis = (p: number) => (isShort ? -p : p);
  const aSL = toAxis(stopLoss);
  const rawAELo = Math.min(toAxis(eMin), toAxis(eMax));
  const rawAEHi = Math.max(toAxis(eMin), toAxis(eMax));
  const rawATP1 = toAxis(tp1);

  // Ensure monotonic checkpoints [SL < ELo <= EHi < TP1] for piecewise proportional clarity
  const aELo = Math.max(rawAELo, aSL + Math.max(Math.abs(aSL) * 0.0005, 1e-6));
  const aEHi = Math.max(rawAEHi, aELo + Math.max(Math.abs(aELo) * 0.0002, 1e-6));
  const aTP1 = Math.max(rawATP1, aEHi + Math.max(Math.abs(aEHi) * 0.0005, 1e-6));

  const SL_PCT = 6;
  const E_LO_PCT = 34;
  const E_HI_PCT = 48;
  const E_MID_PCT = 41;
  const TP1_PCT = 94;

  const mapPlanPct = (price: number): number => {
    const a = toAxis(price);
    if (a <= aSL) {
      const overSpan = Math.max(aELo - aSL, Math.abs(aSL) * 0.01);
      const t = (aSL - a) / overSpan;
      return Math.max(1.5, SL_PCT - Math.min(1, t) * 4.5);
    }
    if (a <= aELo) {
      return SL_PCT + ((a - aSL) / Math.max(1e-9, aELo - aSL)) * (E_LO_PCT - SL_PCT);
    }
    if (a <= aEHi) {
      return E_LO_PCT + ((a - aELo) / Math.max(1e-9, aEHi - aELo)) * (E_HI_PCT - E_LO_PCT);
    }
    if (a <= aTP1) {
      return E_HI_PCT + ((a - aEHi) / Math.max(1e-9, aTP1 - aEHi)) * (TP1_PCT - E_HI_PCT);
    }
    const overSpan = Math.max(aTP1 - aEHi, Math.abs(aTP1) * 0.01);
    const t = (a - aTP1) / overSpan;
    return Math.min(98.5, TP1_PCT + Math.min(1, t) * 4.5);
  };

  // Ultra-sensitive real-time zoom window (±~0.06% or ±4 pips, auto-expands smoothly if breakout runs far)
  const isFxUnit = isLeveragedFxInstrument(asset);
  const pipSz = isFxUnit ? asset.pipSize || getForexPipSize(asset.symbol, currentPrice) : 0;
  const watchBase = watchBaseRef.current > 0 ? watchBaseRef.current : currentPrice;
  const baseLiveSpan = Math.max(
    pipSz > 0 ? pipSz * 4 : currentPrice * 0.00045,
    currentPrice * 0.0006
  );
  const liveSpan = Math.max(baseLiveSpan, Math.abs(currentPrice - watchBase) * 1.35);
  const rawLivePct = (price: number): number => {
    const delta = toAxis(price) - toAxis(watchBase);
    const norm = delta / Math.max(1e-9, liveSpan);
    return 50 + norm * 44;
  };
  const mapLivePct = (price: number): number => Math.max(2, Math.min(98, rawLivePct(price)));

  const isLiveZoom = !compact && viewMode === 'LIVE';
  const mapPriceToX = isLiveZoom ? mapLivePct : mapPlanPct;

  const curX = mapPriceToX(currentPrice);
  const anchorX = isLiveZoom ? 50 : E_MID_PCT;
  const isProfitSide = curX >= anchorX;

  const rawSlX = isLiveZoom ? rawLivePct(stopLoss) : mapPlanPct(stopLoss);
  const rawELoX = isLiveZoom ? Math.min(rawLivePct(eMin), rawLivePct(eMax)) : E_LO_PCT;
  const rawEHiX = isLiveZoom ? Math.max(rawLivePct(eMin), rawLivePct(eMax)) : E_HI_PCT;
  const rawTp1X = isLiveZoom ? rawLivePct(tp1) : mapPlanPct(tp1);
  const slX = Math.max(2, Math.min(98, rawSlX));
  const eLoX = Math.max(2, Math.min(98, rawELoX));
  const eHiX = Math.max(2, Math.min(98, rawEHiX));
  const tp1X = Math.max(2, Math.min(98, rawTp1X));

  const isLiveMarket = asset.session !== 'CLOSED';

  const fmtDist = (targetPx: number) => {
    if (!currentPrice || currentPrice <= 0) return '';
    const diffPct = ((targetPx - currentPrice) / currentPrice) * 100;
    const sign = diffPct >= 0 ? '+' : '';
    if (isFxUnit && pipSz > 0) {
      const pips = Math.round(Math.abs(targetPx - currentPrice) / pipSz);
      return `${sign}${diffPct.toFixed(1)}% (${pips}p)`;
    }
    return `${sign}${diffPct.toFixed(1)}%`;
  };

  const inEntryZone = currentPrice >= eMin && currentPrice <= eMax;

  if (compact) {
    return (
      <div
        className="relative h-5 w-full flex items-center select-none"
        title={`SL ${formatAssetPrice(stopLoss, asset)} • โซนเข้า ${formatAssetPrice(eMin, asset)}–${formatAssetPrice(eMax, asset)} • เป้า TP1 ${formatAssetPrice(tp1, asset)}`}
      >
        <div className="w-full h-2.5 rounded-full bg-[#E8EDF3] relative overflow-visible">
          {/* 3-Color Track: Red Risk (Left) | Yellow Entry Zone (Center, always distinct) | Green Target (Right) */}
          <div
            className="absolute top-0 left-0 h-full rounded-l-full bg-[#FECDD3]/80"
            style={{ width: `${E_LO_PCT}%` }}
          />
          <div
            className="absolute top-0 right-0 h-full rounded-r-full bg-[#BBF7D0]/80"
            style={{ left: `${E_HI_PCT}%` }}
          />
          {/* Active Dynamic Fill from Entry Center -> Live Price (only when active ENTRY or inside entry zone) */}
          {(action !== 'WAIT' || inEntryZone) && (
            <div
              className={`absolute top-0 h-full rounded-full transition-all duration-500 ease-out ${
                inEntryZone
                  ? 'bg-gradient-to-r from-[#FACC15] to-[#EAB308]'
                  : isProfitSide
                  ? 'bg-gradient-to-r from-[#4ADE80] to-[#00B843]'
                  : 'bg-gradient-to-l from-[#FB7185] to-[#E11D48]'
              }`}
              style={{
                left: `${Math.min(anchorX, curX)}%`,
                width: `${Math.max(1.5, Math.abs(curX - anchorX))}%`,
              }}
            />
          )}
          {/* Crisp Yellow Entry Zone Pill */}
          <div
            className="absolute top-[-1px] h-[12px] z-10 rounded-full bg-[#FDE047] border border-[#CA8A04]/80 shadow-2xs"
            style={{ left: `${E_LO_PCT}%`, width: `${E_HI_PCT - E_LO_PCT}%` }}
          />
          {/* Sleek Gliding Vertical Slider Handle */}
          <span
            style={{ left: `${curX}%` }}
            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-2 h-4.5 rounded-full border border-white shadow-sm transition-[left,background-color] duration-500 ease-out ${
              tickFlash === 'UP'
                ? 'bg-[#00A83E]'
                : tickFlash === 'DOWN'
                ? 'bg-[#E11D48]'
                : 'bg-[#111111]'
            }`}
          />
        </div>
      </div>
    );
  }

  // Live Position-vs-Plan Status Label
  const hitTp1 = isShort ? currentPrice <= tp1 : currentPrice >= tp1;
  const breachedSl = isShort ? currentPrice >= stopLoss : currentPrice <= stopLoss;

  const progressToTp1Pct = (() => {
    const den = toAxis(tp1) - toAxis(eMid);
    if (Math.abs(den) < 1e-9) return 0;
    return Math.round(((toAxis(currentPrice) - toAxis(eMid)) / den) * 100);
  })();

  const zoneStatusThai = breachedSl
    ? '⚠ ทะลุจุดตัดขาดทุน SL'
    : hitTp1
    ? '🎯 ถึงเป้าหมาย TP1 แล้ว!'
    : inEntryZone
    ? isShort
      ? 'อยู่ในโซนเข้า SELL'
      : 'อยู่ในโซนเข้าซื้อ'
    : action === 'WAIT'
    ? isShort
      ? `รอเด้งเข้าโซน SELL (${fmtDist(eMid)})`
      : `รอย่อเข้าโซน BUY (${fmtDist(eMid)})`
    : progressToTp1Pct > 0
    ? `มุ่งหน้าเป้า TP1 (+${progressToTp1Pct}%)`
    : isShort
    ? `อยู่ฝั่งตรงข้ามเหนือโซน (${fmtDist(eMax)})`
    : `อยู่ฝั่งตรงข้ามใต้โซน (${fmtDist(eMin)})`;

  const deltaFromWatch = currentPrice - watchBase;
  const deltaWatchPips = isFxUnit && pipSz > 0 ? Math.round(Math.abs(deltaFromWatch) / pipSz) : null;

  const handleScrubClientX = (clientX: number) => {
    const el = railRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const rawPct = ((clientX - rect.left) / rect.width) * 100;
    setScrubPct(Math.max(2, Math.min(98, rawPct)));
  };

  const priceFromPct = (pct: number): number => {
    if (isLiveZoom) {
      const a = toAxis(watchBase) + ((pct - 50) / 44) * liveSpan;
      return isShort ? -a : a;
    }
    let a = aELo;
    if (pct <= SL_PCT) {
      const overSpan = Math.max(aELo - aSL, Math.abs(aSL) * 0.01);
      a = aSL - ((SL_PCT - pct) / 4.5) * overSpan;
    } else if (pct <= E_LO_PCT) {
      a = aSL + ((pct - SL_PCT) / (E_LO_PCT - SL_PCT)) * (aELo - aSL);
    } else if (pct <= E_HI_PCT) {
      a = aELo + ((pct - E_LO_PCT) / (E_HI_PCT - E_LO_PCT)) * (aEHi - aELo);
    } else if (pct <= TP1_PCT) {
      a = aEHi + ((pct - E_HI_PCT) / (TP1_PCT - E_HI_PCT)) * (aTP1 - aEHi);
    } else {
      const overSpan = Math.max(aTP1 - aEHi, Math.abs(aTP1) * 0.01);
      a = aTP1 + ((pct - TP1_PCT) / 4.5) * overSpan;
    }
    return isShort ? -a : a;
  };

  const inspectInfo = (() => {
    if (activeMarker === 'SL') {
      return `ตัดขาดทุน SL: ${formatAssetPrice(stopLoss, asset)} (${fmtDist(stopLoss)})`;
    }
    if (activeMarker === 'ENTRY') {
      return `โซนเข้า${isShort ? ' SELL' : 'ซื้อ'}: ${formatAssetPrice(eMin, asset)} – ${formatAssetPrice(eMax, asset)}`;
    }
    if (activeMarker === 'TP1') {
      return `เป้าหมาย TP1: ${formatAssetPrice(tp1, asset)} (${fmtDist(tp1)})`;
    }
    if (scrubPct !== null) {
      const pAt = priceFromPct(scrubPct);
      const simRisk = Math.max(1e-9, Math.abs(pAt - stopLoss));
      const simReward = Math.max(0, isShort ? pAt - tp1 : tp1 - pAt);
      const simRr = (simReward / simRisk).toFixed(2);
      return `จุดชี้ ${formatAssetPrice(pAt, asset)} • R:R ${simRr}x`;
    }
    return null;
  })();

  return (
    <div className="space-y-2.5 py-1 select-none">
      {/* Clean Top Row: Live Price + Status + 1-Click Zoom Switcher */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#111111] tabular-nums">
            {isLiveMarket && (
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00C853] opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00C853]" />
              </span>
            )}
            <span
              className={`transition-colors duration-300 ${
                tickFlash === 'UP'
                  ? 'text-[#00A83E]'
                  : tickFlash === 'DOWN'
                  ? 'text-[#E11D48]'
                  : ''
              }`}
            >
              {formatAssetPrice(currentPrice, asset)}
            </span>
            {tickFlash && (
              <span
                className={`text-[10px] ${
                  tickFlash === 'UP' ? 'text-[#00A83E]' : 'text-[#E11D48]'
                }`}
              >
                {tickFlash === 'UP' ? '▲' : '▼'}
              </span>
            )}
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold truncate ${
              breachedSl
                ? 'bg-[#FFF0F2] text-[#E11D48]'
                : hitTp1 || inEntryZone || progressToTp1Pct > 0
                ? 'bg-[#E8FBF0] text-[#009939]'
                : 'bg-[#FFF9EB] text-[#B45309]'
            }`}
          >
            {isLiveZoom
              ? `เปลี่ยนจากเริ่ม ${deltaFromWatch >= 0 ? '+' : ''}${
                  deltaWatchPips !== null
                    ? `${deltaFromWatch >= 0 ? '' : '-'}${deltaWatchPips}p`
                    : `${watchBase > 0 ? ((deltaFromWatch / watchBase) * 100).toFixed(2) : '0.00'}%`
                }`
              : zoneStatusThai}
          </span>
        </div>

        <div className="inline-flex p-0.5 rounded-full bg-[#F1F4F8] border border-[#E5EAF0] text-[10px] font-extrabold shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('PLAN')}
            className={`px-2 py-0.5 rounded-full transition cursor-pointer ${
              viewMode === 'PLAN'
                ? 'bg-white text-[#111111] shadow-2xs'
                : 'text-[#64748B] hover:text-[#111111]'
            }`}
          >
            ภาพรวม
          </button>
          <button
            type="button"
            onClick={() => {
              watchBaseRef.current = currentPrice;
              setViewMode('LIVE');
            }}
            className={`px-2 py-0.5 rounded-full transition cursor-pointer ${
              viewMode === 'LIVE'
                ? 'bg-white text-[#111111] shadow-2xs'
                : 'text-[#64748B] hover:text-[#111111]'
            }`}
          >
            วิ่งสด Tick
          </button>
        </div>
      </div>

      {/* Clean Calm Progress Track: SL (Left) <- Entry (Center) -> TP1 (Right) */}
      <div
        ref={railRef}
        onMouseMove={(e) => handleScrubClientX(e.clientX)}
        onTouchMove={(e) => {
          if (e.touches[0]) handleScrubClientX(e.touches[0].clientX);
        }}
        onMouseLeave={() => {
          setScrubPct(null);
          setActiveMarker(null);
        }}
        className="relative h-7 w-full flex items-center cursor-crosshair touch-none"
      >
        <div className="w-full h-3.5 rounded-full bg-[#E8EDF3] relative">
          {!isLiveZoom ? (
            <>
              {/* 3-Color Track: Red Risk (Left) | Yellow Entry Zone (Center) | Green Target (Right) */}
              <div
                className="absolute top-0 left-0 h-full rounded-l-full bg-[#FECDD3]/80"
                style={{ width: `${E_LO_PCT}%` }}
              />
              <div
                onMouseEnter={() => setActiveMarker('ENTRY')}
                onClick={() => setActiveMarker((m) => (m === 'ENTRY' ? null : 'ENTRY'))}
                className="absolute top-0 h-full bg-[#FDE047]/85 border-x-2 border-[#CA8A04]/80 cursor-pointer"
                style={{ left: `${E_LO_PCT}%`, width: `${E_HI_PCT - E_LO_PCT}%` }}
              />
              <div
                className="absolute top-0 right-0 h-full rounded-r-full bg-[#BBF7D0]/80"
                style={{ left: `${E_HI_PCT}%` }}
              />
            </>
          ) : (
            <>
              {/* In Live Zoom mode: Left half = Risk direction, Right half = Profit direction */}
              <div className="absolute top-0 left-0 w-1/2 h-full rounded-l-full bg-[#FECDD3]/45" />
              <div className="absolute top-0 right-0 w-1/2 h-full rounded-r-full bg-[#BBF7D0]/45" />
              {/* Center start reference tick */}
              <span className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1.5px] bg-[#64748B]/45" />
              {rawEHiX > 2 && rawELoX < 98 && (
                <div
                  className="absolute top-0 h-full bg-[#FDE047]/80 border-x border-[#CA8A04]/75"
                  style={{
                    left: `${Math.max(2, eLoX)}%`,
                    width: `${Math.max(3, Math.min(98, eHiX) - Math.max(2, eLoX))}%`,
                  }}
                />
              )}
            </>
          )}

          {/* Active Real-Time Momentum Fill from Anchor -> Live Price */}
          <div
            className={`absolute top-0 h-full rounded-full transition-all duration-300 ease-out ${
              !isLiveZoom && inEntryZone
                ? 'bg-gradient-to-r from-[#FACC15] to-[#EAB308]'
                : isProfitSide
                ? 'bg-gradient-to-r from-[#FACC15] via-[#4ADE80] to-[#00B843]'
                : 'bg-gradient-to-l from-[#FACC15] via-[#FB7185] to-[#E11D48]'
            }`}
            style={{
              left: `${Math.min(anchorX, curX)}%`,
              width: `${Math.max(1.5, Math.abs(curX - anchorX))}%`,
            }}
          />

          {/* Interactive Hover Cursor */}
          {scrubPct !== null && (
            <span
              style={{ left: `${scrubPct}%` }}
              className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-6 bg-[#0284C7]"
            />
          )}

          {/* Clean Endpoint Dots (hidden when zoomed off-screen in LIVE mode!) */}
          {rawSlX >= 3 && rawSlX <= 97 && (
            <button
              type="button"
              onMouseEnter={() => setActiveMarker('SL')}
              onClick={() => setActiveMarker((m) => (m === 'SL' ? null : 'SL'))}
              style={{ left: `${slX}%` }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#EB3B5A] border border-white shadow-2xs cursor-pointer"
              title={`SL ${formatAssetPrice(stopLoss, asset)}`}
            />
          )}

          {rawTp1X >= 3 && rawTp1X <= 97 && (
            <button
              type="button"
              onMouseEnter={() => setActiveMarker('TP1')}
              onClick={() => setActiveMarker((m) => (m === 'TP1' ? null : 'TP1'))}
              style={{ left: `${tp1X}%` }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#00B843] border border-white shadow-2xs cursor-pointer"
              title={`TP1 ${formatAssetPrice(tp1, asset)}`}
            />
          )}

          {/* Sleek Gliding Vertical Pill Handle (Replaces chunky black dot!) */}
          <span
            style={{ left: `${curX}%` }}
            className={`pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-6 rounded-full border-2 border-white shadow-md transition-[left,background-color,transform] duration-300 ease-out ${
              tickFlash === 'UP'
                ? 'bg-[#00A83E] scale-110'
                : tickFlash === 'DOWN'
                ? 'bg-[#E11D48] scale-110'
                : 'bg-[#111111]'
            }`}
          />
        </div>
      </div>

      {/* Bottom Clean 3-Anchor Footer OR Interactive Hover Readout */}
      {inspectInfo ? (
        <div className="flex items-center justify-between text-[10.5px] font-extrabold text-[#0284C7] tabular-nums px-0.5">
          <span className="truncate">{inspectInfo}</span>
          <span className="text-[#94A3B8] text-[10px] shrink-0">R:R คำนวณอัตโนมัติ</span>
        </div>
      ) : isLiveZoom ? (
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-[#64748B] tabular-nums">
          <span className="text-[#E11D48]">← ทิศ SL</span>
          <button
            type="button"
            onClick={() => {
              watchBaseRef.current = currentPrice;
            }}
            className="text-[10px] font-extrabold text-[#111111] hover:text-[#009939] underline decoration-dotted cursor-pointer"
          >
            ตั้งศูนย์ {formatAssetPrice(watchBase, asset)}
          </button>
          <span className="text-[#009939]">ทิศกำไร TP1 →</span>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-bold tabular-nums pt-0.5">
          <div className="text-left min-w-0">
            <span className="block text-[9.5px] text-[#E11D48] font-extrabold">ขาดทุน SL</span>
            <span className="block text-[#111111] truncate">{formatAssetPrice(stopLoss, asset)}</span>
          </div>
          <div className="text-center min-w-0">
            <span className="block text-[9.5px] text-[#CA8A04] font-extrabold">
              {isShort ? 'โซนเข้า SELL' : 'โซนเข้าซื้อ'}
            </span>
            <span className="block text-[#111111] truncate">{formatAssetPrice(eMid, asset)}</span>
          </div>
          <div className="text-right min-w-0">
            <span className="block text-[9.5px] text-[#009939] font-extrabold">เป้ากำไร TP1</span>
            <span className="block text-[#111111] truncate">{formatAssetPrice(tp1, asset)}</span>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Spacious, proportional SVG Semicircle Gauge for RSI(14) (0–100).
 * Uses natural aspect ratio (`w-full max-w-[230px] h-auto`) so arc & fonts NEVER squish.
 */
export const RsiGaugeSVG: React.FC<{ rsi: number }> = ({ rsi }) => {
  const val = Math.max(0, Math.min(100, rsi));
  const angleDeg = 180 - (val / 100) * 180;
  const rad = (angleDeg * Math.PI) / 180;
  const cx = 110;
  const cy = 96;
  const r = 74;
  const nx = cx + r * Math.cos(rad);
  const ny = cy - r * Math.sin(rad);
  const dotColor =
    val <= 35
      ? 'var(--kairo-svg-accent-fx)'
      : val >= 70
      ? 'var(--kairo-svg-danger)'
      : 'var(--kairo-svg-rsi-dot-neutral)';
  const statusLabel = val <= 30 ? 'ขายมากเกินไป' : val >= 70 ? 'ซื้อมากเกินไป' : 'โซนสมดุล';

  // Exact arc endpoints on radius 74 centered at (110, 96):
  // 0..30 => angles 180°..126°
  const a30 = (126 * Math.PI) / 180;
  const x30 = cx + r * Math.cos(a30);
  const y30 = cy - r * Math.sin(a30);
  // 70..100 => angles 54°..0°
  const a70 = (54 * Math.PI) / 180;
  const x70 = cx + r * Math.cos(a70);
  const y70 = cy - r * Math.sin(a70);

  return (
    <div className="flex flex-col items-center justify-center w-full">
      <svg viewBox="0 0 220 118" className="w-full max-w-[225px] h-auto overflow-visible block">
        {/* Background Arc */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="var(--kairo-svg-track)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* Oversold green arc (0–30) */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${x30.toFixed(1)} ${y30.toFixed(1)}`}
          fill="none"
          stroke="#5DF591"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* Overbought red arc (70–100) */}
        <path
          d={`M ${x70.toFixed(1)} ${y70.toFixed(1)} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="var(--kairo-svg-rsi-overbought)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* Needle Dot */}
        <circle cx={nx} cy={ny} r="11" fill={dotColor} fillOpacity="0.16" />
        <circle cx={nx} cy={ny} r="7.5" fill={dotColor} stroke="var(--kairo-svg-stroke-white)" strokeWidth="3" />

        {/* Crisp Centered Value */}
        <text
          x={cx}
          y="78"
          textAnchor="middle"
          fontSize="30"
          fontWeight="900"
          fill="var(--kairo-svg-text)"
          style={{ fontFamily: 'inherit' }}
        >
          {val.toFixed(0)}
        </text>
        <text
          x={cx}
          y="97"
          textAnchor="middle"
          fontSize="11.5"
          fontWeight="700"
          fill="var(--kairo-svg-text-muted)"
          style={{ fontFamily: 'inherit' }}
        >
          RSI(14) • {statusLabel}
        </text>
      </svg>
    </div>
  );
};

/**
 * Spacious 4-Pillar SVG Diamond Radar Chart for AI Factor Scores.
 * Generous viewBox padding prevents any clipped top/bottom/side labels.
 */
export type FactorKey = 'technical' | 'momentum' | 'fundamental' | 'sentiment';

export const FourPillarRadarSVG: React.FC<{
  technical: number;
  momentum: number;
  fundamental: number;
  sentiment: number;
  selectedFactor?: FactorKey | null;
  onSelectFactor?: (factor: FactorKey) => void;
}> = ({
  technical,
  momentum,
  fundamental,
  sentiment,
  selectedFactor = null,
  onSelectFactor,
}) => {
  const cx = 135;
  const cy = 98;
  const maxR = 64;
  const norm = (v: number) => (Math.max(10, Math.min(100, v)) / 100) * maxR;

  const tY = cy - norm(technical);
  const mX = cx + norm(momentum);
  const fY = cy + norm(fundamental);
  const sX = cx - norm(sentiment);

  const poly = `${cx},${tY.toFixed(1)} ${mX.toFixed(1)},${cy} ${cx},${fY.toFixed(1)} ${sX.toFixed(1)},${cy}`;

  const vertices: Array<{
    key: FactorKey;
    x: number;
    y: number;
    labelX: number;
    labelY: number;
    anchor: 'middle' | 'start' | 'end';
    label: string;
  }> = [
    {
      key: 'technical',
      x: cx,
      y: tY,
      labelX: cx,
      labelY: 20,
      anchor: 'middle',
      label: `กราฟ ${technical}`,
    },
    {
      key: 'momentum',
      x: mX,
      y: cy,
      labelX: cx + maxR + 12,
      labelY: cy + 4,
      anchor: 'start',
      label: `แรง ${momentum}`,
    },
    {
      key: 'fundamental',
      x: cx,
      y: fY,
      labelX: cx,
      labelY: 184,
      anchor: 'middle',
      label: `งบ ${fundamental}`,
    },
    {
      key: 'sentiment',
      x: sX,
      y: cy,
      labelX: cx - maxR - 12,
      labelY: cy + 4,
      anchor: 'end',
      label: `ข่าว ${sentiment}`,
    },
  ];

  return (
    <svg viewBox="0 0 270 196" className="w-full max-w-[270px] h-auto mx-auto block select-none">
      {/* Concentric guide diamonds */}
      {[0.33, 0.66, 1].map((k) => {
        const rr = maxR * k;
        return (
          <polygon
            key={k}
            points={`${cx},${cy - rr} ${cx + rr},${cy} ${cx},${cy + rr} ${cx - rr},${cy}`}
            fill="none"
            stroke="var(--kairo-svg-radar-grid)"
            strokeWidth="1.2"
          />
        );
      })}
      {/* Axes */}
      <line x1={cx} y1={cy - maxR} x2={cx} y2={cy + maxR} stroke="var(--kairo-svg-radar-grid)" strokeWidth="1.2" />
      <line x1={cx - maxR} y1={cy} x2={cx + maxR} y2={cy} stroke="var(--kairo-svg-radar-grid)" strokeWidth="1.2" />

      {/* Data Polygon */}
      <polygon
        points={poly}
        fill="#5DF591"
        fillOpacity="var(--kairo-svg-radar-fill-opacity)"
        stroke="var(--kairo-svg-accent)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Interactive Vertices & Crisp Axis Labels */}
      {vertices.map((v) => {
        const isSel = selectedFactor === v.key;
        const interactive = Boolean(onSelectFactor);
        return (
          <g
            key={v.key}
            onClick={interactive ? () => onSelectFactor?.(v.key) : undefined}
            className={interactive ? 'cursor-pointer' : undefined}
          >
            {isSel && (
              <circle
                cx={v.x}
                cy={v.y}
                r="9"
                fill="var(--kairo-svg-accent)"
                fillOpacity="0.22"
              />
            )}
            <circle
              cx={v.x}
              cy={v.y}
              r={isSel ? 5.5 : 4.5}
              fill="var(--kairo-svg-accent)"
              stroke="var(--kairo-svg-stroke-white)"
              strokeWidth="2"
            />
            {interactive && (
              <circle cx={v.x} cy={v.y} r="14" fill="transparent" />
            )}
            <text
              x={v.labelX}
              y={v.labelY}
              textAnchor={v.anchor}
              fontSize="12"
              fontWeight={isSel ? '900' : '800'}
              fill={isSel ? 'var(--kairo-svg-accent)' : 'var(--kairo-svg-text)'}
              style={{ fontFamily: 'inherit' }}
            >
              {v.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/**
 * Crisp Proportional Horizontal Price Scale (Intraday & 52-Week Range).
 * Built with CSS percentage track + circular pins — zero stretching at any viewport!
 */
export const PriceRangeScaleSVG: React.FC<{
  label: string;
  low: number;
  high: number;
  current: number;
  asset: UniverseAssetItem;
}> = ({ label, low, high, current, asset }) => {
  const prevRef = useRef<number>(current);
  const [tickFlash, setTickFlash] = useState<'UP' | 'DOWN' | null>(null);

  useEffect(() => {
    const prev = prevRef.current;
    if (Number.isFinite(current) && Number.isFinite(prev) && current !== prev) {
      setTickFlash(current > prev ? 'UP' : 'DOWN');
      prevRef.current = current;
      const t = setTimeout(() => setTickFlash(null), 700);
      return () => clearTimeout(t);
    }
    prevRef.current = current;
  }, [current]);

  const span = Math.max(1e-6, high - low);
  const pct = Math.min(100, Math.max(0, ((current - low) / span) * 100));
  const thumbX = Math.min(97, Math.max(3, pct));

  return (
    <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-[#111111]">{label}</span>
        <span className="inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-full bg-white border border-[#E5EAF0] text-[#111111] tabular-nums">
          {Math.round(pct)}%
          {tickFlash && (
            <span className={tickFlash === 'UP' ? 'text-[#00A83E]' : 'text-[#E11D48]'}>
              {tickFlash === 'UP' ? '▲' : '▼'}
            </span>
          )}
        </span>
      </div>

      <div className="relative h-6 flex items-center">
        <div className="w-full h-3 rounded-full bg-[#E8EDF3] relative">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#5DF591]/80 via-[#FCD34D]/80 to-[#FB7185]/80 transition-all duration-300 ease-out"
            style={{ width: `${thumbX}%` }}
          />
          <span
            style={{ left: `${thumbX}%` }}
            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-5.5 rounded-full border-2 border-white shadow-md transition-[left,background-color] duration-300 ease-out ${
              tickFlash === 'UP'
                ? 'bg-[#00A83E]'
                : tickFlash === 'DOWN'
                ? 'bg-[#E11D48]'
                : 'bg-[#111111]'
            }`}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs font-bold text-[#64748B] tabular-nums">
        <span>{formatAssetPrice(low, asset)}</span>
        <span
          className={`font-black transition-colors duration-300 ${
            tickFlash === 'UP'
              ? 'text-[#00A83E]'
              : tickFlash === 'DOWN'
              ? 'text-[#E11D48]'
              : 'text-[#111111]'
          }`}
        >
          {formatAssetPrice(current, asset)}
        </span>
        <span>{formatAssetPrice(high, asset)}</span>
      </div>
    </div>
  );
};

/**
 * Crisp Proportional Analyst 1Y Target Gauge (Current Price vs Wall Street Target + Upside %).
 */
export const AnalystTargetSVG: React.FC<{
  current: number;
  target: number;
  asset: UniverseAssetItem;
}> = ({ current, target, asset }) => {
  const upsidePct = current > 0 ? ((target - current) / current) * 100 : 0;
  const isUp = upsidePct >= 0;
  const lo = Math.min(current, target) * 0.92;
  const hi = Math.max(current, target) * 1.08;
  const toPct = (v: number) => Math.min(94, Math.max(6, ((v - lo) / Math.max(1e-6, hi - lo)) * 100));
  const curX = toPct(current);
  const tgtX = toPct(target);

  return (
    <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-[#111111]">เป้าราคานักวิเคราะห์ 1 ปี</span>
        <span
          className={`text-xs font-black px-2.5 py-0.5 rounded-full tabular-nums ${
            isUp ? 'bg-[#E8FBF0] text-[#009939]' : 'bg-[#FFF0F2] text-[#E11D48]'
          }`}
        >
          {isUp ? '+' : ''}
          {upsidePct.toFixed(1)}%
        </span>
      </div>

      <div className="relative h-6 flex items-center">
        <div className="w-full h-3 rounded-full bg-[#E8EDF3] relative">
          <div
            className={`absolute top-0 h-full rounded-full transition-all duration-300 ease-out ${
              isUp ? 'bg-[#00C853]/75' : 'bg-[#EB3B5A]/75'
            }`}
            style={{
              left: `${Math.min(curX, tgtX)}%`,
              width: `${Math.max(4, Math.abs(tgtX - curX))}%`,
            }}
          />
          <span
            title={`ปัจจุบัน ${formatAssetPrice(current, asset)}`}
            style={{ left: `${curX}%` }}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-5.5 rounded-full bg-[#111111] border-2 border-white shadow-md transition-[left] duration-300 ease-out"
          />
          <span
            title={`เป้า 1 ปี ${formatAssetPrice(target, asset)}`}
            style={{ left: `${tgtX}%` }}
            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-white shadow-sm ${
              isUp ? 'bg-[#00C853] ring-4 ring-[#00C853]/18' : 'bg-[#EB3B5A] ring-4 ring-[#EB3B5A]/18'
            }`}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs font-bold text-[#64748B] tabular-nums">
        <span>ตอนนี้ {formatAssetPrice(current, asset)}</span>
        <span className={isUp ? 'text-[#009939] font-black' : 'text-[#E11D48] font-black'}>
          เป้า {formatAssetPrice(target, asset)}
        </span>
      </div>
    </div>
  );
};

/**
 * Truthful Technical Indicator Matrix:
 * - Bidirectional EMA20 / EMA50 / SMA200 distance bars (0% center axis, true ±% width!)
 * - Corrected Bollinger Band %B gauge (handles both 0–100 and 0–1 scales accurately!)
 * - MACD, Volume Ratio & Support/Resistance cards
 */
export const TechnicalMatrixSVG: React.FC<{
  asset: UniverseAssetItem;
  price: number;
  sig: TechnicalSignal;
}> = ({ asset, price, sig }) => {
  const maRows = [
    { label: 'EMA 20', val: sig.ema20 },
    { label: 'EMA 50', val: sig.ema50 },
    { label: 'SMA 200', val: sig.sma200 },
  ].filter((m) => Number.isFinite(m.val) && m.val > 0);

  // Correctly normalize Bollinger %B whether supplied as 0..100 or 0..1
  const rawBb = sig.bbPercentB ?? 50;
  const normalizedBb = rawBb >= -0.05 && rawBb <= 1.05 ? rawBb * 100 : rawBb;
  const bbPct = Math.max(0, Math.min(100, Math.round(normalizedBb)));
  const macdPos = (sig.macdHistogram ?? 0) >= 0;
  const volRatio = sig.volumeRatio ?? 1;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
      {/* Left: Center-Zero Moving Average Distance Bars */}
      <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-[#111111]">ระยะเทียบเส้นค่าเฉลี่ย</span>
          <span
            className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${
              sig.trendStatus === 'UPTREND'
                ? 'bg-[#E8FBF0] text-[#009939]'
                : sig.trendStatus === 'DOWNTREND'
                ? 'bg-[#FFF0F2] text-[#E11D48]'
                : 'bg-[#FFF9EB] text-[#B45309]'
            }`}
          >
            {sig.trendStatus === 'UPTREND'
              ? 'ขาขึ้น'
              : sig.trendStatus === 'PULLBACK'
              ? 'ย่อพักตัว'
              : sig.trendStatus === 'DOWNTREND'
              ? 'ขาลง'
              : 'ออกข้าง'}
          </span>
        </div>

        <div className="space-y-2.5">
          {maRows.map((m) => {
            const diffPct = ((price - m.val) / Math.max(1e-6, m.val)) * 100;
            const above = diffPct >= 0;
            // True scale: ±25% fills half-track (from center 50% to 0% or 100%)
            const halfWidthPct = Math.min(48, Math.max(4, (Math.abs(diffPct) / 25) * 48));
            return (
              <div key={m.label} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs tabular-nums min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${above ? 'bg-[#00C853]' : 'bg-[#EB3B5A]'}`}
                    />
                    <span className="font-bold text-[#1E293B] shrink-0">{m.label}</span>
                    <span className="text-[#94A3B8] font-semibold truncate">
                      {formatAssetPrice(m.val, asset)}
                    </span>
                  </div>
                  <span className={`font-black shrink-0 ${above ? 'text-[#009939]' : 'text-[#E11D48]'}`}>
                    {above ? '▲ +' : '▼ '}
                    {diffPct.toFixed(1)}%
                  </span>
                </div>

                {/* Bidirectional Center-Zero Track */}
                <div className="relative h-2 w-full rounded-full bg-[#EAEFF5] overflow-hidden">
                  <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[#CBD5E1]" />
                  <div
                    className={`absolute top-0 h-full rounded-full transition-all ${
                      above ? 'bg-[#00C853]' : 'bg-[#EB3B5A]'
                    }`}
                    style={
                      above
                        ? { left: '50%', width: `${halfWidthPct}%` }
                        : { left: `${50 - halfWidthPct}%`, width: `${halfWidthPct}%` }
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Bollinger Band Gauge + MACD + Volume + S/R */}
      <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-4 space-y-3.5">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-[#111111]">ตำแหน่งใน Bollinger Band</span>
            <span className="font-black text-[#111111] tabular-nums">{bbPct}%</span>
          </div>

          <div className="relative h-4 flex items-center">
            <div className="w-full h-2.5 rounded-full bg-[#EAEFF5] relative overflow-hidden">
              <div className="absolute left-0 top-0 bottom-0 w-[20%] bg-[#BBF7D0]" />
              <div className="absolute right-0 top-0 bottom-0 w-[20%] bg-[#FECDD3]" />
            </div>
            <span
              style={{ left: `${Math.min(97, Math.max(3, bbPct))}%` }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#111111] border-2 border-white shadow-sm"
            />
          </div>
          <div className="flex justify-between text-[10px] font-bold text-[#94A3B8]">
            <span>กรอบล่าง (ถูก)</span>
            <span>กลางกรอบ</span>
            <span>กรอบบน (ตึง)</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-white border border-[#EAEEF4] px-3 py-2 flex items-center justify-between">
            <span className="text-xs font-bold text-[#64748B]">MACD</span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-black ${
                macdPos ? 'text-[#009939]' : 'text-[#E11D48]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${macdPos ? 'bg-[#00C853]' : 'bg-[#EB3B5A]'}`}
              />
              {macdPos ? 'บวก' : 'ลบ'}
            </span>
          </div>
          <div className="rounded-xl bg-white border border-[#EAEEF4] px-3 py-2 flex items-center justify-between">
            <span className="text-xs font-bold text-[#64748B]">วอลุ่ม</span>
            <span
              className={`text-xs font-black tabular-nums ${
                volRatio >= 1.2 ? 'text-[#009939]' : 'text-[#111111]'
              }`}
            >
              {volRatio.toFixed(1)}x
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
          <div className="rounded-xl bg-[#EEFCF3] border border-[#BBF7D0] px-2.5 py-2 flex items-center justify-between gap-1.5 min-w-0">
            <span className="font-bold text-[#008531] shrink-0">แนวรับ</span>
            <span className="font-black text-[#111111] truncate">
              {formatAssetPrice(sig.support1, asset)}
            </span>
          </div>
          <div className="rounded-xl bg-[#FFF1F3] border border-[#FECDD3] px-2.5 py-2 flex items-center justify-between gap-1.5 min-w-0">
            <span className="font-bold text-[#BE123C] shrink-0">แนวต้าน</span>
            <span className="font-black text-[#111111] truncate">
              {formatAssetPrice(sig.resistance1, asset)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Spacious Real Quarterly EPS Actual vs Consensus SVG Chart.
 */
export const QuarterlyEpsChartSVG: React.FC<{
  rows: QuarterlyEpsRow[];
  currency: 'USD' | 'THB';
}> = ({ rows, currency }) => {
  const valid = rows.filter((r) => r.earnings !== null || r.consensus !== null).slice(-5);
  if (valid.length === 0) return null;

  const nums = valid.flatMap((r) => [r.earnings, r.consensus]).filter((x): x is number => x !== null);
  const minVal = Math.min(...nums);
  const maxVal = Math.max(...nums);
  const pad = Math.max(0.1, (maxVal - minVal) * 0.28);
  const lo = minVal - pad;
  const hi = maxVal + pad;
  const toY = (v: number) => 28 + ((hi - v) / Math.max(1e-6, hi - lo)) * 78;
  const colW = 380 / valid.length;

  return (
    <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-extrabold text-[#111111]">กำไรต่อหุ้นรายไตรมาส (EPS)</span>
        <div className="flex items-center gap-3 text-[11px] font-bold text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border-2 border-[#94A3B8] bg-white" />
            คาดการณ์
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#00C853]" />
            ดีกว่าคาด
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EB3B5A]" />
            ต่ำกว่าคาด
          </span>
        </div>
      </div>

      <svg viewBox="0 0 380 136" className="w-full max-w-[520px] h-auto mx-auto block">
        {[30, 68, 106].map((y) => (
          <line key={y} x1="10" y1={y} x2="370" y2={y} stroke="var(--kairo-svg-grid)" strokeWidth="1" />
        ))}

        {valid.map((r, i) => {
          const cx = colW * i + colW / 2;
          const consY = r.consensus !== null ? toY(r.consensus) : null;
          const actY = r.earnings !== null ? toY(r.earnings) : null;
          const beat =
            r.earnings !== null && r.consensus !== null ? r.earnings >= r.consensus : true;
          const actColor = beat ? '#00C853' : '#EB3B5A';

          return (
            <g key={`${r.period}-${i}`}>
              {consY !== null && actY !== null && (
                <line
                  x1={cx}
                  y1={consY}
                  x2={cx}
                  y2={actY}
                  stroke={actColor}
                  strokeWidth="2.2"
                  strokeDasharray="3 2"
                />
              )}
              {consY !== null && (
                <circle
                  cx={cx}
                  cy={consY}
                  r="6"
                  fill="var(--kairo-svg-stroke-white)"
                  stroke="#94A3B8"
                  strokeWidth="2.4"
                />
              )}
              {actY !== null && r.earnings !== null && (
                <>
                  <circle
                    cx={cx}
                    cy={actY}
                    r="6.5"
                    fill={actColor}
                    stroke="var(--kairo-svg-stroke-white)"
                    strokeWidth="2.2"
                  />
                  <text
                    x={cx}
                    y={Math.max(15, actY - 12)}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="900"
                    fill={actColor}
                    style={{ fontFamily: 'inherit' }}
                  >
                    {formatCurrency(r.earnings, currency, 2, 2)}
                  </text>
                </>
              )}
              {actY === null && consY !== null && r.consensus !== null && (
                <text
                  x={cx}
                  y={Math.max(15, consY - 12)}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="800"
                  fill="#64748B"
                  style={{ fontFamily: 'inherit' }}
                >
                  Est {formatCurrency(r.consensus, currency, 2, 2)}
                </text>
              )}
              <text
                x={cx}
                y="128"
                textAnchor="middle"
                fontSize="11"
                fontWeight="800"
                fill="var(--kairo-svg-text-sub)"
                style={{ fontFamily: 'inherit' }}
              >
                {r.period}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/**
 * Spacious Historical Dividend Payouts SVG Bar Chart (natural aspect ratio).
 */
export const DividendBarChartSVG: React.FC<{
  history: DividendPayoutRow[];
  currency: 'USD' | 'THB';
}> = ({ history, currency }) => {
  const recent = [...history].slice(0, 7).reverse();
  if (recent.length === 0) return null;

  const maxAmt = Math.max(...recent.map((r) => r.amount), 0.0001);
  const slotW = 340 / recent.length;
  const barW = Math.min(28, slotW * 0.56);

  return (
    <svg viewBox="0 0 340 122" className="w-full h-auto block">
      <line x1="8" y1="94" x2="332" y2="94" stroke="var(--kairo-svg-track)" strokeWidth="1.2" />
      {recent.map((row, idx) => {
        const h = Math.max(10, (row.amount / maxAmt) * 62);
        const x = slotW * idx + (slotW - barW) / 2;
        const y = 94 - h;
        const isLast = idx === recent.length - 1;
        const shortDate = row.exDate.length >= 7 ? row.exDate.slice(2, 7) : row.exDate;
        return (
          <g key={`${row.exDate}-${idx}`}>
            <title>
              XD {row.exDate}: {formatCurrency(row.amount, currency, 2, 4)}
            </title>
            <rect
              x={x}
              y={y}
              width={barW}
              height={h}
              rx="6"
              fill={isLast ? '#00C853' : '#5DF591'}
              fillOpacity={isLast ? 1 : 0.75}
            />
            <text
              x={x + barW / 2}
              y={y - 7}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="800"
              fill="var(--kairo-svg-text)"
              style={{ fontFamily: 'inherit' }}
            >
              {formatCurrency(row.amount, currency, 2, 2)}
            </text>
            <text
              x={x + barW / 2}
              y="112"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="700"
              fill="var(--kairo-svg-text-muted)"
              style={{ fontFamily: 'inherit' }}
            >
              {shortDate}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/**
 * Clean 1:1 SVG Donut Chart for Institutional Ownership %.
 */
export const InstitutionalDonutSVG: React.FC<{
  pctString: string | null;
}> = ({ pctString }) => {
  const num = pctString ? parseFloat(pctString.replace(/[^0-9.]/g, '')) : NaN;
  const pct = Number.isFinite(num) ? Math.max(0, Math.min(100, num)) : 0;
  const r = 38;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return (
    <div className="relative w-[104px] h-[104px] shrink-0 flex items-center justify-center">
      <svg width="104" height="104" viewBox="0 0 104 104" className="-rotate-90 block">
        <circle cx="52" cy="52" r={r} fill="none" stroke="var(--kairo-svg-track)" strokeWidth="10" />
        <circle
          cx="52"
          cy="52"
          r={r}
          fill="none"
          stroke="#6366F1"
          strokeWidth="10"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute text-center leading-tight">
        <div className="text-lg font-black text-[#111111] tabular-nums">
          {Number.isFinite(num) ? `${pct.toFixed(0)}%` : '—'}
        </div>
        <div className="text-[10px] font-bold text-[#64748B]">สถาบัน</div>
      </div>
    </div>
  );
};

/**
 * Clean Proportional Sparkline SVG (pure line + subtle gradient, zero distorted text/circles).
 */
export const MiniSparklineSVG: React.FC<{
  values: number[];
  color?: string;
  height?: number;
}> = ({ values, color = '#00C853', height = 34 }) => {
  if (!values || values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1e-6, max - min);
  const w = 120;
  const h = height;
  const pad = 4;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = pad + (h - pad * 2) - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block" style={{ maxHeight: height }}>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
    </svg>
  );
};
