import type { AssetCategory, Timeframe, TimeframeTradePlan, TradeHorizon } from '../types';
import { isLeveragedFxInstrument } from './forexAiEngine';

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

// v8 key isolates per-timeframe MTF adaptive plans (M15/H1/H4/D1/W1/MN) + SHORT invalidation/TP2 fixes
const STORAGE_KEY = 'kairo_locked_ai_plans_v8';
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

function getMaxAgeMs(horizon: TradeHorizon, scopeKey?: string): number {
  if (scopeKey === 'M15' || scopeKey === '1D') return 6 * 3600 * 1000;
  if (scopeKey === 'H1' || scopeKey === '5D') return 18 * 3600 * 1000;
  if (scopeKey === 'H4' || scopeKey === '1M') return 3 * 24 * 3600 * 1000;
  if (scopeKey === 'D1' || scopeKey === '3M' || scopeKey === '6M' || scopeKey === 'YTD' || scopeKey === '1Y') {
    return 14 * 24 * 3600 * 1000;
  }
  if (horizon === 'SHORT') return 3 * 24 * 3600 * 1000; // 3 days
  if (horizon === 'MEDIUM') return 14 * 24 * 3600 * 1000; // 14 days
  return 45 * 24 * 3600 * 1000; // 45 days
}

/**
 * Resolves a professional, Single-Source-of-Truth locked AI plan for (assetId, scopeKey || horizon).
 * - NEVER locks fallback scanner data (`freshPlan` must come from real `aiReport`).
 * - Keeps the plan stable while price trades within structure.
 * - Automatically updates ONLY when:
 *   1) Price breaks decisively below SL (or stays below SL for >= 20 min)
 *   2) Price completed TP2
 *   3) Fresh real AI verdict reversed sharply (ENTRY <-> EXIT / direction flip) or score shifted >= 18 pts
 *   4) Plan exceeded its timeframe validity window
 */
export function resolveLockedAIPlan(params: {
  assetId: string;
  horizon: TradeHorizon;
  scopeKey?: Timeframe | string;
  category: AssetCategory;
  symbol?: string;
  livePrice: number;
  freshPlan: TimeframeTradePlan | null;
  forceRefresh?: boolean;
}): {
  record: LockedAIPlanRecord;
  liveStatus: LockedPlanLiveStatus;
  statusLabelThai: string;
  needsPersist?: boolean;
} | null {
  const { assetId, horizon, scopeKey, category, symbol, livePrice, freshPlan, forceRefresh = false } = params;
  if (!freshPlan) return null;

  const key = `${assetId}::${scopeKey || horizon}`;
  const now = Date.now();
  const all = readAllLocked();
  const existing = all[key];

  const isFxSpot = isLeveragedFxInstrument({ category, symbol: symbol || assetId });
  const isMicroTf = scopeKey === 'M15' || scopeKey === 'H1' || scopeKey === '1D' || scopeKey === '5D';
  const slNoiseRatio = isFxSpot ? (isMicroTf ? 0.0008 : 0.002) : isMicroTf ? 0.004 : 0.008;
  const slHardBreakRatio = isFxSpot ? (isMicroTf ? 0.003 : 0.008) : isMicroTf ? 0.015 : 0.035;
  const tp2DoneRatio = isFxSpot ? (isMicroTf ? 0.004 : 0.012) : isMicroTf ? 0.025 : 0.06;
  const sustainedBreakMs = isMicroTf ? 8 * 60 * 1000 : 20 * 60 * 1000;

  let record: LockedAIPlanRecord | undefined = existing ? { ...existing } : undefined;
  let shouldReplace = !existing || forceRefresh;
  let needsPersist = false;
  let reviseReason: string | null = forceRefresh ? 'อัปเดตแผนใหม่ตามคำสั่งผู้ใช้' : null;

  const isPlanShort = (plan: TimeframeTradePlan) =>
    plan.direction === 'SHORT' ||
    (plan.direction !== 'LONG' && plan.stopLoss > plan.entryHigh && plan.takeProfit1 < plan.entryLow);

  if (existing && !forceRefresh && livePrice > 0) {
    const p = existing.plan;
    const isShort = isPlanShort(p);
    const ageMs = now - existing.createdAt;
    const maxAgeMs = getMaxAgeMs(horizon, scopeKey);
    const regimeReversed =
      (p.action === 'ENTRY' && freshPlan.action === 'EXIT') ||
      (p.action === 'EXIT' && freshPlan.action === 'ENTRY') ||
      (p.direction && freshPlan.direction && p.direction !== freshPlan.direction) ||
      Math.abs((freshPlan.convictionScore || 0) - (p.convictionScore || 0)) >= 18;

    const slHardBroken =
      p.stopLoss > 0 &&
      (isShort
        ? livePrice > p.stopLoss * (1 + slHardBreakRatio)
        : livePrice < p.stopLoss * (1 - slHardBreakRatio));
    const slNoiseBroken =
      p.stopLoss > 0 &&
      (isShort
        ? livePrice > p.stopLoss * (1 + slNoiseRatio)
        : livePrice < p.stopLoss * (1 - slNoiseRatio));
    const tp2Exceeded =
      p.takeProfit2 > 0 &&
      (isShort
        ? livePrice < p.takeProfit2 * (1 - tp2DoneRatio)
        : livePrice > p.takeProfit2 * (1 + tp2DoneRatio));

    if (ageMs > maxAgeMs) {
      shouldReplace = true;
      reviseReason = 'แผนเดิมครบระยะเวลาโครงสร้างแล้ว AI จึงออกแผนใหม่';
    } else if (regimeReversed) {
      shouldReplace = true;
      reviseReason = 'ทิศทางโครงสร้างตลาดเปลี่ยนชัดเจน AI จึงปรับแผนให้ตรงสถานการณ์จริง';
    } else if (slHardBroken) {
      shouldReplace = true;
      reviseReason = 'ราคาข้ามแนวตัดขาดทุนชัดเจน AI จึงปรับแผนใหม่';
    } else if (slNoiseBroken) {
      if (!existing.invalidatedSince) {
        record!.invalidatedSince = now;
        needsPersist = true;
      } else if (now - existing.invalidatedSince >= sustainedBreakMs) {
        shouldReplace = true;
        reviseReason = 'ราคาทะลุแนว SL ต่อเนื่องกว่า 20 นาที AI จึงออกแผนใหม่';
      }
    } else {
      if (existing.invalidatedSince) {
        record!.invalidatedSince = null;
        needsPersist = true;
      }
      if (tp2Exceeded) {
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
    needsPersist = true;
  } else if (record) {
    const p = record.plan;
    const isShort = isPlanShort(p);
    const tp1Hit = p.takeProfit1 > 0 && (isShort ? livePrice <= p.takeProfit1 : livePrice >= p.takeProfit1);
    const tp2Hit = p.takeProfit2 > 0 && (isShort ? livePrice <= p.takeProfit2 : livePrice >= p.takeProfit2);
    if (tp1Hit && !record.tp1HitAt) {
      record.tp1HitAt = now;
      needsPersist = true;
    }
    if (tp2Hit && !record.tp2HitAt) {
      record.tp2HitAt = now;
      needsPersist = true;
    }
  }

  const locked = record!;
  const p = locked.plan;
  const isShort = isPlanShort(p);

  let liveStatus: LockedPlanLiveStatus = 'WAITING_ENTRY';
  let statusLabelThai = isShort ? 'รอราคาเด้งเข้าโซน SELL' : 'รอราคาย่อเข้าโซนรับ';

  const tp1HitNow = p.takeProfit1 > 0 && (isShort ? livePrice <= p.takeProfit1 : livePrice >= p.takeProfit1);
  const tp2HitNow = p.takeProfit2 > 0 && (isShort ? livePrice <= p.takeProfit2 : livePrice >= p.takeProfit2);
  const nearSl =
    p.stopLoss > 0 &&
    (isShort ? livePrice >= p.stopLoss * 0.994 : livePrice <= p.stopLoss * 1.006);
  const pastEntryWrongSide = isShort ? livePrice > p.entryHigh : livePrice < p.entryLow;

  if (p.action === 'EXIT') {
    liveStatus = 'WATCH_SL';
    statusLabelThai = 'โครงสร้างไม่ชัด • ชะลอเข้าเทรด';
  } else if (locked.tp2HitAt || tp2HitNow) {
    liveStatus = 'TP2_HIT';
    statusLabelThai = 'ถึงเป้าหลัก TP2 แล้ว';
  } else if (locked.tp1HitAt || tp1HitNow) {
    liveStatus = 'TP1_HIT';
    statusLabelThai = 'ถึงเป้าทำกำไรแรกแล้ว';
  } else if (nearSl) {
    liveStatus = 'WATCH_SL';
    statusLabelThai = 'ใกล้จุดตัดขาดทุน • เฝ้าระวัง';
  } else if (pastEntryWrongSide) {
    liveStatus = 'WATCH_SL';
    statusLabelThai = isShort ? 'สูงกว่าโซน SELL • ระวังชน SL' : 'ต่ำกว่าโซนรับ • ระวังหลุด SL';
  } else if (livePrice >= p.entryLow && livePrice <= p.entryHigh) {
    liveStatus = 'IN_ZONE';
    statusLabelThai = isShort ? 'ราคาอยู่ในโซนเข้า SELL' : 'ราคาอยู่ในโซนเข้าซื้อ';
  } else {
    liveStatus = 'WAITING_ENTRY';
    statusLabelThai =
      p.action === 'ENTRY'
        ? isShort
          ? 'เข้า SELL ได้ • ล็อกแผนไว้'
          : 'เข้าซื้อได้ • ล็อกแผนไว้'
        : isShort
        ? 'รอราคาเด้งเข้าโซน SELL'
        : 'รอราคาย่อเข้าโซนรับ';
  }

  return { record: locked, liveStatus, statusLabelThai, needsPersist };
}

export function persistLockedAIPlan(record: LockedAIPlanRecord): void {
  const all = readAllLocked();
  all[record.key] = record;
  writeAllLocked(all);
}
