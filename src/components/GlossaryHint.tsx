import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

export type GlossaryTermKey =
  | 'RSI'
  | 'ATR'
  | 'RR'
  | 'PE'
  | 'ROE'
  | 'XD'
  | 'PIP';

const GLOSSARY_THAI: Record<
  GlossaryTermKey,
  { title: string; summary: string; tip: string }
> = {
  RSI: {
    title: 'RSI (Relative Strength Index)',
    summary: 'ตัววัดแรงซื้อ-ขายล่าสุด ตั้งแต่ 0 ถึง 100',
    tip: 'ต่ำกว่า 30–35 = ลงมามากอาจเริ่มถูก / สูงกว่า 70 = ขึ้นร้อนแรงระวังย่อ',
  },
  ATR: {
    title: 'ATR 14 วัน (Average True Range)',
    summary: 'บอกระยะแกว่งตัวเฉลี่ยต่อวันของราคาจริงใน 14 แท่งล่าสุด',
    tip: 'AI ใช้ค่านี้ช่วยตั้งโซนตัดขาดทุน (SL) เพื่อไม่ให้โดนสะบัดหลุดง่าย',
  },
  RR: {
    title: 'R:R (Risk / Reward Ratio)',
    summary: 'อัตราส่วนระหว่าง "กำไรที่คาดหวัง" เทียบกับ "ความเสี่ยงเมื่อตัดขาดทุน"',
    tip: 'เช่น R:R 2.0x หมายถึงยอมเสี่ยง 1 ส่วน เพื่อลุ้นกำไร 2 ส่วน (ยิ่งสูงยิ่งคุ้ม)',
  },
  PE: {
    title: 'P/E Ratio (Price to Earnings)',
    summary: 'ราคาหุ้นปัจจุบันหารด้วยกำไรต่อหุ้น 1 ปี (บอกว่าแพงหรือถูกเทียบกำไร)',
    tip: 'เลขยิ่งต่ำมักแปลว่าคืนทุนไวขึ้น แต่ควรเทียบกับหุ้นในกลุ่มอุตสาหกรรมเดียวกัน',
  },
  ROE: {
    title: 'ROE (Return on Equity)',
    summary: 'ความสามารถในการทำกำไรของบริษัทเทียบกับเงินทุนของผู้ถือหุ้น',
    tip: 'โดยทั่วไป ROE เกิน 12–15% ต่อเนื่องสะท้อนธุรกิจที่ทำกำไรได้แข็งแกร่ง',
  },
  XD: {
    title: 'วันขึ้น XD (Excluding Dividend)',
    summary: 'วันที่ซื้อหุ้นวันนี้จะ "ไม่ได้รับ" เงินปันผลงวดนี้แล้ว',
    tip: 'หากต้องการรับปันผลรอบนั้น ต้องซื้อและถือหุ้นให้เรียบร้อยก่อนวัน XD',
  },
  PIP: {
    title: 'Pip (ค่าหน่วยทศนิยม Forex)',
    summary: 'หน่วยวัดการขยับขั้นต่ำมาตรฐานของคู่เงินในตลาดโลก',
    tip: 'ช่วยให้คำนวณระยะทำกำไร/ตัดขาดทุนและขนาด Lot ได้แม่นยำเป็นระบบ',
  },
};

export const GlossaryHint: React.FC<{
  term: GlossaryTermKey;
  darkBg?: boolean;
}> = ({ term, darkBg = false }) => {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const item = GLOSSARY_THAI[term];

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  if (!item) return null;

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!open && wrapRef.current && typeof window !== 'undefined') {
      const rect = wrapRef.current.getBoundingClientRect();
      setAlignRight(rect.left + 296 > window.innerWidth - 12);
    }
    setOpen((v) => !v);
  };

  return (
    <span ref={wrapRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={`คำอธิบาย ${item.title}`}
        title={item.summary}
        className={`inline-flex items-center justify-center w-4 h-4 rounded-full transition cursor-pointer ${
          darkBg
            ? 'text-[#5DF591]/80 hover:text-[#5DF591] hover:bg-white/10'
            : 'text-[#94A3B8] hover:text-[#111111] hover:bg-[#EAEFF5]'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute ${
            alignRight ? 'right-0' : 'left-0'
          } top-[calc(100%+6px)] z-50 w-64 sm:w-72 max-w-[calc(100vw-24px)] rounded-2xl bg-[#111111] text-white border border-white/15 shadow-[0_14px_38px_rgba(15,23,42,0.28)] p-3 text-left space-y-1.5`}
        >
          <div className="text-[11px] font-black text-[#5DF591] leading-snug">
            {item.title}
          </div>
          <p className="text-[11px] font-medium text-white/90 leading-relaxed">
            {item.summary}
          </p>
          <p className="text-[10.5px] font-semibold text-[#94A3B8] leading-relaxed border-t border-white/10 pt-1.5">
            💡 {item.tip}
          </p>
        </div>
      )}
    </span>
  );
};
