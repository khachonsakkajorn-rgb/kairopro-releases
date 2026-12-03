import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import QRCode from 'qrcode';
import {
  X,
  Settings,
  Type,
  Sun,
  Moon,
  Zap,
  BatteryCharging,
  EyeOff,
  Eye,
  Volume2,
  VolumeX,
  QrCode,
  Copy,
  Check,
  Download,
  Upload,
  Trash2,
  ShieldCheck,
  AlertCircle,
  Banknote,
  Laptop,
} from 'lucide-react';
import type { PortfolioTrade, UserGuidePrefs } from '../types';
import {
  type AppRuntimeSettings,
  type FontScaleOption,
  type SyncedBundleData,
  decodeKairoSyncCode,
  encodeKairoSyncCode,
  parseFullBackupJson,
} from '../engine/appSettingsStore';

interface AppSettingsModalProps {
  open: boolean;
  initialTab?: 'GENERAL' | 'SYNC';
  onClose: () => void;
  settings: AppRuntimeSettings;
  onUpdateSettings: (patch: Partial<AppRuntimeSettings>) => void;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  prefs: UserGuidePrefs;
  trades: PortfolioTrade[];
  onImportSyncedPrefs: (data: SyncedBundleData) => void;
}

export const AppSettingsModal: React.FC<AppSettingsModalProps> = ({
  open,
  initialTab = 'GENERAL',
  onClose,
  settings,
  onUpdateSettings,
  themeMode,
  onToggleTheme,
  prefs,
  trades,
  onImportSyncedPrefs,
}) => {
  const [tab, setTab] = useState<'GENERAL' | 'SYNC'>(initialTab);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrTooLarge, setQrTooLarge] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [importInput, setImportInput] = useState<string>('');
  const [importFeedback, setImportFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);
  const [cacheClearedMsg, setCacheClearedMsg] = useState<boolean>(false);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const isDesktop = Boolean(window.kairoDesktop?.isDesktop);
  const [desktopPrefs, setDesktopPrefs] = useState<{
    closeToTray: boolean;
    openAtLogin: boolean;
  }>({ closeToTray: true, openAtLogin: false });

  useEffect(() => {
    if (!open || !isDesktop || !window.kairoDesktop?.getDesktopPrefs) return;
    window.kairoDesktop
      .getDesktopPrefs()
      .then((p) => {
        if (p) setDesktopPrefs({ closeToTray: p.closeToTray, openAtLogin: p.openAtLogin });
      })
      .catch(() => {});
  }, [open, isDesktop]);

  const handleToggleDesktopPref = async (key: 'closeToTray' | 'openAtLogin') => {
    if (!window.kairoDesktop?.setDesktopPrefs) return;
    const nextVal = !desktopPrefs[key];
    setDesktopPrefs((prev) => ({ ...prev, [key]: nextVal }));
    try {
      const saved = await window.kairoDesktop.setDesktopPrefs({ [key]: nextVal });
      if (saved) {
        setDesktopPrefs({ closeToTray: saved.closeToTray, openAtLogin: saved.openAtLogin });
      }
    } catch {
      // ignore
    }
  };

  const handleExportFullJson = () => {
    const bundle = {
      appName: 'KairoPro',
      exportedAt: new Date().toISOString(),
      watchlist: prefs.watchlist || [],
      costNotes: prefs.costNotes || {},
      assetMemos: prefs.assetMemos || {},
      alerts: prefs.alerts || [],
      trades: trades || [],
      settings,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KairoPro-Full-Backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setImportFeedback({
      type: 'ok',
      msg: `บันทึกไฟล์สำรองทั้งแอปแล้ว (${trades.length} เทรด • ${prefs.watchlist.length} รายการโปรด)`,
    });
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = parseFullBackupJson(text);
      if (!res.ok) {
        setImportFeedback({ type: 'err', msg: res.error });
        return;
      }
      onImportSyncedPrefs(res.data);
      setImportFeedback({
        type: 'ok',
        msg: `กู้ข้อมูลจากไฟล์สำเร็จ! พอร์ต ${res.counts.trades} รายการ • รายการโปรด ${res.counts.watchlist} ตัว`,
      });
    } catch {
      setImportFeedback({ type: 'err', msg: 'ไม่สามารถอ่านไฟล์สำรองได้' });
    }
  };

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const syncCode = useMemo(
    () => (open ? encodeKairoSyncCode(prefs, trades) : ''),
    [open, prefs, trades]
  );

  useEffect(() => {
    if (!open || tab !== 'SYNC' || !syncCode) return;
    if (syncCode.length > 2400) {
      setQrDataUrl('');
      setQrTooLarge(true);
      return;
    }
    setQrTooLarge(false);
    QRCode.toDataURL(syncCode, {
      width: 210,
      margin: 1,
      color: { dark: '#111111', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [open, tab, syncCode]);

  const parsedPreview = useMemo(() => {
    if (!importInput.trim()) return null;
    return decodeKairoSyncCode(importInput);
  }, [importInput]);

  if (!open) return null;

  const handleCopySyncCode = () => {
    navigator.clipboard?.writeText(syncCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleApplyImport = () => {
    const res = decodeKairoSyncCode(importInput);
    if (!res.ok) {
      setImportFeedback({ type: 'err', msg: res.error });
      return;
    }
    onImportSyncedPrefs(res.data);
    setImportFeedback({
      type: 'ok',
      msg: `นำเข้าสำเร็จ! พอร์ต ${res.counts.trades} รายการ • รายการโปรด ${res.counts.watchlist} ตัว • แจ้งเตือน ${res.counts.alerts} จุด`,
    });
    setImportInput('');
  };

  const handleClearTempCache = () => {
    try {
      const keep = new Set([
        'kairo_theme_mode',
        'kairo_app_settings_v1',
        'kairo_recent_assets_v1',
        'kairo_locked_ai_plans_v2',
        'dime_guide_prefs_v2',
        'dime_active_tab_v1',
        'dime_selected_fx_v1',
        'kairopro_update_feed_url_v1',
      ]);
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && !keep.has(k)) localStorage.removeItem(k);
      }
    } catch {
      // ignore
    }
    setCacheClearedMsg(true);
    setTimeout(() => setCacheClearedMsg(false), 2600);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-xs"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.16 }}
          className="relative z-10 w-full max-w-lg max-h-[min(86dvh,660px)] flex flex-col rounded-3xl bg-white border border-[#E2E8F0] shadow-[0_24px_60px_rgba(15,23,42,0.22)] overflow-hidden"
        >
          {/* Fixed Header */}
          <div className="shrink-0 px-5 py-4 border-b border-[#F1F5F9] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-[#111111] text-[#5DF591] flex items-center justify-center shrink-0">
                <Settings className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-black text-[#111111] leading-tight">
                  ศูนย์ตั้งค่า & ย้ายข้อมูล
                </h2>
                <p className="text-[11px] font-semibold text-[#64748B]">
                  ปรับขนาดตัวอักษร ความเป็นส่วนตัว และซิงก์ข้ามเครื่องบนเครื่อง 100%
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างตั้งค่า"
              className="w-8 h-8 rounded-full bg-[#F4F6FA] hover:bg-[#EAEFF5] text-[#475569] flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 2-Tab Switcher */}
          <div className="shrink-0 px-5 pt-3 pb-2">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#F4F6FA] border border-[#EAEEF4]">
              <button
                type="button"
                onClick={() => setTab('GENERAL')}
                className={`py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  tab === 'GENERAL'
                    ? 'bg-[#111111] text-white shadow-xs'
                    : 'text-[#64748B] hover:text-[#111111]'
                }`}
              >
                ตั้งค่าแอป & ตัวอักษร
              </button>
              <button
                type="button"
                onClick={() => setTab('SYNC')}
                className={`py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  tab === 'SYNC'
                    ? 'bg-[#111111] text-white shadow-xs'
                    : 'text-[#64748B] hover:text-[#111111]'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>ย้ายพอร์ตไปมือถือ (QR)</span>
              </button>
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3 space-y-3.5">
            {tab === 'GENERAL' ? (
              <>
                {/* Font Scale */}
                <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-black text-[#111111]">
                      <Type className="w-4 h-4 text-[#00A83E]" />
                      ขนาดตัวอักษรทั้งแอป
                    </span>
                    <span className="text-[11px] font-bold text-[#64748B]">
                      {settings.fontScale === 'xlarge'
                        ? 'ใหญ่มาก (115%)'
                        : settings.fontScale === 'large'
                        ? 'ใหญ่สบายตา (107%)'
                        : 'มาตรฐาน (100%)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'normal', label: 'ปกติ', sub: '100%' },
                        { id: 'large', label: 'ใหญ่', sub: '107%' },
                        { id: 'xlarge', label: 'ใหญ่มาก', sub: '115%' },
                      ] as { id: FontScaleOption; label: string; sub: string }[]
                    ).map((opt) => {
                      const active = settings.fontScale === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateSettings({ fontScale: opt.id })}
                          className={`rounded-xl py-2.5 px-2 border text-center transition cursor-pointer ${
                            active
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-white text-[#111111] border-[#E2E8F0] hover:border-[#94A3B8]'
                          }`}
                        >
                          <div className="text-xs font-black">{opt.label}</div>
                          <div
                            className={`text-[10px] font-semibold ${
                              active ? 'text-[#5DF591]' : 'text-[#94A3B8]'
                            }`}
                          >
                            {opt.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Theme & Power Mode */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] hover:border-[#CBD5E1] p-3.5 text-left flex items-center justify-between gap-2 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      {themeMode === 'dark' ? (
                        <Moon className="w-4 h-4 text-[#FBBF24]" />
                      ) : (
                        <Sun className="w-4 h-4 text-[#F59E0B]" />
                      )}
                      <div>
                        <div className="text-xs font-black text-[#111111]">ธีมหน้าจอ</div>
                        <div className="text-[10px] font-semibold text-[#64748B]">
                          {themeMode === 'dark' ? 'โหมดมืดถนอมสายตา' : 'โหมดสว่างสะอาดตา'}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-extrabold px-2 py-1 rounded-full bg-[#111111] text-white">
                      สลับ
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        powerMode: settings.powerMode === 'realtime' ? 'eco' : 'realtime',
                      })
                    }
                    className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] hover:border-[#CBD5E1] p-3.5 text-left flex items-center justify-between gap-2 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      {settings.powerMode === 'realtime' ? (
                        <Zap className="w-4 h-4 text-[#00A83E]" />
                      ) : (
                        <BatteryCharging className="w-4 h-4 text-[#0284C7]" />
                      )}
                      <div>
                        <div className="text-xs font-black text-[#111111]">ความเร็วอัปเดต</div>
                        <div className="text-[10px] font-semibold text-[#64748B]">
                          {settings.powerMode === 'realtime' ? 'เรียลไทม์สุดขีด' : 'ประหยัดแบต/เน็ต'}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-extrabold px-2 py-1 rounded-full bg-[#EEFCF3] text-[#047857]">
                      {settings.powerMode === 'realtime' ? 'สด' : 'ประหยัด'}
                    </span>
                  </button>
                </div>

                {/* Privacy Mode & Sound Toggle */}
                <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] divide-y divide-[#EAEEF4]">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        displayCurrency: settings.displayCurrency === 'THB' ? 'NATIVE' : 'THB',
                      })
                    }
                    className="w-full p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <Banknote
                        className={`w-4 h-4 ${
                          settings.displayCurrency === 'THB' ? 'text-[#00A83E]' : 'text-[#64748B]'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-black text-[#111111]">
                          แสดงราคาเป็นเงินบาท (฿ THB) ในหน้าตลาด
                        </div>
                        <div className="text-[10px] font-semibold text-[#64748B]">
                          แปลงราคาหุ้นสหรัฐฯ/ทองคำเป็นบาทไทยทันทีเพื่อให้เปรียบเทียบง่าย
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${
                        settings.displayCurrency === 'THB'
                          ? 'bg-[#5DF591] text-[#111111]'
                          : 'bg-[#F4F6FA] text-[#64748B] border border-[#E2E8F0]'
                      }`}
                    >
                      {settings.displayCurrency === 'THB' ? '฿ THB' : '$ ต้นทาง'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ privacyHideBalances: !settings.privacyHideBalances })
                    }
                    className="w-full p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      {settings.privacyHideBalances ? (
                        <EyeOff className="w-4 h-4 text-[#00A83E]" />
                      ) : (
                        <Eye className="w-4 h-4 text-[#64748B]" />
                      )}
                      <div>
                        <div className="text-xs font-black text-[#111111]">
                          ซ่อนยอดเงินพอร์ต (Privacy Mode)
                        </div>
                        <div className="text-[10px] font-semibold text-[#64748B]">
                          เบลอตัวเลขเงินในพอร์ตเวลาเปิดในที่สาธารณะหรือแชร์หน้าจอ
                        </div>
                      </div>
                    </div>
                    <span
                      className={`w-10 h-6 rounded-full p-0.5 transition flex items-center shrink-0 ${
                        settings.privacyHideBalances ? 'bg-[#00C853] justify-end' : 'bg-[#CBD5E1] justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                    className="w-full p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      {settings.soundEnabled ? (
                        <Volume2 className="w-4 h-4 text-[#00A83E]" />
                      ) : (
                        <VolumeX className="w-4 h-4 text-[#64748B]" />
                      )}
                      <div>
                        <div className="text-xs font-black text-[#111111]">
                          เสียงเตือนเมื่อราคาถึงเป้า TP / SL
                        </div>
                        <div className="text-[10px] font-semibold text-[#64748B]">
                          ส่งเสียงกระดิ่งนุ่มๆ เมื่อราคาถึงจุดที่ตั้งแจ้งเตือนไว้
                        </div>
                      </div>
                    </div>
                    <span
                      className={`w-10 h-6 rounded-full p-0.5 transition flex items-center shrink-0 ${
                        settings.soundEnabled ? 'bg-[#00C853] justify-end' : 'bg-[#CBD5E1] justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                </div>

                {/* Desktop App Lifecycle Settings (only inside Electron Desktop App) */}
                {isDesktop && (
                  <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] divide-y divide-[#EAEEF4]">
                    <div className="px-3.5 py-2 flex items-center gap-1.5 text-[11px] font-extrabold text-[#64748B]">
                      <Laptop className="w-3.5 h-3.5 text-[#00A83E]" />
                      <span>ตั้งค่าโปรแกรมบนคอมพิวเตอร์ (Desktop)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleDesktopPref('openAtLogin')}
                      className="w-full p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-black text-[#111111]">
                          เปิดอัตโนมัติเมื่อเปิดเครื่องคอมพิวเตอร์
                        </div>
                        <div className="text-[10px] font-semibold text-[#64748B]">
                          เตรียมราคาตลาดและเฝ้าแจ้งเตือน TP/SL ตั้งแต่เริ่มใช้งานเครื่อง
                        </div>
                      </div>
                      <span
                        className={`w-10 h-6 rounded-full p-0.5 transition flex items-center shrink-0 ${
                          desktopPrefs.openAtLogin
                            ? 'bg-[#00C853] justify-end'
                            : 'bg-[#CBD5E1] justify-start'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleDesktopPref('closeToTray')}
                      className="w-full p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-black text-[#111111]">
                          กดปิดหน้าต่าง [X] ให้พับลง Menu Bar / System Tray
                        </div>
                        <div className="text-[10px] font-semibold text-[#64748B]">
                          {desktopPrefs.closeToTray
                            ? 'พับทำงานพื้นหลัง (รับแจ้งเตือนราคาต่อเนื่อง)'
                            : 'ออกจากโปรแกรมทันทีเมื่อกดปิดหน้าต่าง'}
                        </div>
                      </div>
                      <span
                        className={`w-10 h-6 rounded-full p-0.5 transition flex items-center shrink-0 ${
                          desktopPrefs.closeToTray
                            ? 'bg-[#00C853] justify-end'
                            : 'bg-[#CBD5E1] justify-start'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                      </span>
                    </button>
                  </div>
                )}

                {/* Maintenance */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleClearTempCache}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4F6FA] hover:bg-[#EAEFF5] text-xs font-bold text-[#475569] transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ล้างแคชชั่วคราว (พอร์ตไม่หาย)</span>
                  </button>
                  {cacheClearedMsg && (
                    <span className="text-[11px] font-extrabold text-[#00A83E]">
                      ล้างแคชเรียบร้อยแล้ว!
                    </span>
                  )}
                </div>
              </>
            ) : (
              /* TAB 2: Server-Free Cross-Device QR & Sync Code */
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#EEFCF3] border border-[#BBF7D0] px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-[#047857] font-semibold">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    ย้ายพอร์ต ({trades.length} รายการ), รายการโปรด ({prefs.watchlist.length} ตัว)
                    และการแจ้งเตือน ({prefs.alerts.length} จุด) ข้ามเครื่องโดยตรงแบบไม่ผ่านเซิร์ฟเวอร์ภายนอก
                    100%
                  </span>
                </div>

                {/* Export QR + Copy Code */}
                <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-4 flex flex-col sm:flex-row items-center gap-4">
                  {qrDataUrl && !qrTooLarge ? (
                    <div className="p-2.5 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs shrink-0">
                      <img src={qrDataUrl} alt="KairoPro Sync QR" className="w-36 h-36" />
                    </div>
                  ) : (
                    <div className="w-36 h-36 rounded-2xl bg-[#F4F6FA] border border-[#E2E8F0] flex flex-col items-center justify-center text-center p-3 shrink-0">
                      <QrCode className="w-8 h-8 text-[#94A3B8] mb-1" />
                      <span className="text-[10px] font-bold text-[#64748B]">
                        ข้อมูลพอร์ตมีขนาดใหญ่ ให้ใช้ปุ่มคัดลอกรหัสแทน
                      </span>
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                    <div className="text-xs font-black text-[#111111]">
                      ส่งข้อมูลจากเครื่องนี้ไปอีกเครื่อง
                    </div>
                    <p className="text-[11px] font-medium text-[#64748B] leading-relaxed">
                      สแกน QR Code หรือกดคัดลอกรหัสซิงก์ด้านล่างส่งเข้า LINE/Notes
                      แล้วนำไปวางในช่อง "นำเข้า" บนมือถือหรือคอมเครื่องใหม่
                    </p>
                    <button
                      type="button"
                      onClick={handleCopySyncCode}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-xs font-extrabold transition cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#5DF591]" />
                          <span>คัดลอกรหัสซิงก์แล้ว!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#5DF591]" />
                          <span>คัดลอกรหัสซิงก์ (Sync Code)</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Import Sync Code */}
                <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-4 space-y-2.5">
                  <div className="text-xs font-black text-[#111111]">
                    นำเข้าข้อมูลจากเครื่องอื่น (วางรหัส KAIRO1:...)
                  </div>
                  <textarea
                    rows={3}
                    value={importInput}
                    onChange={(e) => {
                      setImportInput(e.target.value);
                      setImportFeedback(null);
                    }}
                    placeholder="วางรหัสที่ขึ้นต้นด้วย KAIRO1:... ที่คัดลอกมาจากเครื่องเดิม"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-mono text-[#111111] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#111111]"
                  />

                  {parsedPreview && parsedPreview.ok && (
                    <div className="text-[11px] font-bold text-[#047857] bg-[#EEFCF3] border border-[#BBF7D0] px-3 py-1.5 rounded-xl">
                      พร้อมนำเข้า: พอร์ต {parsedPreview.counts.trades} รายการ • รายการโปรด{' '}
                      {parsedPreview.counts.watchlist} ตัว • แจ้งเตือน {parsedPreview.counts.alerts} จุด
                    </div>
                  )}

                  {parsedPreview && !parsedPreview.ok && (
                    <div className="text-[11px] font-bold text-[#E11D48] inline-flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{parsedPreview.error}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!parsedPreview?.ok}
                      onClick={handleApplyImport}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#5DF591] hover:bg-[#49E880] disabled:opacity-40 text-[#111111] text-xs font-black transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>นำเข้าข้อมูลลงเครื่องนี้</span>
                    </button>

                    {importFeedback && (
                      <span
                        className={`text-[11px] font-extrabold ${
                          importFeedback.type === 'ok' ? 'text-[#00A83E]' : 'text-[#E11D48]'
                        }`}
                      >
                        {importFeedback.msg}
                      </span>
                    )}
                  </div>
                </div>

                {/* Full App Single-File Backup & Restore (.json) */}
                <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-black text-[#111111]">
                      สำรอง & กู้คืนข้อมูลทั้งแอป (ไฟล์เดียว .json)
                    </div>
                    <div className="text-[10.5px] font-medium text-[#64748B]">
                      รวมพอร์ต + รายการโปรด + โน้ต + แจ้งเตือน + ตั้งค่าแอปครบทุกอย่าง
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportFullJson}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white hover:bg-[#F4F6FA] border border-[#DCE3EC] text-[11px] font-extrabold text-[#111111] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#00A83E]" />
                      <span>ส่งออก .json</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => backupFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#5DF591]" />
                      <span>กู้คืน .json</span>
                    </button>
                    <input
                      ref={backupFileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleBackupFileSelected}
                      className="hidden"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
