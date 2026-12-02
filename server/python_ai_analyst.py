#!/usr/bin/env python3
"""
Local Python AI Stock & Chart Analyst Engine (Zero API Key / Zero Token Cost).
Reads JSON payload from stdin: { item, candles, news, holders, marketSnapshot }
Outputs structured AIAnalysisReport JSON to stdout.
"""

import datetime
import json
import math
import statistics
import sys
from typing import Any, Dict, List, Optional, Tuple


def safe_float(val: Any, default: Optional[float] = None) -> Optional[float]:
    if val is None:
        return default
    try:
        f = float(val)
        return f if math.isfinite(f) else default
    except (TypeError, ValueError):
        return default


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def ema_series(values: List[float], period: int) -> List[float]:
    if not values:
        return []
    k = 2.0 / (period + 1.0)
    out = [values[0]]
    for v in values[1:]:
        out.append(v * k + out[-1] * (1.0 - k))
    return out


def sma(values: List[float], period: int) -> Optional[float]:
    if len(values) < period or period <= 0:
        return None
    return sum(values[-period:]) / period


def compute_rsi(closes: List[float], period: int = 14) -> List[float]:
    if len(closes) < period + 1:
        return [50.0] * len(closes)
    gains = []
    losses = []
    for i in range(1, len(closes)):
        diff = closes[i] - closes[i - 1]
        gains.append(max(diff, 0.0))
        losses.append(max(-diff, 0.0))

    avg_gain = sum(gains[:period]) / period
    avg_loss = sum(losses[:period]) / period
    rsis = [50.0] * period
    for i in range(period, len(gains)):
        avg_gain = (avg_gain * (period - 1) + gains[i]) / period
        avg_loss = (avg_loss * (period - 1) + losses[i]) / period
        if avg_loss == 0:
            rsis.append(100.0)
        else:
            rs = avg_gain / avg_loss
            rsis.append(100.0 - (100.0 / (1.0 + rs)))
    return rsis


def compute_macd(closes: List[float]) -> Tuple[float, float, float, float]:
    if len(closes) < 26:
        return 0.0, 0.0, 0.0, 0.0
    e12 = ema_series(closes, 12)
    e26 = ema_series(closes, 26)
    macd_line = [a - b for a, b in zip(e12, e26)]
    sig_line = ema_series(macd_line, 9)
    hist = macd_line[-1] - sig_line[-1]
    prev_hist = (macd_line[-2] - sig_line[-2]) if len(macd_line) >= 2 else hist
    return macd_line[-1], sig_line[-1], hist, prev_hist


def compute_atr(highs: List[float], lows: List[float], closes: List[float], period: int = 14) -> float:
    if len(closes) < 2:
        return 0.0
    trs = []
    for i in range(1, len(closes)):
        tr = max(
            highs[i] - lows[i],
            abs(highs[i] - closes[i - 1]),
            abs(lows[i] - closes[i - 1]),
        )
        trs.append(tr)
    if not trs:
        return 0.0
    window = trs[-period:] if len(trs) >= period else trs
    return sum(window) / len(window)


def compute_bollinger(closes: List[float], period: int = 20) -> Tuple[float, float, float, float, float]:
    if len(closes) < 5:
        c = closes[-1] if closes else 0.0
        return c, c, c, 0.5, 0.0
    window = closes[-period:] if len(closes) >= period else closes
    mid = sum(window) / len(window)
    std = statistics.pstdev(window) if len(window) > 1 else 0.0
    upper = mid + 2.0 * std
    lower = mid - 2.0 * std
    band_w = (upper - lower) / mid * 100.0 if mid > 0 else 0.0
    pct_b = (closes[-1] - lower) / (upper - lower) if upper > lower else 0.5
    return upper, mid, lower, pct_b, band_w


def compute_stochastic(highs: List[float], lows: List[float], closes: List[float], period: int = 14) -> float:
    if len(closes) < period:
        return 50.0
    hh = max(highs[-period:])
    ll = min(lows[-period:])
    if hh <= ll:
        return 50.0
    return ((closes[-1] - ll) / (hh - ll)) * 100.0


def linear_regression_slope_r2(values: List[float]) -> Tuple[float, float]:
    n = len(values)
    if n < 5:
        return 0.0, 0.0
    mean_x = (n - 1) / 2.0
    mean_y = sum(values) / n
    if mean_y == 0:
        return 0.0, 0.0
    num = sum((i - mean_x) * (v - mean_y) for i, v in enumerate(values))
    den_x = sum((i - mean_x) ** 2 for i in range(n))
    den_y = sum((v - mean_y) ** 2 for v in values)
    if den_x == 0 or den_y == 0:
        return 0.0, 0.0
    slope = num / den_x
    r2 = (num * num) / (den_x * den_y)
    # Normalize slope as % per day
    slope_pct = (slope / mean_y) * 100.0
    return slope_pct, r2


def detect_candlestick_patterns(candles: List[Dict[str, Any]]) -> List[Tuple[str, str, int]]:
    """Returns list of (pattern_thai, explanation_thai, score_delta)."""
    if len(candles) < 3:
        return []
    out: List[Tuple[str, str, int]] = []
    c1, c2, c3 = candles[-3], candles[-2], candles[-1]

    def body(c: Dict[str, Any]) -> float:
        return abs(c["close"] - c["open"])

    def rng(c: Dict[str, Any]) -> float:
        return max(c["high"] - c["low"], 1e-9)

    b3 = body(c3)
    r3 = rng(c3)
    upper_wick3 = c3["high"] - max(c3["open"], c3["close"])
    lower_wick3 = min(c3["open"], c3["close"]) - c3["low"]
    bull3 = c3["close"] > c3["open"]
    bear3 = c3["close"] < c3["open"]

    b2 = body(c2)
    bull2 = c2["close"] > c2["open"]
    bear2 = c2["close"] < c2["open"]

    # Bullish Engulfing
    if bear2 and bull3 and c3["open"] <= c2["close"] * 1.003 and c3["close"] >= c2["open"] and b3 > b2 * 1.05:
        out.append(("Bullish Engulfing", "แท่งเขียวกลืนกินแท่งแดงก่อนหน้า สะท้อนแรงซื้อกลับชัดเจน", 8))
    # Bearish Engulfing
    elif bull2 and bear3 and c3["open"] >= c2["close"] * 0.997 and c3["close"] <= c2["open"] and b3 > b2 * 1.05:
        out.append(("Bearish Engulfing", "แท่งแดงกลืนกินแท่งเขียวก่อนหน้า ระวังแรงขายทำกำไรระยะสั้น", -8))

    # Hammer (long lower wick)
    if lower_wick3 >= b3 * 2.0 and upper_wick3 <= b3 * 0.6 and b3 / r3 <= 0.35:
        out.append(("Hammer (แท่งค้อนรับอยู่)", "มีไส้เทียนล่างยาว แสดงถึงแรงช้อนซื้อกลับที่แนวรับ", 6))
    # Shooting Star (long upper wick)
    elif upper_wick3 >= b3 * 2.0 and lower_wick3 <= b3 * 0.6 and b3 / r3 <= 0.35:
        out.append(("Shooting Star (ไส้บนยาว)", "มีแรงขายกดลงจากจุดสูงสุดระหว่างวัน ระวังแนวต้านด้านบน", -6))
    # Strong Marubozu
    elif b3 / r3 >= 0.78:
        if bull3:
            out.append(("Bullish Marubozu", "แท่งเขียวเต็มแท่ง แรงซื้อคุมตลาดตลอดวัน", 6))
        else:
            out.append(("Bearish Marubozu", "แท่งแดงเต็มแท่ง แรงขายกดดันต่อเนื่อง", -6))
    # Doji
    elif b3 / r3 <= 0.12:
        out.append(("Doji (ลังเล/รอเลือกทาง)", "แรงซื้อและแรงขายสมดุลกัน มีโอกาสเปลี่ยนทิศทางหรือเลือกทางเร็วๆ นี้", 0))

    # 3-day momentum
    if c3["close"] > c2["close"] > c1["close"] and bull3 and bull2:
        out.append(("แรงส่งขาขึ้นต่อเนื่อง", "ราคาปิดยกตัวขึ้นติดต่อกัน 3 แท่ง", 4))
    elif c3["close"] < c2["close"] < c1["close"] and bear3 and bear2:
        out.append(("แรงขายกดดันต่อเนื่อง", "ราคาปิดปรับตัวลงติดต่อกัน 3 แท่ง", -4))

    return out[:2]


def fmt_price(
    val: float,
    currency: str,
    category: str = "",
    symbol: str = "",
    decimals: Optional[int] = None,
) -> str:
    if category == "FOREX":
        dec = decimals if isinstance(decimals, int) and decimals >= 0 else (3 if symbol.upper().endswith("JPY") else (2 if abs(val) >= 20 else 4))
        prefix = "฿" if symbol.upper().endswith("THB") else ""
        if abs(val) >= 1000:
            return f"{prefix}{val:,.{dec}f}"
        return f"{prefix}{val:.{dec}f}"
    sym = "฿" if currency == "THB" else "$"
    if abs(val) >= 1000:
        return f"{sym}{val:,.2f}"
    return f"{sym}{val:.2f}"


def analyze_stock(payload: Dict[str, Any]) -> Dict[str, Any]:
    item = payload.get("item") or {}
    raw_candles = payload.get("candles") or []
    news = payload.get("news") or []
    holders = payload.get("holders") or {}
    snapshot = payload.get("marketSnapshot") or {}

    symbol = str(item.get("symbol") or "N/A")
    category = str(item.get("category") or "")
    is_forex = category == "FOREX"
    display_sym = f"{symbol[:3]}/{symbol[3:]}" if (is_forex and len(symbol) == 6) else symbol
    name = str(item.get("name") or display_sym)
    currency = str(item.get("currency") or "USD")
    price = safe_float(item.get("price"), 0.0) or 0.0
    px_dec = item.get("priceDecimals")
    if not isinstance(px_dec, int):
        px_dec = (3 if symbol.upper().endswith("JPY") else (2 if abs(price) >= 20 else 4)) if is_forex else 2
    pip_size = safe_float(item.get("pipSize"), 0.01 if symbol.upper().endswith("JPY") else 0.0001) or 0.0001
    fp = lambda v: fmt_price(v, currency, category, symbol, px_dec)
    change_pct = safe_float(item.get("changePercent"), 0.0) or 0.0
    sig = item.get("signal") or {}

    # Sanitize candles & drop synthetic flat-duplicate trailing bar (e.g. closed market placeholder with vol=0)
    candles = []
    for c in raw_candles:
        cl = safe_float(c.get("close"))
        if cl is None or cl <= 0:
            continue
        op = safe_float(c.get("open"), cl) or cl
        hi = safe_float(c.get("high"), max(op, cl)) or max(op, cl)
        lo = safe_float(c.get("low"), min(op, cl)) or min(op, cl)
        vol = safe_float(c.get("volume"), 0.0) or 0.0
        date_str = str(c.get("dateStr") or "")
        candles.append({"open": op, "high": hi, "low": lo, "close": cl, "volume": vol, "dateStr": date_str})

    while len(candles) >= 2:
        last_c = candles[-1]
        prev_c = candles[-2]
        is_flat = abs(last_c["high"] - last_c["low"]) < 1e-9 and abs(last_c["open"] - last_c["close"]) < 1e-9
        same_as_prev = abs(last_c["close"] - prev_c["close"]) < 1e-9
        if is_flat and same_as_prev and last_c["volume"] == 0:
            candles.pop()
        else:
            break

    # Sync latest live price onto today's active candle (only if market moved from last close)
    if price <= 0 and candles:
        price = candles[-1]["close"]
    elif price > 0 and candles:
        last_c = candles[-1]
        if abs(last_c["close"] - price) > 1e-6:
            # Update latest bar's close/high/low with real-time price so indicators reflect live market
            last_c["close"] = price
            if price > last_c["high"]:
                last_c["high"] = price
            if price < last_c["low"]:
                last_c["low"] = price

    closes = [c["close"] for c in candles]
    highs = [c["high"] for c in candles]
    lows = [c["low"] for c in candles]
    vols = [c["volume"] for c in candles]

    # ── 1. Technical & Chart Engine (Python) ─────────────────────────────
    has_candles = len(closes) >= 20
    if has_candles:
        e20 = ema_series(closes, 20)[-1]
        e50 = ema_series(closes, 50)[-1]
        s200 = sma(closes, 200) or ema_series(closes, min(len(closes), 100))[-1]
        rsis = compute_rsi(closes, 14)
        rsi14 = rsis[-1]
        macd_l, macd_s, macd_h, macd_prev_h = compute_macd(closes)
        bb_up, bb_mid, bb_lo, bb_pct_b, bb_width = compute_bollinger(closes, 20)
        atr14 = compute_atr(highs, lows, closes, 14)
        stoch_k = compute_stochastic(highs, lows, closes, 14)
        slope20, r2_20 = linear_regression_slope_r2(closes[-20:])
        slope60, r2_60 = linear_regression_slope_r2(closes[-60:] if len(closes) >= 60 else closes)

        # Volume ratio (latest vs 20d avg)
        valid_vols = [v for v in vols[-21:-1] if v > 0]
        avg_vol20 = (sum(valid_vols) / len(valid_vols)) if valid_vols else 0.0
        vol_ratio = (vols[-1] / avg_vol20) if (avg_vol20 > 0 and vols[-1] > 0) else 1.0

        # Accumulation vs Distribution (last 10 bars)
        up_vol = sum(candles[i]["volume"] for i in range(max(1, len(candles) - 10), len(candles)) if candles[i]["close"] >= candles[i - 1]["close"])
        dn_vol = sum(candles[i]["volume"] for i in range(max(1, len(candles) - 10), len(candles)) if candles[i]["close"] < candles[i - 1]["close"])
        acc_ratio = up_vol / max(dn_vol, 1.0) if (up_vol + dn_vol) > 0 else 1.0

        # Swing structure & drawdown
        high_20 = max(highs[-20:])
        low_20 = min(lows[-20:])
        high_60 = max(highs[-60:]) if len(highs) >= 60 else max(highs)
        dd_from_60h = ((price - high_60) / high_60 * 100.0) if high_60 > 0 else 0.0

        # Annualized volatility
        rets = [(closes[i] - closes[i - 1]) / closes[i - 1] for i in range(max(1, len(closes) - 30), len(closes)) if closes[i - 1] > 0]
        ann_vol = (statistics.pstdev(rets) * math.sqrt(252) * 100.0) if len(rets) > 2 else 25.0

        # Simple RSI bullish/bearish divergence check over last 15 bars
        rsi_div = None
        if len(closes) >= 20 and len(rsis) >= 20:
            prev_min_p = min(closes[-18:-5])
            cur_min_p = min(closes[-5:])
            prev_min_r = min(rsis[-18:-5])
            cur_min_r = min(rsis[-5:])
            if cur_min_p < prev_min_p * 0.99 and cur_min_r > prev_min_r + 3.0 and rsi14 < 48:
                rsi_div = "BULLISH"
            prev_max_p = max(closes[-18:-5])
            cur_max_p = max(closes[-5:])
            prev_max_r = max(rsis[-18:-5])
            cur_max_r = max(rsis[-5:])
            if cur_max_p > prev_max_p * 1.01 and cur_max_r < prev_max_r - 3.0 and rsi14 > 58:
                rsi_div = "BEARISH"
    else:
        e20 = safe_float(sig.get("ema20"), price) or price
        e50 = safe_float(sig.get("ema50"), price) or price
        s200 = safe_float(sig.get("sma200"), price) or price
        rsi14 = safe_float(sig.get("rsi14"), 50.0) or 50.0
        macd_h = safe_float(sig.get("macdHistogram"), 0.0) or 0.0
        macd_prev_h = macd_h
        macd_l, macd_s = macd_h, 0.0
        bb_pct_b = safe_float(sig.get("bbPercentB"), 0.5) or 0.5
        bb_width = 8.0
        atr14 = safe_float(sig.get("atr14"), price * 0.025) or (price * 0.025)
        stoch_k = rsi14
        slope20, r2_20 = (0.15 if price >= e20 else -0.15), 0.4
        slope60, r2_60 = (0.1 if price >= e50 else -0.1), 0.4
        vol_ratio = safe_float(sig.get("volumeRatio"), 1.0) or 1.0
        acc_ratio = 1.0
        high_20, low_20 = price * 1.05, price * 0.95
        dd_from_60h = 0.0
        ann_vol = 28.0
        rsi_div = None

    # Candlestick patterns
    candle_patterns = detect_candlestick_patterns(candles) if has_candles else []

    # Chart Patterns & Structural Tags
    chart_patterns: List[str] = []
    tech_score = 50.0

    # Trend alignment
    if price > e20 > e50:
        tech_score += 18
        chart_patterns.append("โครงสร้างขาขึ้น (EMA20 > EMA50)")
    elif price > e50:
        tech_score += 8
        chart_patterns.append("ยืนเหนือเส้น EMA50")
    elif price < e20 < e50:
        tech_score -= 16
        chart_patterns.append("โครงสร้างขาลง (ต่ำกว่า EMA20/50)")
    else:
        tech_score -= 5

    if s200 > 0:
        if price > s200:
            tech_score += 8
        else:
            tech_score -= 8

    # Regression trend quality
    if slope20 > 0.12 and r2_20 >= 0.45:
        tech_score += 7
    elif slope20 < -0.12 and r2_20 >= 0.45:
        tech_score -= 7

    # Breakout / Squeeze / Pullback detection
    if has_candles:
        if price >= high_20 * 0.992:
            chart_patterns.append("Breakout จุดสูงสุด 20 วัน")
            tech_score += 6
        elif price > e50 and abs(price - e20) / max(e20, 1e-6) <= 0.022:
            chart_patterns.append("ย่อทดสอบแนวรับ EMA20")
            tech_score += 7
        if bb_width < 6.5:
            chart_patterns.append("Bollinger Squeeze (บีบตัวรอระเบิด)")
        if rsi_div == "BULLISH":
            chart_patterns.append("Bullish RSI Divergence")
            tech_score += 8
        elif rsi_div == "BEARISH":
            chart_patterns.append("Bearish RSI Divergence")
            tech_score -= 8

    for pat_name, _, delta in candle_patterns:
        chart_patterns.append(pat_name)
        tech_score += delta

    tech_score = clamp(round(tech_score), 15, 96)

    # ── 2. Momentum & Volume Score ───────────────────────────────────────
    mom_score = 50.0
    if 42 <= rsi14 <= 66:
        mom_score += 12  # healthy bullish momentum
    elif 30 <= rsi14 < 42:
        mom_score += 6   # oversold bounce zone
    elif rsi14 < 30:
        mom_score += 4   # deeply oversold
        chart_patterns.append(f"RSI ขายมากเกินไป ({rsi14:.0f})")
    elif rsi14 > 74:
        mom_score -= 12  # overbought
        chart_patterns.append(f"RSI ร้อนแรง/ซื้อมากเกินไป ({rsi14:.0f})")

    if macd_h > 0 and macd_h >= macd_prev_h:
        mom_score += 14
    elif macd_h > 0:
        mom_score += 6
    elif macd_h < 0 and macd_h > macd_prev_h:
        mom_score += 3  # turning up
    else:
        mom_score -= 12

    if vol_ratio >= 1.4 and change_pct > 0:
        mom_score += 10
        chart_patterns.append(f"วอลุ่มพุ่ง {vol_ratio:.1f}x แรงซื้อเข้า")
    elif vol_ratio >= 1.4 and change_pct < 0:
        mom_score -= 10
        chart_patterns.append(f"วอลุ่มพุ่ง {vol_ratio:.1f}x แรงขายออก")

    if acc_ratio >= 1.35:
        mom_score += 7
    elif acc_ratio <= 0.72:
        mom_score -= 7

    mom_score = clamp(round(mom_score), 15, 96)

    # ── 3. Asset-Class Dedicated Macro / Valuation / Flow Pillar ───────────
    FX_RATES = {
        "USD": 4.5, "EUR": 2.75, "GBP": 4.5, "JPY": 0.5, "CHF": 0.5, "AUD": 4.1,
        "NZD": 3.75, "CAD": 3.0, "THB": 2.0, "SGD": 2.6, "CNH": 1.8, "CNY": 1.8,
        "HKD": 4.5, "KRW": 2.75, "INR": 6.25, "MYR": 3.0, "IDR": 5.75, "VND": 4.5,
    }
    is_crypto = category == "CRYPTO"
    is_gold = category == "GOLD"
    is_etf = category == "US_ETF"

    pe = safe_float(item.get("peRatio"))
    div_y = safe_float(item.get("divYield"))
    roe = safe_float(item.get("roe"))
    rev_g = safe_float(item.get("revenueGrowthYoY"))
    net_m = safe_float(item.get("netMargin"))
    dte = safe_float(item.get("debtToEquity"))
    target_1y = safe_float(item.get("targetPrice1Y"))
    upside_pct = ((target_1y - price) / price * 100.0) if (target_1y and price > 0) else None

    fund_score = 55.0
    fund_notes: List[str] = []
    if is_forex:
        clean_fx = "".join(c for c in symbol.upper() if c.isalpha())
        fx_base = clean_fx[:3] if len(clean_fx) >= 6 else "USD"
        fx_quote = clean_fx[3:6] if len(clean_fx) >= 6 else "USD"
        b_rate = FX_RATES.get(fx_base, 3.0)
        q_rate = FX_RATES.get(fx_quote, 3.0)
        rate_diff = round(b_rate - q_rate, 2)
        fund_score = 76.0 if rate_diff >= 2.0 else (66.0 if rate_diff >= 0.75 else (36.0 if rate_diff <= -2.0 else (44.0 if rate_diff <= -0.75 else 54.0)))
        if rate_diff >= 0.75:
            fund_notes.append(f"Carry บวก ({fx_base} {b_rate:.2f}% vs {fx_quote} {q_rate:.2f}%: +{rate_diff:.2f}%)")
        elif rate_diff <= -0.75:
            fund_notes.append(f"Swap ลบ ({fx_base} {b_rate:.2f}% vs {fx_quote} {q_rate:.2f}%: {rate_diff:.2f}%)")
        else:
            fund_notes.append(f"นโยบายดอกเบี้ย {fx_base}/{fx_quote} สมดุล")
    elif is_crypto:
        fund_score = 52.0
        if bb_width < 7.5 and price >= e20:
            fund_score += 14
            fund_notes.append("Bollinger Squeeze บีบตัวรอเลือกทางฝั่งขึ้น")
        if dd_from_60h <= -22 and rsi14 <= 46:
            fund_score += 12
            fund_notes.append(f"ย่อฐานจาก High 60D ({dd_from_60h:.1f}%)")
        if acc_ratio >= 1.3 or vol_ratio >= 1.4:
            fund_score += 8
            fund_notes.append(f"วอลุ่มสะสม 24/7 เด่น ({acc_ratio:.2f}x)")
    elif is_gold:
        fund_score = 54.0
        if price > e50 and price >= s200:
            fund_score += 12
            fund_notes.append("โครงสร้างโภคภัณฑ์แข็งแกร่งเหนือ EMA50/SMA200")
        if dd_from_60h <= -8 and rsi14 <= 45:
            fund_score += 10
            fund_notes.append(f"ย่อพักฐานเข้าโซน Demand ({dd_from_60h:.1f}%)")
    else:
        if pe is not None and pe > 0:
            if pe <= 16:
                fund_score += 12
                fund_notes.append(f"P/E {pe:.1f}x (ราคาไม่แพง)")
            elif pe <= 30:
                fund_score += 5
                fund_notes.append(f"P/E {pe:.1f}x (ระดับเหมาะสม)")
            elif pe > 50:
                fund_score -= 8
                fund_notes.append(f"P/E {pe:.1f}x (พรีเมียมสูง)")
            else:
                fund_notes.append(f"P/E {pe:.1f}x")
        if upside_pct is not None:
            if upside_pct >= 18:
                fund_score += 14
                fund_notes.append(f"เป้านักวิเคราะห์เหลืออัพไซด์ +{upside_pct:.1f}%")
            elif upside_pct >= 6:
                fund_score += 7
                fund_notes.append(f"อัพไซด์เป้า 1 ปี +{upside_pct:.1f}%")
            elif upside_pct < -5:
                fund_score -= 10
                fund_notes.append(f"ราคาเกินเป้านักวิเคราะห์ ({upside_pct:.1f}%)")
        if roe is not None and roe >= 15:
            fund_score += 8
            fund_notes.append(f"ROE แกร่ง {roe:.1f}%")
        if rev_g is not None:
            if rev_g >= 15:
                fund_score += 8
                fund_notes.append(f"รายได้โต +{rev_g:.1f}% YoY")
            elif rev_g < -5:
                fund_score -= 8
        if div_y is not None and div_y >= (2.5 if is_etf else 3.5):
            fund_score += 6
            fund_notes.append(f"ปันผลเด่น {div_y:.2f}%")
        if is_etf and dd_from_60h <= -8 and price >= s200 * 0.96:
            fund_score += 8
            fund_notes.append("จังหวะย่อ DCA ดัชนีระยะยาว")
        if dte is not None and dte > 180:
            fund_score -= 6

    fund_score = clamp(round(fund_score), 20, 96)

    # ── 4. News Sentiment & 13F Institutional Flow Score ─────────────────
    pos_news = [n for n in news if n.get("sentiment") == "POSITIVE"]
    neg_news = [n for n in news if n.get("sentiment") == "NEGATIVE"]
    gurus = holders.get("gurus") or []
    insts = holders.get("topInstitutions") or []
    guru_up = sum(1 for g in gurus if g.get("changeDirection") == "UP")
    guru_dn = sum(1 for g in gurus if g.get("changeDirection") == "DOWN")

    sent_score = 55.0
    sent_score += min(18, len(pos_news) * 6)
    sent_score -= min(18, len(neg_news) * 6)
    sent_score += (guru_up - guru_dn) * 6
    sent_score = clamp(round(sent_score), 20, 95)

    # ── Dedicated Overall AI Conviction Score per Asset Class ─────────────
    raw_conv = (
        tech_score * 0.44 + mom_score * 0.34 + fund_score * 0.12 + sent_score * 0.10
        if is_forex
        else tech_score * 0.40 + mom_score * 0.44 + fund_score * 0.06 + sent_score * 0.10
        if is_crypto
        else tech_score * 0.42 + mom_score * 0.33 + fund_score * 0.12 + sent_score * 0.13
        if is_gold
        else tech_score * 0.34 + mom_score * 0.22 + fund_score * 0.30 + sent_score * 0.14
        if is_etf
        else tech_score * 0.36 + mom_score * 0.24 + fund_score * 0.24 + sent_score * 0.16
    )
    conviction = int(clamp(round(raw_conv), 18, 96))

    # Verdict Badge
    if conviction >= 74 and tech_score >= 60:
        verdict = "🟢 จังหวะเข้าซื้อโดดเด่น (High Conviction)"
    elif conviction >= 62:
        verdict = "🟢 ทยอยสะสมตามแนวรับ (Attractive Setup)"
    elif conviction >= 48:
        verdict = "🟡 รอดูจังหวะย่อตัว / แกว่งออกข้าง (Neutral)"
    else:
        verdict = "🔴 โครงสร้างอ่อนแรง / ระวังพักฐาน (Cautious)"

    # Key levels (use signal levels or refine from ATR)
    entry_lo = safe_float(sig.get("idealEntryLow"), round(price - atr14 * 0.8, px_dec)) or round(price * 0.98, px_dec)
    entry_hi = safe_float(sig.get("idealEntryHigh"), round(price + atr14 * 0.2, px_dec)) or round(price * 1.005, px_dec)
    stop_loss = safe_float(sig.get("stopLoss"), round(price - atr14 * 1.8, px_dec)) or round(price * 0.94, px_dec)
    tp1 = safe_float(sig.get("takeProfit1"), round(price + atr14 * 2.5, px_dec)) or round(price * 1.08, px_dec)
    tp2 = safe_float(sig.get("takeProfit2"), round(price + atr14 * 4.2, px_dec)) or round(price * 1.15, px_dec)
    rr = safe_float(sig.get("riskReward"), 1.8) or 1.8

    # ── Rich Natural Thai Summaries ──────────────────────────────────────
    if price > e20 and e20 > e50:
        trend_desc = (
            f"อยู่ในแนวโน้มขาขึ้นชัดเจน (ราคา {fp(price)} ยืนเหนือทั้ง EMA20 ที่ {fp(e20)} และ EMA50 ที่ {fp(e50)})"
        )
    elif price >= e20 and price < e50:
        trend_desc = (
            f"เริ่มฟื้นตัวยืนเหนือ EMA20 ({fp(e20)}) ได้แล้ว แต่ยังมีแนวต้านระยะกลางที่ EMA50 ({fp(e50)}) รอทดสอบ"
        )
    elif price > e50 and price <= e20:
        trend_desc = (
            f"ยังยืนเหนือแนวรับระยะกลาง EMA50 ({fp(e50)}) แม้ระยะสั้นย่อตัวต่ำกว่า EMA20 ({fp(e20)})"
        )
    else:
        trend_desc = (
            f"เคลื่อนไหวต่ำกว่าทั้ง EMA20 ({fp(e20)}) และ EMA50 ({fp(e50)}) สะท้อนแรงขายที่ยังกดดันโครงสร้างราคา"
        )

    # Check extended hours movement if available
    ext_notes: List[str] = []
    pre_p = safe_float(snapshot.get("preMarketPrice"))
    post_p = safe_float(snapshot.get("postMarketPrice"))
    ov_p = safe_float(snapshot.get("overnightPrice"))
    if pre_p and pre_p > 0:
        ext_notes.append(f"ก่อนเปิด {fp(pre_p)}")
    if post_p and post_p > 0:
        ext_notes.append(f"หลังปิด {fp(post_p)}")
    if ov_p and ov_p > 0:
        ext_notes.append(f"นอกเวลา 24H {fp(ov_p)}")
    ext_summary = f" (ราคานอกเวลาล่าสุด: {' • '.join(ext_notes)})" if ext_notes else ""

    rsi_desc = (
        f"RSI(14) อยู่ที่ {rsi14:.1f} (ร้อนแรง ระวังแรงขายทำกำไรระยะสั้น)"
        if rsi14 > 70
        else f"RSI(14) อยู่ที่ {rsi14:.1f} (เขตขายมากเกินไป ลุ้นรีบาวด์ทางเทคนิค)"
        if rsi14 < 35
        else f"RSI(14) อยู่ที่ {rsi14:.1f} (โมเมนตัมสมดุล ไม่ร้อนแรงเกินไป)"
    )

    macd_desc = (
        "MACD อยู่แดนบวกและแรงส่งกำลังเร่งตัว"
        if (macd_h > 0 and macd_h >= macd_prev_h)
        else "MACD อยู่แดนบวกแต่เริ่มชะลอแรงส่ง"
        if macd_h > 0
        else "MACD เริ่มฟื้นตัวจากแดนลบ"
        if macd_h > macd_prev_h
        else "MACD ยังอยู่แดนลบ"
    )

    candle_note = f" แท่งเทียนล่าสุดเกิดรูปแบบ {candle_patterns[0][0]} ({candle_patterns[0][1]})" if candle_patterns else ""
    vol_note = (
        f" วอลุ่มซื้อขายสูงกว่าค่าเฉลี่ย {vol_ratio:.1f} เท่า"
        if (not is_forex and vol_ratio >= 1.3)
        else ""
    )

    atr_pips = int(round(atr14 / max(pip_size, 1e-6))) if is_forex else 0
    atr_label = f"ATR {fp(atr14)}/วัน ≈ {atr_pips} pips" if is_forex else f"ATR {fp(atr14)}/วัน"

    chart_analysis_thai = (
        f"กราฟของ {display_sym} {trend_desc} โดยมีค่า {rsi_desc}, {macd_desc} และความผันผวนรายปี ~{ann_vol:.0f}% ({atr_label}){candle_note}{vol_note}"
    )

    fund_summary = (
        " • ".join(fund_notes[:3])
        if fund_notes
        else (
            f"คู่เงินฟอเร็กซ์ขับเคลื่อนด้วยทิศทางดอกเบี้ยธนาคารกลางและกระแสเงินทุนโลก (ATR เฉลี่ย {atr_pips} pips/วัน)"
            if is_forex
            else "ข้อมูลพื้นฐานอ้างอิงตามราคาตลาดล่าสุด"
        )
    )
    summary_thai = (
        f"AI ประเมิน {display_sym} ({name}) จากกราฟจริง {len(candles)} แท่ง ได้คะแนนรวม {conviction}/100 — {trend_desc}{ext_summary} "
        f"ด้านพื้นฐาน: {fund_summary} "
        f"ขณะที่ภาพรวมข่าวล่าสุดมีโทน{'เชิงบวกนำ' if len(pos_news) > len(neg_news) else 'ระมัดระวัง' if len(neg_news) > len(pos_news) else 'เป็นกลาง'} "
        f"(ข่าวบวก {len(pos_news)} / ข่าวลบ {len(neg_news)})"
    )

    # Catalysts from real news
    catalysts = [str(n.get("title") or "").strip() for n in news[:3] if n.get("title")]
    if not catalysts:
        catalysts = [
            f"ราคาปัจจุบัน {fp(price)} (เปลี่ยนแปลงวันนี้ {change_pct:+.2f}%)",
            f"สัญญาณกราฟหลัก: {chart_patterns[0] if chart_patterns else 'แกว่งตัวในกรอบเทคนิค'}",
        ]

    # Guru & Institutional insight
    if is_forex:
        guru_insight = (
            holders.get("note")
            or f"ตลาดฟอเร็กซ์ {display_sym} ขับเคลื่อนโดยธนาคารกลางและสภาพคล่อง Interbank ระดับโลก ช่วงที่ราคาวิ่งชัดที่สุดคือ London/New York Overlap (19:00–23:00 น. เวลาไทย)"
        )
    elif gurus:
        top_g = gurus[0]
        g_name = top_g.get("guruAlias") or top_g.get("ownerName") or "กองทุนหลัก"
        g_dir = top_g.get("changeDirection")
        g_act = "ทยอยเพิ่มสัดส่วน" if g_dir == "UP" else "ลดสัดส่วนบางส่วน" if g_dir == "DOWN" else "ถือครองต่อเนื่อง"
        guru_insight = (
            f"รายงาน 13F ล่าสุดพบนักลงทุนระดับโลกอย่าง {g_name} {g_act} "
            f"(สถาบันถือครองรวม {holders.get('institutionalPct') or 'ระดับมีนัยสำคัญ'})"
        )
    elif insts:
        guru_insight = (
            f"ผู้ถือหุ้นสถาบันรายใหญ่ ได้แก่ {insts[0].get('ownerName')} "
            f"(สัดส่วนสถาบันรวม {holders.get('institutionalPct') or 'ตามรายงานตลาด'})"
        )
    else:
        guru_insight = (
            f"กระแสเงินทุนระยะ 10 วันล่าสุดมีสัดส่วนแรงซื้อ/แรงขายอยู่ที่ {acc_ratio:.2f}x "
            f"({'ฝั่งสะสมได้เปรียบ' if acc_ratio >= 1.15 else 'ฝั่งกระจายของมากกว่า' if acc_ratio <= 0.85 else 'สมดุลกัน'})"
        )

    # Action Plan
    if conviction >= 65:
        action_plan = (
            f"เหมาะสำหรับแบ่งไม้เข้าซื้อในโซน {fp(entry_lo)} – {fp(entry_hi)} "
            f"วางเป้าทำกำไรแรกที่ {fp(tp1)} (เป้าถัดไป {fp(tp2)}) "
            f"และตั้งจุดตัดขาดทุนอย่างมีวินัยหากปิดหลุด {fp(stop_loss)} (R:R {rr:.1f}x)"
        )
    elif conviction >= 48:
        action_plan = (
            f"ยังไม่จำเป็นต้องไล่ราคา แนะนำรอตั้งรับเมื่อย่อลงทดสอบแนวรับ {fp(entry_lo)} – {fp(entry_hi)} "
            f"หรือรอแท่งเทียนยืนยันการเบรกกรอบ โดยมีจุดคุ้มครองความเสี่ยงที่ {fp(stop_loss)}"
        )
    else:
        action_plan = (
            f"ควรชะลอการเข้าซื้อใหม่และรอดูฐานราคาให้ชัดก่อน "
            f"หากมีออเดอร์อยู่แล้วควรจับตาแนวรับสำคัญ {fp(stop_loss)} หากหลุดอาจพิจารณาปรับลดความเสี่ยง"
        )

    # Risk Factors
    risk_factors: List[str] = []
    if is_forex:
        risk_factors.append("ระวังความผันผวนฉับพลันช่วงประกาศตัวเลขเศรษฐกิจสำคัญ (ดอกเบี้ยธนาคารกลาง, CPI, NFP)")
    if rsi14 > 70:
        risk_factors.append(f"RSI อยู่ที่ {rsi14:.1f} อยู่ในโซนซื้อมากเกินไป มีโอกาสย่อพักฐานระยะสั้น")
    if rsi_div == "BEARISH":
        risk_factors.append("เกิด Bearish Divergence ระหว่างราคากับ RSI ระวังแรงส่งขาขึ้นแผ่วลง")
    if neg_news:
        risk_factors.append(f"มีข่าวเชิงลบที่ต้องติดตาม: {neg_news[0].get('title')}")
    if ann_vol >= 45:
        risk_factors.append(f"ความผันผวนสูง ({ann_vol:.0f}%/ปี) ควรลดขนาดไม้และเผื่อระยะ Stop-Loss")
    if dd_from_60h <= -15:
        risk_factors.append(f"ราคาปรับฐานลงมาจากจุดสูงสุด 60 วันแล้ว {dd_from_60h:.1f}% ยังมีแนวต้านด้านบนหนาแน่น")
    if not risk_factors:
        risk_factors.append(f"หากราคาปิดหลุดแนวรับ {fp(stop_loss)} โครงสร้างทางเทคนิคระยะสั้นจะเสียทรง")
    if len(risk_factors) == 1:
        risk_factors.append(f"ควรบริหารขนาดพอร์ตต่อไม้ไม่เกิน 1–2% ของความเสี่ยง และทบทวนเมื่อเข้าใกล้แนวต้าน {fp(tp1)}")

    # ── Structured Multi-Timeframe Trade Plans with Realistic Duration Estimates ──
    def build_horizon_plan(
        horizon: str,
        label_thai: str,
        tf_hint: str,
        h_score: int,
        h_action: str,
        h_trend: str,
        h_entry_lo: float,
        h_entry_hi: float,
        h_tp1: float,
        h_tp2: float,
        h_sl: float,
        duration_thai: str,
        duration_basis: str,
        reasoning_thai: str,
        steps_thai: List[str],
    ) -> Dict[str, Any]:
        e_lo = round(min(h_entry_lo, h_entry_hi), px_dec)
        e_hi = round(max(h_entry_lo, h_entry_hi), px_dec)
        sl_v = round(max(0.0001 if px_dec >= 4 else 0.01, h_sl), px_dec)
        tp1_v = round(h_tp1, px_dec)
        tp2_v = round(max(h_tp2, tp1_v + atr14 * 0.8), px_dec)
        ref_e = price if h_action == "ENTRY" else (e_lo + e_hi) / 2.0
        min_r = 0.0001 if px_dec >= 4 else 0.01
        h_rr = round(max(min_r, tp1_v - ref_e) / max(min_r, ref_e - sl_v), 2)
        act_label = (
            "เข้าซื้อสะสมได้" if h_action == "ENTRY" else "รอจังหวะย่อรับ" if h_action == "WAIT" else "แบ่งขาย / ชะลอ"
        )
        return {
            "horizon": horizon,
            "labelThai": label_thai,
            "timeframeHint": tf_hint,
            "action": h_action,
            "actionLabelThai": act_label,
            "convictionScore": int(clamp(round(h_score), 15, 96)),
            "trendThai": h_trend,
            "entryLow": e_lo,
            "entryHigh": e_hi,
            "takeProfit1": tp1_v,
            "takeProfit2": tp2_v,
            "stopLoss": sl_v,
            "riskReward": h_rr,
            "estimatedDurationThai": duration_thai,
            "durationBasisThai": duration_basis,
            "invalidationThai": f"ยกเลิกแผนทันทีหากแท่งปิดหลุด {fp(sl_v)}",
            "reasoningThai": reasoning_thai,
            "planStepsThai": steps_thai,
        }

    safe_atr = max(atr14, price * (0.004 if is_forex else 0.015))
    # 1) SHORT-TERM PLAN (1D – 1M)
    short_score = int(clamp(round(mom_score * 0.55 + tech_score * 0.45), 18, 95))
    short_action = "EXIT" if rsi14 >= 71 else ("ENTRY" if short_score >= 63 and price >= e20 * 0.985 else "WAIT")
    short_trend = "โมเมนตัมบวกระยะสั้น" if (price >= e20 and macd_h >= 0) else ("พักตัวระยะสั้น" if price >= e50 else "แรงขายระยะสั้นนำ")
    short_e_lo = min(price, e20) - safe_atr * 0.35 if short_action != "ENTRY" else price - safe_atr * 0.35
    short_e_hi = price * (1.001 if is_forex else 1.004) if short_action == "ENTRY" else min(price * 0.996, max(e20, short_e_lo + safe_atr * 0.4))
    short_sl = min(short_e_lo, low_20 if low_20 < price else short_e_lo) - safe_atr * 0.95
    short_tp1 = max(price + safe_atr * 1.7, high_20 if high_20 > price * 1.005 else price + safe_atr * 1.7)
    short_tp2 = short_tp1 + safe_atr * 1.4
    s_dist = max(safe_atr, short_tp1 - ((short_e_lo + short_e_hi) / 2.0))
    s_days_lo = int(clamp(round(s_dist / max(safe_atr * 0.65, 1e-9)), 2, 7))
    s_days_hi = int(clamp(round(s_dist / max(safe_atr * 0.28, 1e-9)), s_days_lo + 2, 14))
    s_sl_pips = max(8, int(round(abs(((short_e_lo + short_e_hi) / 2.0) - short_sl) / max(pip_size, 1e-6)))) if is_forex else 0
    s_tp1_pips = max(15, int(round(abs(short_tp1 - ((short_e_lo + short_e_hi) / 2.0)) / max(pip_size, 1e-6)))) if is_forex else 0
    short_plan = build_horizon_plan(
        "SHORT",
        "Intraday / Scalping (M15–H1)" if is_forex else "ระยะสั้น (Day / Short Swing)",
        "1D – 1M",
        short_score,
        short_action,
        short_trend,
        short_e_lo,
        short_e_hi,
        short_tp1,
        short_tp2,
        short_sl,
        f"ประมาณ {s_days_lo}–{s_days_hi} วันทำการ",
        (
            f"Forex ATR {atr_pips} pips/วัน • ระยะ SL ~{s_sl_pips} pips / TP1 ~{s_tp1_pips} pips"
            if is_forex
            else f"คำนวณจากระยะทางสู่เป้า TP1 เทียบความเร็ววิ่งเฉลี่ย ATR ({fp(safe_atr)}/วัน)"
        ),
        (
            f"ระบบเฉพาะ Forex Intraday: วิเคราะห์ EMA20 ({fp(e20)}), RSI(14) {rsi14:.1f} และโมเมนตัมในกรอบ M15–H1 ({macd_desc})"
            if is_forex
            else f"โฟกัสการเล่นรอบสั้นตามเส้น EMA20 ({fp(e20)}) และ RSI(14) ที่ {rsi14:.1f} {macd_desc}"
        ),
        (
            [
                f"ซอยแบ่งเข้า 2 ไม้ในโซนแนวรับ {fp(short_e_lo)} – {fp(short_e_hi)} (เน้นช่วงตลาด ลอนดอน–นิวยอร์ก)",
                f"ตั้ง SL คุมความเสี่ยง ~{s_sl_pips} pips ที่ {fp(short_sl)} (จำกัดความเสี่ยง ≤ 1–2% ของพอร์ต)",
                f"แบ่งปิด 50% ที่เป้า TP1 {fp(short_tp1)} (+{s_tp1_pips} pips) แล้วเลื่อน SL มาหน้าทุนเพื่อลุ้น {fp(short_tp2)}",
            ]
            if is_forex
            else [
                f"เข้าซื้อ/เปิดออเดอร์เมื่อราคายืนเหนือโซน {fp(short_e_lo)} – {fp(short_e_hi)}",
                f"แบ่งปิดทำกำไร 60% ที่เป้าแรก {fp(short_tp1)} และปล่อยรันที่เหลือไป {fp(short_tp2)}",
                f"คุมความเสี่ยงเคร่งครัด ตั้ง Stop-Loss ไว้ที่ {fp(short_sl)} และเลื่อนกันทุนเมื่อบวกเกิน 1 เท่าของความเสี่ยง",
            ]
        ),
    )

    # 2) MEDIUM-TERM PLAN (3M – 1Y)
    med_score = conviction
    med_action = "EXIT" if (rsi14 >= 72 or (price < e50 and price < s200 and med_score < 42)) else ("ENTRY" if med_score >= 62 else "WAIT")
    med_trend = "ขาขึ้นชัดเจน (Uptrend)" if (price > e20 and e20 > e50) else ("ย่อพักตัวในกรอบใหญ่" if price >= s200 else "แกว่งตัว / อ่อนแรง")
    med_e_lo = entry_lo
    med_e_hi = entry_hi
    med_sl = stop_loss
    med_tp1 = max(tp1, price + safe_atr * 3.0)
    med_tp2 = max(tp2, med_tp1 + safe_atr * 2.4)
    m_dist = max(safe_atr * 2.0, med_tp1 - ((med_e_lo + med_e_hi) / 2.0))
    m_weeks_lo = int(clamp(round((m_dist / max(safe_atr * 0.40, 1e-9)) / 5.0), 2, 6))
    m_weeks_hi = int(clamp(round((m_dist / max(safe_atr * 0.18, 1e-9)) / 5.0), m_weeks_lo + 2, 14))
    m_sl_pips = max(15, int(round(abs(((med_e_lo + med_e_hi) / 2.0) - med_sl) / max(pip_size, 1e-6)))) if is_forex else 0
    m_tp1_pips = max(30, int(round(abs(med_tp1 - ((med_e_lo + med_e_hi) / 2.0)) / max(pip_size, 1e-6)))) if is_forex else 0
    med_plan = build_horizon_plan(
        "MEDIUM",
        "Swing Forex (H4 – D1)" if is_forex else "ระยะกลาง (Swing / Position)",
        "3M – 1Y",
        med_score,
        med_action,
        med_trend,
        med_e_lo,
        med_e_hi,
        med_tp1,
        med_tp2,
        med_sl,
        f"ประมาณ {m_weeks_lo}–{m_weeks_hi} สัปดาห์",
        (
            f"Swing Forex ระยะ SL ~{m_sl_pips} pips • TP1 +{m_tp1_pips} pips • {fund_summary}"
            if is_forex
            else f"ประเมินจากระยะสวิงสู่แนวต้านหลักและแรงส่งรอบกลาง (ความผันผวน ~{ann_vol:.0f}%/ปี)"
        ),
        (
            f"AI เฉพาะ Forex ผสาน {fund_summary} ร่วมกับแนวรับ EMA50 ({fp(e50)}) / SMA200 ({fp(s200)})"
            if is_forex
            else f"ยึดโครงสร้าง EMA50 ({fp(e50)}) และ SMA200 ({fp(s200)}) เป็นแกนหลัก พร้อมกรองด้วยข่าวและโมเมนตัม"
        ),
        (
            [
                f"คำนวณขนาด Lot จากกล่องคำนวณ Lot & Leverage โดยตั้ง SL ระยะ {m_sl_pips} pips ที่ {fp(med_sl)}",
                f"ตั้ง Pending / แบ่งออก 2 ไม้ในโซน {fp(med_e_lo)} – {fp(med_e_hi)} (หลีกเลี่ยงช่วงประกาศข่าวแรง CPI/NFP)",
                f"ล็อกกำไรครึ่งไม้แรกที่ {fp(med_tp1)} (+{m_tp1_pips} pips) แล้ว Trailing SL ตามแนวโน้มสู่ {fp(med_tp2)}",
            ]
            if is_forex
            else [
                f"ทยอยแบ่งเข้าสะสม 2 ไม้ในโซน {fp(med_e_lo)} – {fp(med_e_hi)} (ไม่ไล่ราคาตอน RSI สูง)",
                f"ล็อกกำไรครึ่งหนึ่งเมื่อราคาชนเป้า {fp(med_tp1)} และลุ้นรอบใหญ่ที่ {fp(med_tp2)}",
                f"ตั้งจุดคัตลอสเชิงโครงสร้างที่ {fp(med_sl)} เพื่อป้องกันการหลุดเทรนด์ระยะกลาง",
            ]
        ),
    )

    # 3) LONG-TERM PLAN (3Y – MAX)
    long_score = int(
        clamp(
            round(
                (fund_score * 0.45 + tech_score * 0.40 + sent_score * 0.15)
                if is_forex
                else (tech_score * 0.55 + mom_score * 0.30 + sent_score * 0.15)
                if (is_crypto or is_gold)
                else (fund_score * 0.50 + tech_score * 0.30 + sent_score * 0.20)
            ),
            20,
            96,
        )
    )
    long_action = "ENTRY" if (long_score >= 60 and rsi14 < 74) else ("EXIT" if long_score < 40 and price < s200 else "WAIT")
    long_trend = "แนวโน้มใหญ่ขาขึ้น (เหนือ SMA200)" if price >= s200 else "กำลังสร้างฐานระยะยาว (ใต้ SMA200)"
    long_e_lo = min(e50, s200, med_e_lo) * (0.992 if is_forex else 0.97)
    long_e_hi = max(min(price, e50), med_e_hi)
    long_sl = long_e_lo - safe_atr * 3.0
    long_tp1 = max(target_1y or 0.0, price + safe_atr * 7.5, med_tp2)
    long_tp2 = long_tp1 + safe_atr * 5.5
    l_months_lo = 3 if is_forex else 6
    l_months_hi = 9 if is_forex else 18
    long_plan = build_horizon_plan(
        "LONG",
        "Macro Carry & Position (W1)" if is_forex else "ระยะยาว (Core / Trend Following)",
        "3Y – MAX",
        long_score,
        long_action,
        long_trend,
        long_e_lo,
        long_e_hi,
        long_tp1,
        long_tp2,
        long_sl,
        f"ประมาณ {l_months_lo}–{l_months_hi} เดือน",
        (
            "อิงวัฏจักรดอกเบี้ยนโยบายธนาคารกลาง (Carry Spread) และแนวโน้ม SMA200"
            if is_forex
            else "อิงรอบวัฏจักรเศรษฐกิจ, โครงสร้าง SMA200 และเป้าราคา/แนวต้านระยะยาว"
        ),
        (
            f"เน้นเทรดตามกระแส Carry & Macro Trend เหนือ/ใต้ SMA200 ({fp(s200)}) โดยคุม Leverage ต่ำ (1:10–1:50)"
            if is_forex
            else f"เน้นถือครองตามแนวโน้มใหญ่เหนือ SMA200 ({fp(s200)}) โดยใช้จังหวะย่อลึกเป็นโอกาสทยอย DCA สะสมต้นทุน"
        ),
        (
            [
                "ลด Leverage เหลือไม่เกิน 1:20–1:50 เพื่อรับผลตอบแทน Carry และลดความเสี่ยงข้ามสัปดาห์",
                f"ทยอยถือตามโซนโครงสร้าง {fp(long_e_lo)} – {fp(long_e_hi)} สู่เป้า Macro {fp(long_tp1)} – {fp(long_tp2)}",
                f"ทบทวนเมื่อธนาคารกลางเปลี่ยนนโยบายดอกเบี้ยหรือหลุด {fp(long_sl)}",
            ]
            if is_forex
            else [
                f"ทยอยแบ่งไม้สะสม (DCA) 3–4 รอบเมื่อราคาย่อลงใกล้โซน {fp(long_e_lo)} – {fp(long_e_hi)}",
                f"ประเมินทบทวนพอร์ตเมื่อราคาขึ้นสู่เป้าระยะยาว {fp(long_tp1)} – {fp(long_tp2)}",
                f"ทบทวนพื้นฐาน/นโยบายดอกเบี้ยใหม่หากราคาปิดสัปดาห์หลุด {fp(long_sl)}",
            ]
        ),
    )

    return {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "mode": "PYTHON_AI",
        "convictionScore": conviction,
        "verdictBadge": verdict,
        "summaryThai": summary_thai,
        "chartAnalysisThai": chart_analysis_thai,
        "chartPatterns": chart_patterns[:5],
        "factorScores": {
            "technical": int(tech_score),
            "momentum": int(mom_score),
            "fundamental": int(fund_score),
            "sentiment": int(sent_score),
        },
        "catalystsFromNews": catalysts,
        "guruInsightThai": guru_insight,
        "actionPlanThai": action_plan,
        "riskFactors": risk_factors[:3],
        "timeframePlans": {
            "SHORT": short_plan,
            "MEDIUM": med_plan,
            "LONG": long_plan,
        },
    }


def main() -> None:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
        report = analyze_stock(payload)
        sys.stdout.write(json.dumps(report, ensure_ascii=False))
    except Exception as exc:
        sys.stderr.write(f"python_ai_analyst error: {exc}\n")
        sys.exit(1)


if __name__ == "__main__":
    main()
