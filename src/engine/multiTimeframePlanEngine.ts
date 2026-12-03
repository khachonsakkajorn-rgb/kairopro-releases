import {
  AIAnalysisReport,
  InstitutionalReport,
  MarketDetailSnapshot,
  NewsArticleItem,
  RawCandle,
  SignalAction,
  Timeframe,
  TimeframeTradePlan,
  TradeHorizon,
  UniverseAssetItem,
} from '../types';
import { getAssetPriceDecimals, getForexPipSize } from '../utils/format';
import { runOnDeviceAIAnalyst } from './aiAnalystEngine';
import { isLeveragedFxInstrument, runDedicatedForexAIAnalyst } from './forexAiEngine';
import { clamp, computeAtrSeries, fmtPrice } from './quantPrimitives';

interface TimeframeProfileMeta {
  horizon: TradeHorizon;
  labelThai: string;
  timeframeHint: string;
  estimatedDurationThai: string;
  isBaseDaily: boolean;
  /** Target ATR-based Stop cushion & R:R bounds scaled to timeframe behavior */
  slAtrMult: number;
  tp1RrMin: number;
  tp2RrExt: number;
}

const TF_PROFILES: Record<Timeframe, TimeframeProfileMeta> = {
  // Forex Institutional Hierarchy (M15 -> H1 -> H4 -> D1 -> W1 -> MN)
  M15: {
    horizon: 'SHORT',
    labelThai: 'เทรดสั้น (M15 Sniper)',
    timeframeHint: 'M15 (1–4 ชม.)',
    estimatedDurationThai: '1–4 ชั่วโมง',
    isBaseDaily: false,
    slAtrMult: 1.35,
    tp1RrMin: 1.75,
    tp2RrExt: 0.9,
  },
  H1: {
    horizon: 'SHORT',
    labelThai: 'เทรดระหว่างวัน (H1 Intraday)',
    timeframeHint: 'H1 (จบในวัน)',
    estimatedDurationThai: '4–18 ชั่วโมง',
    isBaseDaily: false,
    slAtrMult: 1.45,
    tp1RrMin: 1.85,
    tp2RrExt: 0.95,
  },
  H4: {
    horizon: 'MEDIUM',
    labelThai: 'สวิงโครงสร้าง (H4 Dealing)',
    timeframeHint: 'H4 (1–5 วัน)',
    estimatedDurationThai: '1–5 วันทำการ',
    isBaseDaily: false,
    slAtrMult: 1.65,
    tp1RrMin: 1.95,
    tp2RrExt: 1.0,
  },
  D1: {
    horizon: 'MEDIUM',
    labelThai: 'แผนหลัก (D1 Macro)',
    timeframeHint: 'D1 (3–10 วัน)',
    estimatedDurationThai: '3–10 วันทำการ',
    isBaseDaily: true,
    slAtrMult: 1.85,
    tp1RrMin: 2.05,
    tp2RrExt: 1.0,
  },
  W1: {
    horizon: 'LONG',
    labelThai: 'ถือเทรนด์ (W1 Weekly)',
    timeframeHint: 'W1 (2–8 สัปดาห์)',
    estimatedDurationThai: '2–8 สัปดาห์',
    isBaseDaily: false,
    slAtrMult: 2.25,
    tp1RrMin: 2.2,
    tp2RrExt: 1.15,
  },
  MN: {
    horizon: 'LONG',
    labelThai: 'ภาพใหญ่ (MN Monthly)',
    timeframeHint: 'MN (2–6 เดือน)',
    estimatedDurationThai: '2–6 เดือน',
    isBaseDaily: false,
    slAtrMult: 2.5,
    tp1RrMin: 2.35,
    tp2RrExt: 1.25,
  },

  // Equity / Crypto / Commodity Hierarchy
  '1D': {
    horizon: 'SHORT',
    labelThai: 'เดย์เทรด (1D Intraday)',
    timeframeHint: '1D (จบในวัน)',
    estimatedDurationThai: 'ระหว่างวัน – 1 วันทำการ',
    isBaseDaily: false,
    slAtrMult: 1.35,
    tp1RrMin: 1.65,
    tp2RrExt: 0.9,
  },
  '5D': {
    horizon: 'SHORT',
    labelThai: 'สวิงสั้น (5D Intraday)',
    timeframeHint: '5D (2–5 วัน)',
    estimatedDurationThai: '2–5 วันทำการ',
    isBaseDaily: false,
    slAtrMult: 1.5,
    tp1RrMin: 1.75,
    tp2RrExt: 0.95,
  },
  '1M': {
    horizon: 'SHORT',
    labelThai: 'สวิงระยะสั้น (1M Daily)',
    timeframeHint: '1M (1–3 สัปดาห์)',
    estimatedDurationThai: '1–3 สัปดาห์',
    isBaseDaily: true,
    slAtrMult: 1.6,
    tp1RrMin: 1.8,
    tp2RrExt: 1.0,
  },
  '3M': {
    horizon: 'MEDIUM',
    labelThai: 'ระยะกลาง (Swing 3M)',
    timeframeHint: '3M (Swing / Position)',
    estimatedDurationThai: '3–8 สัปดาห์',
    isBaseDaily: true,
    slAtrMult: 1.75,
    tp1RrMin: 1.9,
    tp2RrExt: 1.0,
  },
  '6M': {
    horizon: 'MEDIUM',
    labelThai: 'ระยะกลาง (Trend 6M)',
    timeframeHint: '6M (Position)',
    estimatedDurationThai: '1–4 เดือน',
    isBaseDaily: true,
    slAtrMult: 1.85,
    tp1RrMin: 1.95,
    tp2RrExt: 1.05,
  },
  YTD: {
    horizon: 'MEDIUM',
    labelThai: 'รอบปีปัจจุบัน (YTD)',
    timeframeHint: 'YTD (Trend)',
    estimatedDurationThai: '1–5 เดือน',
    isBaseDaily: true,
    slAtrMult: 1.85,
    tp1RrMin: 1.95,
    tp2RrExt: 1.05,
  },
  '1Y': {
    horizon: 'MEDIUM',
    labelThai: 'ภาพหลัก 1 ปี (1Y Daily)',
    timeframeHint: '1Y (Cycle)',
    estimatedDurationThai: '2–6 เดือน',
    isBaseDaily: true,
    slAtrMult: 1.9,
    tp1RrMin: 2.0,
    tp2RrExt: 1.1,
  },
  '3Y': {
    horizon: 'LONG',
    labelThai: 'ลงทุนรอบใหญ่ (3Y Weekly)',
    timeframeHint: '3Y (Multi-Quarter)',
    estimatedDurationThai: '3–9 เดือน',
    isBaseDaily: false,
    slAtrMult: 2.2,
    tp1RrMin: 2.15,
    tp2RrExt: 1.15,
  },
  '5Y': {
    horizon: 'LONG',
    labelThai: 'ลงทุนระยะยาว (5Y Weekly)',
    timeframeHint: '5Y (Secular Trend)',
    estimatedDurationThai: '6–18 เดือน',
    isBaseDaily: false,
    slAtrMult: 2.35,
    tp1RrMin: 2.25,
    tp2RrExt: 1.2,
  },
  '10Y': {
    horizon: 'LONG',
    labelThai: 'วัฏจักรยาว (10Y Monthly)',
    timeframeHint: '10Y (Macro Cycle)',
    estimatedDurationThai: '1–3 ปี',
    isBaseDaily: false,
    slAtrMult: 2.5,
    tp1RrMin: 2.35,
    tp2RrExt: 1.25,
  },
  MAX: {
    horizon: 'LONG',
    labelThai: 'ภาพรวมสูงสุด (MAX Secular)',
    timeframeHint: 'MAX (Long Cycle)',
    estimatedDurationThai: '1–5 ปี',
    isBaseDaily: false,
    slAtrMult: 2.5,
    tp1RrMin: 2.4,
    tp2RrExt: 1.3,
  },
};

/**
 * Recalibrates an aligned directional plan (same thesis as HTF Macro) onto the active
 * chart timeframe's actual volatility (ATR), local swings, and OB/FVG liquidity bounds.
 * Example: keeps D1 SELL bias on M15/H1 while tightening SL & TP1/TP2 to realistic intraday distances.
 */
function recalibratePlanLevelsToChartCandles(params: {
  basePlan: TimeframeTradePlan;
  localPlan: TimeframeTradePlan;
  direction: 'LONG' | 'SHORT' | 'NEUTRAL';
  action: SignalAction;
  candles: RawCandle[];
  price: number;
  pxDec: number;
  isFx: boolean;
  pipSize: number;
  currency: 'USD' | 'THB';
  category: UniverseAssetItem['category'];
  symbol: string;
  meta: TimeframeProfileMeta;
}): TimeframeTradePlan {
  const {
    basePlan,
    localPlan,
    direction,
    action,
    candles,
    price,
    pxDec,
    isFx,
    pipSize,
    currency,
    category,
    symbol,
    meta,
  } = params;

  const rPx = (v: number) => Number(v.toFixed(pxDec));
  const fp = (v: number) => fmtPrice(v, currency, category, symbol, pxDec);
  const minFloor = pxDec >= 5 ? 0.0001 : pxDec >= 3 ? 0.001 : 0.01;
  const minTick = pxDec >= 5 ? 0.0001 : pxDec >= 3 ? 0.001 : 0.01;

  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const closes = candles.map((c) => c.close);
  const atrArr = computeAtrSeries(highs, lows, closes, 14);
  const rawAtr = atrArr[atrArr.length - 1] || Math.abs(localPlan.stopLoss - localPlan.entryLow) * 0.6;
  const chartAtr = Math.max(minTick * 5, rawAtr, price * (isFx ? 0.0008 : 0.0025));

  const recentHigh = Math.max(...highs.slice(-24));
  const recentLow = Math.min(...lows.slice(-24));

  // Location Anti-Chase Guard: NEVER issue immediate ENTRY SELL at floor or ENTRY BUY at ceiling
  let safeAction: SignalAction = action;
  if (safeAction === 'ENTRY') {
    const intoSupportWall = direction === 'SHORT' && price <= recentLow + chartAtr * 0.5;
    const intoResistanceWall = direction === 'LONG' && price >= recentHigh - chartAtr * 0.5;
    if (intoSupportWall || intoResistanceWall) {
      safeAction = 'WAIT';
    }
  }

  let eLo = localPlan.entryLow;
  let eHi = localPlan.entryHigh;
  let slV = localPlan.stopLoss;
  let tp1V = localPlan.takeProfit1;
  let tp2V = localPlan.takeProfit2;

  const needRebuildDirection =
    (direction !== 'NEUTRAL' && localPlan.direction !== direction) || safeAction !== action;

  if (needRebuildDirection) {
    if (direction === 'SHORT') {
      const obBand = localPlan.fxSignals?.smcLevels?.bearishOB || localPlan.fxSignals?.smcLevels?.supplyZone;
      const supplyMid = obBand
        ? clamp((obBand.low + obBand.high) / 2, price + minTick * 2, price + chartAtr * 1.45)
        : clamp(Math.max(price + chartAtr * 0.45, recentHigh - chartAtr * 0.2), price + minTick * 2, price + chartAtr * 1.45);
      eLo = rPx(Math.max(minFloor, safeAction === 'ENTRY' ? price - chartAtr * 0.12 : supplyMid - chartAtr * 0.22));
      eHi = rPx(Math.max(eLo + minTick * 2, safeAction === 'ENTRY' ? price + chartAtr * 0.35 : supplyMid + chartAtr * 0.24));
      const refE = safeAction === 'ENTRY' ? price : (eLo + eHi) / 2;
      slV = rPx(Math.max(eHi + chartAtr * meta.slAtrMult, Math.min(eHi + chartAtr * 2.6, recentHigh + chartAtr * 0.3)));
      const riskD = Math.max(minTick, slV - refE);
      tp1V = rPx(Math.max(minFloor, refE - riskD * meta.tp1RrMin));
      tp2V = rPx(Math.max(minFloor, tp1V - riskD * meta.tp2RrExt));
    } else {
      const obBand = localPlan.fxSignals?.smcLevels?.bullishOB || localPlan.fxSignals?.smcLevels?.demandZone;
      const demandMid = obBand
        ? clamp((obBand.low + obBand.high) / 2, Math.max(minFloor, price - chartAtr * 1.45), price - minTick * 2)
        : clamp(Math.min(price - chartAtr * 0.45, recentLow + chartAtr * 0.2), Math.max(minFloor, price - chartAtr * 1.45), price - minTick * 2);
      eHi = rPx(Math.max(minFloor, safeAction === 'ENTRY' ? price + chartAtr * 0.12 : demandMid + chartAtr * 0.22));
      eLo = rPx(Math.max(minFloor, Math.min(eHi - minTick * 2, safeAction === 'ENTRY' ? price - chartAtr * 0.35 : demandMid - chartAtr * 0.24)));
      const refE = safeAction === 'ENTRY' ? price : (eLo + eHi) / 2;
      slV = rPx(Math.max(minFloor, Math.min(eLo - chartAtr * meta.slAtrMult, Math.max(eLo - chartAtr * 2.6, recentLow - chartAtr * 0.3))));
      const riskD = Math.max(minTick, refE - slV);
      tp1V = rPx(refE + riskD * meta.tp1RrMin);
      tp2V = rPx(tp1V + riskD * meta.tp2RrExt);
    }
  } else {
    // Same direction as local analysis — ensure monotonic cleanly scaled geometry
    eLo = rPx(Math.max(minFloor, Math.min(eLo, eHi)));
    eHi = rPx(Math.max(eLo + minTick, Math.max(eLo, eHi)));
  }

  const refAnchor = safeAction === 'ENTRY' ? price : (eLo + eHi) / 2;
  const finalRisk = Math.max(minTick, Math.abs(refAnchor - slV));
  const finalReward = Math.max(0, Math.abs(tp1V - refAnchor));
  const rr = Number(clamp(finalReward / finalRisk, 0.2, 6.5).toFixed(2));
  const slPips = isFx ? Math.max(4, Math.round(Math.abs(refAnchor - slV) / Math.max(pipSize, 1e-6))) : 0;
  const tpPips = isFx ? Math.max(6, Math.round(Math.abs(tp1V - refAnchor) / Math.max(pipSize, 1e-6))) : 0;

  const actionLabelThai =
    safeAction === 'EXIT'
      ? basePlan.actionLabelThai || 'ชะลอรอโครงสร้างชัดเจน'
      : direction === 'SHORT'
      ? safeAction === 'ENTRY'
        ? `เข้า SELL ได้ (${meta.timeframeHint})`
        : `รอเด้งดัก SELL โซนต้าน`
      : safeAction === 'ENTRY'
      ? `เข้าซื้อได้ (${meta.timeframeHint})`
      : `รอย่อดักซื้อโซนรับ`;

  const sideWord = direction === 'SHORT' ? 'SELL' : 'BUY';
  const durationBasisThai = isFx
    ? `ปรับสเกลตาม ${meta.timeframeHint} • ATR ~${Math.max(2, Math.round(chartAtr / Math.max(pipSize, 1e-6)))}p • SL ${slPips}p / TP1 ${tpPips}p`
    : `ปรับสเกลตามความผันผวนจริงบนกรอบ ${meta.timeframeHint} (ATR ${fp(chartAtr)})`;

  const reasoningThai =
    safeAction === 'EXIT'
      ? basePlan.reasoningThai
      : `แผนอิงภาพใหญ่ ${sideWord} ร่วมกับโครงสร้างย่อยกรอบ ${meta.timeframeHint}: โซนเข้า ${fp(eLo)}–${fp(eHi)} | คุม SL ${fp(slV)} | เป้าเก็บใกล้ TP1 ${fp(tp1V)} (R:R ${rr}x)`;

  const planStepsThai =
    safeAction === 'EXIT'
      ? basePlan.planStepsThai
      : direction === 'SHORT'
      ? [
          `${
            safeAction === 'ENTRY' ? 'เปิด SELL ในโซน' : 'ตั้งรอ Sell Limit โซนเด้ง'
          } ${fp(eLo)} – ${fp(eHi)} (ตามเทรนด์ใหญ่ D1 ปรับระยะ ${meta.timeframeHint})`,
          `วาง Stop Loss บนที่ ${fp(slV)}${isFx ? ` (ระยะ ${slPips} pips)` : ''}`,
          `เก็บเป้าแรก TP1 ที่ ${fp(tp1V)}${isFx ? ` (+${tpPips}p)` : ''} และปล่อยลุ้น TP2 ${fp(tp2V)}`,
        ]
      : [
          `${
            safeAction === 'ENTRY' ? 'เปิด BUY ในโซน' : 'ตั้งรอ Buy Limit โซนย่อ'
          } ${fp(eLo)} – ${fp(eHi)} (ตามเทรนด์ใหญ่ D1 ปรับระยะ ${meta.timeframeHint})`,
          `วาง Stop Loss ล่างที่ ${fp(slV)}${isFx ? ` (ระยะ ${slPips} pips)` : ''}`,
          `เก็บเป้าแรก TP1 ที่ ${fp(tp1V)}${isFx ? ` (+${tpPips}p)` : ''} และปล่อยลุ้น TP2 ${fp(tp2V)}`,
        ];

  return {
    ...localPlan,
    horizon: meta.horizon,
    labelThai: meta.labelThai,
    timeframeHint: meta.timeframeHint,
    estimatedDurationThai: meta.estimatedDurationThai,
    direction,
    action: safeAction,
    actionLabelThai,
    entryLow: eLo,
    entryHigh: eHi,
    stopLoss: slV,
    takeProfit1: tp1V,
    takeProfit2: tp2V,
    riskReward: rr,
    durationBasisThai,
    reasoningThai,
    planStepsThai,
    recommendedRiskPct: basePlan.recommendedRiskPct,
    suggestedAllocPct: basePlan.suggestedAllocPct,
    sessionQualityThai: basePlan.sessionQualityThai || localPlan.sessionQualityThai,
    fxSignals: localPlan.fxSignals || basePlan.fxSignals,
  };
}

/**
 * Institutional Multi-Timeframe Plan Adapter:
 * Analyzes real candles on the active chart timeframe (M15/H1/H4/D1/W1/MN or 1D..MAX)
 * against the D1 Macro Anchor:
 *  - Same / compatible thesis -> ALIGNED: preserves directional discipline while adapting Entry/SL/TP widths to the timeframe
 *  - Authentic opposing structural break (CHoCH + high conviction) -> COUNTER_SHIFT: builds a specialized LTF counter plan with capped risk
 *  - Base D1 / daily window -> MACRO: preserves the master daily anchor unchanged
 */
export function buildChartTimeframeAwarePlan(params: {
  asset: UniverseAssetItem;
  timeframe: Timeframe;
  candles: RawCandle[];
  macroReport: AIAnalysisReport | null;
  livePrice: number;
  news: NewsArticleItem[];
  holders: InstitutionalReport;
  marketSnapshot?: MarketDetailSnapshot | null;
}): {
  plan: TimeframeTradePlan | null;
  chartAiReport: AIAnalysisReport | null;
} {
  const { asset, timeframe, candles, macroReport, livePrice, news, holders, marketSnapshot } = params;
  if (!macroReport?.timeframePlans) {
    return { plan: null, chartAiReport: macroReport };
  }

  const meta = TF_PROFILES[timeframe] || TF_PROFILES['D1'];
  const horizonPlan = macroReport.timeframePlans[meta.horizon] || macroReport.timeframePlans.MEDIUM;
  const macroDirAnchorPlan =
    meta.horizon === 'LONG'
      ? macroReport.timeframePlans.LONG
      : macroReport.timeframePlans.MEDIUM;

  // 1) Base Daily timeframes or insufficient LTF history -> return Master Macro Plan unchanged
  if (meta.isBaseDaily || candles.length < 24) {
    const tagged: TimeframeTradePlan = {
      ...horizonPlan,
      timeframeCode: timeframe,
      mtfRelation: 'MACRO',
      mtfAlignmentNoteThai:
        timeframe === 'D1' || timeframe === '3M' || timeframe === '1Y'
          ? 'แผนหลัก Macro (D1) — ใช้กำหนดทิศทางหลักของตลาด'
          : `ใช้แผนโครงสร้างรายวัน (${meta.timeframeHint}) ร่วมกับภาพใหญ่`,
    };
    return { plan: tagged, chartAiReport: macroReport };
  }

  const px = livePrice > 0 ? livePrice : asset.price;
  const itemForTf: UniverseAssetItem = { ...asset, price: px };
  const isFx = isLeveragedFxInstrument(asset);
  const pxDec = getAssetPriceDecimals(itemForTf);
  const pipSize = isFx ? asset.pipSize || getForexPipSize(asset.symbol, px) : 0.01;

  // 2) Run real AI analysis directly on the active timeframe's candles
  const localReport = isFx
    ? runDedicatedForexAIAnalyst({
        item: itemForTf,
        candles,
        news,
        holders,
        marketSnapshot,
      })
    : runOnDeviceAIAnalyst({
        item: itemForTf,
        candles,
        news,
        holders,
        marketSnapshot,
      });

  const localRawPlan =
    localReport.timeframePlans?.[meta.horizon] ||
    localReport.timeframePlans?.MEDIUM ||
    horizonPlan;

  // For Spot FX / Gold / Silver: apply Top-Down Macro Alignment vs Genuine Structural Divergence
  if (isFx) {
    const macroDir = macroDirAnchorPlan.direction || 'NEUTRAL';
    const localDir = localRawPlan.direction || 'NEUTRAL';
    const smcTag = localRawPlan.fxSignals?.smcLevels?.structureTag || '';
    const hasShiftStructure = smcTag === 'CHOCH_BULL' || smcTag === 'CHOCH_BEAR' || smcTag === 'BOS_BULL' || smcTag === 'BOS_BEAR';

    const sameDir =
      macroDir === 'NEUTRAL' ||
      localDir === macroDir;

    const genuineCounterShift =
      macroDir !== 'NEUTRAL' &&
      localDir !== 'NEUTRAL' &&
      localDir !== macroDir &&
      localRawPlan.convictionScore >= 62 &&
      (localRawPlan.planAudit?.confluenceCount ?? 0) >= 3 &&
      (hasShiftStructure || localRawPlan.convictionScore >= macroDirAnchorPlan.convictionScore + 3);

    if (sameDir && localDir !== 'NEUTRAL') {
      // Aligned with Macro D1 — adapt distances, duration & SMC/Fib levels to active chart timeframe
      const adapted = recalibratePlanLevelsToChartCandles({
        basePlan: macroDirAnchorPlan,
        localPlan: localRawPlan,
        direction: localDir,
        action: localRawPlan.action,
        candles,
        price: px,
        pxDec,
        isFx: true,
        pipSize,
        currency: asset.currency,
        category: asset.category,
        symbol: asset.symbol,
        meta,
      });
      return {
        plan: {
          ...adapted,
          timeframeCode: timeframe,
          mtfRelation: 'ALIGNED',
          mtfAlignmentNoteThai:
            macroDir === 'NEUTRAL'
              ? `กรอบ ${timeframe} จับจังหวะชัดขึ้นจากภาพรวม D1 — ปรับระยะเข้า–SL–TP พอดีรอบ ${timeframe}`
              : `สอดคล้องภาพใหญ่ D1 (ฝั่ง ${macroDir}) • ปรับระยะ TP/SL พอดีกรอบ ${timeframe}`,
        },
        chartAiReport: localReport,
      };
    }

    if (genuineCounterShift) {
      // Active timeframe shows verified CHoCH / high-conviction opposing move -> issue independent Counter Plan with reduced risk
      const cappedRisk = Math.min(localRawPlan.recommendedRiskPct ?? 0.75, 0.75);
      return {
        plan: {
          ...localRawPlan,
          horizon: meta.horizon,
          labelThai: `${meta.labelThai} (สวนเทรนด์สั้น)`,
          timeframeHint: meta.timeframeHint,
          estimatedDurationThai: meta.estimatedDurationThai,
          recommendedRiskPct: cappedRisk,
          timeframeCode: timeframe,
          mtfRelation: 'COUNTER_SHIFT',
          mtfAlignmentNoteThai: `โครงสร้าง ${timeframe} เกิดจุดกลับตัว (${smcTag || 'CHoCH'}) ต่างจากภาพใหญ่ D1 ชัดเจน — แยกแผนเก็บสั้นและลด Risk ≤ ${cappedRisk}%`,
        },
        chartAiReport: localReport,
      };
    }

    // Local chart is resting/pulling back mildly against Macro D1 without a true structural break -> preserve Macro Bias + tighten Limit Zone onto chart TF!
    const safeAction: SignalAction =
      macroDirAnchorPlan.action === 'EXIT' ? 'EXIT' : 'WAIT';
    const syncedPlan = recalibratePlanLevelsToChartCandles({
      basePlan: macroDirAnchorPlan,
      localPlan: localRawPlan,
      direction: macroDir,
      action: safeAction,
      candles,
      price: px,
      pxDec,
      isFx: true,
      pipSize,
      currency: asset.currency,
      category: asset.category,
      symbol: asset.symbol,
      meta,
    });
    return {
      plan: {
        ...syncedPlan,
        timeframeCode: timeframe,
        mtfRelation: 'ALIGNED',
        mtfAlignmentNoteThai: `ยึดทิศตามภาพใหญ่ D1 (ฝั่ง ${macroDir}) • กรอบ ${timeframe} กำลังพักตัว จึงตั้งรอ Limit เข้าตามเทรนด์หลัก`,
      },
      chartAiReport: localReport,
    };
  }

  // Equities / ETFs / Crypto: adapt Intraday (1D/5D) & Multi-Year (3Y..MAX) widths cleanly onto active chart candles
  const macroScore = horizonPlan.convictionScore;
  const localScore = localRawPlan.convictionScore;
  const equityDiverges =
    ((horizonPlan.action === 'ENTRY' && localRawPlan.action === 'EXIT') ||
      (horizonPlan.action === 'EXIT' && localRawPlan.action === 'ENTRY')) &&
    Math.abs(localScore - macroScore) >= 12;

  const adaptedEquityAction: SignalAction = equityDiverges
    ? localRawPlan.action
    : horizonPlan.action === 'EXIT'
    ? 'EXIT'
    : localRawPlan.action === 'ENTRY' && horizonPlan.action === 'ENTRY'
    ? 'ENTRY'
    : 'WAIT';

  const syncedEquity = recalibratePlanLevelsToChartCandles({
    basePlan: horizonPlan,
    localPlan: localRawPlan,
    direction: 'LONG',
    action: adaptedEquityAction,
    candles,
    price: px,
    pxDec,
    isFx: false,
    pipSize: 0.01,
    currency: asset.currency,
    category: asset.category,
    symbol: asset.symbol,
    meta,
  });

  return {
    plan: {
      ...syncedEquity,
      timeframeCode: timeframe,
      mtfRelation: equityDiverges ? 'COUNTER_SHIFT' : 'ALIGNED',
      mtfAlignmentNoteThai: equityDiverges
        ? `โมเมนตัมบนกรอบ ${timeframe} เปลี่ยนต่างจากภาพหลักชัดเจน — ปรับจุดเข้าและเป้าตามโครงสร้าง ${timeframe}`
        : `สอดคล้องแนวโน้มหลัก • ปรับความกว้างจุดเข้าและเป้า TP/SL ให้พอดีกับกรอบ ${timeframe}`,
    },
    chartAiReport: localReport,
  };
}
