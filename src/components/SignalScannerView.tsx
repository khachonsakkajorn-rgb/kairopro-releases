import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Loader2,
  Star,
  BellPlus,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  Globe,
  Target,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  X,
  Activity,
  Wallet,
  LayoutGrid,
  Layers,
  Compass,
} from 'lucide-react';
import { MiniScoreRing, TradeRangeTrackSVG } from './VisualWidgets';
import {
  AssetCategory,
  MarketClockStatus,
  MarketPulseItem,
  PortfolioSummary,
  SectorFilter,
  SessionState,
  SignalAction,
  TrendingFilter,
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
  trendingFilter: TrendingFilter;
  sectorFilter: SectorFilter;
  signalFilter: 'ALL' | SignalAction;
  openOnly: boolean;
  sortBy: string;
  watchlist: string[];
  costNotes: Record<string, number>;
  onCategoryChange: (c: 'ALL' | 'WATCHLIST' | AssetCategory) => void;
  onTrendingChange: (t: TrendingFilter) => void;
  onSectorChange: (s: SectorFilter) => void;
  onSignalChange: (s: 'ALL' | SignalAction) => void;
  onOpenOnlyToggle: () => void;
  onSortChange: (s: string) => void;
  onLoadMore: () => void;
  onSelectAsset: (asset: UniverseAssetItem) => void;
  onOpenPortfolio: () => void;
  onToggleWatchlist: (assetId: string) => void;
  onQuickCreateAlert: (asset: UniverseAssetItem) => void;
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
  trendingFilter,
  sectorFilter,
  signalFilter,
  openOnly,
  sortBy,
  watchlist,
  costNotes,
  onCategoryChange,
  onTrendingChange,
  onSectorChange,
  onSignalChange,
  onOpenOnlyToggle,
  onSortChange,
  onLoadMore,
  onSelectAsset,
  onOpenPortfolio,
  onToggleWatchlist,
  onQuickCreateAlert,
}) => {
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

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

  const activeAdvancedCount =
    (trendingFilter !== 'NONE' ? 1 : 0) +
    (sectorFilter !== 'ALL' && !sectorFilter.startsWith('FX_') ? 1 : 0) +
    (openOnly ? 1 : 0);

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

  return (
    <div className="space-y-4">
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

          {/* Right Controls: Advanced Filter Icon + Clear + Sort */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              title="ตัวกรองขั้นสูง"
              aria-label="ตัวกรองขั้นสูง"
              className={`relative h-8.5 px-3 rounded-full flex items-center gap-1.5 text-xs font-extrabold border transition cursor-pointer shrink-0 ${
                showAdvanced || activeAdvancedCount > 0
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-[#F4F6FA] border-[#E5EAF0] text-[#475569] hover:text-[#111111]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">กรอง</span>
              {activeAdvancedCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-[#5DF591] text-[#111111] text-[9px] font-black flex items-center justify-center">
                  {activeAdvancedCount}
                </span>
              )}
            </button>

            {(signalFilter !== 'ALL' ||
              trendingFilter !== 'NONE' ||
              sectorFilter !== 'ALL' ||
              openOnly) && (
              <button
                type="button"
                onClick={() => {
                  onSignalChange('ALL');
                  onTrendingChange('NONE');
                  onSectorChange('ALL');
                  if (openOnly) onOpenOnlyToggle();
                }}
                title="ล้างตัวกรองทั้งหมด"
                className="w-8.5 h-8.5 rounded-full bg-[#FFF0F2] text-[#E11D48] hover:bg-[#FFE4E8] border border-[#FECDD3] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="h-8.5 px-3 rounded-full bg-[#F4F6FA] border border-[#E5EAF0] text-xs font-extrabold text-[#111111] cursor-pointer shrink-0"
            >
              <option value="POPULAR">ยอดนิยม</option>
              <option value="SCORE_DESC">คะแนน AI สูงสุด</option>
              <option value="CHANGE_DESC">บวกแรงสุด</option>
              <option value="CHANGE_ASC">ย่อแรงสุด</option>
            </select>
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

        {/* Collapsible Advanced Filter Drawer */}
        <AnimatePresence initial={false}>
          {showAdvanced && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden"
            >
              <div className="pt-3 border-t border-[#F1F5F9] space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-extrabold text-[#64748B]">ตัวกรองเพิ่มเติม</span>
                  <button
                    type="button"
                    onClick={onOpenOnlyToggle}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                      openOnly
                        ? 'bg-[#E8FBF0] border-[#00C853] text-[#008531]'
                        : 'bg-[#F4F6FA] border-[#E2E7EE] text-[#475569]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        openOnly ? 'bg-[#00C853] animate-pulse' : 'bg-[#94A3B8]'
                      }`}
                    />
                    <span>เฉพาะตลาดเปิดสด</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <span className="text-xs font-bold text-[#64748B] shrink-0">Trending:</span>
                  {[
                    { id: 'NONE', label: 'ทั้งหมด' },
                    { id: 'WHALE_RACE', label: 'วาฬซิ่ง' },
                    { id: 'SMALL_CAP_ROCKET', label: 'หุ้นจิ๋วพุ่งแรง' },
                    { id: 'NEAR_XD', label: 'ใกล้ขึ้น XD' },
                    { id: 'TOP_GAINERS', label: 'บวกแรง' },
                    { id: 'TOP_LOSERS', label: 'ดิ่งแรง' },
                    { id: 'ETF_HIGH_DIV', label: 'ETF ปันผล 10%+' },
                    { id: 'MOST_ACTIVE', label: 'ซื้อขายสูงสุด' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onTrendingChange(t.id as TrendingFilter)}
                      className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                        trendingFilter === t.id
                          ? 'bg-[#5DF591] text-[#111111]'
                          : 'bg-[#F4F6FA] text-[#475569] hover:bg-[#EAEFF5]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {categoryFilter !== 'FOREX' && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    <span className="text-xs font-bold text-[#64748B] shrink-0">กลุ่มธุรกิจ:</span>
                    {[
                      { id: 'ALL', label: 'ทุกกลุ่ม' },
                      { id: 'TECH', label: 'Tech' },
                      { id: 'COMM', label: 'Comm' },
                      { id: 'CONSUMER', label: 'Consumer' },
                      { id: 'CONSUMER_DEF', label: 'Defensive' },
                      { id: 'HEALTHCARE', label: 'Healthcare' },
                      { id: 'INDUSTRIALS', label: 'Industrials' },
                      { id: 'MATERIALS', label: 'Materials' },
                      { id: 'REAL_ESTATE', label: 'Real Estate' },
                      { id: 'UTILITIES', label: 'Utilities' },
                      { id: 'FINANCE', label: 'Finance' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onSectorChange(s.id as SectorFilter)}
                        className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                          sectorFilter === s.id
                            ? 'bg-[#111111] text-white'
                            : 'bg-white border border-[#E4E9F0] text-[#475569]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* 2. LIVE MY PORTFOLIO MINI-PULSE STRIP (SHOWN WHEN USER HOLDS ASSETS) */}
      {portfolioSummary.holdings.length > 0 && (
        <section className="rounded-3xl bg-[#111111] text-white p-4 sm:p-5 shadow-[0_8px_28px_rgba(17,17,17,0.12)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#5DF591] text-[#111111] flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#94A3B8]">
                  มูลค่าพอร์ตของคุณ ({portfolioSummary.holdings.length} สินทรัพย์)
                </div>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight">
                    {formatCurrency(portfolioSummary.totalValueTHB, 'THB', 0, 0)}
                  </span>
                  <span
                    className={`text-xs font-extrabold px-2 py-0.5 rounded-full tabular-nums ${
                      portfolioSummary.totalUnrealizedPnlTHB >= 0
                        ? 'bg-[#5DF591]/20 text-[#5DF591]'
                        : 'bg-[#EB3B5A]/20 text-[#FDA4AF]'
                    }`}
                  >
                    {portfolioSummary.totalUnrealizedPnlTHB >= 0 ? '+' : ''}
                    {formatCurrency(portfolioSummary.totalUnrealizedPnlTHB, 'THB', 0, 0)} (
                    {formatPercent(portfolioSummary.totalUnrealizedPnlPct)})
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenPortfolio}
              className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-extrabold text-[#5DF591] transition cursor-pointer shrink-0"
            >
              <span>จัดการพอร์ต</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Clickable Held Asset Quick Chips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {portfolioSummary.holdings.slice(0, 8).map((h) => {
              const isPos = h.unrealizedPnlPct >= 0;
              return (
                <button
                  key={h.assetId}
                  type="button"
                  onClick={() => {
                    if (h.liveAsset) {
                      onSelectAsset(h.liveAsset);
                    } else {
                      onOpenPortfolio();
                    }
                  }}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-xs font-extrabold transition cursor-pointer shrink-0 tabular-nums"
                >
                  <span className="text-white">{h.symbol}</span>
                  <span className="text-[#94A3B8] font-bold">
                    {formatCurrency(h.marketValueTHB, 'THB', 0, 0)}
                  </span>
                  <span className={isPos ? 'text-[#5DF591]' : 'text-[#FDA4AF]'}>
                    {formatPercent(h.unrealizedPnlPct)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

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
