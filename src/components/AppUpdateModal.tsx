import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  RefreshCw,
  CheckCircle2,
  Download,
  Sparkles,
  Laptop,
  Globe,
  Settings2,
  ExternalLink,
  AlertCircle,
  RotateCcw,
  ChevronDown,
} from 'lucide-react';
import {
  APP_COPYRIGHT,
  APP_NAME,
  APP_VERSION,
  DEFAULT_RELEASE_FEED_URL,
  DesktopUpdateStatus,
  ReleaseManifest,
  compareSemver,
} from '../data/appVersion';

const FEED_URL_STORAGE_KEY = 'kairopro_update_feed_url_v1';

interface AppUpdateModalProps {
  open: boolean;
  onClose: () => void;
  onUpdateAvailableChange?: (available: boolean, latestVersion?: string) => void;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  open,
  onClose,
  onUpdateAvailableChange,
}) => {
  const isDesktop = Boolean(window.kairoDesktop?.isDesktop);
  const [currentVersion, setCurrentVersion] = useState<string>(APP_VERSION);
  const [platformLabel, setPlatformLabel] = useState<string>(
    isDesktop ? 'Desktop App' : 'Web / PWA'
  );
  const [isPackagedDesktop, setIsPackagedDesktop] = useState<boolean>(false);

  const [feedUrl, setFeedUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(FEED_URL_STORAGE_KEY);
      if (saved) {
        const migrated = saved.replace(
          /khachonsakkajorn-rgb\/kairopro-releases/gi,
          'mrkajorn/kairopro-releases'
        );
        if (migrated !== saved) localStorage.setItem(FEED_URL_STORAGE_KEY, migrated);
        return migrated;
      }
      return DEFAULT_RELEASE_FEED_URL;
    } catch {
      return DEFAULT_RELEASE_FEED_URL;
    }
  });
  const [showServerSettings, setShowServerSettings] = useState<boolean>(false);
  const [showAllNotes, setShowAllNotes] = useState<boolean>(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const [status, setStatus] = useState<DesktopUpdateStatus>({
    state: 'idle',
    message: 'กดตรวจสอบเพื่อค้นหาเวอร์ชันล่าสุดของ KairoPro',
  });
  const [manifest, setManifest] = useState<ReleaseManifest | null>(null);

  // Sync Desktop runtime info & subscribe to electron-updater IPC events
  useEffect(() => {
    if (!isDesktop || !window.kairoDesktop) return;
    window.kairoDesktop
      .getVersion()
      .then((info) => {
        if (info?.version) setCurrentVersion(info.version);
        setIsPackagedDesktop(Boolean(info?.isPackaged));
        setPlatformLabel(
          info?.platform === 'darwin'
            ? 'macOS Desktop'
            : info?.platform === 'win32'
            ? 'Windows Desktop'
            : 'Desktop App'
        );
      })
      .catch(() => {});

    const unsub = window.kairoDesktop.onUpdateStatus((next) => {
      setStatus(next);
      if (next.state === 'available' || next.state === 'downloaded') {
        onUpdateAvailableChange?.(true, next.version);
      } else if (next.state === 'not-available') {
        onUpdateAvailableChange?.(false, next.version);
      }
    });
    return unsub;
  }, [isDesktop, onUpdateAvailableChange]);

  // Load local version.json release notes when modal opens
  useEffect(() => {
    if (!open) return;
    fetch('/version.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ReleaseManifest | null) => {
        if (data?.version) setManifest(data);
      })
      .catch(() => {});
  }, [open]);

  const handleSaveFeedUrl = async () => {
    const trimmed = feedUrl.trim().replace(/\/+$/, '');
    setFeedUrl(trimmed);
    try {
      localStorage.setItem(FEED_URL_STORAGE_KEY, trimmed);
    } catch {
      // ignore storage error
    }
    if (isDesktop && window.kairoDesktop && trimmed) {
      await window.kairoDesktop.setFeedUrl(trimmed);
    }
    setSavedToast('บันทึกช่องทางเซิร์ฟเวอร์อัปเดตแล้ว');
    setTimeout(() => setSavedToast(null), 2400);
  };

  const handleCheckUpdate = async () => {
    setStatus({ state: 'checking', message: 'กำลังตรวจสอบเวอร์ชันล่าสุด...' });

    // 1. Packaged Electron Desktop: use native electron-updater
    if (isDesktop && isPackagedDesktop && window.kairoDesktop) {
      const res = await window.kairoDesktop.checkForUpdates(feedUrl.trim() || undefined);
      if (!res.ok && res.message) {
        setStatus({ state: 'error', message: res.message });
      }
      return;
    }

    // 2. Web / PWA / Dev mode: check configured Release Feed JSON (fallback cleanly to local /version.json)
    const fetchManifest = async (url: string): Promise<ReleaseManifest> => {
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    };

    try {
      let remote: ReleaseManifest | null = null;
      const custom = feedUrl.trim();
      if (custom) {
        const targetUrl = custom.endsWith('.json')
          ? custom
          : `${custom.replace(/\/+$/, '')}/version.json`;
        try {
          remote = await fetchManifest(targetUrl);
        } catch {
          // If remote repo not yet published, seamlessly fall back to bundled /version.json
          remote = await fetchManifest('/version.json');
        }
      } else {
        remote = await fetchManifest('/version.json');
      }
      setManifest(remote);

      const cmp = compareSemver(remote.version || currentVersion, currentVersion);
      if (cmp > 0) {
        setStatus({
          state: 'available',
          version: remote.version,
          releaseNotes: remote.notesThai || [],
          message: `พบ KairoPro เวอร์ชันใหม่ v${remote.version} พร้อมอัปเดตแล้ว`,
        });
        onUpdateAvailableChange?.(true, remote.version);
      } else {
        setStatus({
          state: 'not-available',
          version: currentVersion,
          releaseNotes: remote.notesThai || [],
          message: `คุณกำลังใช้งาน KairoPro เวอร์ชันล่าสุด (v${currentVersion}) แล้ว`,
        });
        onUpdateAvailableChange?.(false, currentVersion);
      }
    } catch (err: any) {
      setStatus({
        state: 'error',
        message:
          feedUrl.trim()
            ? `เชื่อมต่อเซิร์ฟเวอร์อัปเดตไม่สำเร็จ (${err?.message || 'Network Error'})`
            : 'ไม่สามารถอ่านข้อมูลเวอร์ชันล่าสุดได้ในขณะนี้',
      });
    }
  };

  const handleDownloadOrOpen = async () => {
    if (isDesktop && isPackagedDesktop && window.kairoDesktop) {
      await window.kairoDesktop.downloadUpdate();
      return;
    }
    if (manifest?.downloadUrl) {
      if (isDesktop && window.kairoDesktop) {
        await window.kairoDesktop.openExternal(manifest.downloadUrl);
      } else {
        window.open(manifest.downloadUrl, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    // Web / PWA: hard reload to load newest bundle
    window.location.reload();
  };

  const handleInstallNow = async () => {
    if (isDesktop && isPackagedDesktop && window.kairoDesktop) {
      await window.kairoDesktop.installUpdate();
    } else {
      window.location.reload();
    }
  };

  if (!open) return null;

  const notesToDisplay =
    status.releaseNotes && status.releaseNotes.length > 0
      ? status.releaseNotes
      : manifest?.notesThai || [];
  const visibleNotes = showAllNotes ? notesToDisplay : notesToDisplay.slice(0, 2);
  const hiddenNotesCount = Math.max(0, notesToDisplay.length - visibleNotes.length);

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
          transition={{ duration: 0.18 }}
          className="relative z-10 w-full max-w-lg max-h-[min(86dvh,640px)] flex flex-col rounded-3xl bg-white border border-[#E2E8F0] shadow-[0_24px_60px_rgba(15,23,42,0.22)] overflow-hidden"
        >
          {/* Fixed Dark Header Banner */}
          <div className="shrink-0 bg-[#111111] text-white px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#5DF591] text-[#111111] flex items-center justify-center font-black text-base shrink-0">
                KP
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-black tracking-tight">{APP_NAME} Update Center</h2>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#5DF591]/20 text-[#5DF591] tabular-nums">
                    v{currentVersion}
                  </span>
                </div>
                <div className="text-[11px] font-semibold text-[#94A3B8] flex items-center gap-1.5 mt-0.5">
                  {isDesktop ? <Laptop className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                  <span>{platformLabel}</span>
                  <span>•</span>
                  <span>{APP_COPYRIGHT}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Pinned Status & Primary Update Action Card (Always Visible & Clickable) */}
          <div className="shrink-0 px-4 sm:px-5 pt-4 pb-3 border-b border-[#F1F5F9]">
            <div
              className={`rounded-2xl p-3.5 sm:p-4 border space-y-2.5 ${
                status.state === 'available' || status.state === 'downloaded'
                  ? 'bg-[#EEFCF3] border-[#5DF591]'
                  : status.state === 'error'
                  ? 'bg-[#FFF1F3] border-[#FECDD3]'
                  : 'bg-[#FAFBFD] border-[#EAEEF4]'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 shrink-0">
                  {status.state === 'checking' ? (
                    <RefreshCw className="w-5 h-5 text-[#00B843] animate-spin" />
                  ) : status.state === 'available' || status.state === 'downloaded' ? (
                    <Sparkles className="w-5 h-5 text-[#00A83E]" />
                  ) : status.state === 'not-available' ? (
                    <CheckCircle2 className="w-5 h-5 text-[#00B843]" />
                  ) : status.state === 'error' ? (
                    <AlertCircle className="w-5 h-5 text-[#E11D48]" />
                  ) : (
                    <Download className="w-5 h-5 text-[#64748B]" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-sm font-black text-[#111111]">
                    {status.state === 'checking'
                      ? 'กำลังตรวจสอบอัปเดต...'
                      : status.state === 'available'
                      ? `มีเวอร์ชันใหม่พร้อมอัปเดต (v${status.version})`
                      : status.state === 'downloading'
                      ? `กำลังดาวน์โหลดอัปเดต (${status.percent || 0}%)`
                      : status.state === 'downloaded'
                      ? `พร้อมติดตั้ง v${status.version}`
                      : status.state === 'not-available'
                      ? 'เวอร์ชันล่าสุดแล้ว'
                      : status.state === 'error'
                      ? 'ตรวจสอบอัปเดตไม่สำเร็จ'
                      : 'ศูนย์อัปเดตซอฟต์แวร์อัตโนมัติ'}
                  </div>
                  <p className="text-xs font-semibold text-[#475569] mt-0.5 leading-relaxed">
                    {status.message}
                  </p>
                </div>
              </div>

              {/* Download Progress Bar */}
              {status.state === 'downloading' && (
                <div className="space-y-1">
                  <div className="h-2.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#00C853] transition-all duration-200"
                      style={{ width: `${Math.min(100, Math.max(4, status.percent || 0))}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-bold text-[#64748B] tabular-nums">
                    <span>กำลังดาวน์โหลดแพ็กเกจติดตั้ง...</span>
                    <span>{status.percent || 0}%</span>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-1 flex-wrap">
                <button
                  type="button"
                  disabled={status.state === 'checking' || status.state === 'downloading'}
                  onClick={handleCheckUpdate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-50 text-white text-xs font-extrabold transition cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#5DF591] ${
                      status.state === 'checking' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>ตรวจสอบอัปเดต</span>
                </button>

                {status.state === 'available' && (
                  <button
                    type="button"
                    onClick={handleDownloadOrOpen}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#5DF591] hover:bg-[#49E880] text-[#111111] text-xs font-black transition cursor-pointer"
                  >
                    {manifest?.downloadUrl && !isPackagedDesktop ? (
                      <ExternalLink className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isPackagedDesktop
                        ? 'ดาวน์โหลดอัปเดตทันที'
                        : manifest?.downloadUrl
                        ? 'ดาวน์โหลดตัวติดตั้งใหม่'
                        : 'รีโหลดรับเวอร์ชันใหม่'}
                    </span>
                  </button>
                )}

                {status.state === 'downloaded' && (
                  <button
                    type="button"
                    onClick={handleInstallNow}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#00C853] hover:bg-[#00B248] text-white text-xs font-black transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>ติดตั้งและรีสตาร์ตทันที</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Scrollable Body (Release Notes & Feed Settings) */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-3.5 space-y-3.5">
            {/* Release Notes */}
            {notesToDisplay.length > 0 && (
              <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-black text-[#111111]">
                  <span>บันทึกการอัปเดต (v{manifest?.version || currentVersion})</span>
                  {manifest?.releasedAt && (
                    <span className="text-[10px] font-bold text-[#64748B] tabular-nums">
                      {new Date(manifest.releasedAt).toLocaleDateString('th-TH', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  )}
                </div>
                <ul className="space-y-2">
                  {visibleNotes.map((note, idx) => (
                    <li
                      key={idx}
                      className="text-xs font-medium text-[#475569] flex items-start gap-2 leading-relaxed"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00C853] mt-1.5 shrink-0" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>

                {notesToDisplay.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setShowAllNotes((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#00A83E] hover:text-[#008A33] pt-0.5 transition cursor-pointer"
                  >
                    <span>
                      {showAllNotes
                        ? 'ซ่อนประวัติเวอร์ชันก่อนหน้า'
                        : `ดูประวัติเวอร์ชันก่อนหน้า (+${hiddenNotesCount})`}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        showAllNotes ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}
              </div>
            )}

            {/* Collapsible Update Server URL Configuration */}
            <div className="border-t border-[#F1F5F9] pt-3 pb-1">
              <button
                type="button"
                onClick={() => setShowServerSettings((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#64748B] hover:text-[#111111] transition cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>ตั้งค่าช่องทางเซิร์ฟเวอร์อัปเดต (Release Feed URL)</span>
              </button>

              <AnimatePresence initial={false}>
                {showServerSettings && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2.5 space-y-2">
                      <p className="text-[11px] font-medium text-[#64748B] leading-relaxed">
                        ใส่ URL ของ GitHub Releases หรือเซิร์ฟเวอร์ที่เก็บรุ่นอัปเดตของ KairoPro
                        เพื่อให้ทุกเครื่องที่ติดตั้งแอปสามารถกดอัปเดตเป็นเวอร์ชันใหม่ได้อัตโนมัติ
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={feedUrl}
                          onChange={(e) => setFeedUrl(e.target.value)}
                          placeholder="เช่น https://releases.yourdomain.com/kairopro"
                          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F4F6FA] border border-[#E2E8F0] text-xs font-semibold text-[#111111] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#111111]"
                        />
                        <button
                          type="button"
                          onClick={handleSaveFeedUrl}
                          className="px-3.5 py-2 rounded-xl bg-[#111111] text-white text-xs font-extrabold hover:bg-[#262626] transition cursor-pointer shrink-0"
                        >
                          บันทึก
                        </button>
                      </div>
                      {savedToast && (
                        <div className="text-[11px] font-extrabold text-[#009939]">
                          {savedToast}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
