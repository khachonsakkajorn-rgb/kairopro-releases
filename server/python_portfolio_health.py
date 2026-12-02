#!/usr/bin/env python3
"""
Local Python AI Portfolio Health, Risk & Dividend Calendar Engine (Zero API Key / Free).
Reads JSON from stdin: { holdings: [...], watchlist: [...], usdThbRate: float }
Outputs structured PortfolioHealthReport JSON to stdout.
"""

import datetime
import json
import math
import sys
from typing import Any, Dict, List

THAI_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]


def safe_float(val: Any, default: float = 0.0) -> float:
    if val is None:
        return default
    try:
        f = float(val)
        return f if math.isfinite(f) else default
    except (TypeError, ValueError):
        return default


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def analyze_portfolio(payload: Dict[str, Any]) -> Dict[str, Any]:
    holdings = payload.get("holdings") or []
    watchlist = payload.get("watchlist") or []
    now_ts = int(datetime.datetime.now(datetime.timezone.utc).timestamp())

    # ── 1. Portfolio Composition & Risk Metrics ──────────────────────────
    total_val_thb = sum(max(0.0, safe_float(h.get("valueTHB"))) for h in holdings)
    num_positions = len([h for h in holdings if safe_float(h.get("valueTHB")) > 0])

    sector_map: Dict[str, float] = {}
    usd_val = 0.0
    thb_val = 0.0
    max_pos_pct = 0.0
    max_pos_sym = ""
    hhi = 0.0  # Herfindahl-Hirschman Index

    position_alerts: List[Dict[str, Any]] = []
    monthly_div_thb = [0.0] * 12
    annual_div_thb = 0.0
    dividend_contributors: List[Dict[str, Any]] = []

    for h in holdings:
        val = max(0.0, safe_float(h.get("valueTHB")))
        if val <= 0:
            continue
        sym = str(h.get("symbol") or "N/A")
        name = str(h.get("name") or sym)
        cur = str(h.get("currency") or "USD")
        cat = str(h.get("category") or "US_STOCK")
        sector = str(h.get("sector") or ("ETF / กองทุน" if "ETF" in cat else "อื่นๆ"))
        weight_pct = (val / total_val_thb * 100.0) if total_val_thb > 0 else 0.0

        if weight_pct > max_pos_pct:
            max_pos_pct = weight_pct
            max_pos_sym = sym
        hhi += (weight_pct / 100.0) ** 2

        sector_map[sector] = sector_map.get(sector, 0.0) + val
        if cur == "USD":
            usd_val += val
        else:
            thb_val += val

        # Position health signals
        rsi = safe_float(h.get("rsi14"), 50.0)
        action = str(h.get("signalAction") or "WAIT")
        pnl_pct = safe_float(h.get("pnlPct"), 0.0)
        price = safe_float(h.get("price"), 0.0)
        stop_loss = safe_float(h.get("stopLoss"), 0.0)

        if rsi >= 72:
            position_alerts.append({
                "symbol": sym,
                "assetId": h.get("assetId") or sym,
                "level": "WARN",
                "tag": f"RSI ร้อนแรง ({rsi:.0f})",
                "message": f"{sym} ({weight_pct:.1f}% ของพอร์ต) อยู่ในโซนซื้อมากเกินไป อาจพิจารณาทยอยล็อกกำไรบางส่วน (P&L {pnl_pct:+.1f}%)",
            })
        elif stop_loss > 0 and price > 0 and price <= stop_loss * 1.03:
            position_alerts.append({
                "symbol": sym,
                "assetId": h.get("assetId") or sym,
                "level": "RISK",
                "tag": "ใกล้แนวรับสำคัญ",
                "message": f"{sym} ราคาเข้าใกล้แนวรับ/Stop-Loss ควรติดตามโครงสร้างราคาอย่างใกล้ชิด (P&L {pnl_pct:+.1f}%)",
            })
        elif action == "ENTRY":
            position_alerts.append({
                "symbol": sym,
                "assetId": h.get("assetId") or sym,
                "level": "GOOD",
                "tag": "โซนทยอยสะสม",
                "message": f"{sym} กำลังอยู่ในโซนเข้าซื้อที่ดี เหมาะสำหรับทยอย DCA เพิ่มต้นทุน (P&L {pnl_pct:+.1f}%)",
            })

        # Expected Dividend Calendar (real divYield * real valueTHB)
        div_y = safe_float(h.get("divYield"), 0.0)
        if div_y > 0.05:
            # Net after withholding tax (15% US, 10% TH)
            tax_mult = 0.85 if cur == "USD" else 0.90
            est_annual_net = val * (div_y / 100.0) * tax_mult
            annual_div_thb += est_annual_net
            dividend_contributors.append({
                "symbol": sym,
                "divYield": round(div_y, 2),
                "annualNetTHB": round(est_annual_net, 0),
            })

            # Spread across payout months based on actual payout months if provided, else market cadence
            payout_months = h.get("payoutMonths")
            if isinstance(payout_months, list) and len(payout_months) > 0:
                valid_m = [int(m) for m in payout_months if isinstance(m, (int, float)) and 0 <= int(m) < 12]
                if valid_m:
                    per_pay = est_annual_net / len(valid_m)
                    for m in valid_m:
                        monthly_div_thb[m] += per_pay
                else:
                    for m in (2, 5, 8, 11):
                        monthly_div_thb[m] += est_annual_net / 4.0
            elif cur == "USD":
                # Standard US quarterly cadence (Mar, Jun, Sep, Dec)
                for m in (2, 5, 8, 11):
                    monthly_div_thb[m] += est_annual_net / 4.0
            else:
                # Standard Thai SET semi-annual cadence (Apr/May & Sep)
                monthly_div_thb[3] += est_annual_net * 0.6
                monthly_div_thb[8] += est_annual_net * 0.4

    # Sector breakdown sorted
    sectors_sorted = sorted(
        [{"sector": k, "valueTHB": round(v, 2), "pct": round((v / total_val_thb * 100.0) if total_val_thb > 0 else 0.0, 1)} for k, v in sector_map.items()],
        key=lambda x: x["valueTHB"],
        reverse=True,
    )
    top_sector_pct = sectors_sorted[0]["pct"] if sectors_sorted else 0.0
    top_sector_name = sectors_sorted[0]["sector"] if sectors_sorted else "-"

    usd_pct = round((usd_val / total_val_thb * 100.0) if total_val_thb > 0 else 0.0, 1)
    thb_pct = round((thb_val / total_val_thb * 100.0) if total_val_thb > 0 else 0.0, 1)

    # ── 2. Health Score & Recommendations ────────────────────────────────
    recommendations: List[str] = []
    if num_positions == 0:
        health_score = 0
        grade_badge = "ยังไม่มีหุ้นในพอร์ต"
        summary_thai = "อัปโหลดสลิปซื้อขายหรือเพิ่มรายการหุ้นในพอร์ต เพื่อให้ AI ช่วยตรวจสุขภาพพอร์ต ความเสี่ยงการกระจุกตัว และคาดการณ์ปันผลรายเดือนครับ"
    else:
        score = 88.0
        if num_positions == 1:
            score -= 28
            recommendations.append(f"พอร์ตถือหุ้นเพียงตัวเดียว ({max_pos_sym}) ความเสี่ยงกระจุกตัวสูงมาก แนะนำกระจายเพิ่มอย่างน้อย 3–5 ตัวหรือเสริม ETF ดัชนี")
        elif num_positions <= 3:
            score -= 10
            recommendations.append("จำนวนหุ้นในพอร์ตยังค่อนข้างน้อย สามารถทยอยเพิ่ม ETF หรือหุ้นต่างกลุ่มอุตสาหกรรมเพื่อลดความผันผวน")

        if max_pos_pct >= 50:
            score -= 18
            recommendations.append(f"หุ้น {max_pos_sym} มีน้ำหนักสูงถึง {max_pos_pct:.1f}% ของพอร์ต (ควรคุมไม่เกิน 30–35% ต่อตัว)")
        elif max_pos_pct >= 35:
            score -= 8
            recommendations.append(f"หุ้น {max_pos_sym} มีน้ำหนัก {max_pos_pct:.1f}% เริ่มกระจุกตัว แนะนำนำเงินใหม่ไปกระจายตัวอื่นก่อน")

        if top_sector_pct >= 65 and num_positions >= 2:
            score -= 12
            recommendations.append(f"พอร์ตกระจุกในกลุ่ม {top_sector_name} สูงถึง {top_sector_pct:.1f}% ลองเพิ่มกลุ่ม Defensive/Healthcare หรือทองคำเพื่อถ่วงดุล")

        if usd_pct >= 90 or thb_pct >= 90:
            score -= 5
            recommendations.append(
                f"พอร์ตอยู่ในสกุลเงิน {'USD' if usd_pct >= 90 else 'THB'} ถึง {max(usd_pct, thb_pct):.0f}% ควรระวังความเสี่ยงอัตราแลกเปลี่ยน USD/THB"
            )

        risk_count = sum(1 for a in position_alerts if a["level"] == "RISK")
        score -= risk_count * 6

        if not recommendations:
            recommendations.append("โครงสร้างพอร์ตกระจายความเสี่ยงได้ดีมาก สามารถเดินหน้าทยอย DCA ตามแผนและติดตามงบไตรมาสตามปกติ")

        health_score = int(clamp(round(score), 25, 98))
        if health_score >= 80:
            grade_badge = "🟢 พอร์ตแข็งแกร่ง & สมดุลดี"
        elif health_score >= 62:
            grade_badge = "🟡 พอร์ตดี แต่เริ่มกระจุกตัว"
        else:
            grade_badge = "🔴 ความเสี่ยงกระจุกตัวสูง ควรกระจายเพิ่ม"

        port_yield = (annual_div_thb / total_val_thb * 100.0) if total_val_thb > 0 else 0.0
        summary_thai = (
            f"พอร์ตของคุณมีทั้งหมด {num_positions} สินทรัพย์ (สัดส่วน USD {usd_pct:.0f}% / THB {thb_pct:.0f}%) "
            f"กลุ่มใหญ่ที่สุดคือ {top_sector_name} ({top_sector_pct:.1f}%) และตัวที่น้ำหนักมากสุดคือ {max_pos_sym} ({max_pos_pct:.1f}%) "
            f"คาดการณ์ปันผลสุทธิรวมราว ฿{annual_div_thb:,.0f}/ปี (Yield เฉลี่ย {port_yield:.2f}%)"
        )

    # ── 3. Upcoming Earnings & XD Calendar (Portfolio + Watchlist) ───────
    events: List[Dict[str, Any]] = []
    seen_event = set()

    combined_sources = []
    for h in holdings:
        combined_sources.append((h, "PORTFOLIO"))
    for w in watchlist:
        combined_sources.append((w, "WATCHLIST"))

    for obj, source in combined_sources:
        sym = str(obj.get("symbol") or "")
        asset_id = str(obj.get("assetId") or obj.get("id") or sym)
        name = str(obj.get("name") or sym)
        if not sym:
            continue

        # Earnings
        earn_ts = obj.get("nextEarningsTs")
        if isinstance(earn_ts, (int, float)) and earn_ts > now_ts - 86400:
            key = f"EARN:{sym}"
            if key not in seen_event:
                seen_event.add(key)
                days = max(0, int(math.ceil((earn_ts - now_ts) / 86400.0)))
                if days <= 120:
                    dt = datetime.datetime.fromtimestamp(earn_ts, tz=datetime.timezone.utc) + datetime.timedelta(hours=7)
                    events.append({
                        "type": "EARNINGS",
                        "symbol": sym,
                        "assetId": asset_id,
                        "name": name,
                        "source": source,
                        "ts": int(earn_ts),
                        "dateThai": f"{dt.day} {THAI_MONTHS[dt.month - 1]} {(dt.year + 543) % 100:02d}",
                        "daysUntil": days,
                        "detail": "ประกาศผลประกอบการ (งบไตรมาส)",
                    })

        # Ex-Dividend (XD)
        xd_ts = obj.get("upcomingExDivTs")
        if isinstance(xd_ts, (int, float)) and xd_ts > now_ts - 86400:
            key = f"XD:{sym}"
            if key not in seen_event:
                seen_event.add(key)
                days = max(0, int(math.ceil((xd_ts - now_ts) / 86400.0)))
                if days <= 120:
                    dt = datetime.datetime.fromtimestamp(xd_ts, tz=datetime.timezone.utc) + datetime.timedelta(hours=7)
                    div_y = safe_float(obj.get("divYield"), 0.0)
                    events.append({
                        "type": "XD",
                        "symbol": sym,
                        "assetId": asset_id,
                        "name": name,
                        "source": source,
                        "ts": int(xd_ts),
                        "dateThai": f"{dt.day} {THAI_MONTHS[dt.month - 1]} {(dt.year + 543) % 100:02d}",
                        "daysUntil": days,
                        "detail": f"ขึ้นเครื่องหมาย XD (ปันผล ~{div_y:.2f}%/ปี)" if div_y > 0 else "ขึ้นเครื่องหมาย XD รับสิทธิปันผล",
                    })

    events.sort(key=lambda e: e["ts"])

    dividend_calendar = [
        {"month": THAI_MONTHS[i], "amountTHB": round(monthly_div_thb[i], 0)}
        for i in range(12)
    ]
    dividend_contributors.sort(key=lambda x: x["annualNetTHB"], reverse=True)

    return {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "healthScore": health_score,
        "gradeBadge": grade_badge,
        "summaryThai": summary_thai,
        "metrics": {
            "numPositions": num_positions,
            "totalValueTHB": round(total_val_thb, 2),
            "maxPositionSymbol": max_pos_sym,
            "maxPositionPct": round(max_pos_pct, 1),
            "topSector": top_sector_name,
            "topSectorPct": top_sector_pct,
            "usdPct": usd_pct,
            "thbPct": thb_pct,
            "annualNetDividendTHB": round(annual_div_thb, 0),
            "monthlyAvgDividendTHB": round(annual_div_thb / 12.0, 0),
        },
        "sectors": sectors_sorted[:6],
        "recommendations": recommendations[:4],
        "positionAlerts": position_alerts[:8],
        "dividendCalendar": dividend_calendar,
        "dividendContributors": dividend_contributors[:8],
        "upcomingEvents": events[:20],
    }


def main() -> None:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
        report = analyze_portfolio(payload)
        sys.stdout.write(json.dumps(report, ensure_ascii=False))
    except Exception as exc:
        sys.stderr.write(f"python_portfolio_health error: {exc}\n")
        sys.exit(1)


if __name__ == "__main__":
    main()
