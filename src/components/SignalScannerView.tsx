import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Loader2,
  Star,
  BellPlus,
  ChevronRight,
  ChevronDown,
  Globe,
  Target,
  TrendingUp,
  ShieldAlert,
  Wallet,
  LayoutGrid,
  Layers,
  Compass,
  Sparkles,
  Flame,
  Coins,
  ShieldCheck,
  Calendar,
  CalendarClock,
  StickyNote,
  RotateCcw,
} from 'lucide-react';
import type { RecentAssetEntry } from '../engine/appSettingsStore';
import { MiniScoreRing, TradeRangeTrackSVG } from './VisualWidgets';
import {
  AssetCategory,
  MarketClockStatus,
  MarketPulseItem,
  PortfolioSummary,
  SectorFilter,
  SessionState,
  SignalAction,
  UniverseAssetItem,
} from '../types';
import {
  formatAssetPrice,
  formatAssetSymbol,
  formatCurrency,
  formatPercent,
} from '../utils/format';
import { apiFetch } from '../engine/apiFetch';
import { getAssetLogoUrl } from '../engine/httpClient';
import { ForexMarketZonesBar } from './ForexMarketZonesBar';
import { EconomicCalendarCard } from './EconomicCalendarCard';

export const AssetLogoAvatar: React.FC<{
  asset: UniverseAssetItem;
  size?: 'md' | 'lg';
}> = ({ asset, size = 'md' }) => {
  const [svgStage, setSvgStage] = useState<'big' | 'std' | 'failed'>('big');
  const [quoteSvgFailed, setQuoteSvgFailed] = useState(false);
  const [pngFailed, setPngFailed] = useState(false);
  useEffect(() => {
    setSvgStage('big');
    setQuoteSvgFailed(false);
    setPngFailed(false);
  }, [asset.id, asset.logoid, asset.baseLogoid, asset.quoteLogoid]);
  const dim = size === 'lg' ? 'w-12 h-12 sm:w-13 sm:h-13 text-sm' : 'w-10 h-10 sm:w-11 sm:h-11 text-xs';

  if (
    asset.category === 'FOREX' &&
    asset.baseLogoid &&
    asset.quoteLogoid &&
    svgStage !== 'failed' &&
    !quoteSvgFailed
  ) {
    const outer = size === 'lg' ? 'w-12 h-12 sm:w-13 sm:h-13' : 'w-10 h-10 sm:w-11 sm:h-11';
    const flagDim = size === 'lg' ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-6 h-6 sm:w-7 sm:h-7';
    return (
      <div className={`${outer} relative shrink-0`}>
        <img
          src={getAssetLogoUrl(asset.baseLogoid, svgStage === 'std' ? 'std' : 'big')}
          alt={asset.symbol.slice(0, 3)}
          loading="lazy"
          onError={() => setSvgStage((s) => (s === 'big' ? 'std' : 'failed'))}
          className={`${flagDim} rounded-full object-cover bg-[#F6F8FB] border-2 border-white shadow-xs absolute top-0 left-0 z-10`}
        />
        <img
          src={getAssetLogoUrl(asset.quoteLogoid, 'big')}
          alt={asset.symbol.slice(3, 6)}
          loading="lazy"
          onError={() => setQuoteSvgFailed(true)}
          className={`${flagDim} rounded-full object-cover bg-[#F6F8FB] border-2 border-white shadow-xs absolute bottom-0 right-0`}
        />
      </div>
    );
  }

  if (asset.logoid && svgStage !== 'failed') {
    return (
      <img
        src={getAssetLogoUrl(asset.logoid, svgStage === 'std' ? 'std' : 'big')}
        alt={asset.symbol}
        loading="lazy"
        onError={() => setSvgStage((s) => (s === 'big' ? 'std' : 'failed'))}
        className={`${dim} rounded-full object-cover bg-[#F6F8FB] border border-[#EAEEF4] shadow-2xs shrink-0`}
      />
    );
  }

  const isUS = asset.category === 'US_STOCK' || asset.category === 'US_ETF';
  if (isUS && !pngFailed) {
    return (
      <img
        src={`https://assets.parqet.com/logos/symbol/${encodeURIComponent(asset.symbol)}?format=png`}
        alt={asset.symbol}
        loading="lazy"
        onError={() => setPngFailed(true)}
        className={`${dim} rounded-full object-cover bg-[#F6F8FB] border border-[#EAEEF4] shrink-0`}
      />
    );
  }

  const palette = [
    'from-emerald-500 to-teal-600',
    'from-sky-500 to-blue-600',
    'from-indigo-500 to-purple-600',
    'from-amber-500 to-orange-600',
    'from-rose-500 to-pink-600',
  ];
  const colorIdx =
    asset.symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % palette.length;

  return (
    <div
      className={`${dim} rounded-full bg-gradient-to-br ${palette[colorIdx]} flex items-center justify-center font-extrabold text-white shadow-xs shrink-0`}
    >
      {asset.symbol.slice(0, 4)}
    </div>
  );
};

export const SessionBadge: React.FC<{
  session: SessionState;
  label: string;
}> = ({ session, label }) => {
  if (session === 'OPEN') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#E8FBF0] text-[#009939] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#00C853] animate-pulse" />
        {label}
      </span>
    );
  }
  if (session === 'PRE_MARKET' || session === 'LUNCH_BREAK') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FFF9EB] text-[#B45309] whitespace-nowrap">
        <span
          className={`w-1.5 h-1.5 rounded-full bg-[#F59E0B] ${
            session === 'PRE_MARKET' ? 'animate-pulse' : ''
          }`}
        />
        {label}
      </span>
    );
  }
  if (session === 'POST_MARKET') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F3E8FF] text-[#7E22CE] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#9333EA] animate-pulse" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F1F4F9] text-[#64748B] whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full bg-[#94A3B8]" />
      {label}
    </span>
  );
};

export const PriceFlashSpan: React.FC<{
  price: number;
  className?: string;
  showArrow?: boolean;
  children: React.ReactNode;
}> = ({ price, className = '', showArrow = true, children }) => {
  const prevRef = useRef<number>(price);
  const [flash, setFlash] = useState<{ dir: 'up' | 'down'; seq: number } | null>(null);

  useEffect(() => {
    if (prevRef.current !== price) {
      const dir = price > prevRef.current ? 'up' : 'down';
      prevRef.current = price;
      setFlash((prev) => ({ dir, seq: (prev?.seq ?? 0) + 1 }));
      const t = setTimeout(() => setFlash(null), 1500);
      return () => clearTimeout(t);
    }
  }, [price]);

  const flashClass =
    flash?.dir === 'up'
      ? 'price-flash-up'
      : flash?.dir === 'down'
      ? 'price-flash-down'
      : '';

  return (
    <span
      key={flash ? `f-${flash.seq}` : 'idle'}
      className={`inline-flex items-center gap-1 px-1.5 -mx-1.5 transition-colors ${flashClass} ${className}`}
    >
      <span>{children}</span>
      {showArrow && flash && (
        <span
          className={`text-[11px] font-black leading-none ${
            flash.dir === 'up' ? 'text-[#00A83E]' : 'text-[#E11D48]'
          }`}
        >
          {flash.dir === 'up' ? '▲' : '▼'}
        </span>
      )}
    </span>
  );
};

interface SignalScannerViewProps {
  items: UniverseAssetItem[];
  loading: boolean;
  clocks: MarketClockStatus[];
  marketPulse: MarketPulseItem[];
  counts: { entry: number; wait: number; exit: number };
  categoryTotals: Record<string, number>;
  filteredTotal: number;
  hasMore: boolean;
  portfolioSummary: PortfolioSummary;
  categoryFilter: 'ALL' | 'WATCHLIST' | AssetCategory;
  sectorFilter: SectorFilter;
  signalFilter: 'ALL' | SignalAction;
  watchlist: string[];
  costNotes: Record<string, number>;
  onCategoryChange: (c: 'ALL' | 'WATCHLIST' | AssetCategory) => void;
  onSectorChange: (s: SectorFilter) => void;
  onSignalChange: (s: 'ALL' | SignalAction) => void;
  onLoadMore: () => void;
  onSelectAsset: (asset: UniverseAssetItem) => void;
  onOpenPortfolio: () => void;
  onToggleWatchlist: (assetId: string) => void;
  onQuickCreateAlert: (asset: UniverseAssetItem) => void;
  activePreset?: string | null;
  onApplyPreset?: (presetId: 'AI_BUY' | 'HIGH_DIV' | 'MOMENTUM' | 'SAFE_HAVEN' | 'NEAR_XD' | null) => void;
  recentAssets?: RecentAssetEntry[];
  onSelectRecentById?: (assetId: string) => void;
  displayCurrency?: 'NATIVE' | 'THB';
  usdThbRate?: number;
  onToggleDisplayCurrency?: () => void;
  assetMemos?: Record<string, string>;
  onQuickStarIds?: (ids: string[]) => void;
  onClearAllFilters?: () => void;
}

const MARKET_SVG_MAP: Record<string, string> = {
  TH: 'country/TH',
  US: 'country/US',
  GOLD: 'metal/gold',
};

export const SignalScannerView: React.FC<SignalScannerViewProps> = ({
  items,
  loading,
  clocks,
  marketPulse,
  counts,
  categoryTotals,
  filteredTotal,
  hasMore,
  portfolioSummary,
  categoryFilter,
  sectorFilter,
  signalFilter,
  watchlist,
  costNotes,
  onCategoryChange,
  onSectorChange,
  onSignalChange,
  onLoadMore,
  onSelectAsset,
  onOpenPortfolio,
  onToggleWatchlist,
  onQuickCreateAlert,
  activePreset = null,
  onApplyPreset,
  recentAssets = [],
  onSelectRecentById,
  displayCurrency = 'NATIVE',
  usdThbRate = 34.5,
  onToggleDisplayCurrency,
  assetMemos = {},
  onQuickStarIds,
  onClearAllFilters,
}) => {
  const [briefCollapsed, setBriefCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kairo_daily_brief_collapsed_v1') === '1';
    } catch {
      return false;
    }
  });
  const [showCalendarCard, setShowCalendarCard] = useState<boolean>(false);
  const toggleBriefCollapsed = () => {
    setBriefCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem('kairo_daily_brief_collapsed_v1', next ? '1' : '0');
      } catch {}
      return next;
    });
  };
  const prefetchedRef = useRef<Map<string, number>>(new Map());
  const prefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const schedulePrefetch = (assetId: string) => {
    const last = prefetchedRef.current.get(assetId) || 0;
    if (Date.now() - last < 35_000) return;
    if (prefetchTimerRef.current) clearTimeout(prefetchTimerRef.current);
    prefetchTimerRef.current = setTimeout(() => {
      prefetchedRef.current.set(assetId, Date.now());
      apiFetch(`/api/universe/detail?id=${encodeURIComponent(assetId)}`).catch(() => {});
    }, 140);
  };

  const cancelPrefetch = () => {
    if (prefetchTimerRef.current) {
      clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
  };

  const isStarred = (asset: UniverseAssetItem) =>
    watchlist.includes(asset.id) || watchlist.includes(asset.symbol);

  const totalSignals = Math.max(1, counts.entry + counts.wait + counts.exit);
  const entryPct = Math.round((counts.entry / totalSignals) * 100);
  const waitPct = Math.round((counts.wait / totalSignals) * 100);
  const exitPct = Math.max(0, 100 - entryPct - waitPct);

  const totalUniverseCount = useMemo(() => {
    if (typeof categoryTotals.ALL === 'number' && categoryTotals.ALL > 0) {
      return categoryTotals.ALL;
    }
    const sum = Object.entries(categoryTotals)
      .filter(([k]) => k !== 'ALL' && k !== 'WATCHLIST')
      .reduce((acc, [, v]) => acc + (Number(v) || 0), 0);
    return sum > 0 ? sum : filteredTotal;
  }, [categoryTotals, filteredTotal]);

  const categoryCards: Array<{
    id: 'ALL' | 'WATCHLIST' | AssetCategory;
    label: string;
    sub: string;
    count: number;
    svgLogo?: string;
    icon?: React.ReactNode;
    accentBg: string;
  }> = [
    {
      id: 'ALL',
      label: 'ทั้งหมด',
      sub: 'ทุกตลาด',
      count: totalUniverseCount,
      icon: <LayoutGrid className="w-4 h-4 text-[#111111]" />,
      accentBg: 'bg-[#EEF2F7]',
    },
    {
      id: 'WATCHLIST',
      label: 'รายการโปรด',
      sub: 'ติดตาม',
      count: watchlist.length,
      icon: <Star className="w-4 h-4 text-[#D97706] fill-[#F59E0B]" />,
      accentBg: 'bg-[#FEF3C7]',
    },
    {
      id: 'GOLD',
      label: 'ทอง & แร่',
      sub: 'แร่ธาตุ • พลังงาน',
      count: categoryTotals.GOLD || 0,
      svgLogo: 'metal/gold',
      accentBg: 'bg-[#FFF7E0]',
    },
    {
      id: 'CRYPTO',
      label: 'คริปโต',
      sub: 'BTC • ETH • SOL',
      count: categoryTotals.CRYPTO || 0,
      svgLogo: 'crypto/XTVCBTC',
      accentBg: 'bg-[#FFF7ED]',
    },
    {
      id: 'FOREX',
      label: 'ฟอเร็กซ์',
      sub: 'คู่เงินโลก',
      count: categoryTotals.FOREX || 0,
      icon: <Globe className="w-4 h-4 text-[#009939]" />,
      accentBg: 'bg-[#E8FBF0]',
    },
    {
      id: 'US_STOCK',
      label: 'หุ้นสหรัฐฯ',
      sub: 'NYSE • NASDAQ',
      count: categoryTotals.US_STOCK || 0,
      svgLogo: 'country/US',
      accentBg: 'bg-[#EFF6FF]',
    },
    {
      id: 'US_ETF',
      label: 'ETF โลก',
      sub: 'กองทุนดัชนี',
      count: categoryTotals.US_ETF || 0,
      icon: <Layers className="w-4 h-4 text-[#4F46E5]" />,
      accentBg: 'bg-[#EEF2FF]',
    },
    {
      id: 'TH_STOCK',
      label: 'หุ้นไทย',
      sub: 'SET • mai',
      count: categoryTotals.TH_STOCK || 0,
      svgLogo: 'country/TH',
      accentBg: 'bg-[#FFF1F2]',
    },
    {
      id: 'TH_DR',
      label: 'DR ไทย',
      sub: 'หุ้นนอกใน SET',
      count: categoryTotals.TH_DR || 0,
      icon: <Compass className="w-4 h-4 text-[#0284C7]" />,
      accentBg: 'bg-[#E0F2FE]',
    },
  ];

  // Quick lookup of held shares per assetId/symbol for card badge
  const heldSymbolSet = useMemo(() => {
    const m = new Map<string, number>();
    for (const h of portfolioSummary.holdings) {
      m.set(h.assetId, h.unrealizedPnlPct);
      m.set(h.symbol.toUpperCase(), h.unrealizedPnlPct);
    }
    return m;
  }, [portfolioSummary.holdings]);

  // 30-Second Daily Market Brief computed 100% from real live market pulse & AI breadth
  const marketBrief = useMemo(() => {
    const pulseValid = marketPulse.filter((m) => Number.isFinite(m.changePercent));
    const avgPulseChg =
      pulseValid.length > 0
        ? pulseValid.reduce((s, m) => s + m.changePercent, 0) / pulseValid.length
        : 0;
    const breadthBias = (entryPct - exitPct) * 0.45;
    const moodScore = Math.max(
      8,
      Math.min(94, Math.round(50 + breadthBias + avgPulseChg * 12))
    );
    const moodLabel =
      moodScore >= 70
        ? 'คึกคัก / มั่นใจสูง'
        : moodScore >= 56
        ? 'เชิงบวกอ่อนๆ'
        : moodScore >= 44
        ? 'สมดุล / เลือกตัวเล่น'
        : moodScore >= 30
        ? 'ระมัดระวัง / เลือกเก็บแนวรับ'
        : 'กลัวมาก / ผันผวนสูง';
    const moodColor =
      moodScore >= 60
        ? 'text-[#00A83E] bg-[#EEFCF3] border-[#BBF7D0]'
        : moodScore >= 42
        ? 'text-[#B45309] bg-[#FFF9EB] border-[#FDE68A]'
        : 'text-[#E11D48] bg-[#FFF1F3] border-[#FECDD3]';

    const sortedPulse = [...pulseValid].sort((a, b) => b.changePercent - a.changePercent);
    const topLeader = sortedPulse[0] || null;
    const topLaggard = sortedPulse[sortedPulse.length - 1] || null;

    const headline =
      moodScore >= 58
        ? `ตลาดโลกวันนี้ภาพรวมเป็นบวก — พบสินทรัพย์พร้อมเข้าสะสม ${counts.entry.toLocaleString()} รายการ`
        : moodScore >= 42
        ? `ตลาดโลกวันนี้แกว่งตัวสมดุล — เหมาะกับการทยอยรอย่อรับตามโซนสีเหลือง (${counts.entry.toLocaleString()} ตัวพร้อมเข้า)`
        : `ตลาดโลกวันนี้ยังมีแรงขายกดดัน — แนะนำเน้นตั้งรับในโซนแนวรับสำคัญ ไม่ไล่ราคา (${counts.wait.toLocaleString()} ตัวรอดูจังหวะ)`;

    const pulseNote =
      topLeader && topLaggard && topLeader.symbol !== topLaggard.symbol
        ? `เด่นสุดตอนนี้คือ ${topLeader.label} (${formatPercent(topLeader.changePercent)}) ขณะที่ ${topLaggard.label} อ่อนตัว (${formatPercent(topLaggard.changePercent)})`
        : 'ติดตามราคาสดจากตลาดโลกและปฏิทินข่าวเศรษฐกิจด้านล่างได้แบบเรียลไทม์';

    return { moodScore, moodLabel, moodColor, headline, pulseNote };
  }, [marketPulse, entryPct, exitPct, counts.entry, counts.wait]);

  // Map clickable Market Pulse symbols directly to useful Market Categories!
  const mapPulseToCategory = (symbol: string): AssetCategory | null => {
    const s = symbol.toUpperCase();
    if (/SET|TH/.test(s)) return 'TH_STOCK';
    if (/SP|NDX|QQQ|SPY|NAS/.test(s)) return 'US_STOCK';
    if (/XAU|GOLD|OIL|BRENT|WTI/.test(s)) return 'GOLD';
    if (/BTC|ETH|SOL/.test(s)) return 'CRYPTO';
    if (/USD|EUR|GBP|JPY|THB/.test(s)) return 'FOREX';
    return null;
  };

  // SVG Donut Calculations for Interactive Signal Radar
  const donutR = 38;
  const donutC = 2 * Math.PI * donutR;
  const segEntry = (entryPct / 100) * donutC;
  const segWait = (waitPct / 100) * donutC;
  const segExit = (exitPct / 100) * donutC;

  // SVG Semicircle Mood Dial Needle angle (-90deg to +90deg)
  const moodAngleDeg = -90 + (marketBrief.moodScore / 100) * 180;

  return (
    <div className="space-y-4">
      {/* ═══════════════════════════════════════════════════════════════════
          ROW 1: INTERACTIVE VISUAL BENTO COCKPIT (ZERO STACKED TEXT WALLS)
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT (7 COLS): Live World Market Brief, Interactive Semicircle Mood Gauge, Pulse & Clocks */}
        <section className="lg:col-span-7 rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_18px_rgba(17,17,17,0.03)] flex flex-col justify-between gap-3.5 min-w-0">
          {/* Header: Title + Mood Pill + Collapse */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {/* Interactive SVG Semicircle Market Mood Gauge */}
              <div
                className="relative w-[76px] h-[44px] shrink-0 flex items-end justify-center"
                title={`อารมณ์ตลาด ${marketBrief.moodScore}/100 (${marketBrief.moodLabel})`}
              >
                <svg width="76" height="44" viewBox="0 0 76 44" className="overflow-visible">
                  <defs>
                    <linearGradient id="kairoMoodArc" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#EB3B5A" />
                      <stop offset="50%" stopColor="#F59E0B" />
                      <stop offset="100%" stopColor="#00C853" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 8 38 A 30 30 0 0 1 68 38"
                    fill="none"
                    stroke="var(--kairo-svg-track)"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 8 38 A 30 30 0 0 1 68 38"
                    fill="none"
                    stroke="url(#kairoMoodArc)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${(marketBrief.moodScore / 100) * 94.25} 95`}
                  />
                  <g transform={`translate(38, 38) rotate(${moodAngleDeg})`}>
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="-24"
                      stroke="var(--kairo-svg-text)"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <circle cx="0" cy="0" r="3.2" fill="var(--kairo-svg-text)" />
                  </g>
                </svg>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-black text-[#111111] leading-tight">
                    สรุปตลาดวันนี้ใน 30 วินาที
                  </h2>
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border tabular-nums ${marketBrief.moodColor}`}
                  >
                    {marketBrief.moodScore}/100 • {marketBrief.moodLabel}
                  </span>
                </div>
                {!briefCollapsed && (
                  <p className="text-xs font-semibold text-[#64748B] leading-snug mt-1">
                    {marketBrief.headline}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={toggleBriefCollapsed}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#64748B] hover:text-[#111111] transition cursor-pointer shrink-0 pt-0.5"
            >
              <span>{briefCollapsed ? 'แสดงสรุป' : 'ซ่อน'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${briefCollapsed ? '' : 'rotate-180'}`}
              />
            </button>
          </div>

          {!briefCollapsed && (
            <>
              {/* Interactive Clickable Global Index / Pulse Graphics */}
              {marketPulse.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                  {marketPulse.slice(0, 6).map((p) => {
                    const up = p.changePercent >= 0;
                    const mappedCat = mapPulseToCategory(p.symbol);
                    const isActiveCat = mappedCat && categoryFilter === mappedCat;
                    return (
                      <button
                        key={p.symbol}
                        type="button"
                        onClick={() => {
                          if (mappedCat) {
                            onCategoryChange(isActiveCat ? 'ALL' : mappedCat);
                          }
                        }}
                        title={mappedCat ? `แตะเพื่อกรองดูกลุ่ม ${p.label}` : p.label}
                        className={`group rounded-2xl p-2.5 text-left border transition-all cursor-pointer min-w-0 flex flex-col justify-between gap-1 ${
                          isActiveCat
                            ? 'bg-[#111111] text-white border-[#111111] shadow-sm'
                            : 'bg-[#FAFBFD] hover:bg-white border-[#EAEEF4] hover:border-[#CBD5E1]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-[10px] font-bold truncate ${
                              isActiveCat ? 'text-[#94A3B8]' : 'text-[#64748B]'
                            }`}
                          >
                            {p.label}
                          </span>
                          {/* Mini Directional Graphic Wave SVG */}
                          <svg width="18" height="10" viewBox="0 0 24 12" className="shrink-0">
                            <polyline
                              fill="none"
                              stroke={up ? '#00C853' : '#EB3B5A'}
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={
                                up
                                  ? '1,10 6,8 11,9 17,4 23,2'
                                  : '1,2 6,5 12,4 17,9 23,10'
                              }
                            />
                          </svg>
                        </div>
                        <div
                          className={`text-xs sm:text-[13px] font-black tabular-nums truncate ${
                            isActiveCat ? 'text-white' : 'text-[#111111]'
                          }`}
                        >
                          {p.price}
                        </div>
                        <div
                          className={`text-[10px] font-extrabold tabular-nums ${
                            up
                              ? isActiveCat
                                ? 'text-[#5DF591]'
                                : 'text-[#009939]'
                              : isActiveCat
                              ? 'text-[#FDA4AF]'
                              : 'text-[#E11D48]'
                          }`}
                        >
                          {formatPercent(p.changePercent)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Bottom Strip: Interactive World Session Flags + Recent Assets */}
              <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-[#F1F5F9]">
                {clocks.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {clocks.map((clk) => {
                      const isOpen = clk.state === 'OPEN';
                      const isMid = clk.state === 'PRE_MARKET' || clk.state === 'LUNCH_BREAK';
                      const svgId = MARKET_SVG_MAP[clk.market];
                      const targetCat: AssetCategory =
                        clk.market === 'TH'
                          ? 'TH_STOCK'
                          : clk.market === 'US'
                          ? 'US_STOCK'
                          : clk.market === 'GOLD'
                          ? 'GOLD'
                          : 'FOREX';
                      const isSelected = categoryFilter === targetCat;
                      return (
                        <button
                          key={clk.market}
                          type="button"
                          onClick={() => onCategoryChange(isSelected ? 'ALL' : targetCat)}
                          title={`${clk.nameThai} — ${clk.labelThai} (แตะเพื่อกรองตลาด)`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10.5px] font-bold transition cursor-pointer ${
                            isSelected
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-[#FAFBFD] hover:bg-[#F1F5F9] border-[#EAEEF4] text-[#334155]'
                          }`}
                        >
                          {svgId ? (
                            <img
                              src={getAssetLogoUrl(svgId)}
                              alt={clk.market}
                              className="w-3.5 h-3.5 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <Globe className="w-3 h-3 text-[#009939] shrink-0" />
                          )}
                          <span>{clk.market === 'TH' ? 'ไทย' : clk.market === 'US' ? 'สหรัฐฯ' : clk.market === 'GOLD' ? 'ทอง' : 'Forex'}</span>
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              isOpen
                                ? 'bg-[#00C853] animate-pulse'
                                : isMid
                                ? 'bg-[#F59E0B]'
                                : 'bg-[#94A3B8]'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                {recentAssets.length > 0 && onSelectRecentById && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#94A3B8]">
                      <Clock className="w-3 h-3" />
                      ดูล่าสุด:
                    </span>
                    {recentAssets.slice(0, 4).map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => onSelectRecentById(rec.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F4F6FA] hover:bg-[#EAEFF5] border border-[#EAEEF4] text-[10.5px] font-extrabold text-[#111111] transition cursor-pointer tabular-nums"
                      >
                        <span>{formatAssetSymbol(rec.symbol, rec.category)}</span>
                        <span
                          className={`text-[9.5px] ${
                            rec.changePercent >= 0 ? 'text-[#00A83E]' : 'text-[#E11D48]'
                          }`}
                        >
                          {formatPercent(rec.changePercent)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        {/* RIGHT (5 COLS): Interactive Signal Donut Filter + Compact Live Portfolio Strip */}
        <section className="lg:col-span-5 rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_18px_rgba(17,17,17,0.03)] flex flex-col justify-between gap-3.5 min-w-0">
          {/* Interactive SVG Signal Donut + 3 Clickable Stat Bars */}
          <div className="flex items-center gap-4 min-w-0">
            {/* Clickable Multi-Segment Donut Chart SVG */}
            <div className="relative w-[104px] h-[104px] shrink-0 flex items-center justify-center">
              <svg width="104" height="104" viewBox="0 0 104 104" className="-rotate-90 block">
                <circle
                  cx="52"
                  cy="52"
                  r={donutR}
                  fill="none"
                  stroke="var(--kairo-svg-track)"
                  strokeWidth="12"
                />
                {/* ENTRY Segment */}
                {counts.entry > 0 && (
                  <circle
                    cx="52"
                    cy="52"
                    r={donutR}
                    fill="none"
                    stroke="#00C853"
                    strokeWidth={signalFilter === 'ENTRY' ? 14 : 12}
                    strokeDasharray={`${Math.max(2, segEntry - 2)} ${donutC}`}
                    strokeDashoffset={0}
                    onClick={() => onSignalChange(signalFilter === 'ENTRY' ? 'ALL' : 'ENTRY')}
                    className={`cursor-pointer transition-all duration-300 ${
                      signalFilter !== 'ALL' && signalFilter !== 'ENTRY' ? 'opacity-25' : 'opacity-100'
                    }`}
                  >
                    <title>{`เข้าซื้อได้ ${counts.entry.toLocaleString()} (${entryPct}%)`}</title>
                  </circle>
                )}
                {/* WAIT Segment */}
                {counts.wait > 0 && (
                  <circle
                    cx="52"
                    cy="52"
                    r={donutR}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth={signalFilter === 'WAIT' ? 14 : 12}
                    strokeDasharray={`${Math.max(2, segWait - 2)} ${donutC}`}
                    strokeDashoffset={-segEntry}
                    onClick={() => onSignalChange(signalFilter === 'WAIT' ? 'ALL' : 'WAIT')}
                    className={`cursor-pointer transition-all duration-300 ${
                      signalFilter !== 'ALL' && signalFilter !== 'WAIT' ? 'opacity-25' : 'opacity-100'
                    }`}
                  >
                    <title>{`รอก่อน ${counts.wait.toLocaleString()} (${waitPct}%)`}</title>
                  </circle>
                )}
                {/* EXIT Segment */}
                {counts.exit > 0 && (
                  <circle
                    cx="52"
                    cy="52"
                    r={donutR}
                    fill="none"
                    stroke="#EB3B5A"
                    strokeWidth={signalFilter === 'EXIT' ? 14 : 12}
                    strokeDasharray={`${Math.max(2, segExit - 2)} ${donutC}`}
                    strokeDashoffset={-(segEntry + segWait)}
                    onClick={() => onSignalChange(signalFilter === 'EXIT' ? 'ALL' : 'EXIT')}
                    className={`cursor-pointer transition-all duration-300 ${
                      signalFilter !== 'ALL' && signalFilter !== 'EXIT' ? 'opacity-25' : 'opacity-100'
                    }`}
                  >
                    <title>{`ระวัง/ขาย ${counts.exit.toLocaleString()} (${exitPct}%)`}</title>
                  </circle>
                )}
              </svg>

              <button
                type="button"
                onClick={() => onSignalChange('ALL')}
                title="แตะเพื่อดูทั้งหมด"
                className="absolute inset-0 flex flex-col items-center justify-center cursor-pointer"
              >
                <span className="text-sm font-black text-[#111111] tabular-nums leading-none">
                  {signalFilter === 'ENTRY'
                    ? counts.entry.toLocaleString()
                    : signalFilter === 'WAIT'
                    ? counts.wait.toLocaleString()
                    : signalFilter === 'EXIT'
                    ? counts.exit.toLocaleString()
                    : totalSignals.toLocaleString()}
                </span>
                <span className="text-[9px] font-bold text-[#64748B] mt-0.5">
                  {signalFilter === 'ALL' ? 'แตะกรอง' : 'ล้างกรอง'}
                </span>
              </button>
            </div>

            {/* 3 Tactile Clickable Signal Filters */}
            <div className="flex-1 min-w-0 space-y-1.5">
              {(
                [
                  {
                    id: 'ENTRY' as const,
                    label: 'เข้าซื้อได้',
                    count: counts.entry,
                    pct: entryPct,
                    barColor: 'bg-[#00C853]',
                    activeClass: 'bg-[#EEFCF3] border-[#00C853]',
                    textClass: 'text-[#009939]',
                  },
                  {
                    id: 'WAIT' as const,
                    label: 'รอก่อน',
                    count: counts.wait,
                    pct: waitPct,
                    barColor: 'bg-[#F59E0B]',
                    activeClass: 'bg-[#FFF9EB] border-[#F59E0B]',
                    textClass: 'text-[#B45309]',
                  },
                  {
                    id: 'EXIT' as const,
                    label: 'ระวัง/ขาย',
                    count: counts.exit,
                    pct: exitPct,
                    barColor: 'bg-[#EB3B5A]',
                    activeClass: 'bg-[#FFF1F3] border-[#EB3B5A]',
                    textClass: 'text-[#BE123C]',
                  },
                ]
              ).map((row) => {
                const isActive = signalFilter === row.id;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => onSignalChange(isActive ? 'ALL' : row.id)}
                    className={`w-full rounded-xl px-2.5 py-1.5 border text-left transition cursor-pointer ${
                      isActive
                        ? row.activeClass
                        : 'bg-[#FAFBFD] hover:bg-white border-[#EAEEF4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold tabular-nums">
                      <span className="flex items-center gap-1.5 text-[#111111] truncate">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${row.barColor}`} />
                        <span>{row.label}</span>
                      </span>
                      <span className={row.textClass}>
                        {row.count.toLocaleString()} ({row.pct}%)
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Interactive Portfolio Strip integrated cleanly into Right Card */}
          {portfolioSummary.holdings.length > 0 ? (() => {
            const PORT_COLORS = ['#00C853', '#0EA5E9', '#8B5CF6', '#F59E0B', '#EC4899'];
            const isUp = portfolioSummary.totalUnrealizedPnlTHB >= 0;
            return (
              <div
                onClick={onOpenPortfolio}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onOpenPortfolio();
                }}
                className="rounded-2xl bg-[#FAFBFD] hover:bg-[#F4F6FA] border border-[#EAEEF4] p-3 flex items-center justify-between gap-3 transition cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-[#009939]">
                      <Wallet className="w-3 h-3 shrink-0" />
                      <span>พอร์ตของฉัน ({portfolioSummary.holdings.length} ตัว)</span>
                    </span>
                    <div className="kairo-private-amount inline-flex items-center gap-1.5 tabular-nums">
                      <span className="text-sm font-black text-[#111111]">
                        {formatCurrency(portfolioSummary.totalValueTHB, 'THB', 0, 0)}
                      </span>
                      <span
                        className={`text-[10.5px] font-black px-1.5 py-0.5 rounded-full ${
                          isUp ? 'bg-[#E8FBF0] text-[#009939]' : 'bg-[#FFF0F2] text-[#E11D48]'
                        }`}
                      >
                        {formatPercent(portfolioSummary.totalUnrealizedPnlPct)}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-[#EAEFF5]">
                    {portfolioSummary.holdings.map((h, i) => (
                      <div
                        key={h.assetId}
                        style={{
                          width: `${Math.max(4, h.weightPct)}%`,
                          backgroundColor: PORT_COLORS[i % PORT_COLORS.length],
                        }}
                        title={`${h.symbol}: ${h.weightPct.toFixed(0)}%`}
                        className="h-full first:rounded-l-full last:rounded-r-full"
                      />
                    ))}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
              </div>
            );
          })() : (
            <button
              type="button"
              onClick={onOpenPortfolio}
              className="rounded-2xl bg-[#FAFBFD] hover:bg-[#F4F6FA] border border-[#EAEEF4] p-3 flex items-center justify-between gap-2 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Wallet className="w-4 h-4 text-[#00B843] shrink-0" />
                <span className="text-xs font-extrabold text-[#111111] truncate">
                  ยังไม่มีสินทรัพย์ในพอร์ต — เพิ่มหรือสแกนสลิปได้เลย
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
            </button>
          )}
        </section>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          ROW 2: SLEEK INTERACTIVE CATEGORY CAPSULE DOCK + SMART PRESETS
         ═══════════════════════════════════════════════════════════════════ */}
      <section className="rounded-3xl bg-white border border-[#EAEEF4] p-3.5 sm:p-4 shadow-[0_2px_18px_rgba(17,17,17,0.03)] space-y-3">
        {/* Top Row: Label + Result Count + THB/$ Toggle + Economic Calendar Trigger */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-[#111111]">เลือกหมวดหมู่สินทรัพย์</span>
            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#F4F6FA] text-[#475569] tabular-nums">
              {filteredTotal.toLocaleString()} รายการ
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {onToggleDisplayCurrency && (
              <button
                type="button"
                onClick={onToggleDisplayCurrency}
                title="สลับแสดงราคาหุ้นสหรัฐฯ/ทองเป็นเงินบาท (฿) หรือสกุลต้นทาง ($)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition cursor-pointer ${
                  displayCurrency === 'THB'
                    ? 'bg-[#111111] text-[#5DF591] border-[#111111]'
                    : 'bg-[#FAFBFD] hover:bg-[#F4F6FA] text-[#475569] border-[#EAEEF4]'
                }`}
              >
                <span>แสดงราคา: {displayCurrency === 'THB' ? '฿ บาทไทย' : '$ สกุลตลาด'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCalendarCard((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition cursor-pointer ${
                showCalendarCard
                  ? 'bg-[#FFF0F2] text-[#E11D48] border-[#FECDD3]'
                  : 'bg-[#FAFBFD] hover:bg-[#F4F6FA] text-[#475569] border-[#EAEEF4]'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5 text-[#E11D48]" />
              <span>ปฏิทินข่าวโลก</span>
            </button>
          </div>
        </div>

        {/* Sleek Horizontal Category Icon Pills (Fits cleanly without clipping!) */}
        <div className="flex items-center gap-1.5 overflow-x-auto sm:overflow-visible sm:flex-wrap no-scrollbar pb-0.5">
          {categoryCards.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onCategoryChange(cat.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl border transition-all cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#111111] text-white border-[#111111] shadow-[0_6px_18px_rgba(17,17,17,0.16)]'
                    : 'bg-[#FAFBFD] hover:bg-white border-[#EAEEF4] hover:border-[#CBD5E1] text-[#111111]'
                }`}
              >
                {cat.svgLogo ? (
                  <img
                    src={getAssetLogoUrl(cat.svgLogo)}
                    alt={cat.label}
                    className="w-5 h-5 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                      active ? 'bg-white/15 text-[#5DF591]' : cat.accentBg
                    }`}
                  >
                    {cat.id === 'ALL' ? (
                      <LayoutGrid className="w-3 h-3" />
                    ) : cat.id === 'WATCHLIST' ? (
                      <Star className="w-3 h-3 fill-current" />
                    ) : cat.id === 'FOREX' ? (
                      <Globe className="w-3 h-3" />
                    ) : cat.id === 'US_ETF' ? (
                      <Layers className="w-3 h-3" />
                    ) : (
                      <Compass className="w-3 h-3" />
                    )}
                  </span>
                )}
                <span className="text-xs font-black whitespace-nowrap">{cat.label}</span>
                <span
                  className={`text-[10px] font-black px-1.5 py-0.5 rounded-full tabular-nums ${
                    active
                      ? 'bg-[#5DF591] text-[#111111]'
                      : 'bg-white border border-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {cat.count.toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>

        {/* 1-Click Beginner-Friendly Smart Presets ("คัดสินทรัพย์ให้ฉันเลย") */}
        {onApplyPreset && (
          <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-[#F1F5F9]">
            <span className="text-[11px] font-extrabold text-[#64748B] mr-1">
              คัดให้ฉันเลย:
            </span>
            {(
              [
                {
                  id: 'AI_BUY',
                  label: 'น่าสะสมตอนนี้',
                  icon: <CheckCircle2 className="w-3.5 h-3.5 text-[#00A83E]" />,
                },
                {
                  id: 'HIGH_DIV',
                  label: 'สายปันผลเด่น',
                  icon: <Coins className="w-3.5 h-3.5 text-[#D97706]" />,
                },
                {
                  id: 'MOMENTUM',
                  label: 'กำลังวิ่งแรงวันนี้',
                  icon: <Flame className="w-3.5 h-3.5 text-[#E11D48]" />,
                },
                {
                  id: 'SAFE_HAVEN',
                  label: 'หลบภัยทอง & แร่',
                  icon: <ShieldCheck className="w-3.5 h-3.5 text-[#0284C7]" />,
                },
                {
                  id: 'NEAR_XD',
                  label: 'ใกล้ขึ้น XD',
                  icon: <Calendar className="w-3.5 h-3.5 text-[#7C3AED]" />,
                },
              ] as const
            ).map((p) => {
              const active = activePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onApplyPreset(active ? null : p.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold border transition cursor-pointer ${
                    active
                      ? 'bg-[#111111] text-white border-[#111111] shadow-xs'
                      : 'bg-[#FAFBFD] hover:bg-white border-[#E2E8F0] text-[#334155]'
                  }`}
                >
                  {p.icon}
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Forex Market Zones + Sub-Groups (when FOREX active) */}
        {categoryFilter === 'FOREX' && (
          <div className="space-y-3 pt-2 border-t border-[#F1F5F9]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'ALL', label: 'ทุกคู่เงิน' },
                { id: 'FX_MAJOR', label: 'คู่หลัก (Majors)' },
                { id: 'FX_THB', label: 'คู่เงินบาท (THB)' },
                { id: 'FX_CROSS', label: 'คู่รอง (Crosses)' },
                { id: 'FX_EXOTIC', label: 'เอเชีย & อื่นๆ' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSectorChange(s.id as SectorFilter)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                    sectorFilter === s.id
                      ? 'bg-[#5DF591] text-[#111111]'
                      : 'bg-[#FAFBFD] border border-[#E4E9F0] text-[#475569] hover:border-[#111111]/40'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <ForexMarketZonesBar compact />
          </div>
        )}
      </section>

      {/* Expandable Global Economic Calendar (Zero clutter until clicked!) */}
      {showCalendarCard && <EconomicCalendarCard defaultExpanded={true} />}

      {/* 4. SPACIOUS, HIGH-CLARITY RESPONSIVE ASSET CARDS */}
      {loading && items.length === 0 ? (
        <div className="space-y-4">
          <div className="rounded-3xl bg-white border border-[#EAEEF4] py-4 px-5 flex items-center justify-center gap-2.5 text-[#475569]">
            <Loader2 className="w-4 h-4 text-[#00C853] animate-spin" />
            <p className="text-xs font-bold">กำลังซิงก์ข้อมูลราคาสดแบบเรียลไทม์...</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="rounded-3xl bg-white border border-[#EAEEF4] p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full skeleton-shimmer shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-4 w-24 rounded-lg skeleton-shimmer" />
                    <div className="h-3 w-36 rounded-lg skeleton-shimmer" />
                  </div>
                </div>
                <div className="h-6 w-28 rounded-lg skeleton-shimmer" />
                <div className="h-12 w-full rounded-2xl skeleton-shimmer" />
              </div>
            ))}
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#EAEEF4] py-12 px-5 text-center space-y-3">
          {categoryFilter === 'WATCHLIST' ? (
            <>
              <div className="w-11 h-11 mx-auto rounded-2xl bg-[#FFF9EB] border border-[#FDE68A] text-[#F59E0B] flex items-center justify-center">
                <Star className="w-5 h-5 fill-[#F59E0B]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-[#111111]">
                  ยังไม่มีสินทรัพย์ในรายการโปรด
                </h3>
                <p className="text-xs text-[#64748B] max-w-md mx-auto">
                  กดรูปดาว ★ บนสินทรัพย์ที่สนใจเพื่อรับแจ้งเตือนอัตโนมัติทันทีเมื่อราคาเข้าโซนซื้อ หรือลองเพิ่มชุดยอดนิยมเริ่มต้นได้เลย
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                {onQuickStarIds && (
                  <button
                    type="button"
                    onClick={() =>
                      onQuickStarIds([
                        'NASDAQ:NVDA',
                        'NASDAQ:AAPL',
                        'AMEX:VOO',
                        'OANDA:XAUUSD',
                        'SET:PTT',
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#5DF591] hover:bg-[#49E880] text-[#111111] text-xs font-black cursor-pointer transition"
                  >
                    <Star className="w-3.5 h-3.5 fill-[#111111]" />
                    <span>เพิ่ม 5 ตัวท็อปยอดนิยม (NVDA, AAPL, VOO, ทอง, PTT)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onCategoryChange('ALL')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4F6FA] hover:bg-[#EAEFF5] text-[#111111] text-xs font-extrabold cursor-pointer transition"
                >
                  <span>ดูสินทรัพย์ทั้งหมด</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-[#111111]">
                  ไม่พบสินทรัพย์ตามเงื่อนไขที่เลือก
                </h3>
                <p className="text-xs text-[#64748B]">
                  ลองเปลี่ยนคำค้นหา หมวดหมู่ หรือตัวกรองสัญญาณดูนะครับ
                </p>
              </div>
              {onClearAllFilters && (
                <button
                  type="button"
                  onClick={onClearAllFilters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#111111] text-white text-xs font-extrabold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#5DF591]" />
                  <span>ล้างตัวกรอง & ค้นหาทั้งหมด</span>
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {items.map((asset, idx) => {
              const sig = asset.signal;
              const up = asset.changePercent >= 0;
              const starred = isStarred(asset);
              const myCost = costNotes[asset.id] ?? costNotes[asset.symbol];
              const myMemo = assetMemos[asset.id] || assetMemos[asset.symbol] || '';
              const showThbMain =
                displayCurrency === 'THB' &&
                asset.currency === 'USD' &&
                asset.category !== 'FOREX' &&
                usdThbRate > 1;
              const displayMainPriceStr = showThbMain
                ? formatCurrency(asset.price * usdThbRate, 'THB', asset.price * usdThbRate >= 100 ? 0 : 2, asset.price * usdThbRate >= 100 ? 0 : 2)
                : formatAssetPrice(asset.price, asset);
              const myPnlPct =
                myCost && myCost > 0 ? ((asset.price - myCost) / myCost) * 100 : null;
              const heldPnlPct =
                heldSymbolSet.get(asset.id) ?? heldSymbolSet.get(asset.symbol.toUpperCase());
              const span52 = Math.max(1e-6, asset.high52w - asset.low52w);
              const pct52 = Math.min(
                100,
                Math.max(0, Math.round(((asset.price - asset.low52w) / span52) * 100))
              );

              const isShortSig =
                Boolean(sig.actionLabel?.includes('SELL') || sig.shortReason?.includes('SELL')) ||
                (sig.stopLoss > sig.idealEntryHigh && sig.takeProfit1 < sig.idealEntryLow);

              const statusConfig =
                sig.action === 'ENTRY'
                  ? {
                      pill: sig.actionLabel || (isShortSig ? 'เข้า SELL' : 'เข้าซื้อได้'),
                      style: isShortSig
                        ? 'bg-[#FFE4E8] text-[#BE123C]'
                        : 'bg-[#5DF591] text-[#111111]',
                      hint: sig.shortReason || sig.trendThai || 'อยู่ในโซนได้เปรียบ',
                    }
                  : sig.action === 'WAIT'
                  ? {
                      pill: sig.actionLabel || (isShortSig ? 'รอเด้ง SELL' : 'รอย่อซื้อ'),
                      style: 'bg-[#FEF3C7] text-[#92400E]',
                      hint: sig.shortReason || sig.trendThai || 'รอจังหวะย่อรับ',
                    }
                  : {
                      pill: sig.actionLabel || (sig.rsi14 >= 68 ? 'แบ่งขาย' : 'ชะลอเทรด'),
                      style: 'bg-[#FFE4E8] text-[#BE123C]',
                      hint:
                        sig.shortReason ||
                        (sig.rsi14 >= 68 ? 'ราคาขึ้นแรงมากแล้ว' : sig.trendThai || 'ชะลอรอจังหวะใหม่'),
                    };

              return (
                <motion.div
                  key={asset.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min((idx % 12) * 0.02, 0.2) }}
                  whileHover={{ y: -3, transition: { duration: 0.15 } }}
                  whileTap={{ scale: 0.99 }}
                  onMouseEnter={() => schedulePrefetch(asset.id)}
                  onMouseLeave={cancelPrefetch}
                  onClick={() => onSelectAsset(asset)}
                  className="group rounded-3xl bg-white hover:bg-[#FCFDFE] border border-[#EAEEF4] hover:border-[#00C853]/45 p-4 sm:p-5 shadow-[0_2px_14px_rgba(17,17,17,0.025)] hover:shadow-[0_14px_34px_rgba(17,17,17,0.08)] transition-all cursor-pointer flex flex-col justify-between gap-3.5 min-w-0"
                >
                  {/* ZONE 1: Clean Identity Header + Status Capsule + Quick Buttons */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <AssetLogoAvatar asset={asset} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-black text-base text-[#111111] tracking-tight truncate">
                            {formatAssetSymbol(asset.symbol, asset.category)}
                          </span>
                          {asset.session === 'OPEN' && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#00C853] animate-pulse shrink-0"
                              title={asset.sessionLabelThai}
                            />
                          )}
                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-md bg-[#F4F6FA] text-[#64748B] truncate max-w-[92px]">
                            {asset.exchange.replace(/\s+SPOT$/i, '')}
                          </span>
                        </div>
                        <div className="text-xs text-[#64748B] truncate font-medium mt-0.5">
                          {asset.name}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-black whitespace-nowrap shadow-2xs ${statusConfig.style}`}
                      >
                        {statusConfig.pill}
                      </span>
                      <div className="inline-flex items-center rounded-full bg-[#F4F6FA] border border-[#EAEEF4] p-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickCreateAlert(asset);
                          }}
                          className="p-1.5 rounded-full hover:bg-white text-[#64748B] hover:text-[#111111] transition cursor-pointer"
                          title="ตั้งเตือนราคา"
                          aria-label={`ตั้งเตือนราคา ${asset.symbol}`}
                        >
                          <BellPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatchlist(asset.id);
                          }}
                          className="p-1.5 rounded-full hover:bg-white transition cursor-pointer"
                          title={starred ? 'นำออกจากรายการโปรด' : 'เพิ่มในรายการโปรด'}
                          aria-label={starred ? `นำ ${asset.symbol} ออกจากรายการโปรด` : `เพิ่ม ${asset.symbol} ในรายการโปรด`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              starred ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#94A3B8]'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* ZONE 2: Hero Live Price + Plain Reason + AI Conviction Ring */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <PriceFlashSpan
                          price={asset.price}
                          className="text-2xl sm:text-[26px] font-black text-[#111111] tabular-nums tracking-tight leading-none"
                        >
                          {displayMainPriceStr}
                        </PriceFlashSpan>
                        <span
                          className={`inline-flex items-center gap-0.5 text-xs font-extrabold px-2 py-0.5 rounded-full tabular-nums ${
                            up
                              ? 'bg-[#E8FBF0] text-[#009939]'
                              : 'bg-[#FFF0F2] text-[#E11D48]'
                          }`}
                        >
                          {up ? '▲' : '▼'} {formatPercent(asset.changePercent)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap text-[11px] font-semibold text-[#64748B] tabular-nums">
                        {showThbMain ? (
                          <span>{formatAssetPrice(asset.price, asset)}</span>
                        ) : asset.currency === 'USD' && asset.category !== 'FOREX' && usdThbRate > 1 ? (
                          <span>
                            ≈{' '}
                            {formatCurrency(
                              asset.price * usdThbRate,
                              'THB',
                              asset.price * usdThbRate >= 100 ? 0 : 2,
                              asset.price * usdThbRate >= 100 ? 0 : 2
                            )}
                          </span>
                        ) : null}

                        {asset.extPrice !== null && asset.extLabel && (
                          <span className="inline-flex items-center gap-1 text-[#7E22CE] font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#9333EA]" />
                            {asset.extLabel === 'Pre-Market' ? 'ก่อนเปิด' : 'หลังปิด'}{' '}
                            {formatCurrency(asset.extPrice, asset.currency)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        {heldPnlPct !== undefined && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold tabular-nums ${
                              heldPnlPct >= 0
                                ? 'bg-[#111111] text-[#5DF591]'
                                : 'bg-[#111111] text-[#FDA4AF]'
                            }`}
                          >
                            <Wallet className="w-3 h-3" />
                            ถืออยู่ {formatPercent(heldPnlPct)}
                          </span>
                        )}
                        {heldPnlPct === undefined && myPnlPct !== null && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold tabular-nums ${
                              myPnlPct >= 0
                                ? 'bg-[#E8FBF0] text-[#009939]'
                                : 'bg-[#FFF0F2] text-[#E11D48]'
                            }`}
                          >
                            ต้นทุน {formatPercent(myPnlPct)}
                          </span>
                        )}
                        {myMemo ? (
                          <span
                            className="inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full bg-[#FFF9EB] border border-[#FDE68A] text-[10.5px] font-bold text-[#92400E] truncate"
                            title={myMemo}
                          >
                            <StickyNote className="w-3 h-3 shrink-0" />
                            <span className="truncate">{myMemo}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-[#64748B] truncate">
                            {statusConfig.hint}
                            {asset.high52w > asset.low52w && ` • ช่วงปี ${pct52}%`}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-1 shrink-0">
                      <MiniScoreRing score={sig.score} size={44} strokeWidth={3.8} />
                      <span className="text-[9.5px] font-extrabold text-[#94A3B8]">
                        R:R {sig.riskReward}x
                      </span>
                    </div>
                  </div>

                  {/* ZONE 3: Calm Risk↔Target Slider + 3 Even-Baseline Level Cards */}
                  <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-3 space-y-2.5">
                    <TradeRangeTrackSVG
                      asset={asset}
                      currentPrice={asset.price}
                      stopLoss={sig.stopLoss}
                      entryLow={sig.idealEntryLow}
                      entryHigh={sig.idealEntryHigh}
                      tp1={sig.takeProfit1}
                      direction={isShortSig ? 'SHORT' : 'LONG'}
                      action={sig.action}
                      compact
                    />

                    <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                      <div className="rounded-xl bg-[#FFF6F7] border border-[#FECDD3]/70 px-2 py-1.5 min-w-0">
                        <div className="flex items-center gap-1 text-[9.5px] font-bold text-[#BE123C]">
                          <ShieldAlert className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{isShortSig ? 'SL (บน)' : 'ตัดขาดทุน'}</span>
                        </div>
                        <div className="text-[11px] font-black text-[#E11D48] truncate mt-0.5 leading-tight">
                          {formatAssetPrice(sig.stopLoss, asset)}
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#FEF9C3]/75 border border-[#FDE047] px-2 py-1.5 min-w-0 text-center">
                        <div className="flex items-center justify-center gap-1 text-[9.5px] font-bold text-[#A16207]">
                          <Target className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{isShortSig ? 'โซน SELL' : 'โซนเข้า'}</span>
                        </div>
                        <div className="text-[11px] font-black text-[#111111] truncate mt-0.5 leading-tight">
                          {formatAssetPrice(isShortSig ? sig.idealEntryHigh : sig.idealEntryLow, asset)}
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#EEFCF3] border border-[#BBF7D0]/80 px-2 py-1.5 min-w-0 text-right">
                        <div className="flex items-center justify-end gap-1 text-[9.5px] font-bold text-[#047857]">
                          <TrendingUp className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{isShortSig ? 'เป้า SELL' : 'เป้ากำไร'}</span>
                        </div>
                        <div className="text-[11px] font-black text-[#009939] truncate mt-0.5 leading-tight">
                          {formatAssetPrice(sig.takeProfit1, asset)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-bold text-[#94A3B8] px-0.5">
                      <span className="truncate">{isShortSig ? 'ทิศทำกำไรลง (SELL)' : 'ทิศทำกำไรขึ้น (BUY)'}</span>
                      <span className="inline-flex items-center gap-0.5 text-[#64748B] group-hover:text-[#00B843] transition-colors shrink-0">
                        <span>ดูแผน & กราฟ</span>
                        <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {hasMore && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={onLoadMore}
                className="px-6 py-3 rounded-full bg-white hover:bg-[#EAEFF5] border border-[#DCE3EC] text-xs sm:text-sm font-extrabold text-[#111111] inline-flex items-center gap-2 shadow-xs transition cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
                <span>
                  โหลดเพิ่ม ({items.length.toLocaleString()} / {filteredTotal.toLocaleString()})
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
