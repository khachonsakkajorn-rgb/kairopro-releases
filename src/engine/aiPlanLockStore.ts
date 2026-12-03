import type { AssetCategory, TimeframeTradePlan, TradeHorizon } from '../types';

export type LockedPlanLiveStatus =
  | 'WAITING_ENTRY'
  | 'IN_ZONE'
  | 'TP1_HIT'
  | 'TP2_HIT'
  | 'WATCH_SL';

export interface LockedAIPlanRecord {
  key: string;
  assetId: string;
  horizon: TradeHorizon;
  plan: TimeframeTradePlan;
  anchorPrice: number;
  createdAt: number;
  createdDateThai: string;
  revision: number;
  revisedReasonThai: string | null;
  invalidatedSince: number | null;
  tp1HitAt: number | null;
  tp2HitAt: number | null;
}

// v3 key upgrades locked plans cleanly to Quantum V3 multi-horizon output
const STORAGE_KEY = 'kairo_locked_ai_plans_v3';
const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
];

export function formatPlanTimestampThai(ts: number): string {
  const d = new Date(ts);
  const dd = d.getDate();
  const mon = THAI_MONTHS_SHORT[d.getMonth()];
  const yy = String(d.getFullYear() + 543).slice(-2);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${dd} ${mon} ${yy} • ${hh}:${mm} น.`;
}

function readAllLocked(): Record<string, LockedAIPlanRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllLocked(map: Record<string, LockedAIPlanRecord>) {
  try {
    const entries = Object.entries(map);
    if (entries.length > 150) {
      entries.sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
      map = Object.fromEntries(entries.slice(0, 150));
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function getMaxAgeMs(horizon: TradeHorizon): number {
  if (horizon === 'SHORT') return 3 * 24 * 3600 * 1000; // 3 days
  if (horizon === 'MEDIUM') return 14 * 24 * 3600 * 1000; // 14 days
  return 45 * 24 * 3600 * 1000; // 45 days
}

/**
 * Resolves a professional, Single-Source-of-Truth locked AI plan for (assetId, horizon).
 * - NEVER locks fallback scanner data (`freshPlan` must come from real `aiReport`).
 * - Keeps the plan stable while price trades within structure.
 * - Automatically updates ONLY when:
 *   1) Price breaks decisively below SL (or stays below SL for >= 20 min)
 *   2) Price completed TP2 (+6%)
 *   3) Fresh real AI verdict reversed sharply (ENTRY <-> EXIT) or score shifted >= 18 pts
 *   4) Plan exceeded its horizon validity window
 */
export function resolveLockedAIPlan(params: {
  assetId: string;
  horizon: TradeHorizon;
  category: AssetCategory;
  livePrice: number;
  freshPlan: TimeframeTradePlan | null;
  forceRefresh?: boolean;
}): {
  record: LockedAIPlanRecord;
  liveStatus: LockedPlanLiveStatus;
  statusLabelThai: string;
} | null {
  const { assetId, horizon, category, livePrice, freshPlan, forceRefresh = false } = params;
  if (!freshPlan) return null;

  const key = `${assetId}::${horizon}`;
  const now = Date.now();
  const all = readAllLocked();
  const existing = all[key];

  const isForex = category === 'FOREX';
  const slNoiseMult = isForex ? 0.998 : 0.992;
  const slHardBreakMult = isForex ? 0.992 : 0.965;
  const tp2DoneMult = isForex ? 1.012 : 1.06;
  const sustainedBreakMs = 20 * 60 * 1000;

  let record = existing;
  let shouldReplace = !existing || forceRefresh;
  let reviseReason: string | null = forceRefresh ? 'อัปเดตแผนใหม่ตามคำสั่งผู้ใช้' : null;

  if (existing && !forceRefresh && livePrice > 0) {
    const p = existing.plan;
    const ageMs = now - existing.createdAt;
    const maxAgeMs = getMaxAgeMs(horizon);
    const regimeReversed =
      (p.action === 'ENTRY' && freshPlan.action === 'EXIT') ||
      (p.action === 'EXIT' && freshPlan.action === 'ENTRY') ||
      Math.abs((freshPlan.convictionScore || 0) - (p.convictionScore || 0)) >= 18;

    if (ageMs > maxAgeMs) {
      shouldReplace = true;
      reviseReason = 'แผนเดิมครบระยะเวลาโครงสร้างแล้ว AI จึงออกแผนใหม่';
    } else if (regimeReversed) {
      shouldReplace = true;
      reviseReason = 'ทิศทางโครงสร้างตลาดเปลี่ยนชัดเจน AI จึงปรับแผนให้ตรงสถานการณ์จริง';
    } else if (p.stopLoss > 0 && livePrice < p.stopLoss * slHardBreakMult) {
      shouldReplace = true;
      reviseReason = 'ราคาหลุดแนวตัดขาดทุนชัดเจน AI จึงปรับแผนใหม่';
    } else if (p.stopLoss > 0 && livePrice < p.stopLoss * slNoiseMult) {
      if (!existing.invalidatedSince) {
        existing.invalidatedSince = now;
        all[key] = existing;
        writeAllLocked(all);
      } else if (now - existing.invalidatedSince >= sustainedBreakMs) {
        shouldReplace = true;
        reviseReason = 'ราคาหลุดแนว SL ต่อเนื่องกว่า 20 นาที AI จึงออกแผนใหม่';
      }
    } else {
      if (existing.invalidatedSince) {
        existing.invalidatedSince = null;
        all[key] = existing;
        writeAllLocked(all);
      }
      if (p.takeProfit2 > 0 && livePrice > p.takeProfit2 * tp2DoneMult) {
        shouldReplace = true;
        reviseReason = 'แผนเดิมถึงเป้า TP2 แล้ว AI จึงวางแผนรอบใหม่ให้';
      }
    }
  }

  if (shouldReplace) {
    record = {
      key,
      assetId,
      horizon,
      plan: freshPlan,
      anchorPrice: livePrice,
      createdAt: now,
      createdDateThai: formatPlanTimestampThai(now),
      revision: existing ? existing.revision + 1 : 1,
      revisedReasonThai: reviseReason,
      invalidatedSince: null,
      tp1HitAt: null,
      tp2HitAt: null,
    };
    all[key] = record;
    writeAllLocked(all);
  } else if (record) {
    let dirty = false;
    if (record.plan.takeProfit1 > 0 && livePrice >= record.plan.takeProfit1 && !record.tp1HitAt) {
      record.tp1HitAt = now;
      dirty = true;
    }
    if (record.plan.takeProfit2 > 0 && livePrice >= record.plan.takeProfit2 && !record.tp2HitAt) {
      record.tp2HitAt = now;
      dirty = true;
    }
    if (dirty) {
      all[key] = record;
      writeAllLocked(all);
    }
  }

  const locked = record!;
  const p = locked.plan;

  let liveStatus: LockedPlanLiveStatus = 'WAITING_ENTRY';
  let statusLabelThai = 'รอราคาย่อเข้าโซนรับ';

  if (p.action === 'EXIT') {
    liveStatus = 'WATCH_SL';
    statusLabelThai = 'แนวโน้มอ่อนแรง • ชะลอเข้าซื้อ';
  } else if (locked.tp2HitAt || (p.takeProfit2 > 0 && livePrice >= p.takeProfit2)) {
    liveStatus = 'TP2_HIT';
    statusLabelThai = 'ถึงเป้าหลัก TP2 แล้ว';
  } else if (locked.tp1HitAt || (p.takeProfit1 > 0 && livePrice >= p.takeProfit1)) {
    liveStatus = 'TP1_HIT';
    statusLabelThai = 'ถึงเป้าทำกำไรแรกแล้ว';
  } else if (p.stopLoss > 0 && livePrice <= p.stopLoss * 1.006) {
    liveStatus = 'WATCH_SL';
    statusLabelThai = 'ใกล้จุดตัดขาดทุน • เฝ้าระวัง';
  } else if (livePrice < p.entryLow) {
    liveStatus = 'WATCH_SL';
    statusLabelThai = 'ต่ำกว่าโซนรับ • ระวังหลุด SL';
  } else if (livePrice >= p.entryLow && livePrice <= p.entryHigh) {
    liveStatus = 'IN_ZONE';
    statusLabelThai = 'ราคาอยู่ในโซนเข้าซื้อ';
  } else {
    liveStatus = 'WAITING_ENTRY';
    statusLabelThai = p.action === 'ENTRY' ? 'เข้าซื้อได้ • ล็อกแผนไว้' : 'รอราคาย่อเข้าโซนรับ';
  }

  return { record: locked, liveStatus, statusLabelThai };
}
