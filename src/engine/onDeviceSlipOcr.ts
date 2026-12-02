import { createWorker } from 'tesseract.js';
import { SlipParseResult, TradeSide, UniverseAssetItem } from '../types';
import { apiFetch } from './apiFetch';

const THAI_MONTHS: Record<string, string> = {
  'ม.ค.': '01',
  'มกราคม': '01',
  'ก.พ.': '02',
  'กุมภาพันธ์': '02',
  'มี.ค.': '03',
  'มีนาคม': '03',
  'เม.ย.': '04',
  'เมษายน': '04',
  'พ.ค.': '05',
  'พฤษภาคม': '05',
  'มิ.ย.': '06',
  'มิถุนายน': '06',
  'ก.ค.': '07',
  'กรกฎาคม': '07',
  'ส.ค.': '08',
  'สิงหาคม': '08',
  'ก.ย.': '09',
  'กันยายน': '09',
  'ต.ค.': '10',
  'ตุลาคม': '10',
  'พ.ย.': '11',
  'พฤศจิกายน': '11',
  'ธ.ค.': '12',
  'ธันวาคม': '12',
};

const EN_MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

const TICKER_STOPWORDS = new Set([
  'BUY',
  'SELL',
  'BOUGHT',
  'SOLD',
  'ORDER',
  'FILLED',
  'MATCHED',
  'SUCCESS',
  'SUCCESSFUL',
  'COMPLETE',
  'COMPLETED',
  'EXECUTED',
  'MARKET',
  'LIMIT',
  'STOP',
  'USD',
  'THB',
  'EUR',
  'GBP',
  'JPY',
  'PRICE',
  'AVG',
  'AVERAGE',
  'QTY',
  'QUANTITY',
  'SHARES',
  'SHARE',
  'UNITS',
  'UNIT',
  'TOTAL',
  'AMOUNT',
  'NET',
  'VALUE',
  'FEE',
  'FEES',
  'VAT',
  'COMMISSION',
  'TAX',
  'RATE',
  'FX',
  'DATE',
  'TIME',
  'REF',
  'ID',
  'NO',
  'STATUS',
  'NASDAQ',
  'NYSE',
  'AMEX',
  'SET',
  'STOCK',
  'ETF',
  'TRADE',
  'CONFIRMATION',
  'RECEIPT',
  'SLIP',
  'DIME',
  'KAIROPRO',
  'KAIRO',
  'KKP',
  'SCB',
  'KBANK',
  'BBL',
  'AM',
  'PM',
  'GMT',
  'UTC',
  'EST',
  'EDT',
  'ICT',
  'FROM',
  'TO',
  'ACCOUNT',
  'PORTFOLIO',
  'SUMMARY',
  'DETAILS',
  'DETAIL',
  'NOTE',
  'CASH',
  'BALANCE',
]);

/**
 * Preprocess slip image on an offscreen canvas:
 * - Upscales small images for crisp OCR glyph separation
 * - Detects dark-mode slips (mean luminance < 118) and auto-inverts to black-on-white
 * - Boosts contrast for faint gray numbers
 */
async function preprocessSlipForOcr(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const minTargetW = 1150;
        const maxTargetW = 1800;
        let w = img.width || 800;
        let h = img.height || 1000;
        if (w < minTargetW) {
          const scale = minTargetW / w;
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        } else if (w > maxTargetW) {
          const scale = maxTargetW / w;
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(dataUrl);

        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        // Compute mean luminance to detect dark-theme brokerage slips
        let lumSum = 0;
        const pixelCount = d.length / 4;
        for (let i = 0; i < d.length; i += 4) {
          lumSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        }
        const meanLum = lumSum / Math.max(1, pixelCount);
        const isDarkTheme = meanLum < 122;

        // Grayscale + invert if dark + contrast stretch
        const contrast = 1.45;
        for (let i = 0; i < d.length; i += 4) {
          let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (isDarkTheme) g = 255 - g;
          g = (g - 128) * contrast + 128;
          g = g < 0 ? 0 : g > 255 ? 255 : g;
          d[i] = g;
          d[i + 1] = g;
          d[i + 2] = g;
          d[i + 3] = 255;
        }

        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function parseCleanNumber(raw: string): number {
  const cleaned = raw.replace(/[,\s฿$€£¥]/g, '').trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function extractTradeDate(text: string): string {
  const todayIso = new Date().toISOString().slice(0, 10);

  // 1. ISO YYYY-MM-DD
  const iso = text.match(/\b(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY (Gregorian or Thai BE 25xx)
  const dmy = text.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2}|25\d{2})\b/);
  if (dmy) {
    let yr = parseInt(dmy[3], 10);
    if (yr >= 2500) yr -= 543;
    return `${yr}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }

  // 3. DD Mon YYYY (e.g., 15 Mar 2026)
  const enDate = text.match(
    /\b(0?[1-9]|[12]\d|3[01])\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[,\s]+(20\d{2})\b/i
  );
  if (enDate) {
    const mm = EN_MONTHS[enDate[2].slice(0, 3).toLowerCase()] || '01';
    return `${enDate[3]}-${mm}-${enDate[1].padStart(2, '0')}`;
  }

  // 4. Thai month date (e.g., 15 มี.ค. 2569 or 15 มี.ค. 69)
  for (const [thMon, mm] of Object.entries(THAI_MONTHS)) {
    const esc = thMon.replace(/\./g, '\\.');
    const rx = new RegExp(`(0?[1-9]|[12]\\d|3[01])\\s*${esc}\\s*(25\\d{2}|20\\d{2}|\\d{2})`);
    const m = text.match(rx);
    if (m) {
      let yr = parseInt(m[2], 10);
      if (yr < 100) yr = yr >= 50 ? 2500 + yr - 543 : 2000 + yr;
      else if (yr >= 2500) yr -= 543;
      return `${yr}-${mm}-${m[1].padStart(2, '0')}`;
    }
  }

  return todayIso;
}

function extractLabeledNumber(lines: string[], labelPatterns: RegExp[]): number {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const pat of labelPatterns) {
      if (!pat.test(line)) continue;
      // Look on same line after the label first
      const after = line.replace(pat, ' ');
      const sameLineNums = after.match(/(?:[$฿]\s*)?\d[\d,]*(?:\.\d+)?/g);
      if (sameLineNums && sameLineNums.length > 0) {
        const val = parseCleanNumber(sameLineNums[sameLineNums.length - 1]);
        if (val > 0) return val;
      }
      // Or check the immediately following line
      if (i + 1 < lines.length) {
        const nextNums = lines[i + 1].match(/(?:[$฿]\s*)?\d[\d,]*(?:\.\d+)?/g);
        if (nextNums && nextNums.length > 0) {
          const val = parseCleanNumber(nextNums[0]);
          if (val > 0) return val;
        }
      }
    }
  }
  return 0;
}

async function resolveBestSymbolFromUniverse(
  candidates: string[]
): Promise<UniverseAssetItem | null> {
  const unique = Array.from(new Set(candidates.map((s) => s.toUpperCase()))).slice(0, 8);
  for (const cand of unique) {
    try {
      const res = await apiFetch(
        `/api/universe/query?q=${encodeURIComponent(cand)}&limit=5&includeFx=0`
      );
      if (!res.ok) continue;
      const json = await res.json();
      const list: UniverseAssetItem[] = Array.isArray(json?.items) ? json.items : [];
      const exact = list.find((it) => it.symbol.toUpperCase() === cand);
      if (exact) return exact;
    } catch {
      // ignore lookup failure
    }
  }
  return null;
}

/**
 * 100% Standalone On-Device Slip OCR Parser (Zero Gemini API Key / Zero Cloud AI).
 * Runs Tesseract.js locally with smart dark-mode image preprocessing + financial field cross-validation.
 */
export async function parseSlipOnDeviceOffline(
  dataUrl: string,
  onProgress?: (pct: number, statusThai: string) => void
): Promise<SlipParseResult> {
  onProgress?.(10, 'กำลังปรับความคมชัดภาพสลิป...');
  const processedUrl = await preprocessSlipForOcr(dataUrl);

  onProgress?.(25, 'กำลังโหลดเอนจินอ่านสลิปบนเครื่อง...');
  const worker = await createWorker('eng+tha', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(35 + Math.round(m.progress * 55), 'AI กำลังสแกนตัวอักษรและตัวเลข...');
      }
    },
  });

  let rawText = '';
  try {
    const ret = await worker.recognize(processedUrl);
    rawText = ret?.data?.text || '';
  } finally {
    await worker.terminate().catch(() => {});
  }

  onProgress?.(94, 'กำลังตรวจสอบและจับคู่สัญลักษณ์หุ้น...');
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const joined = lines.join(' ');
  const upperText = joined.toUpperCase();

  // 1. Trade Side (BUY vs SELL)
  const isSell =
    /\b(SELL|SOLD|ขาย)\b/i.test(joined) && !/\b(BUY|BOUGHT|ซื้อ)\b/i.test(joined);
  const side: TradeSide = isSell ? 'SELL' : 'BUY';

  // 2. Candidate Ticker Symbols
  const tokenMatches = upperText.match(/\b[A-Z]{1,6}(?:80|01|06|13|19)?\b/g) || [];
  const candidates = tokenMatches.filter(
    (tok) => tok.length >= 2 && tok.length <= 7 && !TICKER_STOPWORDS.has(tok) && !/^\d+$/.test(tok)
  );
  const matched = await resolveBestSymbolFromUniverse(candidates);

  // 3. Currency detection
  const hasUsdHint =
    /\$|\bUSD\b|US\s*DOLLAR|ดอลลาร์/i.test(joined) || matched?.currency === 'USD';
  const hasThbOnly =
    (/฿|\bTHB\b|บาท/i.test(joined) && !hasUsdHint) || matched?.currency === 'THB';
  const currency: 'USD' | 'THB' = hasThbOnly ? 'THB' : 'USD';

  // 4. Structured numeric extraction
  let shares = extractLabeledNumber(lines, [
    /(?:shares?|qty|quantity|volume|units?|จำนวนหุ้น|จำนวน|หน่วย)\s*[:\-]?/i,
  ]);
  let price = extractLabeledNumber(lines, [
    /(?:avg\.?\s*price|executed\s*price|unit\s*price|price|ราคาเฉลี่ย|ราคาต่อหุ้น|ราคา)\s*[:\-]?/i,
  ]);
  let totalAmount = extractLabeledNumber(lines, [
    /(?:total\s*amount|net\s*amount|order\s*amount|total|amount|มูลค่ารวม|ยอดรวม|จำนวนเงิน|สุทธิ)\s*[:\-]?/i,
  ]);
  const fee = extractLabeledNumber(lines, [
    /(?:fee|fees|commission|ค่าธรรมเนียม|คอมมิชชัน)\s*[:\-]?/i,
  ]);
  const fxRate =
    extractLabeledNumber(lines, [
      /(?:fx\s*rate|exchange\s*rate|อัตราแลกเปลี่ยน|เรทแลกเปลี่ยน)\s*[:\-]?/i,
    ]) || null;

  // Fallback heuristics for fractional shares & dollar prices when labels were faint
  if (shares <= 0) {
    const frac = joined.match(/\b(0\.\d{3,6})\b/);
    if (frac) shares = parseCleanNumber(frac[1]);
  }
  if (price <= 0) {
    const dollarMatch = joined.match(/\$\s*(\d[\d,]*\.\d{2,4})/);
    if (dollarMatch) price = parseCleanNumber(dollarMatch[1]);
  }
  if (price <= 0 && matched?.price) {
    // Check if any extracted number is within ±35% of the asset's live market price
    const allNums = (joined.match(/\b\d[\d,]*(?:\.\d+)?\b/g) || [])
      .map(parseCleanNumber)
      .filter((n) => n > 0);
    const nearMarket = allNums.find(
      (n) => Math.abs(n - matched.price) / Math.max(matched.price, 1e-6) <= 0.35
    );
    if (nearMarket) price = nearMarket;
  }

  // Mathematical cross-validation: shares * price ≈ totalAmount
  if (shares <= 0 && price > 0 && totalAmount > 0) {
    shares = Number((totalAmount / price).toFixed(6));
  } else if (price <= 0 && shares > 0 && totalAmount > 0) {
    price = Number((totalAmount / shares).toFixed(4));
  } else if (totalAmount <= 0 && shares > 0 && price > 0) {
    totalAmount = Number((shares * price).toFixed(2));
  }

  const tradeDate = extractTradeDate(joined);
  const symbol = matched?.symbol || candidates[0] || '';

  const fieldsFound = [symbol.length > 0, shares > 0, price > 0].filter(Boolean).length;
  const confidence: 'HIGH' | 'MEDIUM' | 'LOW' =
    fieldsFound === 3 ? 'HIGH' : fieldsFound === 2 ? 'MEDIUM' : 'LOW';

  onProgress?.(100, 'อ่านสลิปเสร็จสมบูรณ์');

  return {
    matchedAssetId: matched?.id ?? null,
    matchedName: matched?.name ?? null,
    matchedCategory: matched?.category ?? null,
    symbol,
    side,
    shares,
    price,
    currency,
    fee,
    fxRate,
    tradeDate,
    totalAmount: totalAmount > 0 ? totalAmount : null,
    confidence,
    rawNote: symbol
      ? `อ่านสลิปอัตโนมัติบนเครื่อง (${symbol})`
      : 'สแกนสลิปบนเครื่องแล้ว (กรุณาตรวจสอบตัวเลข)',
  };
}
