import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Scale,
  TrendingUp,
  Search,
  X,
  Plus,
  Loader2,
  Award,
  Sparkles,
  ArrowUpRight,
  Calendar,
  Coins,
} from 'lucide-react';
import { AIAnalysisReport, RawCandle, UniverseAssetItem } from '../types';
import { AssetLogoAvatar } from './SignalScannerView';
import {
  formatAssetPrice,
  formatAssetSymbol,
  formatPercent,
  formatShares,
} from '../utils/format';
import { apiFetch } from '../engine/apiFetch';

interface ToolsViewProps {
  usdThbRate: number;
  onSelectAsset: (asset: UniverseAssetItem) => void;
}

interface CompareEntry {
  item: UniverseAssetItem;
  candles: RawCandle[];
  aiReport: AIAnalysisReport | null;
}

interface DcaSeriesPoint {
  dateStr: string;
  price: number;
  investedTHB: number;
  valueTHB: number;
  shares: number;
  pnlPct: number;
}

interface DcaResult {
  item: UniverseAssetItem;
  years: number;
  monthsCount: number;
  monthlyThb: number;
  fxRate: number;
  totalInvestedTHB: number;
  finalValueTHB: number;
  totalProfitTHB: number;
  totalReturnPct: number;
  cagrPct: number;
  maxDrawdownPct: number;
  totalShares: number;
  avgCostNative: number;
  currentPrice: number;
  series: DcaSeriesPoint[];
}

const COMPARE_COLORS = ['#00B843', '#0EA5E9', '#8B5CF6'];

const COMPARE_PRESETS = [
  { label: 'NVDA vs AMD', ids: ['NASDAQ:NVDA', 'NASDAQ:AMD'] },
  { label: 'VOO vs QQQ', ids: ['AMEX:VOO', 'NASDAQ:QQQ'] },
  { label: 'PTT vs PTTEP', ids: ['SET:PTT', 'SET:PTTEP'] },
  { label: 'EUR/USD vs GBP/USD vs USD/JPY', ids: ['OANDA:EURUSD', 'OANDA:GBPUSD', 'OANDA:USDJPY'] },
  { label: 'USD/THB vs EUR/THB', ids: ['FX_IDC:USDTHB', 'FX_IDC:EURTHB'] },
];

const DCA_PRESETS = [
  { label: 'VOO (S&P 500)', id: 'AMEX:VOO' },
  { label: 'QQQ (Nasdaq)', id: 'NASDAQ:QQQ' },
  { label: 'NVDA', id: 'NASDAQ:NVDA' },
  { label: 'SCHD (ปันผล)', id: 'AMEX:SCHD' },
  { label: 'PTT (หุ้นไทย)', id: 'SET:PTT' },
  { label: 'ทองคำโลก', id: 'OANDA:XAUUSD' },
];

export const ToolsView: React.FC<ToolsViewProps> = ({ onSelectAsset }) => {
  const [subTab, setSubTab] = useState<'COMPARE' | 'DCA'>('COMPARE');

  // ── Stock Compare State ───────────────────────────────────────────────
  const [compareIds, setCompareIds] = useState<string[]>(['NASDAQ:NVDA', 'NASDAQ:AMD']);
  const [compareRange, setCompareRange] = useState<'1M' | '3M' | '6M' | '1Y'>('3M');
  const [compareData, setCompareData] = useState<CompareEntry[]>([]);
  const [loadingCompare, setLoadingCompare] = useState<boolean>(false);
  const [compareSearch, setCompareSearch] = useState<string>('');
  const [compareSuggestions, setCompareSuggestions] = useState<UniverseAssetItem[]>([]);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // ── DCA Simulator State ───────────────────────────────────────────────
  const [dcaId, setDcaId] = useState<string>('AMEX:VOO');
  const [dcaYears, setDcaYears] = useState<1 | 2 | 3 | 5>(3);
  const [dcaMonthly, setDcaMonthly] = useState<number>(5000);
  const [dcaResult, setDcaResult] = useState<DcaResult | null>(null);
  const [loadingDca, setLoadingDca] = useState<boolean>(false);
  const [dcaSearch, setDcaSearch] = useState<string>('');
  const [dcaSuggestions, setDcaSuggestions] = useState<UniverseAssetItem[]>([]);
  const [dcaHoverIdx, setDcaHoverIdx] = useState<number | null>(null);

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch Compare Data
  useEffect(() => {
    if (subTab !== 'COMPARE' || compareIds.length === 0) return;
    let cancelled = false;
    setLoadingCompare(true);
    apiFetch(`/api/universe/compare?ids=${encodeURIComponent(compareIds.join(','))}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && Array.isArray(json?.items)) {
          setCompareData(json.items);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCompare(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subTab, compareIds]);

  // Fetch DCA Data
  useEffect(() => {
    if (subTab !== 'DCA' || !dcaId) return;
    let cancelled = false;
    setLoadingDca(true);
    apiFetch(
      `/api/universe/dca?id=${encodeURIComponent(dcaId)}&years=${dcaYears}&monthlyThb=${dcaMonthly}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json && !json.error) {
          setDcaResult(json);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDca(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subTab, dcaId, dcaYears, dcaMonthly]);

  // Live ticker search helper (used by both Compare & DCA)
  const handleLiveSearch = (
    q: string,
    setter: React.Dispatch<React.SetStateAction<UniverseAssetItem[]>>
  ) => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!q.trim()) {
      setter([]);
      return;
    }
    searchTimerRef.current = setTimeout(() => {
      apiFetch(`/api/universe/query?q=${encodeURIComponent(q.trim())}&limit=8&includeFx=0`)
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (Array.isArray(json?.items)) setter(json.items.slice(0, 6));
        })
        .catch(() => {});
    }, 120);
  };

  // Normalized % return chart calculation for Stock Compare
  const compareChart = useMemo(() => {
    if (compareData.length === 0) return null;
    const barsLimit =
      compareRange === '1M' ? 22 : compareRange === '3M' ? 65 : compareRange === '6M' ? 130 : 250;

    const slicedSeries = compareData.map((entry) => {
      const slice = entry.candles.slice(-barsLimit);
      if (slice.length < 2) return { symbol: entry.item.symbol, points: [] as Array<{ date: string; pct: number }> };
      const base = slice[0].close || 1;
      return {
        symbol: entry.item.symbol,
        points: slice.map((c) => ({
          date: c.dateStr,
          pct: Number((((c.close - base) / base) * 100).toFixed(2)),
        })),
      };
    });

    const maxLen = Math.max(...slicedSeries.map((s) => s.points.length), 0);
    if (maxLen < 2) return null;

    const allPcts = slicedSeries.flatMap((s) => s.points.map((p) => p.pct));
    const minY = Math.min(...allPcts, 0);
    const maxY = Math.max(...allPcts, 0);
    const pad = Math.max(2, (maxY - minY) * 0.12);

    return {
      series: slicedSeries,
      maxLen,
      minY: minY - pad,
      maxY: maxY + pad,
    };
  }, [compareData, compareRange]);

  const topScoreId = useMemo(() => {
    if (compareData.length < 2) return null;
    let bestId: string | null = null;
    let bestScore = -1;
    for (const c of compareData) {
      const sc = c.aiReport?.convictionScore ?? c.item.signal.score;
      if (sc > bestScore) {
        bestScore = sc;
        bestId = c.item.id;
      }
    }
    return bestId;
  }, [compareData]);

  return (
    <div className="space-y-4 pb-12">
      {/* Clean Header + 2-Pill Mode Switcher */}
      <div className="rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_12px_rgba(17,17,17,0.03)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-[#111111] tracking-tight">
            เครื่องมือช่วยตัดสินใจลงทุน
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            เปรียบเทียบหุ้นแบบตัวต่อตัว และจำลองออม DCA จากกราฟราคาจริงย้อนหลัง
          </p>
        </div>

        <div className="inline-flex bg-[#F3F5F8] p-1 rounded-full self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('COMPARE')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
              subTab === 'COMPARE'
                ? 'bg-[#111111] text-white shadow-xs'
                : 'text-[#6B7280] hover:text-[#111111]'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>เปรียบเทียบหุ้น</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('DCA')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
              subTab === 'DCA'
                ? 'bg-[#111111] text-white shadow-xs'
                : 'text-[#6B7280] hover:text-[#111111]'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>จำลองออม DCA</span>
          </button>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: STOCK COMPARE (2–3 ASSETS)                               */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {subTab === 'COMPARE' && (
        <div className="space-y-4">
          {/* Selector Bar */}
          <div className="rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 space-y-3 shadow-[0_2px_12px_rgba(17,17,17,0.02)]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-[#7A8087]">คู่ยอดนิยม:</span>
                {COMPARE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setCompareIds(p.ids)}
                    className="px-2.5 py-1 rounded-full bg-[#F6F8FB] hover:bg-[#EAEFF5] border border-[#E5EAF0] text-[11px] font-bold text-[#4D5053] cursor-pointer transition-colors"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-bold text-[#8C939D]">
                เลือกได้สูงสุด 3 ตัว ({compareIds.length}/3)
              </span>
            </div>

            {/* Selected Pills + Add Search */}
            <div className="flex items-center gap-2 flex-wrap">
              {compareIds.map((id, idx) => {
                const sym = id.includes(':') ? id.split(':')[1] : id;
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F6F8FB] border border-[#E2E7EE] text-xs font-extrabold text-[#111111]"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
                    />
                    {sym}
                    {compareIds.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setCompareIds((prev) => prev.filter((x) => x !== id))}
                        className="text-[#8C939D] hover:text-[#E11D48] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </span>
                );
              })}

              {compareIds.length < 3 && (
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-[#8C939D] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={compareSearch}
                    onChange={(e) => {
                      setCompareSearch(e.target.value);
                      handleLiveSearch(e.target.value, setCompareSuggestions);
                    }}
                    placeholder="เพิ่มหุ้นเทียบ เช่น TSLA, PTT, SCHD..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[#F6F8FB] border border-[#E2E7EE] text-xs font-semibold text-[#111111] placeholder-[#9AA1AB]"
                  />
                  {compareSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-2xl bg-white border border-[#E2E7EE] shadow-lg overflow-hidden">
                      {compareSuggestions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            if (!compareIds.includes(s.id) && compareIds.length < 3) {
                              setCompareIds((prev) => [...prev, s.id]);
                            }
                            setCompareSearch('');
                            setCompareSuggestions([]);
                          }}
                          className="w-full px-3.5 py-2 text-left hover:bg-[#F6F8FB] flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <div className="truncate">
                            <span className="font-extrabold text-[#111111]">{s.symbol}</span>
                            <span className="text-[#6B7280] ml-1.5">{s.name}</span>
                          </div>
                          <Plus className="w-3.5 h-3.5 text-[#00A83E] shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {loadingCompare && compareData.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#EAEEF4] py-16 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
              <Loader2 className="w-4 h-4 animate-spin text-[#00B843]" />
              <span>กำลังดึงกราฟจริงและให้ AI วิเคราะห์เปรียบเทียบ...</span>
            </div>
          ) : (
            <>
              {/* Normalized % Return Comparison Chart */}
              {compareChart && (
                <div className="rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_12px_rgba(17,17,17,0.02)]">
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                    <div>
                      <div className="text-sm font-black text-[#111111]">
                        เทียบผลตอบแทนสะสม (%)
                      </div>
                      <div className="text-[11px] text-[#7A8087]">
                        ชี้บนกราฟเพื่อดูผลตอบแทนเทียบกันในแต่ละวัน
                      </div>
                    </div>
                    <div className="inline-flex bg-[#F3F5F8] p-0.5 rounded-full">
                      {(['1M', '3M', '6M', '1Y'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setCompareRange(r)}
                          className={`px-3 py-1 rounded-full text-[11px] font-extrabold cursor-pointer transition-colors ${
                            compareRange === r
                              ? 'bg-[#111111] text-white'
                              : 'text-[#6B7280] hover:text-[#111111]'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Legend / Hover Readout */}
                  <div className="flex items-center gap-3 flex-wrap mb-2 text-xs">
                    {compareChart.series.map((s, idx) => {
                      const pt =
                        hoverIdx !== null && s.points[hoverIdx]
                          ? s.points[hoverIdx]
                          : s.points[s.points.length - 1];
                      return (
                        <div key={s.symbol} className="inline-flex items-center gap-1.5 font-extrabold">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
                          />
                          <span className="text-[#111111]">{s.symbol}</span>
                          {pt && (
                            <span
                              className={`tabular-nums ${
                                pt.pct >= 0 ? 'text-[#00A83E]' : 'text-[#E11D48]'
                              }`}
                            >
                              {formatPercent(pt.pct)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {hoverIdx !== null && compareChart.series[0]?.points[hoverIdx] && (
                      <span className="text-[11px] font-semibold text-[#8C939D] ml-auto">
                        วันที่ {compareChart.series[0].points[hoverIdx].date}
                      </span>
                    )}
                  </div>

                  <div className="w-full h-52 sm:h-60 relative">
                    <svg
                      viewBox="0 0 600 200"
                      preserveAspectRatio="none"
                      className="w-full h-full overflow-visible"
                      onMouseLeave={() => setHoverIdx(null)}
                      onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        setHoverIdx(Math.round(ratio * (compareChart.maxLen - 1)));
                      }}
                    >
                      {/* Zero baseline */}
                      {(() => {
                        const y0 =
                          200 -
                          ((0 - compareChart.minY) / Math.max(1e-6, compareChart.maxY - compareChart.minY)) *
                            180 -
                          10;
                        return (
                          <line
                            x1="0"
                            y1={y0}
                            x2="600"
                            y2={y0}
                            stroke="#CBD5E1"
                            strokeDasharray="4 4"
                            strokeWidth="1"
                          />
                        );
                      })()}

                      {compareChart.series.map((s, idx) => {
                        if (s.points.length < 2) return null;
                        const span = Math.max(1e-6, compareChart.maxY - compareChart.minY);
                        const dPath = s.points
                          .map((p, i) => {
                            const x = (i / Math.max(1, s.points.length - 1)) * 600;
                            const y = 200 - ((p.pct - compareChart.minY) / span) * 180 - 10;
                            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                          })
                          .join(' ');
                        return (
                          <path
                            key={s.symbol}
                            d={dPath}
                            fill="none"
                            stroke={COMPARE_COLORS[idx % COMPARE_COLORS.length]}
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        );
                      })}

                      {hoverIdx !== null && (
                        <line
                          x1={(hoverIdx / Math.max(1, compareChart.maxLen - 1)) * 600}
                          y1="5"
                          x2={(hoverIdx / Math.max(1, compareChart.maxLen - 1)) * 600}
                          y2="195"
                          stroke="#94A3B8"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                      )}
                    </svg>
                  </div>
                </div>
              )}

              {/* Side-by-Side Comparison Cards */}
              <div
                className={`grid gap-3 ${
                  compareData.length === 1
                    ? 'grid-cols-1 max-w-md'
                    : compareData.length === 2
                    ? 'grid-cols-1 md:grid-cols-2'
                    : 'grid-cols-1 md:grid-cols-3'
                }`}
              >
                {compareData.map((entry, idx) => {
                  const { item, aiReport } = entry;
                  const isWinner = item.id === topScoreId;
                  const up = item.changePercent >= 0;
                  const upside =
                    item.targetPrice1Y && item.price > 0
                      ? ((item.targetPrice1Y - item.price) / item.price) * 100
                      : null;
                  const score = aiReport?.convictionScore ?? item.signal.score;

                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-3xl bg-white border p-4 sm:p-5 flex flex-col justify-between space-y-4 shadow-[0_2px_12px_rgba(17,17,17,0.03)] ${
                        isWinner ? 'border-[#5DF591] ring-2 ring-[#5DF591]/30' : 'border-[#EAEEF4]'
                      }`}
                    >
                      <div className="space-y-3.5">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AssetLogoAvatar asset={item} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
                                />
                                <span className="font-black text-base text-[#111111]">
                                  {formatAssetSymbol(item.symbol, item.category)}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#6B7280] truncate">{item.name}</div>
                            </div>
                          </div>
                          {isWinner && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#5DF591] text-[#111111] text-[10px] font-black shrink-0">
                              <Award className="w-3 h-3" />
                              AI เด่นสุด
                            </span>
                          )}
                        </div>

                        {/* Price */}
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-black text-[#111111] tabular-nums">
                            {formatAssetPrice(item.price, item)}
                          </span>
                          <span
                            className={`text-xs font-extrabold tabular-nums ${
                              up ? 'text-[#00A83E]' : 'text-[#E11D48]'
                            }`}
                          >
                            {formatPercent(item.changePercent)}
                          </span>
                        </div>

                        {/* Python AI Conviction + 4 Pillars */}
                        <div className="rounded-2xl bg-[#F6F8FB] p-3 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-extrabold text-[#111111] inline-flex items-center gap-1">
                              <Sparkles className="w-3.5 h-3.5 text-[#00A83E]" />
                              AI Score
                            </span>
                            <span className="font-black text-[#008531] tabular-nums">
                              {score}/100
                            </span>
                          </div>
                          {aiReport?.factorScores && (
                            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                              {[
                                { l: 'กราฟ', v: aiReport.factorScores.technical },
                                { l: 'โมเมนตัม', v: aiReport.factorScores.momentum },
                                { l: 'พื้นฐาน', v: aiReport.factorScores.fundamental },
                                { l: 'ข่าว/สถาบัน', v: aiReport.factorScores.sentiment },
                              ].map((f) => (
                                <div key={f.l}>
                                  <div className="flex justify-between font-bold text-[#4D5053]">
                                    <span>{f.l}</span>
                                    <span className="text-[#111111] tabular-nums">{f.v}</span>
                                  </div>
                                  <div className="h-1 bg-[#E2E7EE] rounded-full mt-0.5 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        f.v >= 70 ? 'bg-[#00C853]' : f.v >= 50 ? 'bg-[#F59E0B]' : 'bg-[#E11D48]'
                                      }`}
                                      style={{ width: `${f.v}%` }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Key Metrics Table */}
                        <div className="divide-y divide-[#F1F4F8] text-xs">
                          <div className="py-1.5 flex justify-between">
                            <span className="text-[#6B7280]">P/E Ratio</span>
                            <span className="font-extrabold text-[#111111] tabular-nums">
                              {item.peRatio ? `${item.peRatio.toFixed(1)}x` : '-'}
                            </span>
                          </div>
                          <div className="py-1.5 flex justify-between">
                            <span className="text-[#6B7280]">เงินปันผล (Yield)</span>
                            <span className="font-extrabold text-[#111111] tabular-nums">
                              {item.divYield ? `${item.divYield.toFixed(2)}%` : '-'}
                            </span>
                          </div>
                          <div className="py-1.5 flex justify-between">
                            <span className="text-[#6B7280]">เป้านักวิเคราะห์ 1 ปี</span>
                            <span
                              className={`font-extrabold tabular-nums ${
                                upside !== null && upside >= 0 ? 'text-[#00A83E]' : 'text-[#6B7280]'
                              }`}
                            >
                              {upside !== null ? `${upside >= 0 ? '+' : ''}${upside.toFixed(1)}%` : '-'}
                            </span>
                          </div>
                          <div className="py-1.5 flex justify-between">
                            <span className="text-[#6B7280]">RSI(14) • R:R</span>
                            <span className="font-extrabold text-[#111111] tabular-nums">
                              {item.signal.rsi14} • {item.signal.riskReward}x
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectAsset(item)}
                        className="w-full py-2.5 rounded-full bg-[#111111] hover:bg-[#222222] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span>ดูกราฟ & AI วิเคราะห์เต็ม</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: REAL-DATA DCA SIMULATOR (1Y–5Y)                          */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {subTab === 'DCA' && (
        <div className="space-y-4">
          {/* DCA Controls Card */}
          <div className="rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 space-y-4 shadow-[0_2px_12px_rgba(17,17,17,0.02)]">
            {/* Presets + Search */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {DCA_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDcaId(p.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition-all ${
                      dcaId === p.id
                        ? 'bg-[#5DF591] text-[#111111]'
                        : 'bg-[#F6F8FB] hover:bg-[#EAEFF5] text-[#4D5053] border border-[#E5EAF0]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[200px] flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-[#8C939D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dcaSearch}
                  onChange={(e) => {
                    setDcaSearch(e.target.value);
                    handleLiveSearch(e.target.value, setDcaSuggestions);
                  }}
                  placeholder="ค้นหาหุ้น/ETF ที่อยากลองออม..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[#F6F8FB] border border-[#E2E7EE] text-xs font-semibold text-[#111111] placeholder-[#9AA1AB]"
                />
                {dcaSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-2xl bg-white border border-[#E2E7EE] shadow-lg overflow-hidden">
                    {dcaSuggestions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setDcaId(s.id);
                          setDcaSearch('');
                          setDcaSuggestions([]);
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-[#F6F8FB] flex items-center justify-between text-xs cursor-pointer"
                      >
                        <div className="truncate">
                          <span className="font-extrabold text-[#111111]">{s.symbol}</span>
                          <span className="text-[#6B7280] ml-1.5">{s.name}</span>
                        </div>
                        <span className="text-[10px] font-bold text-[#00A83E]">เลือก</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Budget & Duration */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#F1F4F8]">
              <div>
                <label className="text-[11px] font-bold text-[#6B7280] flex items-center gap-1 mb-1.5">
                  <Coins className="w-3.5 h-3.5 text-[#00A83E]" />
                  เงินออมต่อเดือน (บาท)
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[2000, 5000, 10000, 20000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setDcaMonthly(amt)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${
                        dcaMonthly === amt
                          ? 'bg-[#111111] text-white'
                          : 'bg-[#F6F8FB] text-[#4D5053] border border-[#E5EAF0]'
                      }`}
                    >
                      ฿{amt.toLocaleString()}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={500}
                    step={500}
                    value={dcaMonthly}
                    onChange={(e) => setDcaMonthly(Math.max(500, Number(e.target.value) || 500))}
                    className="w-24 px-3 py-1 rounded-full bg-[#F6F8FB] border border-[#DCE3EC] text-xs font-extrabold text-[#111111] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#6B7280] flex items-center gap-1 mb-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#00A83E]" />
                  ระยะเวลาย้อนหลัง (ข้อมูลราคาจริงรายเดือน)
                </label>
                <div className="flex items-center gap-1.5">
                  {([1, 2, 3, 5] as const).map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setDcaYears(y)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${
                        dcaYears === y
                          ? 'bg-[#111111] text-white'
                          : 'bg-[#F6F8FB] text-[#4D5053] border border-[#E5EAF0]'
                      }`}
                    >
                      {y} ปี
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {loadingDca && !dcaResult ? (
            <div className="rounded-3xl bg-white border border-[#EAEEF4] py-16 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
              <Loader2 className="w-4 h-4 animate-spin text-[#00B843]" />
              <span>กำลังจำลองการออม DCA จากราคาปิดรายเดือนย้อนหลังจริง...</span>
            </div>
          ) : dcaResult ? (
            <div className="space-y-4">
              {/* 4 Clean KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-3xl bg-white border border-[#EAEEF4] p-4">
                  <div className="text-[11px] font-bold text-[#6B7280]">
                    เงินต้นออมสะสม ({dcaResult.monthsCount} เดือน)
                  </div>
                  <div className="text-xl font-black text-[#111111] mt-1 tabular-nums">
                    ฿{dcaResult.totalInvestedTHB.toLocaleString()}
                  </div>
                </div>

                <div className="rounded-3xl bg-white border border-[#EAEEF4] p-4">
                  <div className="text-[11px] font-bold text-[#6B7280]">มูลค่าพอร์ตปัจจุบัน</div>
                  <div className="text-xl font-black text-[#111111] mt-1 tabular-nums">
                    ฿{dcaResult.finalValueTHB.toLocaleString()}
                  </div>
                </div>

                <div
                  className={`rounded-3xl border p-4 ${
                    dcaResult.totalProfitTHB >= 0
                      ? 'bg-[#EEFCF3] border-[#BBF7D0]'
                      : 'bg-[#FFF0F2] border-[#FECDD3]'
                  }`}
                >
                  <div className="text-[11px] font-bold text-[#4D5053]">กำไร / ขาดทุนจริง</div>
                  <div
                    className={`text-xl font-black mt-1 tabular-nums ${
                      dcaResult.totalProfitTHB >= 0 ? 'text-[#008531]' : 'text-[#E11D48]'
                    }`}
                  >
                    {dcaResult.totalProfitTHB >= 0 ? '+' : ''}฿
                    {dcaResult.totalProfitTHB.toLocaleString()}
                  </div>
                  <div
                    className={`text-[11px] font-extrabold tabular-nums ${
                      dcaResult.totalProfitTHB >= 0 ? 'text-[#00A83E]' : 'text-[#E11D48]'
                    }`}
                  >
                    {formatPercent(dcaResult.totalReturnPct)} • เฉลี่ย {dcaResult.cagrPct.toFixed(1)}%/ปี
                  </div>
                </div>

                <div className="rounded-3xl bg-white border border-[#EAEEF4] p-4">
                  <div className="text-[11px] font-bold text-[#6B7280]">
                    จำนวนหุ้น & ต้นทุนเฉลี่ย
                  </div>
                  <div className="text-lg font-black text-[#111111] mt-1 tabular-nums">
                    {formatShares(dcaResult.totalShares)} หุ้น
                  </div>
                  <div className="text-[11px] font-semibold text-[#6B7280] tabular-nums">
                    ทุนเฉลี่ย {formatAssetPrice(dcaResult.avgCostNative, dcaResult.item)} (ปัจจุบัน{' '}
                    {formatAssetPrice(dcaResult.currentPrice, dcaResult.item)})
                  </div>
                </div>
              </div>

              {/* DCA Growth Chart */}
              {dcaResult.series.length >= 2 && (
                <div className="rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_12px_rgba(17,17,17,0.02)]">
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                    <div className="flex items-center gap-2.5">
                      <AssetLogoAvatar asset={dcaResult.item} />
                      <div>
                        <div className="text-sm font-black text-[#111111]">
                          กราฟเติบโต DCA: {dcaResult.item.symbol} ({dcaResult.years} ปี)
                        </div>
                        <div className="text-[11px] text-[#6B7280]">
                          เส้นเขียว = มูลค่าพอร์ตจริง • เส้นประเทา = เงินต้นที่ออมสะสม • Max Drawdown{' '}
                          <span className="text-[#E11D48] font-bold">
                            {dcaResult.maxDrawdownPct.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectAsset(dcaResult.item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F6F8FB] hover:bg-[#EAEFF5] border border-[#E2E7EE] text-xs font-extrabold text-[#111111] cursor-pointer"
                    >
                      <span>ดูรายละเอียด {dcaResult.item.symbol}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Hover info strip */}
                  {(() => {
                    const pt =
                      dcaHoverIdx !== null && dcaResult.series[dcaHoverIdx]
                        ? dcaResult.series[dcaHoverIdx]
                        : dcaResult.series[dcaResult.series.length - 1];
                    return (
                      <div className="flex items-center gap-4 flex-wrap text-xs mb-2 bg-[#F6F8FB] rounded-2xl px-3.5 py-2">
                        <span className="font-bold text-[#6B7280]">เดือน {pt.dateStr}</span>
                        <span className="font-extrabold text-[#111111] tabular-nums">
                          เงินต้น ฿{pt.investedTHB.toLocaleString()}
                        </span>
                        <span className="font-extrabold text-[#008531] tabular-nums">
                          มูลค่าพอร์ต ฿{pt.valueTHB.toLocaleString()}
                        </span>
                        <span
                          className={`font-extrabold tabular-nums ${
                            pt.pnlPct >= 0 ? 'text-[#00A83E]' : 'text-[#E11D48]'
                          }`}
                        >
                          ({formatPercent(pt.pnlPct)})
                        </span>
                      </div>
                    );
                  })()}

                  <div className="w-full h-56 relative">
                    {(() => {
                      const s = dcaResult.series;
                      const maxVal = Math.max(
                        ...s.map((p) => Math.max(p.valueTHB, p.investedTHB)),
                        1
                      );
                      const valPath = s
                        .map((p, i) => {
                          const x = (i / (s.length - 1)) * 600;
                          const y = 195 - (p.valueTHB / maxVal) * 180;
                          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ');
                      const areaPath = `${valPath} L600,195 L0,195 Z`;
                      const invPath = s
                        .map((p, i) => {
                          const x = (i / (s.length - 1)) * 600;
                          const y = 195 - (p.investedTHB / maxVal) * 180;
                          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ');

                      return (
                        <svg
                          viewBox="0 0 600 200"
                          preserveAspectRatio="none"
                          className="w-full h-full overflow-visible"
                          onMouseLeave={() => setDcaHoverIdx(null)}
                          onMouseMove={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                            setDcaHoverIdx(Math.round(ratio * (s.length - 1)));
                          }}
                        >
                          <defs>
                            <linearGradient id="dcaFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#5DF591" stopOpacity="0.45" />
                              <stop offset="100%" stopColor="#5DF591" stopOpacity="0.02" />
                            </linearGradient>
                          </defs>
                          <path d={areaPath} fill="url(#dcaFill)" />
                          <path
                            d={invPath}
                            fill="none"
                            stroke="#94A3B8"
                            strokeWidth="2"
                            strokeDasharray="5 4"
                          />
                          <path
                            d={valPath}
                            fill="none"
                            stroke="#00B843"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {dcaHoverIdx !== null && (
                            <line
                              x1={(dcaHoverIdx / (s.length - 1)) * 600}
                              y1="5"
                              x2={(dcaHoverIdx / (s.length - 1)) * 600}
                              y2="195"
                              stroke="#64748B"
                              strokeDasharray="3 3"
                              strokeWidth="1"
                            />
                          )}
                        </svg>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
