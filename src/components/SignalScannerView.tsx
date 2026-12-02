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
  TrendingDown,
  ShieldAlert,
  Activity,
  Wallet,
  LayoutGrid,
  Layers,
  Compass,
  Sparkles,
  Flame,
  Coins,
  ShieldCheck,
  Calendar,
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
  getForexPipSize,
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
}) => {
  const [briefCollapsed, setBriefCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kairo_daily_brief_collapsed_v1') === '1';
    } catch {
      return false;
    }
  });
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
      label: 'ทอง & โภคภัณฑ์',
      sub: 'แร่ธาตุ • พลังงาน',
      count: categoryTotals.GOLD || 18,
      svgLogo: 'metal/gold',
      accentBg: 'bg-[#FFF7E0]',
    },
    {
      id: 'CRYPTO',
      label: 'คริปโต 24/7',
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

  return (
    <div className="space-y-4">
      {/* 0. 30-SECOND DAILY MARKET BRIEF & MARKET MOOD + RECENT HISTORY */}
      <section className="rounded-3xl bg-white border border-[#EAEEF4] px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_2px_16px_rgba(17,17,17,0.025)] space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-2xl bg-[#111111] text-[#5DF591] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs sm:text-sm font-black text-[#111111]">
                  สรุปตลาดวันนี้ใน 30 วินาที
                </h2>
                <span
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border tabular-nums ${marketBrief.moodColor}`}
                >
                  อารมณ์ตลาด {marketBrief.moodScore}/100 • {marketBrief.moodLabel}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleBriefCollapsed}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#64748B] hover:text-[#111111] transition cursor-pointer shrink-0"
          >
            <span>{briefCollapsed ? 'แสดงสรุป' : 'ซ่อน'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${briefCollapsed ? '' : 'rotate-180'}`}
            />
          </button>
        </div>

        {!briefCollapsed && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-center">
              <div className="lg:col-span-2 space-y-1">
                <p className="text-xs sm:text-[13px] font-bold text-[#111111] leading-relaxed">
                  {marketBrief.headline}
                </p>
                <p className="text-[11px] font-medium text-[#64748B] leading-relaxed">
                  {marketBrief.pulseNote}
                </p>
              </div>

              {/* Clean Market Mood Meter */}
              <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] px-3.5 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold text-[#64748B]">
                  <span>กลัว / ระวัง</span>
                  <span className="font-black text-[#111111] tabular-nums">
                    {marketBrief.moodScore}/100
                  </span>
                  <span>คึกคัก / มั่นใจ</span>
                </div>
                <div className="relative h-2 rounded-full bg-gradient-to-r from-[#F43F5E] via-[#FACC15] to-[#00C853]">
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#111111] border-2 border-white shadow-sm transition-all duration-300"
                    style={{ left: `${marketBrief.moodScore}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Recent Viewed Assets Quick-Jump Chips */}
            {recentAssets.length > 0 && onSelectRecentById && (
              <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-[#F1F5F9]">
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#94A3B8] mr-1">
                  <Clock className="w-3 h-3" />
                  ดูล่าสุด:
                </span>
                {recentAssets.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => onSelectRecentById(rec.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F6FA] hover:bg-[#EAEFF5] border border-[#EAEEF4] text-[11px] font-extrabold text-[#111111] transition cursor-pointer tabular-nums"
                  >
                    <span>{formatAssetSymbol(rec.symbol, rec.category)}</span>
                    <span
                      className={`text-[10px] ${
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
        )}
      </section>

      {/* 1. REDESIGNED VISUAL CATEGORY DOCK (RIGHT AT THE TOP — CLEAN, SPACIOUS & EFFORTLESS) */}
      <section className="rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_18px_rgba(17,17,17,0.03)] space-y-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-[#64748B]">
              เลือกหมวดหมู่สินทรัพย์
            </span>
            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#F4F6FA] text-[#475569] tabular-nums">
              {filteredTotal.toLocaleString()} รายการ
            </span>
          </div>
        </div>

        {/* 9-Card Spacious Visual Category Grid */}
        <div className="grid grid-cols-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-2">
          {categoryCards.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onCategoryChange(cat.id)}
                className={`group rounded-2xl p-3 text-left border transition-all cursor-pointer flex flex-col justify-between gap-2 min-w-0 ${
                  active
                    ? 'bg-[#111111] text-white border-[#111111] shadow-[0_8px_20px_rgba(17,17,17,0.16)] -translate-y-0.5'
                    : 'bg-[#FAFBFD] hover:bg-white border-[#EAEEF4] hover:border-[#CBD5E1] text-[#111111]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  {cat.svgLogo ? (
                    <img
                      src={getAssetLogoUrl(cat.svgLogo)}
                      alt={cat.label}
                      className={`w-8 h-8 rounded-xl object-cover border shrink-0 ${
                        active ? 'border-white/25' : 'border-[#E2E8F0]'
                      }`}
                    />
                  ) : (
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        active ? 'bg-white/15 text-[#5DF591]' : cat.accentBg
                      }`}
                    >
                      {cat.id === 'ALL' ? (
                        <LayoutGrid
                          className={`w-4 h-4 ${active ? 'text-[#5DF591]' : 'text-[#111111]'}`}
                        />
                      ) : cat.id === 'WATCHLIST' ? (
                        <Star
                          className={`w-4 h-4 ${
                            active
                              ? 'text-[#FCD34D] fill-[#FCD34D]'
                              : 'text-[#D97706] fill-[#F59E0B]'
                          }`}
                        />
                      ) : cat.id === 'FOREX' ? (
                        <Globe
                          className={`w-4 h-4 ${active ? 'text-[#5DF591]' : 'text-[#009939]'}`}
                        />
                      ) : cat.id === 'US_ETF' ? (
                        <Layers
                          className={`w-4 h-4 ${active ? 'text-[#A5B4FC]' : 'text-[#4F46E5]'}`}
                        />
                      ) : (
                        <Compass
                          className={`w-4 h-4 ${active ? 'text-[#7DD3FC]' : 'text-[#0284C7]'}`}
                        />
                      )}
                    </div>
                  )}

                  <span
                    className={`text-[10px] font-black px-2 py-0.5 rounded-full tabular-nums ${
                      active
                        ? 'bg-[#5DF591] text-[#111111]'
                        : 'bg-white border border-[#E2E8F0] text-[#475569]'
                    }`}
                  >
                    {cat.count.toLocaleString()}
                  </span>
                </div>

                <div className="min-w-0">
                  <div
                    className={`text-xs sm:text-[13px] font-black leading-tight truncate ${
                      active ? 'text-white' : 'text-[#111111]'
                    }`}
                  >
                    {cat.label}
                  </div>
                  <div
                    className={`text-[10px] font-semibold mt-0.5 truncate ${
                      active ? 'text-[#94A3B8]' : 'text-[#64748B]'
                    }`}
                  >
                    {cat.sub}
                  </div>
                </div>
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
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition cursor-pointer ${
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
          <div className="space-y-3 pt-1 border-t border-[#F1F5F9]">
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

      {/* 2. LIVE MY PORTFOLIO GRAPHIC BENTO STRIP (SHOWN WHEN USER HOLDS ASSETS) */}
      {portfolioSummary.holdings.length > 0 && (() => {
        const PORT_COLORS = ['#00C853', '#0EA5E9', '#8B5CF6', '#F59E0B', '#EC4899', '#14B8A6', '#64748B'];
        const isUp = portfolioSummary.totalUnrealizedPnlTHB >= 0;
        const isDayUp = portfolioSummary.totalTodayPnlTHB >= 0;
        const r = 28;
        const circ = 2 * Math.PI * r;
        let accPct = 0;
        return (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_16px_rgba(17,17,17,0.03)] space-y-4"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              {/* Left (5 cols): Graphic Mini SVG Donut + Total Value & Live P&L */}
              <div className="lg:col-span-5 flex items-center gap-4 min-w-0">
                <div
                  onClick={onOpenPortfolio}
                  className="relative w-[76px] h-[76px] shrink-0 flex items-center justify-center cursor-pointer group"
                  title="เปิดหน้าพอร์ตการลงทุนของฉัน"
                >
                  <svg width="76" height="76" viewBox="0 0 76 76" className="-rotate-90 block">
                    <circle
                      cx="38"
                      cy="38"
                      r={r}
                      fill="none"
                      stroke="var(--kairo-svg-track)"
                      strokeWidth="9"
                    />
                    {portfolioSummary.holdings.map((h, i) => {
                      const pct = Math.max(1, h.weightPct);
                      const segLen = (pct / 100) * circ;
                      const dashArray = `${Math.max(1.5, segLen - 1.5)} ${circ}`;
                      const dashOffset = -((accPct / 100) * circ);
                      accPct += pct;
                      return (
                        <circle
                          key={h.assetId}
                          cx="38"
                          cy="38"
                          r={r}
                          fill="none"
                          stroke={PORT_COLORS[i % PORT_COLORS.length]}
                          strokeWidth="9"
                          strokeDasharray={dashArray}
                          strokeDashoffset={dashOffset}
                          className="transition-all duration-300 group-hover:opacity-90"
                        />
                      );
                    })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-sm font-black text-[#111111] tabular-nums leading-none">
                      {portfolioSummary.holdings.length}
                    </span>
                    <span className="text-[9px] font-bold text-[#64748B] mt-0.5">ตัว</span>
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#009939]">
                    <Wallet className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">พอร์ตของฉัน • เรียลไทม์</span>
                  </div>
                  <div className="kairo-private-amount flex items-baseline gap-2 flex-wrap mt-0.5">
                    <span className="text-2xl sm:text-[26px] font-black text-[#111111] tabular-nums tracking-tight leading-tight">
                      {formatCurrency(portfolioSummary.totalValueTHB, 'THB', 0, 0)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full tabular-nums ${
                        isUp
                          ? 'bg-[#E8FBF0] text-[#009939]'
                          : 'bg-[#FFF0F2] text-[#E11D48]'
                      }`}
                    >
                      {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {isUp ? '+' : ''}
                      {formatCurrency(portfolioSummary.totalUnrealizedPnlTHB, 'THB', 0, 0)} ({formatPercent(portfolioSummary.totalUnrealizedPnlPct)})
                    </span>
                  </div>
                  <div className="kairo-private-amount flex items-center gap-3 text-[11px] font-bold text-[#64748B] mt-1 flex-wrap tabular-nums">
                    <span>
                      ต้นทุน {formatCurrency(portfolioSummary.totalCostTHB, 'THB', 0, 0)}
                    </span>
                    <span className="opacity-40">•</span>
                    <span className={isDayUp ? 'text-[#009939]' : 'text-[#E11D48]'}>
                      วันนี้ {isDayUp ? '+' : ''}
                      {formatCurrency(portfolioSummary.totalTodayPnlTHB, 'THB', 0, 0)} ({formatPercent(portfolioSummary.totalTodayPnlPct)})
                    </span>
                  </div>
                </div>
              </div>

              {/* Right (7 cols): Segmented Allocation Bar + Quick Manage CTA */}
              <div className="lg:col-span-7 flex flex-col gap-2.5 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-extrabold text-[#64748B]">
                    สัดส่วนสินทรัพย์ในพอร์ต ({portfolioSummary.usdExposurePct.toFixed(0)}% USD • {portfolioSummary.thbExposurePct.toFixed(0)}% THB)
                  </div>
                  <button
                    type="button"
                    onClick={onOpenPortfolio}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[11px] font-extrabold transition cursor-pointer shrink-0"
                  >
                    <span>จัดการพอร์ต</span>
                    <ChevronRight className="w-3.5 h-3.5 text-[#5DF591]" />
                  </button>
                </div>

                {/* Proportional Color-Coded Allocation Track */}
                <div className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-[#EAEFF5]">
                  {portfolioSummary.holdings.map((h, i) => (
                    <div
                      key={h.assetId}
                      style={{
                        width: `${Math.max(2, h.weightPct)}%`,
                        backgroundColor: PORT_COLORS[i % PORT_COLORS.length],
                      }}
                      title={`${h.symbol}: ${h.weightPct.toFixed(1)}%`}
                      className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-500"
                    />
                  ))}
                </div>

                {/* Clickable Held Asset Mini Graphic Cards */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {portfolioSummary.holdings.slice(0, 8).map((h, i) => {
                    const isPos = h.unrealizedPnlPct >= 0;
                    const color = PORT_COLORS[i % PORT_COLORS.length];
                    return (
                      <motion.button
                        key={h.assetId}
                        type="button"
                        whileHover={{ y: -2, scale: 1.02 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          if (h.liveAsset) {
                            onSelectAsset(h.liveAsset);
                          } else {
                            onOpenPortfolio();
                          }
                        }}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#FAFBFD] hover:bg-[#F1F5F9] border border-[#EAEEF4] text-xs font-extrabold transition cursor-pointer shrink-0 tabular-nums"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span className="text-[#111111] font-black">{h.symbol}</span>
                        <span className="text-[10.5px] text-[#64748B] font-bold">
                          {h.weightPct.toFixed(0)}%
                        </span>
                        <span
                          className={`text-[11px] font-black ${
                            isPos ? 'text-[#009939]' : 'text-[#E11D48]'
                          }`}
                        >
                          {formatPercent(h.unrealizedPnlPct)}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.section>
        );
      })()}

      {/* 3. PRO VISUAL COMMAND STRIP: GLOBAL MARKET PULSE + INTERACTIVE SIGNAL RADAR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT (7 COLS): Live Global Indices + 4 Interactive Market Status Cards */}
        <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_16px_rgba(17,17,17,0.025)] space-y-3.5 min-w-0">
          {marketPulse.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {marketPulse.map((p) => {
                const up = p.changePercent >= 0;
                return (
                  <div
                    key={p.symbol}
                    className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] px-3.5 py-2.5 min-w-[120px] shrink-0 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#64748B] truncate">
                        {p.label}
                      </span>
                      {up ? (
                        <TrendingUp className="w-3.5 h-3.5 text-[#00B843] shrink-0" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5 text-[#EB3B5A] shrink-0" />
                      )}
                    </div>
                    <div className="text-sm font-black text-[#111111] tabular-nums">{p.price}</div>
                    <div
                      className={`text-[11px] font-extrabold tabular-nums ${
                        up ? 'text-[#009939]' : 'text-[#E11D48]'
                      }`}
                    >
                      {formatPercent(p.changePercent)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 4 Clickable Live Market Clocks */}
          {clocks.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                    className={`rounded-2xl px-2.5 sm:px-3 py-2.5 text-left border transition cursor-pointer flex items-center gap-2 min-w-0 ${
                      isSelected
                        ? 'bg-[#111111] text-white border-[#111111] shadow-sm'
                        : 'bg-[#FAFBFD] hover:bg-[#F1F5F9] border-[#EAEEF4] text-[#111111]'
                    }`}
                  >
                    {svgId ? (
                      <img
                        src={getAssetLogoUrl(svgId)}
                        alt={clk.market}
                        className="w-6 h-6 sm:w-7 sm:h-7 rounded-full object-cover border border-white/60 shrink-0"
                      />
                    ) : (
                      <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#E8FBF0] text-[#009939] flex items-center justify-center shrink-0">
                        <Globe className="w-3.5 h-3.5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] sm:text-xs font-extrabold truncate">
                        {clk.nameThai}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isOpen
                              ? 'bg-[#00C853] animate-pulse'
                              : isMid
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#94A3B8]'
                          }`}
                        />
                        <span
                          className={`text-[10px] sm:text-[11px] font-bold truncate ${
                            isSelected
                              ? 'text-[#5DF591]'
                              : isOpen
                              ? 'text-[#009939]'
                              : isMid
                              ? 'text-[#B45309]'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {clk.labelThai}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT (5 COLS): INTERACTIVE SIGNAL DISTRIBUTION BAR (CLICKABLE GRAPHIC!) */}
        <div className="lg:col-span-5 rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_16px_rgba(17,17,17,0.025)] flex flex-col justify-between gap-3.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#111111] text-[#5DF591] flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-black text-[#111111] leading-tight truncate">
                  ภาพรวมสัญญาณตลาดสด
                </h2>
                <p className="text-[11px] font-semibold text-[#64748B] truncate">
                  แตะหลอดหรือการ์ดเพื่อกรองทันที
                </p>
              </div>
            </div>
            <span className="text-xs font-black px-2.5 py-1 rounded-full bg-[#F4F6FA] text-[#111111] tabular-nums shrink-0">
              {filteredTotal.toLocaleString()}
            </span>
          </div>

          {/* Interactive 3-Segment Distribution Bar */}
          <div className="h-4 w-full rounded-full bg-[#F1F5F9] overflow-hidden flex gap-0.5 p-0.5">
            <button
              type="button"
              onClick={() => onSignalChange(signalFilter === 'ENTRY' ? 'ALL' : 'ENTRY')}
              title={`เข้าซื้อได้ ${counts.entry.toLocaleString()} (${entryPct}%)`}
              style={{ width: `${Math.max(6, entryPct)}%` }}
              className={`h-full rounded-l-full bg-[#00C853] transition-all cursor-pointer ${
                signalFilter !== 'ALL' && signalFilter !== 'ENTRY'
                  ? 'opacity-30'
                  : 'hover:brightness-105'
              }`}
            />
            <button
              type="button"
              onClick={() => onSignalChange(signalFilter === 'WAIT' ? 'ALL' : 'WAIT')}
              title={`รอก่อน ${counts.wait.toLocaleString()} (${waitPct}%)`}
              style={{ width: `${Math.max(6, waitPct)}%` }}
              className={`h-full bg-[#F59E0B] transition-all cursor-pointer ${
                signalFilter !== 'ALL' && signalFilter !== 'WAIT'
                  ? 'opacity-30'
                  : 'hover:brightness-105'
              }`}
            />
            <button
              type="button"
              onClick={() => onSignalChange(signalFilter === 'EXIT' ? 'ALL' : 'EXIT')}
              title={`ระวัง/ขาย ${counts.exit.toLocaleString()} (${exitPct}%)`}
              style={{ width: `${Math.max(6, exitPct)}%` }}
              className={`h-full rounded-r-full bg-[#EB3B5A] transition-all cursor-pointer ${
                signalFilter !== 'ALL' && signalFilter !== 'EXIT'
                  ? 'opacity-30'
                  : 'hover:brightness-105'
              }`}
            />
          </div>

          {/* 3 Interactive Signal Stat Tiles */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onSignalChange(signalFilter === 'ENTRY' ? 'ALL' : 'ENTRY')}
              className={`rounded-2xl p-2.5 text-left border transition cursor-pointer min-w-0 ${
                signalFilter === 'ENTRY'
                  ? 'bg-[#EEFCF3] border-[#00C853] ring-2 ring-[#00C853]/15'
                  : 'bg-[#FAFBFD] border-[#EAEEF4] hover:border-[#00C853]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#00B843] shrink-0" />
                <span className="text-[10px] font-black text-[#009939] tabular-nums">
                  {entryPct}%
                </span>
              </div>
              <div className="text-sm sm:text-base font-black text-[#111111] mt-1 tabular-nums leading-none truncate">
                {counts.entry.toLocaleString()}
              </div>
              <div className="text-[10px] sm:text-[11px] font-bold text-[#64748B] mt-1 truncate">
                เข้าซื้อได้
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSignalChange(signalFilter === 'WAIT' ? 'ALL' : 'WAIT')}
              className={`rounded-2xl p-2.5 text-left border transition cursor-pointer min-w-0 ${
                signalFilter === 'WAIT'
                  ? 'bg-[#FFF9EB] border-[#F59E0B] ring-2 ring-[#F59E0B]/15'
                  : 'bg-[#FAFBFD] border-[#EAEEF4] hover:border-[#F59E0B]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D97706] shrink-0" />
                <span className="text-[10px] font-black text-[#B45309] tabular-nums">
                  {waitPct}%
                </span>
              </div>
              <div className="text-sm sm:text-base font-black text-[#111111] mt-1 tabular-nums leading-none truncate">
                {counts.wait.toLocaleString()}
              </div>
              <div className="text-[10px] sm:text-[11px] font-bold text-[#64748B] mt-1 truncate">
                รอก่อน
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSignalChange(signalFilter === 'EXIT' ? 'ALL' : 'EXIT')}
              className={`rounded-2xl p-2.5 text-left border transition cursor-pointer min-w-0 ${
                signalFilter === 'EXIT'
                  ? 'bg-[#FFF1F3] border-[#EB3B5A] ring-2 ring-[#EB3B5A]/15'
                  : 'bg-[#FAFBFD] border-[#EAEEF4] hover:border-[#EB3B5A]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#EB3B5A] shrink-0" />
                <span className="text-[10px] font-black text-[#BE123C] tabular-nums">
                  {exitPct}%
                </span>
              </div>
              <div className="text-sm sm:text-base font-black text-[#111111] mt-1 tabular-nums leading-none truncate">
                {counts.exit.toLocaleString()}
              </div>
              <div className="text-[10px] sm:text-[11px] font-bold text-[#64748B] mt-1 truncate">
                ระวัง/ขาย
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* 3B. LIVE GLOBAL ECONOMIC CALENDAR (HIGH-IMPACT MACRO EVENTS IN THAI TIME) */}
      <EconomicCalendarCard defaultExpanded={false} />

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
        <div className="rounded-3xl bg-white border border-[#EAEEF4] py-16 text-center text-sm text-[#64748B]">
          ไม่พบสินทรัพย์ตามเงื่อนไขที่เลือก
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {items.map((asset, idx) => {
              const sig = asset.signal;
              const up = asset.changePercent >= 0;
              const starred = isStarred(asset);
              const myCost = costNotes[asset.id] ?? costNotes[asset.symbol];
              const myPnlPct =
                myCost && myCost > 0 ? ((asset.price - myCost) / myCost) * 100 : null;
              const heldPnlPct =
                heldSymbolSet.get(asset.id) ?? heldSymbolSet.get(asset.symbol.toUpperCase());
              const span52 = Math.max(1e-6, asset.high52w - asset.low52w);
              const pct52 = Math.min(
                100,
                Math.max(0, Math.round(((asset.price - asset.low52w) / span52) * 100))
              );

              const statusConfig =
                sig.action === 'ENTRY'
                  ? { pill: 'เข้าซื้อได้', style: 'bg-[#5DF591] text-[#111111]' }
                  : sig.action === 'WAIT'
                  ? { pill: 'รอก่อน', style: 'bg-[#FEF3C7] text-[#92400E]' }
                  : {
                      pill: sig.rsi14 >= 68 ? 'แบ่งขาย' : 'ชะลอซื้อ',
                      style: 'bg-[#FFE4E8] text-[#BE123C]',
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
                  className="rounded-3xl bg-white hover:bg-[#FCFDFE] border border-[#EAEEF4] hover:border-[#CFD8E3] p-4 sm:p-5 shadow-[0_2px_12px_rgba(17,17,17,0.025)] hover:shadow-[0_10px_28px_rgba(17,17,17,0.07)] transition-colors cursor-pointer flex flex-col justify-between gap-3.5 min-w-0"
                >
                  <div>
                    {/* Header Row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <AssetLogoAvatar asset={asset} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-black text-base text-[#111111] tracking-tight truncate">
                              {formatAssetSymbol(asset.symbol, asset.category)}
                            </span>
                            {asset.session === 'OPEN' && (
                              <span
                                className="w-2 h-2 rounded-full bg-[#00C853] animate-pulse shrink-0"
                                title={asset.sessionLabelThai}
                              />
                            )}
                          </div>
                          <div className="text-xs text-[#64748B] truncate font-medium mt-0.5">
                            {asset.name}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <span
                          className={`px-2 sm:px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold whitespace-nowrap ${statusConfig.style}`}
                        >
                          {statusConfig.pill}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickCreateAlert(asset);
                          }}
                          className="p-1.5 rounded-full hover:bg-[#F4F6FA] text-[#94A3B8] hover:text-[#111111] cursor-pointer"
                          title="ตั้งเตือนราคา"
                        >
                          <BellPlus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatchlist(asset.id);
                          }}
                          className="p-1.5 rounded-full hover:bg-[#F4F6FA] cursor-pointer"
                          title={starred ? 'นำออกจากรายการโปรด' : 'เพิ่มในรายการโปรด'}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              starred ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#CBD5E1]'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Price + Change + Crisp 1:1 Score Ring */}
                    <div className="mt-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <PriceFlashSpan
                            price={asset.price}
                            className="text-xl sm:text-2xl font-black text-[#111111] tabular-nums tracking-tight"
                          >
                            {formatAssetPrice(asset.price, asset)}
                          </PriceFlashSpan>
                          <span
                            className={`text-xs font-extrabold px-2 py-0.5 rounded-full tabular-nums ${
                              up
                                ? 'bg-[#E8FBF0] text-[#009939]'
                                : 'bg-[#FFF0F2] text-[#E11D48]'
                            }`}
                          >
                            {formatPercent(asset.changePercent)}
                          </span>
                        </div>

                        <div className="mt-1.5 flex items-center gap-1.5 flex-wrap text-[11px] font-bold text-[#64748B] tabular-nums">
                          {heldPnlPct !== undefined ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold ${
                                heldPnlPct >= 0
                                  ? 'bg-[#111111] text-[#5DF591]'
                                  : 'bg-[#111111] text-[#FDA4AF]'
                              }`}
                            >
                              <Wallet className="w-3 h-3" />
                              ถืออยู่ {formatPercent(heldPnlPct)}
                            </span>
                          ) : myPnlPct !== null ? (
                            <span
                              className={`px-2 py-0.5 rounded-full font-extrabold ${
                                myPnlPct >= 0
                                  ? 'bg-[#E8FBF0] text-[#009939]'
                                  : 'bg-[#FFF0F2] text-[#E11D48]'
                              }`}
                            >
                              ต้นทุน {formatPercent(myPnlPct)}
                            </span>
                          ) : null}
                          {asset.extPrice !== null && asset.extLabel ? (
                            <span className="inline-flex items-center gap-1 text-[#7E22CE]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#9333EA]" />
                              {formatCurrency(asset.extPrice, asset.currency)}
                            </span>
                          ) : asset.category === 'FOREX' ? (
                            <span>
                              ATR{' '}
                              {Math.round(
                                (sig.atr14 || 0) /
                                  Math.max(
                                    0.00001,
                                    asset.pipSize || getForexPipSize(asset.symbol, asset.price)
                                  )
                              )}
                              p
                            </span>
                          ) : (
                            <span>R:R {sig.riskReward}x</span>
                          )}
                          <span className="text-[#CBD5E1]">•</span>
                          <span>RSI {sig.rsi14}</span>
                          {asset.high52w > asset.low52w && (
                            <>
                              <span className="text-[#CBD5E1]">•</span>
                              <span>52W {pct52}%</span>
                            </>
                          )}
                        </div>
                      </div>

                      <MiniScoreRing score={sig.score} size={40} strokeWidth={3.5} />
                    </div>
                  </div>

                  {/* Crisp Proportional Visual Trade Track + Icon Levels */}
                  <div className="rounded-2xl bg-[#FAFBFD] border border-[#EEF2F6] px-3 py-2.5 space-y-1.5">
                    <TradeRangeTrackSVG
                      asset={asset}
                      currentPrice={asset.price}
                      stopLoss={sig.stopLoss}
                      entryLow={sig.idealEntryLow}
                      entryHigh={sig.idealEntryHigh}
                      tp1={sig.takeProfit1}
                      compact
                    />
                    <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-extrabold tabular-nums">
                      <span
                        className="inline-flex items-center gap-1 text-[#E11D48] truncate"
                        title="Stop-Loss"
                      >
                        <ShieldAlert className="w-3 h-3 shrink-0" />
                        {formatAssetPrice(sig.stopLoss, asset)}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[#009939] truncate"
                        title="โซนเข้าซื้อ"
                      >
                        <Target className="w-3 h-3 shrink-0" />
                        {formatAssetPrice(sig.idealEntryLow, asset)}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[#111111] truncate"
                        title="เป้าทำกำไร"
                      >
                        <TrendingUp className="w-3 h-3 text-[#00B843] shrink-0" />
                        {formatAssetPrice(sig.takeProfit1, asset)}
                        <ChevronRight className="w-3 h-3 text-[#94A3B8] shrink-0" />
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
