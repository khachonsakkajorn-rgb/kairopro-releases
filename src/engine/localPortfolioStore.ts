import { PortfolioTrade, SlipParseResult, UniverseAssetItem } from '../types';
import { httpPostJson } from './httpClient';

const PORTFOLIO_STORAGE_KEY = 'dime_standalone_portfolio_trades_v1';

export function loadLocalPortfolioTrades(): PortfolioTrade[] {
  try {
    const raw = localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalPortfolioTrades(trades: PortfolioTrade[]): void {
  try {
    localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(trades));
  } catch {
    // storage full or unavailable
  }
}

export function upsertLocalPortfolioTrade(
  body: Partial<PortfolioTrade>,
  resolveAsset: (assetId?: string, symbol?: string) => UniverseAssetItem | null
): { ok: true; trade: PortfolioTrade; trades: PortfolioTrade[] } | { ok: false; error: string } {
  const sym = String(body.symbol || '').trim().toUpperCase();
  const matched = resolveAsset(body.assetId, sym);

  const trade: PortfolioTrade = {
    id: String(body.id || `tr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    assetId: matched?.id || String(body.assetId || sym),
    symbol: matched?.symbol || sym,
    assetName: matched?.name || body.assetName || sym,
    category: matched?.category || body.category,
    side: body.side === 'SELL' ? 'SELL' : 'BUY',
    shares: Math.max(0, Number(body.shares) || 0),
    price: Math.max(0, Number(body.price) || 0),
    currency: body.currency === 'THB' ? 'THB' : 'USD',
    fee: Math.max(0, Number(body.fee) || 0),
    fxRate: body.fxRate ? Number(body.fxRate) : undefined,
    tradeDate: String(body.tradeDate || new Date().toISOString().slice(0, 10)),
    note: body.note ? String(body.note) : undefined,
    slipThumbnail: body.slipThumbnail ? String(body.slipThumbnail) : undefined,
    source: body.source === 'SLIP_AI' ? 'SLIP_AI' : 'MANUAL',
    createdAt: String(body.createdAt || new Date().toISOString()),
  };

  if (!trade.symbol || trade.shares <= 0 || trade.price <= 0) {
    return { ok: false, error: 'กรุณาระบุชื่อหุ้น จำนวนหุ้น และราคาให้ถูกต้อง' };
  }

  const trades = loadLocalPortfolioTrades();
  const existingIdx = trades.findIndex((t) => t.id === trade.id);
  if (existingIdx >= 0) trades[existingIdx] = trade;
  else trades.unshift(trade);
  saveLocalPortfolioTrades(trades);

  return { ok: true, trade, trades };
}

export function deleteLocalPortfolioTrade(id: string): PortfolioTrade[] {
  const trades = loadLocalPortfolioTrades().filter((t) => t.id !== id);
  saveLocalPortfolioTrades(trades);
  return trades;
}

export async function parseDimeSlipOnDevice(
  imageBase64: string,
  mimeType: string,
  geminiKey: string,
  resolveAsset: (assetId?: string, symbol?: string) => UniverseAssetItem | null
): Promise<SlipParseResult> {
  const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    geminiKey.trim()
  )}`;

  const prompt = `คุณคือระบบอ่านสลิปยืนยันการซื้อขายหุ้น/ETF/ทองคำจากแอป Dime! (แอปดำ) หรือโบรกเกอร์ไทย/ต่างประเทศ
จงอ่านรูปภาพสลิปนี้อย่างละเอียดและตอบกลับเป็น JSON เท่านั้น (ห้ามใส่ markdown code fence หรือข้อความอื่น) ตามโครงสร้างนี้:
{
  "symbol": "ชื่อย่อหุ้นตัวพิมพ์ใหญ่ เช่น NVDA, AAPL, SCHD, PTT, BABA80, XAUUSD",
  "side": "BUY หรือ SELL",
  "shares": ตัวเลขจำนวนหุ้น/หน่วย (ทศนิยมได้ เช่น 0.54321),
  "price": ตัวเลขราคาต่อหุ้น ณ ตอนซื้อ/ขาย,
  "currency": "USD หรือ THB",
  "fee": ตัวเลขค่าธรรมเนียมรวม/VAT (ถ้าไม่มีให้ใส่ 0),
  "fxRate": ตัวเลขเรทแลกเปลี่ยน THB/USD ถ้ามีระบุในสลิป (ถ้าไม่มีใส่ null),
  "tradeDate": "วันที่ซื้อขายในรูปแบบ YYYY-MM-DD (หากเป็น พ.ศ. ให้แปลงเป็น ค.ศ., หากไม่พบให้ใช้วันนี้ ${new Date()
    .toISOString()
    .slice(0, 10)})",
  "totalAmount": ตัวเลขยอดเงินสุทธิในสลิป (ถ้ามี ไม่งั้น null),
  "confidence": "HIGH หรือ MEDIUM หรือ LOW",
  "rawNote": "สรุปข้อความสำคัญที่อ่านได้จากสลิปสั้นๆ เป็นภาษาไทย"
}`;

  const resp = await httpPostJson<any>(
    endpoint,
    {
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType || 'image/jpeg',
                data: cleanBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    },
    {},
    20000
  );

  if (!resp.ok || !resp.data) {
    throw new Error(`Gemini Vision error (${resp.status || 'network'})`);
  }

  const rawText = resp.data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned);
  const sym = String(parsed.symbol || '').trim().toUpperCase();
  const matched = resolveAsset(sym, sym);

  return {
    matchedAssetId: matched?.id ?? null,
    matchedName: matched?.name ?? null,
    matchedCategory: matched?.category ?? null,
    symbol: matched?.symbol || sym,
    side: String(parsed.side || 'BUY').toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
    shares: Number(parsed.shares) || 0,
    price: Number(parsed.price) || (matched?.price ?? 0),
    currency:
      String(parsed.currency || matched?.currency || 'USD').toUpperCase() === 'THB'
        ? 'THB'
        : 'USD',
    fee: Math.max(0, Number(parsed.fee) || 0),
    fxRate:
      parsed.fxRate !== null && parsed.fxRate !== undefined && Number(parsed.fxRate) > 0
        ? Number(parsed.fxRate)
        : null,
    tradeDate: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.tradeDate || ''))
      ? String(parsed.tradeDate)
      : new Date().toISOString().slice(0, 10),
    totalAmount:
      parsed.totalAmount !== null && parsed.totalAmount !== undefined
        ? Number(parsed.totalAmount)
        : null,
    confidence:
      parsed.confidence === 'HIGH' || parsed.confidence === 'LOW'
        ? parsed.confidence
        : 'MEDIUM',
    rawNote: String(parsed.rawNote || 'อ่านข้อมูลจากสลิปสำเร็จ'),
  };
}
