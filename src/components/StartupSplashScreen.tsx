import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Loader2, Sparkles, WifiOff, ArrowRight } from 'lucide-react';
import { APP_COPYRIGHT, APP_NAME, APP_VERSION } from '../data/appVersion';

export interface StartupChecklistState {
  prefsReady: boolean;
  tradesReady: boolean;
  fxReady: boolean;
  universeReady: boolean;
  fontsReady: boolean;
}

interface StartupSplashScreenProps {
  checks: StartupChecklistState;
  assetCount: number;
  allReady: boolean;
  slowNetwork: boolean;
  onEnterAnyway: () => void;
}

export const StartupSplashScreen: React.FC<StartupSplashScreenProps> = ({
  checks,
  assetCount,
  allReady,
  slowNetwork,
  onEnterAnyway,
}) => {
  const steps = [
    {
      id: 'prefs',
      label: 'ตั้งค่าส่วนตัว ธีม และรายการโปรด',
      done: checks.prefsReady && checks.fontsReady,
    },
    {
      id: 'trades',
      label: 'ฐานข้อมูลพอร์ตและต้นทุนของฉัน',
      done: checks.tradesReady,
    },
    {
      id: 'fx',
      label: 'เรทแลกเงิน 14 สกุล และนาฬิกาตลาดโลก',
      done: checks.fxReady,
    },
    {
      id: 'universe',
      label:
        assetCount > 0
          ? `สินทรัพย์ ${assetCount.toLocaleString()}+ รายการ และสัญญาณ AI`
          : 'สินทรัพย์ตลาดโลก และสัญญาณ AI สด',
      done: checks.universeReady,
    },
  ];

  const weights = [15, 15, 30, 40];
  const progress = Math.min(
    100,
    steps.reduce((acc, s, idx) => acc + (s.done ? weights[idx] : 0), allReady ? 100 : 8)
  );
  const displayProgress = allReady ? 100 : Math.min(96, progress);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.015 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-5 bg-[#F4F6FA] text-[#111111]"
      role="status"
      aria-live="polite"
      aria-label="กำลังเตรียมความพร้อม KairoPro"
    >
      {/* Subtle Ambient Accent Glow */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[540px] h-[300px] rounded-full bg-[#5DF591]/16 blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md rounded-3xl bg-white border border-[#EAEEF4] shadow-[0_24px_64px_rgba(15,23,42,0.09)] p-6 sm:p-7 space-y-6"
      >
        {/* Brand Emblem & Version */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="relative w-16 h-16 rounded-[22px] bg-[#111111] flex items-center justify-center shadow-[0_12px_28px_rgba(17,17,17,0.18)]">
            <span className="text-[#5DF591] font-black text-3xl tracking-tighter leading-none">
              K
            </span>
            <span className="absolute -bottom-1 -right-1 flex h-4 w-4">
              {!allReady && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00C853] opacity-75" />
              )}
              <span className="relative inline-flex rounded-full h-4 w-4 bg-[#00C853] border-2 border-white" />
            </span>
          </div>

          <div>
            <div className="flex items-center justify-center gap-2">
              <h1 className="text-2xl font-black tracking-tight text-[#111111]">
                {APP_NAME.slice(0, 5)}
                <span className="text-[#00B843]">{APP_NAME.slice(5)}</span>
              </h1>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#F4F6FA] border border-[#E5EAF0] text-[#64748B] tabular-nums">
                v{APP_VERSION}
              </span>
            </div>
            <p className="text-xs font-semibold text-[#64748B] mt-1">
              {allReady
                ? 'เตรียมความพร้อมเสร็จสิ้น — กำลังเข้าสู่หน้าหลัก'
                : 'กำลังซิงก์ราคาตลาดโลกและเตรียมระบบให้พร้อมใช้งานทันที...'}
            </p>
          </div>
        </div>

        {/* Smooth Real-Data Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-extrabold tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-[#111111]">
              {allReady ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#00B843]" />
                  <span>พร้อมใช้งานทันที</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-[#00B843]" />
                  <span>กำลังเตรียมความพร้อม...</span>
                </>
              )}
            </span>
            <span className="text-[#00A83E] font-black">{displayProgress}%</span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-[#EAEFF5] overflow-hidden p-0.5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#00B843] to-[#5DF591]"
              initial={{ width: '8%' }}
              animate={{ width: `${displayProgress}%` }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            />
          </div>
        </div>

        {/* Real Step-by-Step Readiness Checklist */}
        <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] divide-y divide-[#F1F5F9]">
          {steps.map((step) => (
            <div
              key={step.id}
              className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
            >
              <span
                className={`text-xs font-bold transition-colors ${
                  step.done ? 'text-[#111111]' : 'text-[#64748B]'
                }`}
              >
                {step.label}
              </span>
              {step.done ? (
                <CheckCircle2 className="w-4 h-4 text-[#00B843] shrink-0" />
              ) : (
                <Loader2 className="w-4 h-4 text-[#94A3B8] animate-spin shrink-0" />
              )}
            </div>
          ))}
        </div>

        {/* Slow / Offline Safety Bypass (appears only if startup takes > 5s) */}
        {slowNetwork && !allReady && (
          <div className="rounded-2xl bg-[#FFF9EB] border border-[#FDE68A] p-3 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-[11px] font-bold text-[#92400E] min-w-0">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>อินเทอร์เน็ตช้ากว่าปกติ เข้าหน้าแอปได้เลยขณะโหลดต่อ</span>
            </div>
            <button
              type="button"
              onClick={onEnterAnyway}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#111111] text-white text-[11px] font-extrabold cursor-pointer"
            >
              <span>เข้าแอปเลย</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="text-center text-[10px] font-semibold text-[#94A3B8]">
          Real-Time Market & AI Wealth Terminal • {APP_COPYRIGHT}
        </div>
      </motion.div>
    </motion.div>
  );
};
