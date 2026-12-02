import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Upload,
  PlusCircle,
  TrendingUp,
  TrendingDown,
  Wallet,
  PieChart,
  Receipt,
  Sparkles,
  Trash2,
  X,
  CheckCircle2,
  Loader2,
  Image as ImageIcon,
  ArrowUpRight,
  Coins,
  Calendar,
} from 'lucide-react';
import {
  PortfolioTrade,
  SlipParseResult,
  TradeSide,
  UniverseAssetItem,
} from '../types';
import { computePortfolioSummary } from '../utils/portfolioEngine';
import { AssetLogoAvatar, PriceFlashSpan } from './SignalScannerView';
import { MiniScoreRing } from './VisualWidgets';
import { formatCurrency, formatPercent, formatShares } from '../utils/format';
import { apiFetch } from '../engine/apiFetch';
import { parseSlipOnDeviceOffline } from '../engine/onDeviceSlipOcr';

interface PortfolioHealthReport {
  generatedAt: string;
  healthScore: number;
  gradeBadge: string;
  summaryThai: string;
  metrics: {
    numPositions: number;
    totalValueTHB: number;
    maxPositionSymbol: string;
    maxPositionPct: number;
    topSector: string;
    topSectorPct: number;
    usdPct: number;
    thbPct: number;
    annualNetDividendTHB: number;
    monthlyAvgDividendTHB: number;
  };
  sectors: Array<{ sector: string; valueTHB: number; pct: number }>;
  recommendations: string[];
  positionAlerts: Array<{
    symbol: string;
    assetId: string;
    level: 'GOOD' | 'WARN' | 'RISK';
    tag: string;
    message: string;
  }>;
  dividendCalendar: Array<{ month: string; amountTHB: number }>;
  dividendContributors: Array<{ symbol: string; divYield: number; annualNetTHB: number }>;
  upcomingEvents: Array<{
    type: 'EARNINGS' | 'XD';
    symbol: string;
    assetId: string;
    name: string;
    source: 'PORTFOLIO' | 'WATCHLIST';
    ts: number;
    dateThai: string;
    daysUntil: number;
    detail: string;
  }>;
}

interface PortfolioViewProps {
  trades: PortfolioTrade[];
  liveAssetMap: Record<string, UniverseAssetItem>;
  usdThbRate: number;
  watchlist?: string[];
  geminiApiKey?: string;
  onSaveGeminiKey: (key: string) => void;
  onAddTrade: (trade: Omit<PortfolioTrade, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteTrade: (id: string) => Promise<void>;
  onSelectAsset: (asset: UniverseAssetItem) => void;
}

const ALLOCATION_COLORS = [
  '#00C853',
  '#0EA5E9',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#14B8A6',
  '#64748B',
];

async function compressImageToThumbnail(file: File, maxDim = 360): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          resolve(String(reader.result || ''));
        }
      };
      img.onerror = () => resolve('');
      img.src = String(reader.result || '');
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  trades,
  liveAssetMap,
  usdThbRate,
  watchlist = [],
  onAddTrade,
  onDeleteTrade,
  onSelectAsset,
}) => {
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [previewSlipUrl, setPreviewSlipUrl] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'HOLDINGS' | 'HEALTH' | 'CALENDAR' | 'LEDGER'>('HOLDINGS');
  const [healthReport, setHealthReport] = useState<PortfolioHealthReport | null>(null);
  const [loadingHealth, setLoadingHealth] = useState<boolean>(false);

  // Slip modal form states (100% Standalone On-Device OCR — ZERO API key!)
  const [slipDataUrl, setSlipDataUrl] = useState<string>('');
  const [slipThumb, setSlipThumb] = useState<string>('');
  const [parsingSlip, setParsingSlip] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<number>(0);
  const [ocrStatusText, setOcrStatusText] = useState<string>('AI กำลังสแกนสลิปบนเครื่อง...');
  const [parseMessage, setParseMessage] = useState<string | null>(null);

  const [symbol, setSymbol] = useState('');
  const [assetId, setAssetId] = useState('');
  const [assetName, setAssetName] = useState('');
  const [side, setSide] = useState<TradeSide>('BUY');
  const [shares, setShares] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'THB'>('USD');
  const [fee, setFee] = useState('0');
  const [fxRateInput, setFxRateInput] = useState(String(usdThbRate.toFixed(2)));
  const [tradeDate, setTradeDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [sourceMode, setSourceMode] = useState<'SLIP_AI' | 'MANUAL'>('MANUAL');
  const [savingTrade, setSavingTrade] = useState(false);
  const [symbolSuggestions, setSymbolSuggestions] = useState<UniverseAssetItem[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const summary = useMemo(
    () => computePortfolioSummary(trades, liveAssetMap, usdThbRate),
    [trades, liveAssetMap, usdThbRate]
  );

  const healthSig = useMemo(
    () =>
      `${summary.holdings.map((h) => `${h.assetId}:${Math.round(h.marketValueTHB)}`).join('|')}__${watchlist.join(',')}`,
    [summary.holdings, watchlist]
  );

  useEffect(() => {
    let cancelled = false;
    setLoadingHealth(true);
    apiFetch('/api/universe/portfolio-health', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        holdings: summary.holdings.map((h) => ({
          assetId: h.assetId,
          symbol: h.symbol,
          name: h.name,
          currency: h.currency,
          valueTHB: h.marketValueTHB,
          pnlPct: h.unrealizedPnlPct,
          price: h.livePrice,
        })),
        watchlistIds: watchlist,
        usdThbRate,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json && !json.error) setHealthReport(json);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingHealth(false);
      });
    return () => {
      cancelled = true;
    };
  }, [healthSig]); // eslint-disable-line react-hooks/exhaustive-deps

  const resetModalForm = () => {
    setSlipDataUrl('');
    setSlipThumb('');
    setParseMessage(null);
    setOcrProgress(0);
    setSymbol('');
    setAssetId('');
    setAssetName('');
    setSide('BUY');
    setShares('');
    setPrice('');
    setCurrency('USD');
    setFee('0');
    setFxRateInput(String(usdThbRate.toFixed(2)));
    setTradeDate(new Date().toISOString().slice(0, 10));
    setNote('');
    setSourceMode('MANUAL');
    setSymbolSuggestions([]);
  };

  const openModal = (triggerFilePicker = false) => {
    resetModalForm();
    setShowUploadModal(true);
    if (triggerFilePicker) {
      setTimeout(() => fileInputRef.current?.click(), 120);
    }
  };

  const runOnDeviceSlipParse = async (dataUrl: string) => {
    setParsingSlip(true);
    setParseMessage(null);
    setOcrProgress(8);
    setOcrStatusText('AI กำลังเตรียมภาพและสแกนสลิปบนเครื่อง...');

    try {
      const p: SlipParseResult = await parseSlipOnDeviceOffline(dataUrl, (pct, msg) => {
        setOcrProgress(pct);
        setOcrStatusText(msg);
      });

      if (p.symbol) setSymbol(p.symbol);
      if (p.matchedAssetId) setAssetId(p.matchedAssetId);
      if (p.matchedName) setAssetName(p.matchedName);
      setSide(p.side);
      if (p.shares > 0) setShares(String(p.shares));
      if (p.price > 0) setPrice(String(p.price));
      setCurrency(p.currency);
      setFee(String(p.fee ?? 0));
      if (p.fxRate) setFxRateInput(String(p.fxRate));
      if (p.tradeDate) setTradeDate(p.tradeDate);
      if (p.rawNote) setNote(p.rawNote);
      setSourceMode('SLIP_AI');
      setParseMessage(
        p.confidence === 'HIGH'
          ? `AI อ่านสลิปบนเครื่องสำเร็จ (${p.symbol}) • กรอกอัตโนมัติครบถ้วน`
          : p.symbol || p.shares > 0 || p.price > 0
          ? `AI อ่านสลิปบนเครื่องแล้ว กรุณาตรวจเช็กตัวเลขอีกครั้งก่อนกดบันทึก`
          : 'สแกนภาพแล้วไม่พบตัวเลขชัดเจน กรุณาพิมพ์หรือแก้ไขในช่องด้านขวาได้เลยครับ'
      );
    } catch (err: any) {
      setParseMessage(err?.message || 'ไม่สามารถสแกนสลิปได้ กรุณากรอกข้อมูลด้านขวา');
    } finally {
      setParsingSlip(false);
    }
  };

  const handleFileSelected = async (file: File) => {
    if (!file) return;
    const [fullUrl, thumbUrl] = await Promise.all([
      fileToBase64(file),
      compressImageToThumbnail(file, 360),
    ]);
    setSlipDataUrl(fullUrl);
    setSlipThumb(thumbUrl);
    await runOnDeviceSlipParse(fullUrl);
  };

  const handleSymbolSearch = async (val: string) => {
    const clean = val.toUpperCase();
    setSymbol(clean);
    setAssetId('');
    if (clean.trim().length < 1) {
      setSymbolSuggestions([]);
      return;
    }
    try {
      const res = await apiFetch(
        `/api/universe/query?q=${encodeURIComponent(clean)}&limit=6`
      );
      const json = await res.json();
      if (Array.isArray(json.items)) {
        setSymbolSuggestions(json.items);
      }
    } catch {
      // ignore
    }
  };

  const handlePickSuggestion = (item: UniverseAssetItem) => {
    setSymbol(item.symbol);
    setAssetId(item.id);
    setAssetName(item.name);
    setCurrency(item.currency);
    if (!price) setPrice(String(item.price));
    setSymbolSuggestions([]);
  };

  const handleSaveTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const symClean = symbol.trim().toUpperCase();
    const sharesNum = parseFloat(shares);
    const priceNum = parseFloat(price);
    const feeNum = Math.max(0, parseFloat(fee) || 0);
    const fxNum = parseFloat(fxRateInput) || undefined;

    if (!symClean || !sharesNum || sharesNum <= 0 || !priceNum || priceNum <= 0) {
      setParseMessage('กรุณาระบุชื่อหุ้น จำนวนหุ้น และราคาต่อหุ้นให้ครบถ้วน');
      return;
    }

    setSavingTrade(true);
    try {
      await onAddTrade({
        assetId: assetId || symClean,
        symbol: symClean,
        assetName: assetName || symClean,
        side,
        shares: sharesNum,
        price: priceNum,
        currency,
        fee: feeNum,
        fxRate: fxNum,
        tradeDate,
        note: note.trim() || undefined,
        slipThumbnail: slipThumb || undefined,
        source: sourceMode,
      });
      setShowUploadModal(false);
    } finally {
      setSavingTrade(false);
    }
  };

  const isUnrealizedUp = summary.totalUnrealizedPnlTHB >= 0;
  const isTodayUp = summary.totalTodayPnlTHB >= 0;

  return (
    <div className="space-y-4 pb-14">
      {/* Hero Portfolio Summary Card with Graphic SVG Donut Allocation */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="rounded-3xl bg-white border border-[#EAEEF4] p-5 sm:p-6 shadow-[0_2px_16px_rgba(17,17,17,0.03)] space-y-5"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-5 items-center">
          <div className="space-y-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#009939] bg-[#E8FBF0] px-3 py-1 rounded-full mb-2">
                <Wallet className="w-3.5 h-3.5" />
                <span>พอร์ตการลงทุนของฉัน • เรียลไทม์</span>
              </div>
              <div className="flex items-baseline gap-3 flex-wrap">
                <PriceFlashSpan
                  price={summary.totalValueTHB}
                  className="text-3xl sm:text-4xl font-black text-[#111111] tracking-tight tabular-nums"
                >
                  {formatCurrency(summary.totalValueTHB, 'THB', 0, 0)}
                </PriceFlashSpan>
                {summary.totalCostTHB > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold px-3 py-1 rounded-full tabular-nums ${
                      isUnrealizedUp
                        ? 'bg-[#E8FBF0] text-[#009939]'
                        : 'bg-[#FFF0F2] text-[#E11D48]'
                    }`}
                  >
                    {isUnrealizedUp ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isUnrealizedUp ? '+' : ''}
                      {formatCurrency(summary.totalUnrealizedPnlTHB, 'THB', 0, 0)} (
                      {formatPercent(summary.totalUnrealizedPnlPct)})
                    </span>
                  </span>
                )}
              </div>
              <div className="text-xs text-[#64748B] font-semibold mt-1">
                เทียบเท่า ≈ {formatCurrency(summary.totalValueTHB / Math.max(1, usdThbRate), 'USD')} • เรทสด ฿{usdThbRate.toFixed(2)}/USD
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => openModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#5DF591] hover:bg-[#4BE880] text-[#111111] text-xs sm:text-sm font-extrabold shadow-xs transition cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>อัปโหลดสลิปซื้อขาย (AI อ่านอัตโนมัติ)</span>
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => openModal(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                <PlusCircle className="w-4 h-4 text-[#5DF591]" />
                <span>บันทึกซื้อ/ขายเอง</span>
              </motion.button>
            </div>
          </div>

          {/* Interactive SVG Donut Chart inside Hero Card */}
          {summary.holdings.length > 0 && (() => {
            const r = 50;
            const circ = 2 * Math.PI * r;
            let accPct = 0;
            return (
              <div className="rounded-3xl bg-[#FAFBFD] border border-[#EAEEF4] p-4 flex items-center gap-4">
                <div className="relative w-[132px] h-[132px] shrink-0 flex items-center justify-center">
                  <svg width="132" height="132" viewBox="0 0 132 132" className="-rotate-90 block">
                    <circle
                      cx="66"
                      cy="66"
                      r={r}
                      fill="none"
                      stroke="var(--kairo-svg-track)"
                      strokeWidth="16"
                    />
                    {summary.holdings.map((h, i) => {
                      const pct = Math.max(0.5, h.weightPct);
                      const segLen = (pct / 100) * circ;
                      const dashArray = `${Math.max(1.5, segLen - 1.5)} ${circ}`;
                      const dashOffset = -((accPct / 100) * circ);
                      accPct += pct;
                      return (
                        <circle
                          key={h.assetId}
                          cx="66"
                          cy="66"
                          r={r}
                          fill="none"
                          stroke={ALLOCATION_COLORS[i % ALLOCATION_COLORS.length]}
                          strokeWidth="16"
                          strokeDasharray={dashArray}
                          strokeDashoffset={dashOffset}
                        />
                      );
                    })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="text-lg font-black text-[#111111] tabular-nums leading-none">
                      {summary.holdings.length}
                    </span>
                    <span className="text-[10px] font-bold text-[#64748B] mt-0.5">สินทรัพย์</span>
                  </div>
                </div>

                <div className="space-y-1.5 min-w-[130px]">
                  {summary.holdings.slice(0, 5).map((h, i) => (
                    <div
                      key={h.assetId}
                      onClick={() => h.liveAsset && onSelectAsset(h.liveAsset)}
                      className={`flex items-center justify-between gap-3 text-xs ${
                        h.liveAsset ? 'cursor-pointer hover:opacity-80' : ''
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-[#111111] truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: ALLOCATION_COLORS[i % ALLOCATION_COLORS.length] }}
                        />
                        {h.symbol}
                      </span>
                      <span className="font-black text-[#64748B] tabular-nums shrink-0">
                        {h.weightPct.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                  {summary.holdings.length > 5 && (
                    <div className="text-[10px] font-bold text-[#64748B]">
                      +{summary.holdings.length - 5} รายการอื่น
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* 4 Key Brokerage KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#F6F8FB] border border-[#EAEEF4] p-3.5">
            <div className="text-[11px] font-bold text-[#64748B]">เงินลงทุนสุทธิ (Cost Basis)</div>
            <div className="text-lg font-black text-[#111111] mt-0.5 tabular-nums">
              {formatCurrency(summary.totalCostTHB, 'THB', 0, 0)}
            </div>
            <div className="text-[10px] text-[#64748B] mt-0.5">
              ค่าธรรมเนียมสะสม {formatCurrency(summary.totalFeesTHB, 'THB', 0, 0)}
            </div>
          </div>

          <div className="rounded-2xl bg-[#F6F8FB] border border-[#EAEEF4] p-3.5">
            <div className="text-[11px] font-bold text-[#64748B]">กำไร/ขาดทุนวันนี้ (Today)</div>
            <div
              className={`text-lg font-black mt-0.5 tabular-nums ${
                isTodayUp ? 'text-[#009939]' : 'text-[#E11D48]'
              }`}
            >
              {isTodayUp ? '+' : ''}
              {formatCurrency(summary.totalTodayPnlTHB, 'THB', 0, 0)}
            </div>
            <div className="text-[10px] text-[#64748B] mt-0.5 tabular-nums">
              {formatPercent(summary.totalTodayPnlPct)} จากราคาปิดเมื่อวาน
            </div>
          </div>

          <div className="rounded-2xl bg-[#F6F8FB] border border-[#EAEEF4] p-3.5">
            <div className="text-[11px] font-bold text-[#64748B]">กำไรที่ขายแล้ว (Realized)</div>
            <div
              className={`text-lg font-black mt-0.5 tabular-nums ${
                summary.totalRealizedPnlTHB >= 0 ? 'text-[#009939]' : 'text-[#E11D48]'
              }`}
            >
              {summary.totalRealizedPnlTHB >= 0 ? '+' : ''}
              {formatCurrency(summary.totalRealizedPnlTHB, 'THB', 0, 0)}
            </div>
            <div className="text-[10px] text-[#64748B] mt-0.5">
              คำนวณแบบ Weighted Avg Cost
            </div>
          </div>

          <div className="rounded-2xl bg-[#EEFCF3] border border-[#BBF7D0] p-3.5">
            <div className="text-[11px] font-bold text-[#008531] flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" />
              <span>ปันผลคาดการณ์ / ปี</span>
            </div>
            <div className="text-lg font-black text-[#111111] mt-0.5 tabular-nums">
              {formatCurrency(summary.estAnnualDividendTHB, 'THB', 0, 0)}
            </div>
            <div className="text-[10px] text-[#008531] mt-0.5">
              ≈ {formatCurrency(summary.estAnnualDividendTHB / 12, 'THB', 0, 0)} / เดือน
            </div>
          </div>
        </div>
      </motion.div>

      {/* Graphic Analytics Strip: Return Ranking Bars + Currency/Health Overview */}
      {summary.holdings.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Visual Performance Ranking Chart */}
          <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_14px_rgba(17,17,17,0.025)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-[#00B843]" />
                <h3 className="text-xs sm:text-sm font-black text-[#111111]">
                  กราฟผลตอบแทนรายสินทรัพย์ (P&L %)
                </h3>
              </div>
              <span className="text-[11px] font-bold text-[#64748B]">
                เรียงจากกำไรสูงสุด
              </span>
            </div>

            {(() => {
              const sorted = [...summary.holdings].sort(
                (a, b) => b.unrealizedPnlPct - a.unrealizedPnlPct
              );
              const maxAbs = Math.max(
                5,
                ...sorted.map((h) => Math.abs(h.unrealizedPnlPct))
              );
              return (
                <div className="space-y-2.5">
                  {sorted.slice(0, 6).map((h) => {
                    const isUp = h.unrealizedPnlPct >= 0;
                    const widthPct = Math.max(4, Math.min(100, (Math.abs(h.unrealizedPnlPct) / maxAbs) * 100));
                    return (
                      <div
                        key={h.assetId}
                        onClick={() => h.liveAsset && onSelectAsset(h.liveAsset)}
                        className={`space-y-1 ${h.liveAsset ? 'cursor-pointer hover:opacity-85' : ''}`}
                      >
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-black text-[#111111]">{h.symbol}</span>
                            <span className="text-[10.5px] font-bold text-[#64748B]">
                              {formatCurrency(h.marketValueTHB, 'THB', 0, 0)}
                            </span>
                          </div>
                          <span
                            className={`font-black ${isUp ? 'text-[#009939]' : 'text-[#E11D48]'}`}
                          >
                            {isUp ? '+' : ''}
                            {formatCurrency(h.unrealizedPnlTHB, 'THB', 0, 0)} ({formatPercent(h.unrealizedPnlPct)})
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-[#EAEFF5] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isUp ? 'bg-[#00C853]' : 'bg-[#EB3B5A]'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* Right: Currency Exposure & Quick AI Health Gauge */}
          <div className="lg:col-span-5 rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_14px_rgba(17,17,17,0.025)] flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-[#111111]">สัดส่วนสกุลเงินในพอร์ต</span>
                <span className="font-extrabold text-[#64748B] tabular-nums">
                  🇺🇸 {summary.usdExposurePct.toFixed(0)}% / 🇹🇭 {summary.thbExposurePct.toFixed(0)}%
                </span>
              </div>
              <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[#EAEFF5]">
                <div
                  className="h-full bg-[#0EA5E9] transition-all duration-500"
                  style={{ width: `${summary.usdExposurePct}%` }}
                />
                <div
                  className="h-full bg-[#5DF591] transition-all duration-500"
                  style={{ width: `${summary.thbExposurePct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10.5px] font-bold text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#0EA5E9]" />
                  สินทรัพย์ USD (สหรัฐฯ / ทอง)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#5DF591]" />
                  สินทรัพย์ THB (ไทย)
                </span>
              </div>
            </div>

            {healthReport && (
              <div
                onClick={() => setActiveSubTab('HEALTH')}
                className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:border-[#00C853]/50 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MiniScoreRing score={healthReport.healthScore} size={46} strokeWidth={4} />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-[#111111] truncate">
                      สุขภาพพอร์ต AI: {healthReport.gradeBadge}
                    </div>
                    <div className="text-[10.5px] font-medium text-[#64748B] truncate mt-0.5">
                      หุ้นใหญ่สุด {healthReport.metrics.maxPositionSymbol} ({healthReport.metrics.maxPositionPct}%)
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[#00B843] shrink-0" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tabs: Holdings | AI Health & Dividend | Earnings/XD Calendar | Slip Ledger */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex gap-1 bg-white p-1 rounded-full border border-[#EAEEF4] shadow-2xs overflow-x-auto no-scrollbar max-w-full">
          <button
            onClick={() => setActiveSubTab('HOLDINGS')}
            className={`px-3.5 py-2 rounded-full text-xs font-extrabold transition cursor-pointer shrink-0 ${
              activeSubTab === 'HOLDINGS'
                ? 'bg-[#111111] text-white'
                : 'text-[#6B7280] hover:text-[#111111]'
            }`}
          >
            หุ้นที่ถือ ({summary.holdings.length})
          </button>
          <button
            onClick={() => setActiveSubTab('HEALTH')}
            className={`px-3.5 py-2 rounded-full text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
              activeSubTab === 'HEALTH'
                ? 'bg-[#111111] text-white'
                : 'text-[#6B7280] hover:text-[#111111]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00C853]" />
            <span>AI สุขภาพพอร์ต & ปันผล</span>
          </button>
          <button
            onClick={() => setActiveSubTab('CALENDAR')}
            className={`px-3.5 py-2 rounded-full text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
              activeSubTab === 'CALENDAR'
                ? 'bg-[#111111] text-white'
                : 'text-[#6B7280] hover:text-[#111111]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>ปฏิทินงบ & XD</span>
            {healthReport && healthReport.upcomingEvents.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#5DF591] text-[#111111] text-[10px] font-black">
                {healthReport.upcomingEvents.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveSubTab('LEDGER')}
            className={`px-3.5 py-2 rounded-full text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
              activeSubTab === 'LEDGER'
                ? 'bg-[#111111] text-white'
                : 'text-[#6B7280] hover:text-[#111111]'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>สลิป ({trades.length})</span>
          </button>
        </div>
      </div>

      {/* Content Area */}
      {activeSubTab === 'HEALTH' ? (
        <div className="space-y-4">
          {loadingHealth && !healthReport ? (
            <div className="rounded-3xl bg-white border border-[#EAEEF4] py-14 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
              <Loader2 className="w-4 h-4 animate-spin text-[#00B843]" />
              <span>AI กำลังตรวจสุขภาพพอร์ตและความเสี่ยง...</span>
            </div>
          ) : healthReport ? (
            <>
              {/* AI Health Score & Summary */}
              <div className="rounded-3xl bg-white border border-[#EAEEF4] p-5 sm:p-6 shadow-[0_2px_14px_rgba(17,17,17,0.03)] space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#111111] text-[#5DF591] flex flex-col items-center justify-center shrink-0">
                      <span className="text-lg font-black leading-none tabular-nums">
                        {healthReport.healthScore}
                      </span>
                      <span className="text-[9px] font-bold opacity-80">/100</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-black text-[#111111]">
                          {healthReport.gradeBadge}
                        </h3>
                        <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#5DF591] text-[#111111]">
                          ✦ AI
                        </span>
                      </div>
                      <p className="text-xs text-[#4D5053] mt-0.5 leading-relaxed">
                        {healthReport.summaryThai}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 4 Clean Risk Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-2xl bg-[#F6F8FB] p-3">
                    <div className="text-[10px] font-bold text-[#6B7280]">สัดส่วนสกุลเงิน</div>
                    <div className="font-black text-[#111111] mt-0.5 tabular-nums">
                      USD {healthReport.metrics.usdPct}% / THB {healthReport.metrics.thbPct}%
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#F6F8FB] p-3">
                    <div className="text-[10px] font-bold text-[#6B7280]">หุ้นน้ำหนักสูงสุด</div>
                    <div className="font-black text-[#111111] mt-0.5 tabular-nums">
                      {healthReport.metrics.maxPositionSymbol || '-'} ({healthReport.metrics.maxPositionPct}%)
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#F6F8FB] p-3">
                    <div className="text-[10px] font-bold text-[#6B7280]">กลุ่มอุตสาหกรรมหลัก</div>
                    <div className="font-black text-[#111111] mt-0.5 truncate">
                      {healthReport.metrics.topSector} ({healthReport.metrics.topSectorPct}%)
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#EEFCF3] border border-[#BBF7D0] p-3">
                    <div className="text-[10px] font-bold text-[#008531]">คาดการณ์ปันผลสุทธิ/ปี</div>
                    <div className="font-black text-[#008531] mt-0.5 tabular-nums">
                      ฿{healthReport.metrics.annualNetDividendTHB.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* AI Recommendations */}
                {healthReport.recommendations.length > 0 && (
                  <div className="rounded-2xl bg-[#F6F8FB] p-3.5 space-y-1.5 text-xs">
                    <div className="font-extrabold text-[#111111]">💡 คำแนะนำจาก AI</div>
                    {healthReport.recommendations.map((rec, i) => (
                      <div key={i} className="text-[#4D5053] leading-relaxed">
                        • {rec}
                      </div>
                    ))}
                  </div>
                )}

                {/* Position Signals */}
                {healthReport.positionAlerts.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-[#111111]">
                      สัญญาณเทคนิคของหุ้นในพอร์ตตอนนี้
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {healthReport.positionAlerts.map((al, i) => (
                        <div
                          key={i}
                          className={`rounded-2xl border p-3 text-xs flex items-start gap-2 ${
                            al.level === 'GOOD'
                              ? 'bg-[#EEFCF3] border-[#BBF7D0]'
                              : al.level === 'WARN'
                              ? 'bg-[#FFF9EB] border-[#FDE68A]'
                              : 'bg-[#FFF0F2] border-[#FECDD3]'
                          }`}
                        >
                          <span className="font-black text-[10px] px-2 py-0.5 rounded-full bg-white text-[#111111] shrink-0">
                            {al.tag}
                          </span>
                          <span className="text-[#4D5053] leading-relaxed">{al.message}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 12-Month Expected Dividend Calendar */}
              <div className="rounded-3xl bg-white border border-[#EAEEF4] p-5 sm:p-6 shadow-[0_2px_14px_rgba(17,17,17,0.03)] space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-sm font-black text-[#111111]">
                      💰 ปฏิทินคาดการณ์เงินปันผลรายเดือน (หลังหักภาษี ณ ที่จ่าย)
                    </h3>
                    <p className="text-[11px] text-[#6B7280]">
                      เฉลี่ยเดือนละ ฿{healthReport.metrics.monthlyAvgDividendTHB.toLocaleString()} • รวมทั้งปี ฿
                      {healthReport.metrics.annualNetDividendTHB.toLocaleString()}
                    </p>
                  </div>
                </div>

                {(() => {
                  const maxDiv = Math.max(
                    ...healthReport.dividendCalendar.map((d) => d.amountTHB),
                    1
                  );
                  return (
                    <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-36 pt-4">
                      {healthReport.dividendCalendar.map((m) => {
                        const pctH = Math.max(6, Math.round((m.amountTHB / maxDiv) * 100));
                        return (
                          <div key={m.month} className="flex flex-col items-center gap-1 h-full justify-end">
                            {m.amountTHB > 0 && (
                              <span className="text-[9px] font-extrabold text-[#008531] tabular-nums">
                                ฿{m.amountTHB >= 1000 ? `${(m.amountTHB / 1000).toFixed(1)}k` : m.amountTHB}
                              </span>
                            )}
                            <div
                              className={`w-full rounded-t-xl transition-all ${
                                m.amountTHB > 0 ? 'bg-[#5DF591]' : 'bg-[#F1F4F9]'
                              }`}
                              style={{ height: `${m.amountTHB > 0 ? pctH : 8}%` }}
                            />
                            <span className="text-[10px] font-bold text-[#6B7280]">{m.month}</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {healthReport.dividendContributors.length > 0 && (
                  <div className="flex items-center flex-wrap gap-1.5 pt-2 border-t border-[#F1F4F8]">
                    <span className="text-[11px] font-bold text-[#6B7280]">หุ้นที่จ่ายปันผล:</span>
                    {healthReport.dividendContributors.map((dc) => (
                      <span
                        key={dc.symbol}
                        className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-[#F6F8FB] border border-[#E5EAF0] text-[#111111] tabular-nums"
                      >
                        {dc.symbol} ({dc.divYield}%) ≈ ฿{dc.annualNetTHB.toLocaleString()}/ปี
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      ) : activeSubTab === 'CALENDAR' ? (
        <div className="rounded-3xl bg-white border border-[#EAEEF4] p-5 sm:p-6 shadow-[0_2px_14px_rgba(17,17,17,0.03)] space-y-4">
          <div>
            <h3 className="text-base font-black text-[#111111]">
              📅 ปฏิทินงบออก (Earnings) & วันขึ้น XD
            </h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              รวมกำหนดการสำคัญเฉพาะหุ้นในพอร์ตและรายการโปรดของคุณ เรียงตามวันที่ใกล้ถึงที่สุด
            </p>
          </div>

          {!healthReport || healthReport.upcomingEvents.length === 0 ? (
            <div className="rounded-2xl bg-[#F6F8FB] p-8 text-center text-xs text-[#6B7280]">
              ยังไม่พบกำหนดการงบออกหรือวันขึ้น XD ใน 120 วันข้างหน้าสำหรับหุ้นในพอร์ต/รายการโปรดของคุณ
              <div className="mt-1 text-[11px]">
                (ลองกดดาว ⭐ หุ้นที่สนใจในหน้าสแกน หรือเพิ่มหุ้นเข้าพอร์ตเพื่อให้ปฏิทินติดตามอัตโนมัติ)
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F4F8]">
              {healthReport.upcomingEvents.map((ev, idx) => {
                const liveObj = liveAssetMap[ev.assetId] || liveAssetMap[ev.symbol];
                return (
                  <div
                    key={`${ev.type}-${ev.symbol}-${idx}`}
                    onClick={() => liveObj && onSelectAsset(liveObj)}
                    className={`py-3 flex items-center justify-between gap-3 flex-wrap ${
                      liveObj ? 'cursor-pointer hover:bg-[#FAFBFD] -mx-2 px-2 rounded-2xl transition-colors' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`px-2.5 py-1.5 rounded-2xl text-center min-w-[68px] shrink-0 ${
                          ev.type === 'XD'
                            ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
                            : 'bg-[#FFF9EB] text-[#B45309] border border-[#FDE68A]'
                        }`}
                      >
                        <div className="text-[10px] font-black">{ev.type === 'XD' ? 'XD ปันผล' : 'งบออก'}</div>
                        <div className="text-[11px] font-extrabold">{ev.dateThai}</div>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-black text-sm text-[#111111]">{ev.symbol}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              ev.source === 'PORTFOLIO'
                                ? 'bg-[#EEFCF3] text-[#008531]'
                                : 'bg-[#F3F5F8] text-[#6B7280]'
                            }`}
                          >
                            {ev.source === 'PORTFOLIO' ? 'ในพอร์ต' : 'รายการโปรด'}
                          </span>
                        </div>
                        <div className="text-xs text-[#6B7280] truncate">{ev.detail}</div>
                      </div>
                    </div>

                    <span
                      className={`text-xs font-extrabold px-3 py-1 rounded-full shrink-0 tabular-nums ${
                        ev.daysUntil <= 7
                          ? 'bg-[#FFE4E8] text-[#BE123C]'
                          : ev.daysUntil <= 21
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#F6F8FB] text-[#4D5053]'
                      }`}
                    >
                      {ev.daysUntil === 0
                        ? 'วันนี้!'
                        : ev.daysUntil === 1
                        ? 'พรุ่งนี้'
                        : `อีก ${ev.daysUntil} วัน`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeSubTab === 'HOLDINGS' ? (
        summary.holdings.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="rounded-3xl bg-white border border-dashed border-[#CFD8E3] p-10 text-center space-y-3"
          >
            <div className="w-14 h-14 rounded-full bg-[#E8FBF0] text-[#009939] flex items-center justify-center mx-auto">
              <Upload className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-[#111111]">
              ยังไม่มีสินทรัพย์ในพอร์ต — เริ่มต้นด้วยการอัปโหลดสลิปซื้อขาย
            </h3>
            <p className="text-xs text-[#6B7280] max-w-md mx-auto leading-relaxed">
              เมื่อคุณซื้อหรือขายหุ้น/สินทรัพย์แล้วนำสลิปมาอัปโหลดที่นี่ ระบบจะบันทึกเป็นฐานข้อมูล
              คำนวณต้นทุนเฉลี่ย และติดตามกำไร/ขาดทุนแบบเรียลไทม์ให้อัตโนมัติเมื่อซื้อเพิ่มในเดือนถัดไป
            </p>
            <div className="pt-2">
              <button
                onClick={() => openModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#5DF591] hover:bg-[#4BE880] text-[#111111] text-xs font-extrabold cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>อัปโหลดสลิปแรกของคุณ</span>
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {summary.holdings.map((h, idx) => {
              const pnlUp = h.unrealizedPnlTHB >= 0;
              const dayUp = h.changePercent >= 0;
              return (
                <motion.div
                  key={h.assetId}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: Math.min(idx * 0.04, 0.25) }}
                  whileHover={{ y: -3 }}
                  onClick={() => h.liveAsset && onSelectAsset(h.liveAsset)}
                  className={`rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_12px_rgba(17,17,17,0.03)] hover:shadow-[0_10px_24px_rgba(17,17,17,0.07)] transition-colors space-y-3 ${
                    h.liveAsset ? 'cursor-pointer' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {h.liveAsset ? (
                        <AssetLogoAvatar asset={h.liveAsset} />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-[#111111] text-[#5DF591] flex items-center justify-center font-black text-xs shrink-0">
                          {h.symbol.slice(0, 4)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-black text-base text-[#111111]">
                            {h.symbol}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F6F8FB] text-[#6B7280] border border-[#EAEEF4]">
                            {h.weightPct.toFixed(1)}% พอร์ต
                          </span>
                          {h.liveAsset && (
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#9AA1AB]" />
                          )}
                        </div>
                        <div className="text-[11px] text-[#6B7280] truncate">{h.name}</div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <PriceFlashSpan
                        price={h.livePrice}
                        className="text-base font-black text-[#111111] tabular-nums"
                      >
                        {formatCurrency(h.livePrice, h.currency)}
                      </PriceFlashSpan>
                      <div
                        className={`text-[11px] font-extrabold tabular-nums ${
                          dayUp ? 'text-[#00A83E]' : 'text-[#E11D48]'
                        }`}
                      >
                        วันนี้ {formatPercent(h.changePercent)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F6F8FB] p-3 text-xs">
                    <div>
                      <div className="text-[10px] text-[#7A8087]">ถืออยู่ / ต้นทุนเฉลี่ย</div>
                      <div className="font-extrabold text-[#111111] tabular-nums mt-0.5">
                        {formatShares(h.shares)} หุ้น
                      </div>
                      <div className="text-[10px] text-[#4D5053] tabular-nums">
                        ทุน {formatCurrency(h.avgCost, h.currency)}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] text-[#7A8087]">มูลค่าปัจจุบัน</div>
                      <div className="font-extrabold text-[#111111] tabular-nums mt-0.5">
                        {formatCurrency(h.marketValueTHB, 'THB', 0, 0)}
                      </div>
                      {h.currency === 'USD' && (
                        <div className="text-[10px] text-[#4D5053] tabular-nums">
                          {formatCurrency(h.marketValueNative, 'USD')}
                        </div>
                      )}
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] text-[#7A8087]">กำไร/ขาดทุน</div>
                      <div
                        className={`font-black tabular-nums mt-0.5 ${
                          pnlUp ? 'text-[#009939]' : 'text-[#E11D48]'
                        }`}
                      >
                        {pnlUp ? '+' : ''}
                        {formatCurrency(h.unrealizedPnlTHB, 'THB', 0, 0)}
                      </div>
                      <div
                        className={`text-[10px] font-extrabold tabular-nums ${
                          pnlUp ? 'text-[#009939]' : 'text-[#E11D48]'
                        }`}
                      >
                        {formatPercent(h.unrealizedPnlPct)}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )
      ) : (
        /* Slip & Transaction Ledger */
        <div className="rounded-3xl bg-white border border-[#EAEEF4] p-4 sm:p-5 shadow-[0_2px_12px_rgba(17,17,17,0.03)] space-y-3">
          {trades.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#6B7280]">
              ยังไม่มีประวัติสลิปที่บันทึกไว้
            </div>
          ) : (
            <div className="divide-y divide-[#F1F4F9]">
              {trades.map((tr) => {
                const isBuy = tr.side === 'BUY';
                const totalNative = tr.shares * tr.price + (isBuy ? tr.fee : -tr.fee);
                return (
                  <div
                    key={tr.id}
                    className="py-3 flex items-center justify-between gap-3 flex-wrap"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {tr.slipThumbnail ? (
                        <button
                          type="button"
                          onClick={() => setPreviewSlipUrl(tr.slipThumbnail || null)}
                          className="w-11 h-11 rounded-xl overflow-hidden border border-[#E2E7EE] shrink-0 cursor-pointer hover:opacity-80 transition"
                          title="คลิกเพื่อดูรูปสลิป"
                        >
                          <img
                            src={tr.slipThumbnail}
                            alt={tr.symbol}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-[#F6F8FB] border border-[#EAEEF4] flex items-center justify-center text-[#9AA1AB] shrink-0">
                          <Receipt className="w-5 h-5" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                              isBuy
                                ? 'bg-[#E8FBF0] text-[#009939]'
                                : 'bg-[#FFF0F2] text-[#E11D48]'
                            }`}
                          >
                            {isBuy ? 'ซื้อ (BUY)' : 'ขาย (SELL)'}
                          </span>
                          <span className="font-black text-sm text-[#111111]">
                            {tr.symbol}
                          </span>
                          {tr.source === 'SLIP_AI' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F3E8FF] text-[#7E22CE]">
                              สลิป AI
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6B7280] mt-0.5">
                          {tr.tradeDate} • {formatShares(tr.shares)} หุ้น @{' '}
                          {formatCurrency(tr.price, tr.currency)}
                          {tr.fee > 0 && ` • ค่าธรรมเนียม ${formatCurrency(tr.fee, tr.currency)}`}
                        </div>
                        {tr.note && (
                          <div className="text-[10px] text-[#8C939D] truncate max-w-md">
                            {tr.note}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="text-sm font-black text-[#111111] tabular-nums">
                          {formatCurrency(totalNative, tr.currency)}
                        </div>
                        {tr.currency === 'USD' && (
                          <div className="text-[10px] text-[#7A8087] tabular-nums">
                            ≈ {formatCurrency(totalNative * (tr.fxRate || usdThbRate), 'THB', 0, 0)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteTrade(tr.id)}
                        className="p-2 rounded-full hover:bg-[#FFF0F2] text-[#9AA1AB] hover:text-[#E11D48] transition cursor-pointer"
                        title="ลบรายการนี้"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Upload Slip & Add Trade Modal */}
      <AnimatePresence>
        {showUploadModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="w-full max-w-3xl rounded-3xl bg-white border border-[#EAEEF4] shadow-2xl overflow-hidden my-auto"
            >
              <div className="px-6 py-4 border-b border-[#EAEEF4] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#5DF591] text-[#111111] flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-[#111111]">
                      อัปโหลดสลิปซื้อขาย & บันทึกลงพอร์ต
                    </h3>
                    <p className="text-[11px] text-[#6B7280]">
                      ระบบจะอ่านข้อมูลจากสลิป กรอกอัตโนมัติ และคำนวณต้นทุนเฉลี่ยสะสมให้ทันที
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowUploadModal(false)}
                  className="p-2 rounded-full hover:bg-[#F6F8FB] text-[#6B7280] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-5 max-h-[80vh] overflow-y-auto">
                {/* Left: Slip Dropzone & Image Preview */}
                <div className="md:col-span-5 space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileSelected(f);
                    }}
                  />

                  {!slipDataUrl ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const f = e.dataTransfer.files?.[0];
                        if (f) handleFileSelected(f);
                      }}
                      className="h-64 rounded-2xl border-2 border-dashed border-[#CBD5E1] hover:border-[#00C853] bg-[#F6F8FB] flex flex-col items-center justify-center text-center p-5 cursor-pointer transition space-y-2"
                    >
                      <ImageIcon className="w-9 h-9 text-[#00B843]" />
                      <div className="text-xs font-extrabold text-[#111111]">
                        คลิกหรือลากรูปสลิปซื้อขายมาวางที่นี่
                      </div>
                      <div className="text-[11px] text-[#6B7280]">
                        รองรับสลิปซื้อ/ขายหุ้นสหรัฐฯ, ETF, หุ้นไทย, ทองคำ (PNG / JPG)
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="relative rounded-2xl overflow-hidden border border-[#EAEEF4] bg-[#F6F8FB]">
                        <img
                          src={slipDataUrl}
                          alt="Trade Slip"
                          className="w-full max-h-72 object-contain mx-auto"
                        />
                        {parsingSlip && (
                          <div className="absolute inset-0 bg-white/88 backdrop-blur-xs flex flex-col items-center justify-center gap-2.5 px-5">
                            <Loader2 className="w-6 h-6 animate-spin text-[#00B843]" />
                            <span className="text-xs font-extrabold text-[#111111] text-center">
                              {ocrStatusText}
                            </span>
                            <div className="w-full max-w-[180px] h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#00C853] transition-all duration-200"
                                style={{ width: `${Math.max(8, ocrProgress)}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full py-2 rounded-full bg-[#F6F8FB] hover:bg-[#EAEFF5] text-xs font-bold text-[#111111] cursor-pointer"
                      >
                        เปลี่ยนรูปสลิปใหม่
                      </button>
                    </div>
                  )}

                  {parseMessage && (
                    <div className="rounded-2xl bg-[#F6F8FB] border border-[#EAEEF4] px-3 py-2 text-[11px] font-semibold text-[#4D5053] flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#00B843] shrink-0 mt-0.5" />
                      <span>{parseMessage}</span>
                    </div>
                  )}
                </div>

                {/* Right: Editable Trade Form */}
                <form onSubmit={handleSaveTrade} className="md:col-span-7 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSide('BUY')}
                      className={`py-2.5 rounded-full text-xs font-black border transition cursor-pointer ${
                        side === 'BUY'
                          ? 'bg-[#5DF591] border-[#00C853] text-[#111111]'
                          : 'bg-[#F6F8FB] border-[#E2E7EE] text-[#6B7280]'
                      }`}
                    >
                      ซื้อ (BUY)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSide('SELL')}
                      className={`py-2.5 rounded-full text-xs font-black border transition cursor-pointer ${
                        side === 'SELL'
                          ? 'bg-[#FFE4E8] border-[#EB3B5A] text-[#BE123C]'
                          : 'bg-[#F6F8FB] border-[#E2E7EE] text-[#6B7280]'
                      }`}
                    >
                      ขาย (SELL)
                    </button>
                  </div>

                  <div className="relative">
                    <label className="text-[11px] font-bold text-[#6B7280] block mb-1">
                      ชื่อย่อหุ้น / ETF / ทองคำ
                    </label>
                    <input
                      type="text"
                      value={symbol}
                      onChange={(e) => handleSymbolSearch(e.target.value)}
                      placeholder="เช่น NVDA, AAPL, SCHD, PTT, XAUUSD"
                      required
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F6F8FB] border border-[#E2E7EE] text-sm font-black text-[#111111] uppercase focus:bg-white focus:border-[#111111]"
                    />
                    {symbolSuggestions.length > 0 && (
                      <div className="absolute z-20 left-0 right-0 mt-1 rounded-2xl bg-white border border-[#EAEEF4] shadow-xl divide-y divide-[#F1F4F9] max-h-44 overflow-y-auto">
                        {symbolSuggestions.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handlePickSuggestion(s)}
                            className="w-full px-3.5 py-2 text-left hover:bg-[#F6F8FB] flex items-center justify-between text-xs cursor-pointer"
                          >
                            <div>
                              <span className="font-black text-[#111111]">{s.symbol}</span>{' '}
                              <span className="text-[#6B7280]">{s.name}</span>
                            </div>
                            <span className="font-bold text-[#009939]">
                              {formatCurrency(s.price, s.currency)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-[#6B7280] block mb-1">
                        จำนวนหุ้น (Shares)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={shares}
                        onChange={(e) => setShares(e.target.value)}
                        placeholder="เช่น 1.5432"
                        required
                        className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F6F8FB] border border-[#E2E7EE] text-sm font-bold text-[#111111]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#6B7280] block mb-1">
                        ราคาต่อหุ้น ({currency})
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        placeholder="เช่น 145.50"
                        required
                        className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F6F8FB] border border-[#E2E7EE] text-sm font-bold text-[#111111]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-[#6B7280] block mb-1">
                        สกุลเงิน
                      </label>
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value as 'USD' | 'THB')}
                        className="w-full px-3 py-2.5 rounded-2xl bg-[#F6F8FB] border border-[#E2E7EE] text-xs font-extrabold text-[#111111]"
                      >
                        <option value="USD">USD ($)</option>
                        <option value="THB">THB (฿)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#6B7280] block mb-1">
                        ค่าธรรมเนียม
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={fee}
                        onChange={(e) => setFee(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-2xl bg-[#F6F8FB] border border-[#E2E7EE] text-xs font-bold text-[#111111]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#6B7280] block mb-1 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>วันที่</span>
                      </label>
                      <input
                        type="date"
                        value={tradeDate}
                        onChange={(e) => setTradeDate(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-2xl bg-[#F6F8FB] border border-[#E2E7EE] text-xs font-bold text-[#111111]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#6B7280] block mb-1">
                      หมายเหตุ / สรุปจากสลิป
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="เช่น ซื้อ DCA ประจำเดือน หรือแบ่งไม้เก็บแนวรับ"
                      className="w-full px-3.5 py-2 rounded-2xl bg-[#F6F8FB] border border-[#E2E7EE] text-xs text-[#111111]"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowUploadModal(false)}
                      className="px-4 py-2.5 rounded-full bg-[#F6F8FB] text-xs font-bold text-[#6B7280] cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={savingTrade}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#5DF591] hover:bg-[#4BE880] text-[#111111] text-xs sm:text-sm font-extrabold shadow-xs cursor-pointer disabled:opacity-60"
                    >
                      {savingTrade ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>บันทึกลงฐานข้อมูลพอร์ต</span>
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Slip Thumbnail Lightbox */}
      <AnimatePresence>
        {previewSlipUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewSlipUrl(null)}
            className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 cursor-pointer"
          >
            <img
              src={previewSlipUrl}
              alt="Slip preview"
              className="max-h-[85vh] max-w-full rounded-2xl shadow-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
