export interface EconomicCalendarEvent {
  id: string;
  title: string;
  titleThai: string;
  country: string;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  ts: number;
  dateThai: string;
  timeThai: string;
  dayKey: string;
  forecast: string;
  previous: string;
}

const MACRO_THAI_PATTERNS: Array<[RegExp, string]> = [
  [/non-farm employment change|nonfarm payrolls/i, 'การจ้างงานนอกภาคเกษตร (Non-Farm Payrolls)'],
  [/adp non-farm/i, 'การจ้างงานภาคเอกชน ADP'],
  [/unemployment rate/i, 'อัตราการว่างงาน (Unemployment Rate)'],
  [/unemployment claims|jobless claims/i, 'ผู้ขอรับสวัสดิการว่างงานรายสัปดาห์'],
  [/core cpi/i, 'ดัชนีเงินเฟ้อพื้นฐาน (Core CPI)'],
  [/\bcpi\b/i, 'ดัชนีเงินเฟ้อผู้บริโภค (CPI)'],
  [/core pce/i, 'ดัชนีเงินเฟ้อพื้นฐานที่เฟดจับตา (Core PCE)'],
  [/\bpce\b/i, 'ดัชนีรายจ่ายบริโภคส่วนบุคคล (PCE)'],
  [/core ppi/i, 'ดัชนีราคาผู้ผลิตพื้นฐาน (Core PPI)'],
  [/\bppi\b/i, 'ดัชนีราคาผู้ผลิต (PPI)'],
  [/fomc|federal funds rate/i, 'ประชุมดอกเบี้ยธนาคารกลางสหรัฐฯ (Fed FOMC)'],
  [/interest rate|cash rate|official bank rate|policy rate|main refinancing rate/i, 'ประกาศอัตราดอกเบี้ยนโยบาย'],
  [/powell speaks/i, 'ถ้อยแถลงประธานเฟด (Jerome Powell)'],
  [/lagarde speaks/i, 'ถ้อยแถลงประธาน ECB (Christine Lagarde)'],
  [/ism manufacturing pmi/i, 'ดัชนีผู้จัดการฝ่ายจัดซื้อภาคผลิต (ISM Manufacturing PMI)'],
  [/ism services pmi/i, 'ดัชนีผู้จัดการฝ่ายจัดซื้อภาคบริการ (ISM Services PMI)'],
  [/manufacturing pmi/i, 'ดัชนี PMI ภาคการผลิต'],
  [/services pmi/i, 'ดัชนี PMI ภาคบริการ'],
  [/\bgdp\b/i, 'ตัวเลขการเติบโตเศรษฐกิจ (GDP)'],
  [/retail sales/i, 'ยอดค้าปลีก (Retail Sales)'],
  [/consumer confidence|consumer sentiment/i, 'ความเชื่อมั่นผู้บริโภค'],
  [/jolts job openings/i, 'ตำแหน่งงานเปิดใหม่ (JOLTS Job Openings)'],
  [/crude oil inventories/i, 'สต็อกน้ำมันดิบสหรัฐฯ (Crude Oil Inventories)'],
  [/opec/i, 'การประชุมกลุ่มผู้ผลิตน้ำมัน OPEC'],
  [/trade balance/i, 'ดุลการค้า (Trade Balance)'],
  [/industrial production/i, 'ผลผลิตภาคอุตสาหกรรม'],
  [/building permits|housing starts|home sales/i, 'ตัวเลขภาคอสังหาริมทรัพย์'],
  [/average hourly earnings/i, 'รายได้เฉลี่ยต่อชั่วโมง'],
  [/durable goods/i, 'ยอดสั่งซื้อสินค้าคงทน'],
];

export function translateMacroEventThai(title: string): string {
  for (const [rx, th] of MACRO_THAI_PATTERNS) {
    if (rx.test(title)) return th;
  }
  return title;
}

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
];

export function normalizeEconomicEvents(rawRows: any[]): EconomicCalendarEvent[] {
  const seen = new Set<string>();
  const out: EconomicCalendarEvent[] = [];
  const cutoffMs = Date.now() - 18 * 3600 * 1000;

  for (const row of rawRows) {
    if (!row || !row.title || !row.date) continue;
    const impRaw = String(row.impact || '').toLowerCase();
    if (impRaw === 'holiday') continue;
    const impact: 'HIGH' | 'MEDIUM' | 'LOW' =
      impRaw === 'high' ? 'HIGH' : impRaw === 'medium' ? 'MEDIUM' : 'LOW';

    const ts = Date.parse(String(row.date));
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;

    const country = String(row.country || 'USD').toUpperCase();
    const title = String(row.title).trim();
    const key = `${ts}|${country}|${title}`;
    if (seen.has(key)) continue;
    seen.add(key);

    // Format strictly in Bangkok time (UTC+7)
    const bkk = new Date(ts + 7 * 3600 * 1000);
    const yyyy = bkk.getUTCFullYear();
    const mm = bkk.getUTCMonth();
    const dd = bkk.getUTCDate();
    const hh = String(bkk.getUTCHours()).padStart(2, '0');
    const min = String(bkk.getUTCMinutes()).padStart(2, '0');

    out.push({
      id: key,
      title,
      titleThai: translateMacroEventThai(title),
      country,
      impact,
      ts,
      dateThai: `${dd} ${THAI_MONTHS_SHORT[mm]}`,
      timeThai: `${hh}:${min} น.`,
      dayKey: `${yyyy}-${String(mm + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`,
      forecast: String(row.forecast || '').trim(),
      previous: String(row.previous || '').trim(),
    });
  }

  out.sort((a, b) => a.ts - b.ts);
  return out;
}
