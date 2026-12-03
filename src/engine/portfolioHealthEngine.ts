const THAI_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

function safeNum(val: unknown, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export interface EnrichedHealthHolding {
  assetId: string;
  symbol: string;
  name: string;
  currency: string;
  category: string;
  sector: string | null;
  valueTHB: number;
  pnlPct: number;
  price: number;
  divYield: number;
  rsi14: number;
  stopLoss: number;
  signalAction: string;
  nextEarningsTs: number | null;
  upcomingExDivTs: number | null;
  payoutMonths?: number[];
}

export interface EnrichedHealthWatchItem {
  id: string;
  symbol: string;
  name: string;
  divYield: number;
  nextEarningsTs: number | null;
  upcomingExDivTs: number | null;
}

/**
 * 100% On-Device Portfolio Health, Risk & Dividend Calendar Engine.
 * Mirrors server/python_portfolio_health.py natively in TypeScript.
 */
export function runOnDevicePortfolioHealth(payload: {
  holdings: EnrichedHealthHolding[];
  watchlist: EnrichedHealthWatchItem[];
  usdThbRate: number;
}) {
  const holdings = payload.holdings || [];
  const watchlist = payload.watchlist || [];
  const nowTs = Math.floor(Date.now() / 1000);

  const totalValTHB = holdings.reduce((s, h) => s + Math.max(0, safeNum(h.valueTHB)), 0);
  const numPositions = holdings.filter((h) => safeNum(h.valueTHB) > 0).length;

  const sectorMap = new Map<string, number>();
  let usdVal = 0;
  let thbVal = 0;
  let maxPosPct = 0;
  let maxPosSym = '';

  const positionAlerts: Array<{
    symbol: string;
    assetId: string;
    level: 'GOOD' | 'WARN' | 'RISK';
    tag: string;
    message: string;
  }> = [];

  const monthlyDivTHB = Array<number>(12).fill(0);
  let annualDivTHB = 0;
  const dividendContributors: Array<{
    symbol: string;
    divYield: number;
    annualNetTHB: number;
  }> = [];

  for (const h of holdings) {
    const val = Math.max(0, safeNum(h.valueTHB));
    if (val <= 0) continue;
    const sym = h.symbol || 'N/A';
    const cur = h.currency || 'USD';
    const cat = h.category || 'US_STOCK';
    const sector = h.sector || (cat.includes('ETF') ? 'ETF / กองทุน' : 'อื่นๆ');
    const weightPct = totalValTHB > 0 ? (val / totalValTHB) * 100 : 0;

    if (weightPct > maxPosPct) {
      maxPosPct = weightPct;
      maxPosSym = sym;
    }

    sectorMap.set(sector, (sectorMap.get(sector) || 0) + val);
    if (cur === 'USD') usdVal += val;
    else thbVal += val;

    const rsi = safeNum(h.rsi14, 50);
    const action = h.signalAction || 'WAIT';
    const pnlPct = safeNum(h.pnlPct, 0);
    const price = safeNum(h.price, 0);
    const stopLoss = safeNum(h.stopLoss, 0);

    if (rsi >= 72) {
      positionAlerts.push({
        symbol: sym,
        assetId: h.assetId || sym,
        level: 'WARN',
        tag: `RSI ร้อนแรง (${rsi.toFixed(0)})`,
        message: `${sym} (${weightPct.toFixed(
          1
        )}% ของพอร์ต) อยู่ในโซนซื้อมากเกินไป อาจพิจารณาทยอยล็อกกำไรบางส่วน (P&L ${
          pnlPct >= 0 ? '+' : ''
        }${pnlPct.toFixed(1)}%)`,
      });
    } else if (stopLoss > 0 && stopLoss < price && price <= stopLoss * 1.03) {
      positionAlerts.push({
        symbol: sym,
        assetId: h.assetId || sym,
        level: 'RISK',
        tag: 'ใกล้แนวรับสำคัญ',
        message: `${sym} ราคาเข้าใกล้แนวรับ/Stop-Loss ควรติดตามโครงสร้างราคาอย่างใกล้ชิด (P&L ${
          pnlPct >= 0 ? '+' : ''
        }${pnlPct.toFixed(1)}%)`,
      });
    } else if (action === 'ENTRY') {
      positionAlerts.push({
        symbol: sym,
        assetId: h.assetId || sym,
        level: 'GOOD',
        tag: 'โซนทยอยสะสม',
        message: `${sym} กำลังอยู่ในโซนเข้าซื้อที่ดี เหมาะสำหรับทยอย DCA เพิ่มต้นทุน (P&L ${
          pnlPct >= 0 ? '+' : ''
        }${pnlPct.toFixed(1)}%)`,
      });
    }

    const divY = safeNum(h.divYield, 0);
    if (divY > 0.05) {
      const taxMult = cur === 'USD' ? 0.85 : 0.9;
      const estAnnualNet = val * (divY / 100) * taxMult;
      annualDivTHB += estAnnualNet;
      dividendContributors.push({
        symbol: sym,
        divYield: Number(divY.toFixed(2)),
        annualNetTHB: Math.round(estAnnualNet),
      });

      const payoutMonths = Array.isArray(h.payoutMonths)
        ? h.payoutMonths.filter((m) => Number.isFinite(m) && m >= 0 && m < 12)
        : [];
      if (payoutMonths.length > 0) {
        const perPay = estAnnualNet / payoutMonths.length;
        for (const m of payoutMonths) monthlyDivTHB[Math.floor(m)] += perPay;
      } else if (cur === 'USD') {
        for (const m of [2, 5, 8, 11]) monthlyDivTHB[m] += estAnnualNet / 4;
      } else {
        monthlyDivTHB[3] += estAnnualNet * 0.6;
        monthlyDivTHB[8] += estAnnualNet * 0.4;
      }
    }
  }

  const sectorsSorted = Array.from(sectorMap.entries())
    .map(([sector, valueTHB]) => ({
      sector,
      valueTHB: Number(valueTHB.toFixed(2)),
      pct: Number((totalValTHB > 0 ? (valueTHB / totalValTHB) * 100 : 0).toFixed(1)),
    }))
    .sort((a, b) => b.valueTHB - a.valueTHB);

  const topSectorPct = sectorsSorted[0]?.pct ?? 0;
  const topSectorName = sectorsSorted[0]?.sector ?? '-';
  const usdPct = Number((totalValTHB > 0 ? (usdVal / totalValTHB) * 100 : 0).toFixed(1));
  const thbPct = Number((totalValTHB > 0 ? (thbVal / totalValTHB) * 100 : 0).toFixed(1));

  const recommendations: string[] = [];
  let healthScore = 0;
  let gradeBadge = 'ยังไม่มีหุ้นในพอร์ต';
  let summaryThai =
    'อัปโหลดสลิปซื้อขายหรือเพิ่มรายการหุ้นในพอร์ต เพื่อให้ AI บนเครื่องช่วยตรวจสุขภาพพอร์ต ความเสี่ยงการกระจุกตัว และคาดการณ์ปันผลรายเดือนครับ';

  if (numPositions > 0) {
    let score = 88;
    if (numPositions === 1) {
      score -= 28;
      recommendations.push(
        `พอร์ตถือหุ้นเพียงตัวเดียว (${maxPosSym}) ความเสี่ยงกระจุกตัวสูงมาก แนะนำกระจายเพิ่มอย่างน้อย 3–5 ตัวหรือเสริม ETF ดัชนี`
      );
    } else if (numPositions <= 3) {
      score -= 10;
      recommendations.push(
        'จำนวนหุ้นในพอร์ตยังค่อนข้างน้อย สามารถทยอยเพิ่ม ETF หรือหุ้นต่างกลุ่มอุตสาหกรรมเพื่อลดความผันผวน'
      );
    }

    if (maxPosPct >= 50) {
      score -= 18;
      recommendations.push(
        `หุ้น ${maxPosSym} มีน้ำหนักสูงถึง ${maxPosPct.toFixed(1)}% ของพอร์ต (ควรคุมไม่เกิน 30–35% ต่อตัว)`
      );
    } else if (maxPosPct >= 35) {
      score -= 8;
      recommendations.push(
        `หุ้น ${maxPosSym} มีน้ำหนัก ${maxPosPct.toFixed(1)}% เริ่มกระจุกตัว แนะนำนำเงินใหม่ไปกระจายตัวอื่นก่อน`
      );
    }

    if (topSectorPct >= 65 && numPositions >= 2) {
      score -= 12;
      recommendations.push(
        `พอร์ตกระจุกในกลุ่ม ${topSectorName} สูงถึง ${topSectorPct.toFixed(
          1
        )}% ลองเพิ่มกลุ่ม Defensive/Healthcare หรือทองคำเพื่อถ่วงดุล`
      );
    }

    if (usdPct >= 90 || thbPct >= 90) {
      score -= 5;
      recommendations.push(
        `พอร์ตอยู่ในสกุลเงิน ${usdPct >= 90 ? 'USD' : 'THB'} ถึง ${Math.max(usdPct, thbPct).toFixed(
          0
        )}% ควรระวังความเสี่ยงอัตราแลกเปลี่ยน USD/THB`
      );
    }

    const riskCount = positionAlerts.filter((a) => a.level === 'RISK').length;
    score -= riskCount * 6;

    if (recommendations.length === 0) {
      recommendations.push(
        'โครงสร้างพอร์ตกระจายความเสี่ยงได้ดีมาก สามารถเดินหน้าทยอย DCA ตามแผนและติดตามงบไตรมาสตามปกติ'
      );
    }

    healthScore = clamp(Math.round(score), 25, 98);
    gradeBadge =
      healthScore >= 80
        ? '🟢 พอร์ตแข็งแกร่ง & สมดุลดี'
        : healthScore >= 62
        ? '🟡 พอร์ตดี แต่เริ่มกระจุกตัว'
        : '🔴 ความเสี่ยงกระจุกตัวสูง ควรกระจายเพิ่ม';

    const portYield = totalValTHB > 0 ? (annualDivTHB / totalValTHB) * 100 : 0;
    summaryThai = `พอร์ตของคุณมีทั้งหมด ${numPositions} สินทรัพย์ (สัดส่วน USD ${usdPct.toFixed(
      0
    )}% / THB ${thbPct.toFixed(0)}%) กลุ่มใหญ่ที่สุดคือ ${topSectorName} (${topSectorPct.toFixed(
      1
    )}%) และตัวที่น้ำหนักมากสุดคือ ${maxPosSym} (${maxPosPct.toFixed(
      1
    )}%) คาดการณ์ปันผลสุทธิรวมราว ฿${Math.round(annualDivTHB).toLocaleString()}/ปี (Yield เฉลี่ย ${portYield.toFixed(
      2
    )}%)`;
  }

  // Upcoming Earnings & XD Calendar
  const events: Array<{
    type: 'EARNINGS' | 'XD';
    symbol: string;
    assetId: string;
    name: string;
    source: 'PORTFOLIO' | 'WATCHLIST';
    ts: number;
    dateThai: string;
    daysUntil: number;
    detail: string;
  }> = [];
  const seen = new Set<string>();

  const formatThaiDay = (tsSec: number) => {
    const dt = new Date((tsSec + 7 * 3600) * 1000);
    const yr = String((dt.getUTCFullYear() + 543) % 100).padStart(2, '0');
    return `${dt.getUTCDate()} ${THAI_MONTHS[dt.getUTCMonth()]} ${yr}`;
  };

  const sources: Array<{
    symbol: string;
    assetId: string;
    name: string;
    divYield: number;
    nextEarningsTs: number | null;
    upcomingExDivTs: number | null;
    source: 'PORTFOLIO' | 'WATCHLIST';
  }> = [
    ...holdings.map((h) => ({
      symbol: h.symbol,
      assetId: h.assetId || h.symbol,
      name: h.name || h.symbol,
      divYield: h.divYield || 0,
      nextEarningsTs: h.nextEarningsTs ?? null,
      upcomingExDivTs: h.upcomingExDivTs ?? null,
      source: 'PORTFOLIO' as const,
    })),
    ...watchlist.map((w) => ({
      symbol: w.symbol,
      assetId: w.id || w.symbol,
      name: w.name || w.symbol,
      divYield: w.divYield || 0,
      nextEarningsTs: w.nextEarningsTs ?? null,
      upcomingExDivTs: w.upcomingExDivTs ?? null,
      source: 'WATCHLIST' as const,
    })),
  ];

  for (const obj of sources) {
    if (!obj.symbol) continue;
    if (obj.nextEarningsTs && obj.nextEarningsTs > nowTs - 86400) {
      const key = `EARN:${obj.symbol}`;
      if (!seen.has(key)) {
        seen.add(key);
        const days = Math.max(0, Math.ceil((obj.nextEarningsTs - nowTs) / 86400));
        if (days <= 120) {
          events.push({
            type: 'EARNINGS',
            symbol: obj.symbol,
            assetId: obj.assetId,
            name: obj.name,
            source: obj.source,
            ts: Math.floor(obj.nextEarningsTs),
            dateThai: formatThaiDay(obj.nextEarningsTs),
            daysUntil: days,
            detail: 'ประกาศผลประกอบการ (งบไตรมาส)',
          });
        }
      }
    }
    if (obj.upcomingExDivTs && obj.upcomingExDivTs > nowTs - 86400) {
      const key = `XD:${obj.symbol}`;
      if (!seen.has(key)) {
        seen.add(key);
        const days = Math.max(0, Math.ceil((obj.upcomingExDivTs - nowTs) / 86400));
        if (days <= 120) {
          events.push({
            type: 'XD',
            symbol: obj.symbol,
            assetId: obj.assetId,
            name: obj.name,
            source: obj.source,
            ts: Math.floor(obj.upcomingExDivTs),
            dateThai: formatThaiDay(obj.upcomingExDivTs),
            daysUntil: days,
            detail:
              obj.divYield > 0
                ? `ขึ้นเครื่องหมาย XD (ปันผล ~${obj.divYield.toFixed(2)}%/ปี)`
                : 'ขึ้นเครื่องหมาย XD รับสิทธิปันผล',
          });
        }
      }
    }
  }

  events.sort((a, b) => a.ts - b.ts);
  dividendContributors.sort((a, b) => b.annualNetTHB - a.annualNetTHB);

  return {
    generatedAt: new Date().toISOString(),
    healthScore,
    gradeBadge,
    summaryThai,
    metrics: {
      numPositions,
      totalValueTHB: Number(totalValTHB.toFixed(2)),
      maxPositionSymbol: maxPosSym,
      maxPositionPct: Number(maxPosPct.toFixed(1)),
      topSector: topSectorName,
      topSectorPct,
      usdPct,
      thbPct,
      annualNetDividendTHB: Math.round(annualDivTHB),
      monthlyAvgDividendTHB: Math.round(annualDivTHB / 12),
    },
    sectors: sectorsSorted.slice(0, 6),
    recommendations: recommendations.slice(0, 4),
    positionAlerts: positionAlerts.slice(0, 8),
    dividendCalendar: THAI_MONTHS.map((month, idx) => ({
      month,
      amountTHB: Math.round(monthlyDivTHB[idx]),
    })),
    dividendContributors: dividendContributors.slice(0, 8),
    upcomingEvents: events.slice(0, 20),
  };
}
