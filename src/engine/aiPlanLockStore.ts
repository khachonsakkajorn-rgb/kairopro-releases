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

const STORAGE_KEY = 'kairo_locked_ai_plans_v1';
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
    // Keep most recent 150 locked plans so localStorage stays lightweight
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
  if (horizon === 'SHORT') return 4 * 24 * 3600 * 1000; // 4 days
  if (horizon === 'MEDIUM') return 21 * 24 * 3600 * 1000; // 21 days
  return 60 * 24 * 3600 * 1000; // 60 days
}

/**
 * Resolves a professional, non-flip-flopping locked AI plan for (assetId, horizon).
 * - Locks the initial AI plan with its exact creation date & time.
 * - Keeps the plan stable while price trades within structure.
 * - Automatically revises ONLY if:
 *   1) Price breaks decisively below SL (or stays below SL buffer for >= 20 minutes)
 *   2) Price surged well past TP2 (>6%, plan fully completed)
 *   3) Plan exceeded its horizon structural validity window
 */
export function resolveLockedAIPlan(params: {
  assetId: string;
  horizon: TradeHorizon;
  category: AssetCategory;
  livePrice: number;
  freshPlan: TimeframeTradePlan;
  forceRefresh?: boolean;
}): {
  record: LockedAIPlanRecord;
  liveStatus: LockedPlanLiveStatus;
  statusLabelThai: string;
} {
  const { assetId, horizon, category, livePrice, freshPlan, forceRefresh = false } = params;
  const key = `${assetId}::${horizon}`;
  const now = Date.now();
  const all = readAllLocked();
  const existing = all[key];

  const isForex = category === 'FOREX';
  const slNoiseMult = isForex ? 0.998 : 0.992;
  const slHardBreakMult = isForex ? 0.992 : 0.965;
  const tp2DoneMult = isForex ? 1.012 : 1.06;
  const sustainedBreakMs = 20 * 60 * 1000; // 20 min sustained break confirmation

  let record = existing;
  let shouldReplace = !existing || forceRefresh;
  let reviseReason: string | null = forceRefresh ? 'อัปเดตแผนใหม่ตามคำสั่งผู้ใช้' : null;

  if (existing && !forceRefresh && livePrice > 0) {
    const p = existing.plan;
    const ageMs = now - existing.createdAt;
    const maxAgeMs = getMaxAgeMs(horizon);

    if (ageMs > maxAgeMs) {
      shouldReplace = true;
      reviseReason = 'แผนเดิมครบระยะเวลาโครงสร้างแล้ว AI จึงวิเคราะห์และออกแผนใหม่';
    } else if (p.stopLoss > 0 && livePrice < p.stopLoss * slHardBreakMult) {
      // Decisive structural breakdown below Stop Loss
      shouldReplace = true;
      reviseReason = 'กราฟหลุดแนว Stop Loss ชัดเจน แผนเดิมใช้ไม่ได้แล้ว AI จึงปรับแผนใหม่';
    } else if (p.stopLoss > 0 && livePrice < p.stopLoss * slNoiseMult) {
      // Below SL buffer: start or check sustained timer (avoid 1-second wick noise!)
      if (!existing.invalidatedSince) {
        existing.invalidatedSince = now;
        all[key] = existing;
        writeAllLocked(all);
      } else if (now - existing.invalidatedSince >= sustainedBreakMs) {
        shouldReplace = true;
        reviseReason = 'ราคาหลุดแนว Stop Loss ต่อเนื่องกว่า 20 นาที โครงสร้างเปลี่ยน AI จึงออกแผนใหม่';
      }
    } else {
      // Price recovered above SL -> clear temporary invalidation timer
      if (existing.invalidatedSince) {
        existing.invalidatedSince = null;
        all[key] = existing;
        writeAllLocked(all);
      }
      if (p.takeProfit2 > 0 && livePrice > p.takeProfit2 * tp2DoneMult) {
        shouldReplace = true;
        reviseReason = 'แผนเดิมทำกำไรทะลุเป้า TP2 เรียบร้อยแล้ว AI จึงวางแผนรอบใหม่ให้';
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
    // Update TP hit milestones on the locked plan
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
  let statusLabelThai = 'แผนยังใช้ได้ • รอเข้าโซน';

  if (locked.tp2HitAt || (p.takeProfit2 > 0 && livePrice >= p.takeProfit2)) {
    liveStatus = 'TP2_HIT';
    statusLabelThai = 'ถึงเป้าหลัก TP2 แล้ว';
  } else if (locked.tp1HitAt || (p.takeProfit1 > 0 && livePrice >= p.takeProfit1)) {
    liveStatus = 'TP1_HIT';
    statusLabelThai = 'ถึงเป้าแรก TP1 แล้ว';
  } else if (p.stopLoss > 0 && livePrice <= p.stopLoss * 1.006) {
    liveStatus = 'WATCH_SL';
    statusLabelThai = 'ใกล้แนว SL • เฝ้าระวังโครงสร้าง';
  } else if (livePrice >= p.entryLow && livePrice <= p.entryHigh) {
    liveStatus = 'IN_ZONE';
    statusLabelThai = 'ราคาอยู่ในโซนเข้าซื้อ';
  } else if (livePrice > p.entryHigh) {
    liveStatus = 'WAITING_ENTRY';
    statusLabelThai = 'แผนกำลังทำงาน • ล็อกแผนไว้';
  } else {
    liveStatus = 'IN_ZONE';
    statusLabelThai = 'โซนรับลึก • อยู่ในกรอบแผน';
  }

  return { record: locked, liveStatus, statusLabelThai };
}
