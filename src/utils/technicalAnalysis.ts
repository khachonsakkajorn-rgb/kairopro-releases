import {
  FXCurrencyCode,
  FXCurrencyMeta,
  FXTimingAnalysis,
  FXTranche,
  FXVerdictType,
  RawCandle,
  SignalAction,
  TechnicalSignal,
} from '../types';

export const FX_CURRENCY_METAS: FXCurrencyMeta[] = [
  {
    code: 'USD',
    flag: '🇺🇸',
    svgLogoid: 'country/US',
    countryThai: 'สหรัฐฯ',
    currencyThai: 'ดอลลาร์สหรัฐ',
    symbolPrefix: '$',
    unit: 1,
    unitLabel: '1 ดอลลาร์สหรัฐ (USD)',
    decimals: 2,
  },
  {
    code: 'JPY',
    flag: '🇯🇵',
    svgLogoid: 'country/JP',
    countryThai: 'ญี่ปุ่น',
    currencyThai: 'เยนญี่ปุ่น',
    symbolPrefix: '¥',
    unit: 100,
    unitLabel: '100 เยน (JPY)',
    decimals: 2,
  },
  {
    code: 'EUR',
    flag: '🇪🇺',
    svgLogoid: 'country/EU',
    countryThai: 'ยูโรโซน',
    currencyThai: 'ยูโร',
    symbolPrefix: '€',
    unit: 1,
    unitLabel: '1 ยูโร (EUR)',
    decimals: 2,
  },
  {
    code: 'GBP',
    flag: '🇬🇧',
    svgLogoid: 'country/GB',
    countryThai: 'อังกฤษ',
    currencyThai: 'ปอนด์สเตอร์ลิง',
    symbolPrefix: '£',
    unit: 1,
    unitLabel: '1 ปอนด์อังกฤษ (GBP)',
    decimals: 2,
  },
  {
    code: 'CNY',
    flag: '🇨🇳',
    svgLogoid: 'country/CN',
    countryThai: 'จีน',
    currencyThai: 'หยวนจีน',
    symbolPrefix: '¥',
    unit: 1,
    unitLabel: '1 หยวน (CNY)',
    decimals: 3,
  },
  {
    code: 'SGD',
    flag: '🇸🇬',
    svgLogoid: 'country/SG',
    countryThai: 'สิงคโปร์',
    currencyThai: 'ดอลลาร์สิงคโปร์',
    symbolPrefix: 'S$',
    unit: 1,
    unitLabel: '1 ดอลลาร์สิงคโปร์ (SGD)',
    decimals: 2,
  },
  {
    code: 'AUD',
    flag: '🇦🇺',
    svgLogoid: 'country/AU',
    countryThai: 'ออสเตรเลีย',
    currencyThai: 'ดอลลาร์ออสเตรเลีย',
    symbolPrefix: 'A$',
    unit: 1,
    unitLabel: '1 ดอลลาร์ออสฯ (AUD)',
    decimals: 2,
  },
  {
    code: 'KRW',
    flag: '🇰🇷',
    svgLogoid: 'country/KR',
    countryThai: 'เกาหลีใต้',
    currencyThai: 'วอนเกาหลีใต้',
    symbolPrefix: '₩',
    unit: 1000,
    unitLabel: '1,000 วอน (KRW)',
    decimals: 2,
  },
  {
    code: 'HKD',
    flag: '🇭🇰',
    svgLogoid: 'country/HK',
    countryThai: 'ฮ่องกง',
    currencyThai: 'ดอลลาร์ฮ่องกง',
    symbolPrefix: 'HK$',
    unit: 1,
    unitLabel: '1 ดอลลาร์ฮ่องกง (HKD)',
    decimals: 3,
  },
  {
    code: 'CHF',
    flag: '🇨🇭',
    svgLogoid: 'country/CH',
    countryThai: 'สวิตเซอร์แลนด์',
    currencyThai: 'ฟรังก์สวิส',
    symbolPrefix: 'CHF ',
    unit: 1,
    unitLabel: '1 ฟรังก์สวิส (CHF)',
    decimals: 2,
  },
  {
    code: 'CAD',
    flag: '🇨🇦',
    svgLogoid: 'country/CA',
    countryThai: 'แคนาดา',
    currencyThai: 'ดอลลาร์แคนาดา',
    symbolPrefix: 'C$',
    unit: 1,
    unitLabel: '1 ดอลลาร์แคนาดา (CAD)',
    decimals: 2,
  },
  {
    code: 'NZD',
    flag: '🇳🇿',
    svgLogoid: 'country/NZ',
    countryThai: 'นิวซีแลนด์',
    currencyThai: 'ดอลลาร์นิวซีแลนด์',
    symbolPrefix: 'NZ$',
    unit: 1,
    unitLabel: '1 ดอลลาร์นิวซีแลนด์ (NZD)',
    decimals: 2,
  },
  {
    code: 'MYR',
    flag: '🇲🇾',
    svgLogoid: 'country/MY',
    countryThai: 'มาเลเซีย',
    currencyThai: 'ริงกิตมาเลเซีย',
    symbolPrefix: 'RM',
    unit: 1,
    unitLabel: '1 ริงกิตมาเลเซีย (MYR)',
    decimals: 3,
  },
  {
    code: 'INR',
    flag: '🇮🇳',
    svgLogoid: 'country/IN',
    countryThai: 'อินเดีย',
    currencyThai: 'รูปีอินเดีย',
    symbolPrefix: '₹',
    unit: 100,
    unitLabel: '100 รูปีอินเดีย (INR)',
    decimals: 2,
  },
];

export const FX_META_BY_CODE: Record<FXCurrencyCode, FXCurrencyMeta> =
  FX_CURRENCY_METAS.reduce((acc, m) => {
    acc[m.code] = m;
    return acc;
  }, {} as Record<FXCurrencyCode, FXCurrencyMeta>);

export function calcSMA(values: number[], period: number): number {
  if (values.length === 0) return 0;
  const slice = values.slice(-period);
  const sum = slice.reduce((a, b) => a + b, 0);
  return sum / slice.length;
}

export function calcEMASeries(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const ema: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    ema.push(values[i] * k + ema[i - 1] * (1 - k));
  }
  return ema;
}

export function calcRSI14(closes: number[], period = 14): number {
  if (closes.length <= period) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

export function calcMACD(closes: number[]) {
  if (closes.length < 30) {
    return { macdLine: 0, signalLine: 0, histogram: 0, prevHistogram: 0 };
  }
  const ema12 = calcEMASeries(closes, 12);
  const ema26 = calcEMASeries(closes, 26);
  const macdSeries = closes.map((_, i) => ema12[i] - ema26[i]);
  const signalSeries = calcEMASeries(macdSeries, 9);
  const len = closes.length;
  const macdLine = macdSeries[len - 1];
  const signalLine = signalSeries[len - 1];
  const histogram = macdLine - signalLine;
  const prevHistogram =
    len >= 2 ? macdSeries[len - 2] - signalSeries[len - 2] : histogram;

  return { macdLine, signalLine, histogram, prevHistogram };
}

export function calcBollinger(closes: number[], period = 20, mult = 2) {
  if (closes.length === 0) {
    return { upper: 0, middle: 0, lower: 0, percentB: 50 };
  }
  const slice = closes.slice(-period);
  const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance =
    slice.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / slice.length;
  const sd = Math.sqrt(variance);
  const upper = mean + mult * sd;
  const lower = mean - mult * sd;
  const last = closes[closes.length - 1];
  const range = Math.max(0.0001, upper - lower);
  const percentB = ((last - lower) / range) * 100;
  return { upper, middle: mean, lower, percentB };
}

export function calcATR14(candles: RawCandle[], period = 14): number {
  if (candles.length < 2) return (candles[0]?.close ?? 1) * 0.02;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
    trs.push(tr);
  }
  const recent = trs.slice(-period);
  return recent.reduce((a, b) => a + b, 0) / Math.max(1, recent.length);
}

export function analyzeStockTiming(
  candles: RawCandle[],
  livePrice: number
): TechnicalSignal {
  const closes = candles.map((c) => c.close);
  if (closes.length > 0 && livePrice > 0) {
    closes[closes.length - 1] = livePrice;
  }

  const price = livePrice || closes[closes.length - 1] || 1;
  const rsi14 = Number(calcRSI14(closes, 14).toFixed(1));
  const ema20Series = calcEMASeries(closes, 20);
  const ema50Series = calcEMASeries(closes, 50);
  const ema20 = Number((ema20Series[ema20Series.length - 1] ?? price).toFixed(2));
  const ema50 = Number((ema50Series[ema50Series.length - 1] ?? price).toFixed(2));
  const sma200 = Number(calcSMA(closes, Math.min(200, closes.length)).toFixed(2));

  const { macdLine, signalLine, histogram, prevHistogram } = calcMACD(closes);
  const bb = calcBollinger(closes, 20, 2);
  const atr14 = calcATR14(candles, 14);

  const vols = candles.map((c) => c.volume).filter((v) => v > 0);
  const avgVol20 = vols.length > 1 ? calcSMA(vols.slice(0, -1), 20) : 1;
  const latestVol = vols[vols.length - 1] ?? avgVol20;
  const volumeRatio = avgVol20 > 0 ? Number((latestVol / avgVol20).toFixed(2)) : 1;

  const recent25 = candles.slice(-25);
  const recent75 = candles.slice(-75);
  const low25 = recent25.length ? Math.min(...recent25.map((c) => c.low)) : price * 0.95;
  const low75 = recent75.length ? Math.min(...recent75.map((c) => c.low)) : price * 0.9;
  const high25 = recent25.length ? Math.max(...recent25.map((c) => c.high)) : price * 1.05;
  const high75 = recent75.length ? Math.max(...recent75.map((c) => c.high)) : price * 1.12;

  const supportCandidates = [low25, bb.lower, ema50, sma200].filter(
    (v) => v < price * 0.995
  );
  const support1Raw = supportCandidates.length
    ? Math.max(...supportCandidates)
    : price - atr14 * 1.5;
  const support1 = Number(Math.max(0.1, support1Raw).toFixed(2));
  const support2 = Number(Math.max(0.1, Math.min(low75, support1 - atr14 * 1.4)).toFixed(2));

  const resistanceCandidates = [high25, bb.upper].filter((v) => v > price * 1.005);
  const resistance1Raw = resistanceCandidates.length
    ? Math.min(...resistanceCandidates)
    : price + atr14 * 2.0;
  const resistance1 = Number(Math.max(price * 1.01, resistance1Raw).toFixed(2));
  const resistance2 = Number(Math.max(resistance1 + atr14 * 1.5, high75).toFixed(2));

  let trendStatus: TechnicalSignal['trendStatus'] = 'SIDEWAYS';
  let trendThai = 'แกว่งตัวออกข้าง (Sideways)';

  if (price > ema20 && ema20 >= ema50 && price >= sma200) {
    trendStatus = 'UPTREND';
    trendThai = 'ขาขึ้นแข็งแกร่ง (Uptrend)';
  } else if (price >= sma200 && price < ema20) {
    trendStatus = 'PULLBACK';
    trendThai = 'ย่อตัวในขาขึ้นใหญ่ (Pullback)';
  } else if (price < ema50 && price < sma200) {
    trendStatus = 'DOWNTREND';
    trendThai = 'แนวโน้มขาลง (Downtrend)';
  }

  let score = 50;
  const reasons: string[] = [];

  if (price >= sma200) {
    score += 12;
    reasons.push(`ราคายืนเหนือเส้นค่าเฉลี่ยระยะยาว SMA 200 (${sma200}) โครงสร้างใหญ่เป็นขาขึ้น`);
  } else {
    score -= 12;
    reasons.push(`ราคาอยู่ต่ำกว่าเส้น SMA 200 (${sma200}) โครงสร้างระยะยาวยังอ่อนแอ`);
  }

  if (rsi14 <= 34) {
    score += 24;
    reasons.push(`RSI(14) อยู่ที่ ${rsi14} เข้าเขตขายมากเกินไป (Oversold) มีโอกาสเด้งกลับสูง`);
  } else if (rsi14 <= 46) {
    score += 15;
    reasons.push(`RSI(14) อยู่ที่ ${rsi14} ราคาย่อพักตัวลงมาในโซนไม่แพง น่าทยอยสะสม`);
  } else if (rsi14 <= 61) {
    score += 6;
    reasons.push(`RSI(14) อยู่ที่ ${rsi14} โมเมนตัมปกติ ยังไม่ตึงตัว (ไม่ Overbought)`);
  } else if (rsi14 <= 69) {
    score -= 10;
    reasons.push(`RSI(14) เริ่มสูงที่ ${rsi14} ราคาวิ่งขึ้นมาพอสมควร ระวังการไล่ราคา`);
  } else {
    score -= 26;
    reasons.push(`RSI(14) พุ่งถึง ${rsi14} เข้าเขตซื้อมากเกินไป (Overbought) เสี่ยงย่อตัวระยะสั้น`);
  }

  if (histogram > 0 && histogram > prevHistogram) {
    score += 10;
    reasons.push('สัญญาณ MACD Histogram เป็นบวกและขยายตัว โมเมนตัมฝั่งซื้อหนุน');
  } else if (histogram < 0 && histogram > prevHistogram) {
    score += 8;
    reasons.push('แรงขายใน MACD เริ่มชะลอตัวลง มีลุ้นเกิดจุดกลับตัวระยะสั้น');
  } else if (histogram < 0 && histogram <= prevHistogram) {
    score -= 10;
    reasons.push('MACD ยังติดลบและอ่อนตัว แรงขายระยะสั้นยังกดดัน');
  }

  const distFromEma20Pct = ((price - ema20) / ema20) * 100;
  if (distFromEma20Pct > 6.5 || bb.percentB > 92) {
    score -= 14;
    reasons.push(
      `ราคาห่างจากเส้น EMA 20 ถึง +${distFromEma20Pct.toFixed(1)}% (ชนกรอบบน Bollinger) เสี่ยงพักฐาน`
    );
  } else if (distFromEma20Pct >= -3.5 && distFromEma20Pct <= 2.5 && price >= sma200) {
    score += 12;
    reasons.push('ราคาทดสอบใกล้แนวรับเส้น EMA 20 ในขาขึ้น เป็นจุดเข้าที่ได้เปรียบต้นทุน');
  } else if (bb.percentB < 12) {
    score += 12;
    reasons.push('ราคาลงมาใกล้กรอบล่าง Bollinger Band มักเกิด Technical Rebound');
  }

  score = Math.max(5, Math.min(96, Math.round(score)));

  let action: SignalAction = 'WAIT';
  let actionLabel = 'รอดูท่าที (WAIT)';
  let subLabel = 'รอย่อรับที่แนวรับ';
  let headline = '';

  if (rsi14 >= 70 || (rsi14 >= 66 && bb.percentB >= 92)) {
    action = 'EXIT';
    actionLabel = 'จังหวะแบ่งขาย (TAKE PROFIT)';
    subLabel = 'ราคาตึงตัว Overbought';
    headline =
      'ราคาปรับขึ้นแรงจนเข้าโซนตึงตัว แนะนำแบ่งล็อกกำไรบางส่วน ไม่ควรไล่ซื้อไม้ใหญ่ตรงนี้';
  } else if (trendStatus === 'DOWNTREND' && histogram < 0 && rsi14 > 35 && score < 40) {
    action = 'EXIT';
    actionLabel = 'ชะลอ / ระวังขาลง (AVOID / EXIT)';
    subLabel = 'แนวโน้มยังเป็นขาลง';
    headline =
      'กราฟยังอยู่ในแนวโน้มขาลงใต้เส้นค่าเฉลี่ยหลัก คนมีของระวังหลุดแนวรับ คนไม่มีของควรรอสัญญาณกลับตัว';
  } else if (score >= 64) {
    action = 'ENTRY';
    actionLabel = 'จังหวะเข้าสะสม (BUY ZONE)';
    subLabel = rsi14 < 42 ? 'ย่อตัวน่าเก็บสะสม' : 'ขาขึ้นโมเมนตัมดี';
    headline =
      trendStatus === 'PULLBACK' || rsi14 < 45
        ? 'ราคาย่อพักตัวลงมาใกล้โซนแนวรับสำคัญ อัตราส่วนผลตอบแทนต่อความเสี่ยง (Risk/Reward) คุ้มค่าแก่การทยอยเข้าเก็บ'
        : 'โครงสร้างขาขึ้นและโมเมนตัมแข็งแกร่ง ราคายังไม่ Overbought สามารถแบ่งไม้เข้าซื้อตามเทรนด์ได้';
  } else {
    action = 'WAIT';
    actionLabel = 'จังหวะรอ (WAIT & WATCH)';
    subLabel = price > ema20 ? 'รอย่อใกล้เส้น EMA20' : 'รอสร้างฐานให้ชัด';
    headline =
      price > ema20
        ? `ราคาลอยตัวอยู่กลางกรอบ แนะนำตั้งรอรับเมื่อย่อลงมาแถวแนวรับ ${support1} – ${ema20} จะได้ต้นทุนที่ปลอดภัยกว่า`
        : `โมเมนตัมยังก้ำกึ่ง แนะนำรอดูการยืนสร้างฐานเหนือ ${support1} หรือรอ MACD ตัดขึ้นก่อนเข้าซื้อ`;
  }

  const idealEntryLow =
    action === 'ENTRY'
      ? Number(Math.max(support1, price - atr14 * 0.6).toFixed(2))
      : Number(support1.toFixed(2));
  const idealEntryHigh =
    action === 'ENTRY'
      ? Number((price * 1.005).toFixed(2))
      : Number(Math.min(price * 0.99, Math.max(support1 * 1.015, ema20)).toFixed(2));

  const refEntry = action === 'ENTRY' ? price : (idealEntryLow + idealEntryHigh) / 2;
  const stopLoss = Number(Math.max(0.1, Math.min(support1, refEntry) - atr14 * 1.15).toFixed(2));
  const takeProfit1 = Number(Math.max(refEntry + atr14 * 1.8, resistance1).toFixed(2));
  const takeProfit2 = Number(Math.max(takeProfit1 + atr14 * 1.6, resistance2).toFixed(2));

  const risk = Math.max(0.01, price - stopLoss);
  const reward = Math.max(0.01, takeProfit1 - price);
  const riskReward = Number((reward / risk).toFixed(2));

  return {
    action,
    actionLabel,
    subLabel,
    score,
    rsi14,
    ema20,
    ema50,
    sma200,
    macdLine: Number(macdLine.toFixed(3)),
    macdSignal: Number(signalLine.toFixed(3)),
    macdHistogram: Number(histogram.toFixed(3)),
    bbUpper: Number(bb.upper.toFixed(2)),
    bbLower: Number(bb.lower.toFixed(2)),
    bbPercentB: Number(Math.max(0, Math.min(100, bb.percentB)).toFixed(0)),
    atr14: Number(atr14.toFixed(2)),
    volumeRatio,
    trendStatus,
    trendThai,
    support1,
    support2,
    resistance1,
    resistance2,
    idealEntryLow: Math.min(idealEntryLow, idealEntryHigh),
    idealEntryHigh: Math.max(idealEntryLow, idealEntryHigh),
    stopLoss,
    takeProfit1,
    takeProfit2,
    riskReward,
    headline,
    shortReason: subLabel,
    reasons,
  };
}

export function analyzeFXTiming(
  meta: FXCurrencyMeta,
  fxCandles: RawCandle[],
  currentRate: number,
  changePercent: number,
  dxyPrice: number | null = null,
  dxyChangePct: number | null = null
): FXTimingAnalysis {
  const dec = meta.decimals;
  const fmt = (v: number) => Number(v.toFixed(dec));
  const fmtStr = (v: number) => v.toFixed(dec);

  const closes = fxCandles.map((c) => c.close);
  if (closes.length > 0 && currentRate > 0) {
    closes[closes.length - 1] = currentRate;
  }

  const rate = fmt(currentRate || closes[closes.length - 1] || 1);
  const closes30 = closes.slice(-30);
  const closes90 = closes.slice(-90);

  const avg30d = fmt(calcSMA(closes30, closes30.length));
  const avg90d = fmt(calcSMA(closes90, closes90.length));
  const avg1y = fmt(calcSMA(closes, closes.length));

  const min1y = fmt(closes.length ? Math.min(...closes) : rate * 0.95);
  const max1y = fmt(closes.length ? Math.max(...closes) : rate * 1.05);
  const min90d = fmt(closes90.length ? Math.min(...closes90) : rate * 0.97);
  const max90d = fmt(closes90.length ? Math.max(...closes90) : rate * 1.03);

  const countCheaper1y = closes.filter((v) => v < rate).length;
  const percentile1y =
    closes.length > 2 && min1y !== max1y
      ? Math.round((countCheaper1y / closes.length) * 100)
      : 50;

  const countCheaper90d = closes90.filter((v) => v < rate).length;
  const percentile90d =
    closes90.length > 2 && min90d !== max90d
      ? Math.round((countCheaper90d / closes90.length) * 100)
      : 50;

  const blendedPercentile = Math.round(percentile90d * 0.55 + percentile1y * 0.45);

  const rsi14 = Number(calcRSI14(closes, 14).toFixed(1));
  const ema20Series = calcEMASeries(closes, 20);
  const ema20 = fmt(ema20Series[ema20Series.length - 1] ?? rate);
  const sma50 = fmt(calcSMA(closes, 50));
  const sma200 = fmt(calcSMA(closes, Math.min(200, closes.length)));

  const reasons: string[] = [];

  if (rate < avg90d) {
    reasons.push(
      `เรทวันนี้ (฿${fmtStr(rate)}) ถูกกว่าค่าเฉลี่ย 3 เดือน (฿${fmtStr(avg90d)}) อยู่ ${(
        avg90d - rate
      ).toFixed(dec)} บาท ต่อ ${meta.unitLabel}`
    );
  } else if (rate > avg90d) {
    reasons.push(
      `เรทวันนี้ (฿${fmtStr(rate)}) แพงกว่าค่าเฉลี่ย 3 เดือน (฿${fmtStr(avg90d)}) อยู่ +${(
        rate - avg90d
      ).toFixed(dec)} บาท ต่อ ${meta.unitLabel}`
    );
  } else {
    reasons.push(`เรทวันนี้ (฿${fmtStr(rate)}) เท่ากับค่าเฉลี่ย 3 เดือนพอดี`);
  }

  reasons.push(
    `เทียบในรอบ 1 ปี อยู่ระดับ Percentile ที่ ${percentile1y}% (ต่ำสุด ฿${fmtStr(
      min1y
    )} – สูงสุด ฿${fmtStr(max1y)})`
  );

  if (rsi14 <= 40) {
    reasons.push(
      `RSI ค่าเงิน ${meta.code}/THB อยู่ที่ ${rsi14} สะท้อนเงินบาทแข็งค่าเทียบกับ${meta.currencyThai} เป็นโซนแลกคุ้ม`
    );
  } else if (rsi14 >= 64) {
    reasons.push(
      `RSI ค่าเงิน ${meta.code}/THB สูงถึง ${rsi14} ${meta.currencyThai}แข็งค่าขึ้นเร็วระยะสั้น เสี่ยงแลกได้เรทแพง`
    );
  } else {
    reasons.push(`RSI ค่าเงิน ${meta.code}/THB อยู่ที่ ${rsi14} แกว่งตัวในกรอบปกติ`);
  }

  if (meta.code === 'USD' && dxyPrice !== null) {
    reasons.push(
      `ดัชนีดอลลาร์โลก (DXY) ล่าสุดอยู่ที่ ${dxyPrice.toFixed(2)} (${
        (dxyChangePct ?? 0) >= 0 ? '+' : ''
      }${(dxyChangePct ?? 0).toFixed(2)}%)`
    );
  }

  const diffPctFromAvg90 = avg90d > 0 ? ((rate - avg90d) / avg90d) * 100 : 0;

  let verdict: FXVerdictType = 'GRADUAL_DCA';
  let shortBadge = 'ทยอยแลก';
  let verdictTitle = `เรทกลางๆ — ทยอยแลก${meta.currencyThai}ได้`;
  let verdictSubtitle = 'ไม่ถูกไม่แพง แบ่งไม้ลดความเสี่ยง';
  let recommendedNowPct = 35;
  let headline = '';

  if (blendedPercentile <= 36 || (diffPctFromAvg90 <= -0.85 && rsi14 <= 45)) {
    verdict = 'EXCHANGE_NOW';
    shortBadge = 'น่าแลก!';
    verdictTitle = `จังหวะดี! ${meta.currencyThai}เรทถูก น่าแลกเก็บ`;
    verdictSubtitle = 'เงินบาทแข็งค่า ได้เรทดีกว่าค่าเฉลี่ย';
    recommendedNowPct = 60;
    headline = `วันนี้เรท ฿${fmtStr(rate)} ต่อ ${
      meta.unitLabel
    } อยู่ในโซนถูกเมื่อเทียบกับรอบหลายเดือนที่ผ่านมา เหมาะสำหรับแลกเก็บก้อนหลัก (ประมาณ 50%–70% ของงบ)`;
  } else if (blendedPercentile >= 70 || rsi14 >= 66) {
    verdict = 'WAIT_THB_WEAK';
    shortBadge = 'แพง รอก่อน';
    verdictTitle = `วันนี้เรทแพง — ชะลอแลก${meta.currencyThai}ก้อนใหญ่`;
    verdictSubtitle = 'เงินบาทอ่อนค่าเทียบสกุลนี้ รอย่อจะคุ้มกว่า';
    recommendedNowPct = 20;
    headline = `วันนี้เรท ฿${fmtStr(rate)} ต่อ ${
      meta.unitLabel
    } ค่อนข้างสูงเมื่อเทียบกับค่าเฉลี่ย (฿${fmtStr(
      avg90d
    )}) แนะนำแลกเท่าที่จำเป็นใช้ก่อน (ไม่เกิน 20%) แล้วรอแลกไม้หลักเมื่อเรทย่อลงมา`;
  } else {
    verdict = 'GRADUAL_DCA';
    shortBadge = 'ทยอยแลก';
    verdictTitle = `เรทกลางๆ — แบ่งไม้ทยอยแลก${meta.currencyThai}`;
    verdictSubtitle = 'เรทเกาะค่าเฉลี่ย ไม่เสียเปรียบ';
    recommendedNowPct = 35;
    headline = `วันนี้เรท ฿${fmtStr(rate)} ต่อ ${
      meta.unitLabel
    } อยู่ในระดับสมดุล แนะนำแบ่งแลกไม้แรกไว้ก่อนประมาณ 30%–40% และเก็บงบที่เหลือดักรอจังหวะเรทย่อตัว`;
  }

  // Dynamic volatility step (~1.1% and ~2.2% or proportional to 90d range)
  const span90 = Math.max(rate * 0.015, max90d - min90d);
  const step1Gap = Math.max(rate * 0.009, span90 * 0.28);
  const step2Gap = Math.max(rate * 0.018, span90 * 0.56);

  const dip1 = fmt(Math.max(min1y * 0.995, Math.min(rate - step1Gap, avg90d)));
  const dip2 = fmt(Math.max(min1y * 0.99, Math.min(dip1 - step1Gap, rate - step2Gap)));

  const tranches: FXTranche[] =
    verdict === 'EXCHANGE_NOW'
      ? [
          {
            step: 1,
            label: 'ไม้ที่ 1 (แลกวันนี้ได้เลย)',
            targetRate: rate,
            allocationPct: 60,
            status: 'READY_NOW',
            note: `เรท${meta.currencyThai}อยู่ในโซนถูก แลกเก็บไม้ใหญ่ได้เลย`,
          },
          {
            step: 2,
            label: 'ไม้ที่ 2 (เผื่อถูกลงอีก)',
            targetRate: fmt(rate - step1Gap),
            allocationPct: 25,
            status: 'PENDING_DIP',
            note: 'ตั้งรอดักเผื่อเงินบาทแข็งค่าต่อเนื่อง',
          },
          {
            step: 3,
            label: 'ไม้ที่ 3 (เรทถูกพิเศษ)',
            targetRate: fmt(Math.max(min1y * 0.99, rate - step2Gap)),
            allocationPct: 15,
            status: 'PENDING_DIP',
            note: 'ไม้สำรองใกล้จุดต่ำสุดของรอบปี',
          },
        ]
      : verdict === 'GRADUAL_DCA'
      ? [
          {
            step: 1,
            label: 'ไม้ที่ 1 (ทยอยแลกวันนี้)',
            targetRate: rate,
            allocationPct: 35,
            status: 'READY_NOW',
            note: 'แลกติดมือไว้ก่อนในเรทกลางๆ ไม่เสียเปรียบ',
          },
          {
            step: 2,
            label: 'ไม้ที่ 2 (รอเรทย่อลง)',
            targetRate: dip1,
            allocationPct: 35,
            status: 'PENDING_DIP',
            note: 'รอเมื่อเรทปรับลงต่ำกว่าค่าเฉลี่ยระยะสั้น',
          },
          {
            step: 3,
            label: 'ไม้ที่ 3 (โซนบาทแข็งคุ้มค่า)',
            targetRate: dip2,
            allocationPct: 30,
            status: 'PENDING_DIP',
            note: 'ดึงต้นทุนเฉลี่ยรวมให้ถูกลงอีกขั้น',
          },
        ]
      : [
          {
            step: 1,
            label: 'ไม้ที่ 1 (แลกเฉพาะที่จำเป็นวันนี้)',
            targetRate: rate,
            allocationPct: 20,
            status: 'READY_NOW',
            note: 'เรทยังตึงตัว แลกเฉพาะเท่าที่ต้องรีบใช้',
          },
          {
            step: 2,
            label: 'ไม้ที่ 2 (รอเรทย่อตัวระยะแรก)',
            targetRate: fmt(Math.min(ema20, rate - step1Gap)),
            allocationPct: 40,
            status: 'PENDING_DIP',
            note: 'รอเรทคลายความร้อนแรงลงมาหาเส้นค่าเฉลี่ย',
          },
          {
            step: 3,
            label: 'ไม้ที่ 3 (รอเรทกลับเข้าค่าเฉลี่ยคุ้มค่า)',
            targetRate: fmt(Math.min(avg90d, rate - step2Gap)),
            allocationPct: 40,
            status: 'PENDING_DIP',
            note: 'ไม้หลักเก็บเมื่อเงินบาทกลับมาแข็งค่า',
          },
        ];

  return {
    meta,
    currentRate: rate,
    changePercent,
    avg30d,
    avg90d,
    avg1y,
    min1y,
    max1y,
    min90d,
    max90d,
    percentile1y,
    percentile90d,
    blendedPercentile,
    rsi14,
    ema20,
    sma50,
    sma200,
    dxyPrice,
    dxyChangePct,
    verdict,
    shortBadge,
    verdictTitle,
    verdictSubtitle,
    recommendedNowPct,
    headline,
    reasons,
    tranches,
    candles: fxCandles,
  };
}
