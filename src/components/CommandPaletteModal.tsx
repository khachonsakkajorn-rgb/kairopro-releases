import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  Clock,
  TrendingUp,
  Wallet,
  Scale,
  ArrowLeftRight,
  Sun,
  Moon,
  Settings,
  ArrowUpCircle,
  QrCode,
  CornerDownLeft,
  Loader2,
  X,
} from 'lucide-react';
import type { UniverseAssetItem } from '../types';
import type { RecentAssetEntry } from '../engine/appSettingsStore';
import { apiFetch } from '../engine/apiFetch';
import { formatAssetPrice, formatAssetSymbol, formatPercent } from '../utils/format';

interface QuickActionItem {
  id: string;
  label: string;
  sub: string;
  keywords: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  recents: RecentAssetEntry[];
  themeMode: 'light' | 'dark';
  onSelectAsset: (asset: UniverseAssetItem) => void;
  onSelectAssetById: (assetId: string) => void;
  onNavigateTab: (tab: 'STOCKS' | 'PORTFOLIO' | 'TOOLS' | 'FX') => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenUpdateModal: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  recents,
  themeMode,
  onSelectAsset,
  onSelectAssetById,
  onNavigateTab,
  onToggleTheme,
  onOpenSettings,
  onOpenUpdateModal,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [term, setTerm] = useState<string>('');
  const [results, setResults] = useState<UniverseAssetItem[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const quickActions: QuickActionItem[] = useMemo(
    () => [
      {
        id: 'go-stocks',
        label: 'ไปหน้าตลาด (Market Scanner)',
        sub: 'ดูราคาสด 12,690+ สินทรัพย์โลก',
        keywords: 'market stocks ตลาด หุ้น ทอง คริปโต',
        icon: <TrendingUp className="w-4 h-4 text-[#00A83E]" />,
        run: () => onNavigateTab('STOCKS'),
      },
      {
        id: 'go-portfolio',
        label: 'ไปหน้าพอร์ตลงทุน (Portfolio)',
        sub: 'ดูมูลค่าพอร์ต กำไร/ขาดทุน และสแกนสลิป',
        keywords: 'portfolio พอร์ต สลิป หุ้นที่ถือ',
        icon: <Wallet className="w-4 h-4 text-[#00A83E]" />,
        run: () => onNavigateTab('PORTFOLIO'),
      },
      {
        id: 'go-tools',
        label: 'ไปหน้าเทียบหุ้น & คำนวณ DCA',
        sub: 'เทียบสูงสุด 8 สินทรัพย์ + คำนวณปันผล/DRIP',
        keywords: 'compare dca tools เทียบ ปันผล',
        icon: <Scale className="w-4 h-4 text-[#0284C7]" />,
        run: () => onNavigateTab('TOOLS'),
      },
      {
        id: 'go-fx',
        label: 'ไปหน้าแลกเงิน 14 สกุล (FX Timing)',
        sub: 'เช็กจังหวะแลกเงินบาท-ดอลลาร์-เยน-ยูโร',
        keywords: 'fx forex exchange แลกเงิน บาท เยน ดอลลาร์',
        icon: <ArrowLeftRight className="w-4 h-4 text-[#D97706]" />,
        run: () => onNavigateTab('FX'),
      },
      {
        id: 'toggle-theme',
        label: themeMode === 'dark' ? 'สลับเป็นธีมสว่าง (กลางวัน)' : 'สลับเป็นธีมมืด (กลางคืน)',
        sub: 'เปลี่ยนสีหน้าจอทั้งแอปทันที',
        keywords: 'theme dark light ธีม มืด ขาว สว่าง',
        icon:
          themeMode === 'dark' ? (
            <Sun className="w-4 h-4 text-[#F59E0B]" />
          ) : (
            <Moon className="w-4 h-4 text-[#64748B]" />
          ),
        run: onToggleTheme,
      },
      {
        id: 'open-settings',
        label: 'เปิดศูนย์ตั้งค่า & ย้ายข้อมูลข้ามเครื่อง (QR)',
        sub: 'ปรับขนาดตัวอักษร, ซ่อนยอดเงิน, QR ซิงก์ไปมือถือ',
        keywords: 'settings font qr sync privacy ตั้งค่า ขนาดตัวอักษร ย้ายข้อมูล',
        icon: <Settings className="w-4 h-4 text-[#475569]" />,
        run: onOpenSettings,
      },
      {
        id: 'open-update',
        label: 'ตรวจสอบอัปเดตซอฟต์แวร์ KairoPro',
        sub: 'เช็กเวอร์ชันล่าสุดและติดตั้งอัตโนมัติ',
        keywords: 'update version อัปเดต เวอร์ชัน',
        icon: <ArrowUpCircle className="w-4 h-4 text-[#00A83E]" />,
        run: onOpenUpdateModal,
      },
    ],
    [themeMode, onNavigateTab, onToggleTheme, onOpenSettings, onOpenUpdateModal]
  );

  useEffect(() => {
    if (!open) {
      setTerm('');
      setResults([]);
      setActiveIndex(0);
      return;
    }
    const id = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(id);
  }, [open]);

  // Live debounced search across all 12,690+ real assets
  useEffect(() => {
    const q = term.trim();
    if (!open || q.length < 1) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(() => {
      apiFetch(`/api/universe/query?category=ALL&q=${encodeURIComponent(q)}&limit=8`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!cancelled && Array.isArray(j?.items)) {
            setResults(j.items.slice(0, 8));
            setActiveIndex(0);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 140);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [open, term]);

  const filteredActions = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (!q) return quickActions;
    return quickActions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.sub.toLowerCase().includes(q) ||
        a.keywords.toLowerCase().includes(q)
    );
  }, [term, quickActions]);

  type FlatEntry =
    | { kind: 'ASSET'; asset: UniverseAssetItem }
    | { kind: 'RECENT'; recent: RecentAssetEntry }
    | { kind: 'ACTION'; action: QuickActionItem };

  const flatEntries: FlatEntry[] = useMemo(() => {
    const list: FlatEntry[] = [];
    if (term.trim()) {
      for (const a of results) list.push({ kind: 'ASSET', asset: a });
      for (const act of filteredActions) list.push({ kind: 'ACTION', action: act });
    } else {
      for (const rec of recents) list.push({ kind: 'RECENT', recent: rec });
      for (const act of quickActions) list.push({ kind: 'ACTION', action: act });
    }
    return list;
  }, [term, results, filteredActions, recents, quickActions]);

  const executeEntry = (entry: FlatEntry) => {
    onClose();
    if (entry.kind === 'ASSET') onSelectAsset(entry.asset);
    else if (entry.kind === 'RECENT') onSelectAssetById(entry.recent.id);
    else entry.action.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (flatEntries.length > 0 ? (i + 1) % flatEntries.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) =>
        flatEntries.length > 0 ? (i - 1 + flatEntries.length) % flatEntries.length : 0
      );
    } else if (e.key === 'Enter' && flatEntries[activeIndex]) {
      e.preventDefault();
      executeEntry(flatEntries[activeIndex]);
    }
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-3 sm:px-4"
        onKeyDown={handleKeyDown}
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-xs"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: -8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: -8 }}
          transition={{ duration: 0.14 }}
          className="relative z-10 w-full max-w-xl max-h-[72dvh] flex flex-col rounded-3xl bg-white border border-[#E2E8F0] shadow-[0_28px_70px_rgba(15,23,42,0.28)] overflow-hidden"
        >
          {/* Spotlight Input */}
          <div className="shrink-0 flex items-center gap-3 px-4 py-3.5 border-b border-[#F1F5F9]">
            {searching ? (
              <Loader2 className="w-5 h-5 text-[#00B843] animate-spin shrink-0" />
            ) : (
              <Search className="w-5 h-5 text-[#64748B] shrink-0" />
            )}
            <input
              ref={inputRef}
              type="text"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="ค้นหาสินทรัพย์ (NVDA, ทอง, PTT, BTC, EURUSD) หรือพิมพ์คำสั่ง..."
              className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-[#111111] placeholder:text-[#94A3B8] focus:outline-none"
            />
            {term && (
              <button
                type="button"
                onClick={() => setTerm('')}
                className="p-1 rounded-full hover:bg-[#F4F6FA] text-[#94A3B8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-lg bg-[#F4F6FA] border border-[#E2E8F0] text-[10px] font-extrabold text-[#64748B]">
              ESC
            </kbd>
          </div>

          {/* Results & Quick Actions */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
            {!term.trim() && recents.length > 0 && (
              <div className="px-3 pt-1.5 pb-1 text-[10px] font-black uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                <Clock className="w-3 h-3" />
                <span>เปิดดูล่าสุด ({recents.length})</span>
              </div>
            )}

            {flatEntries.length === 0 ? (
              <div className="py-10 text-center text-xs font-semibold text-[#94A3B8]">
                {searching ? 'กำลังค้นหาจากตลาดโลก...' : 'ไม่พบสินทรัพย์หรือคำสั่งที่ตรงกัน'}
              </div>
            ) : (
              flatEntries.map((entry, idx) => {
                const isActive = idx === activeIndex;
                const showActionDivider =
                  entry.kind === 'ACTION' &&
                  (idx === 0 || flatEntries[idx - 1].kind !== 'ACTION');

                return (
                  <React.Fragment key={idx}>
                    {showActionDivider && (
                      <div className="px-3 pt-2 pb-1 text-[10px] font-black uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                        <QrCode className="w-3 h-3" />
                        <span>คำสั่งด่วน</span>
                      </div>
                    )}

                    {entry.kind === 'ASSET' ? (
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeEntry(entry)}
                        className={`w-full px-3 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                          isActive ? 'bg-[#F4F6FA]' : 'hover:bg-[#FAFBFD]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-[#111111]">
                              {formatAssetSymbol(entry.asset.symbol, entry.asset.category)}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#EEF2F7] text-[#64748B]">
                              {entry.asset.category}
                            </span>
                          </div>
                          <div className="text-[11px] font-medium text-[#64748B] truncate mt-0.5">
                            {entry.asset.name}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-xs font-black text-[#111111]">
                            {formatAssetPrice(entry.asset.price, entry.asset)}
                          </div>
                          <div
                            className={`text-[10px] font-extrabold ${
                              entry.asset.changePercent >= 0 ? 'text-[#00A83E]' : 'text-[#E11D48]'
                            }`}
                          >
                            {formatPercent(entry.asset.changePercent)}
                          </div>
                        </div>
                      </button>
                    ) : entry.kind === 'RECENT' ? (
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeEntry(entry)}
                        className={`w-full px-3 py-2 rounded-2xl flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                          isActive ? 'bg-[#F4F6FA]' : 'hover:bg-[#FAFBFD]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Clock className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                          <div className="min-w-0">
                            <span className="text-xs font-black text-[#111111] mr-2">
                              {formatAssetSymbol(entry.recent.symbol, entry.recent.category)}
                            </span>
                            <span className="text-[11px] font-medium text-[#64748B] truncate">
                              {entry.recent.name}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-extrabold tabular-nums shrink-0 ${
                            entry.recent.changePercent >= 0 ? 'text-[#00A83E]' : 'text-[#E11D48]'
                          }`}
                        >
                          {formatPercent(entry.recent.changePercent)}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeEntry(entry)}
                        className={`w-full px-3 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                          isActive ? 'bg-[#F4F6FA]' : 'hover:bg-[#FAFBFD]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-white border border-[#EAEEF4] flex items-center justify-center shrink-0">
                            {entry.action.icon}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-[#111111] truncate">
                              {entry.action.label}
                            </div>
                            <div className="text-[10px] font-medium text-[#64748B] truncate">
                              {entry.action.sub}
                            </div>
                          </div>
                        </div>
                        {isActive && <CornerDownLeft className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />}
                      </button>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </div>

          {/* Footer Hint */}
          <div className="shrink-0 px-4 py-2 border-t border-[#F1F5F9] flex items-center justify-between text-[10px] font-bold text-[#94A3B8]">
            <span>ใช้ลูกศร ↑↓ เลือก • Enter เพื่อเปิด</span>
            <span>คีย์ลัด ⌘K / Ctrl+K ได้ทุกหน้า</span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
