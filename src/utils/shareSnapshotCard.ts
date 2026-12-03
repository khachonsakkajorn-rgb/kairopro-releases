import type { RawCandle, Timeframe, TimeframeTradePlan, UniverseAssetItem } from '../types';
import { formatAssetPrice, formatAssetSymbol, formatPercent } from './format';

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Generates a crisp 1200x675 HiDPI shareable PNG card directly on Canvas
 * (100% privacy-safe: never includes personal portfolio balances!).
 */
export async function generateShareSnapshotBlob(params: {
  asset: UniverseAssetItem;
  livePrice: number;
  changePct: number;
  timeframe: Timeframe;
  candles: RawCandle[];
  plan: TimeframeTradePlan | null;
}): Promise<{ blob: Blob; filename: string }> {
  const { asset, livePrice, changePct, timeframe, candles, plan } = params;
  const W = 1200;
  const H = 675;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // 1) Luxury Obsidian Background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0B0F17');
  bg.addColorStop(0.55, '#111622');
  bg.addColorStop(1, '#0C121C');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle emerald radial glow top-right
  const glow = ctx.createRadialGradient(960, 120, 20, 960, 120, 420);
  glow.addColorStop(0, 'rgba(93, 245, 145, 0.14)');
  glow.addColorStop(1, 'rgba(93, 245, 145, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const fontBase = '"Plus Jakarta Sans", "Noto Sans Thai", -apple-system, sans-serif';

  // 2) Top Brand Bar
  drawRoundRect(ctx, 48, 38, 44, 44, 12);
  ctx.fillStyle = '#5DF591';
  ctx.fill();
  ctx.fillStyle = '#0B0F17';
  ctx.font = `900 18px ${fontBase}`;
  ctx.textAlign = 'center';
  ctx.fillText('KP', 70, 66);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 20px ${fontBase}`;
  ctx.fillText('KairoPro', 106, 58);
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 13px ${fontBase}`;
  ctx.fillText('Real-Time Market & AI Wealth Terminal • © Mr.KAJORN', 106, 78);

  const nowThai = new Date().toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `700 14px ${fontBase}`;
  ctx.fillText(`อัปเดต ${nowThai} น.`, W - 48, 66);

  // 3) Asset Identity & Live Price
  ctx.textAlign = 'left';
  const symText = formatAssetSymbol(asset.symbol, asset.category);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 44px ${fontBase}`;
  ctx.fillText(symText, 48, 154);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 18px ${fontBase}`;
  ctx.fillText(asset.name.slice(0, 48), 48, 184);

  const priceStr = formatAssetPrice(livePrice, asset);
  const up = changePct >= 0;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 44px ${fontBase}`;
  ctx.fillText(priceStr, W - 48, 154);

  const chgText = `${formatPercent(changePct)} วันนี้ • กราฟ ${timeframe}`;
  ctx.fillStyle = up ? '#5DF591' : '#FB7185';
  ctx.font = `800 18px ${fontBase}`;
  ctx.fillText(chgText, W - 48, 184);

  // 4) Left Card: Real-Time Smooth Price Curve (720 x 375)
  const cx = 48;
  const cy = 212;
  const cw = 720;
  const ch = 375;
  drawRoundRect(ctx, cx, cy, cw, ch, 22);
  ctx.fillStyle = '#141923';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const slice = candles.slice(-68);
  if (slice.length >= 2) {
    const padL = 24;
    const padR = 88;
    const padT = 26;
    const padB = 30;
    const plotW = cw - padL - padR;
    const plotH = ch - padT - padB;

    let minP = Infinity;
    let maxP = -Infinity;
    for (const b of slice) {
      if (b.close < minP) minP = b.close;
      if (b.close > maxP) maxP = b.close;
    }
    const span = Math.max(1e-9, maxP - minP);
    minP -= span * 0.1;
    maxP += span * 0.1;
    const yOf = (p: number) => cy + padT + ((maxP - p) / (maxP - minP)) * plotH;

    // Soft horizontal grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
      const gy = cy + padT + (plotH * g) / 3;
      ctx.beginPath();
      ctx.moveTo(cx + padL, gy);
      ctx.lineTo(cx + cw - padR, gy);
      ctx.stroke();
      const gp = maxP - ((maxP - minP) * g) / 3;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748B';
      ctx.font = `600 11px ${fontBase}`;
      ctx.fillText(formatAssetPrice(gp, asset), cx + cw - padR + 8, gy + 4);
    }

    // Yellow Entry Zone Band (if inside chart range)
    if (plan && plan.entryLow > 0 && plan.entryHigh > 0) {
      const y1 = Math.max(cy + padT, Math.min(cy + ch - padB, yOf(plan.entryHigh)));
      const y2 = Math.max(cy + padT, Math.min(cy + ch - padB, yOf(plan.entryLow)));
      if (Math.abs(y2 - y1) >= 2) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
        ctx.fillRect(cx + padL, Math.min(y1, y2), plotW, Math.abs(y2 - y1));
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(cx + padL, y1);
        ctx.lineTo(cx + cw - padR, y1);
        ctx.moveTo(cx + padL, y2);
        ctx.lineTo(cx + cw - padR, y2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Smooth Glowing Area Curve
    const isPeriodUp = slice[slice.length - 1].close >= slice[0].close;
    const strokeCol = isPeriodUp ? '#00C853' : '#F43F5E';
    const xOf = (idx: number) => cx + padL + (idx / (slice.length - 1)) * plotW;

    const areaGrad = ctx.createLinearGradient(0, cy + padT, 0, cy + ch - padB);
    areaGrad.addColorStop(0, isPeriodUp ? 'rgba(0, 200, 83, 0.30)' : 'rgba(244, 63, 94, 0.30)');
    areaGrad.addColorStop(1, isPeriodUp ? 'rgba(0, 200, 83, 0.01)' : 'rgba(244, 63, 94, 0.01)');

    ctx.beginPath();
    ctx.moveTo(xOf(0), cy + ch - padB);
    for (let i = 0; i < slice.length; i++) {
      ctx.lineTo(xOf(i), yOf(slice[i].close));
    }
    ctx.lineTo(xOf(slice.length - 1), cy + ch - padB);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < slice.length; i++) {
      const px = xOf(i);
      const py = yOf(slice[i].close);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Glowing live endpoint dot
    const lastX = xOf(slice.length - 1);
    const lastY = yOf(slice[slice.length - 1].close);
    ctx.beginPath();
    ctx.arc(lastX, lastY, 6, 0, Math.PI * 2);
    ctx.fillStyle = isPeriodUp ? 'rgba(93, 245, 145, 0.32)' : 'rgba(251, 113, 133, 0.32)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lastX, lastY, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = isPeriodUp ? '#5DF591' : '#FB7185';
    ctx.fill();
  }

  // 5) Right Card: Unified AI Trade Plan Summary (364 x 375)
  const rx = 788;
  const ry = 212;
  const rw = 364;
  const rh = 375;
  drawRoundRect(ctx, rx, ry, rw, rh, 22);
  ctx.fillStyle = '#141923';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `700 13px ${fontBase}`;
  ctx.fillText('แผนเทรด AI (Single Source of Truth)', rx + 24, ry + 36);

  if (plan) {
    const badgeColor =
      plan.action === 'ENTRY' ? '#5DF591' : plan.action === 'WAIT' ? '#FACC15' : '#FB7185';
    ctx.fillStyle = badgeColor;
    ctx.font = `900 24px ${fontBase}`;
    ctx.fillText(plan.actionLabelThai, rx + 24, ry + 72);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = `600 13px ${fontBase}`;
    ctx.fillText(
      `คะแนน ${plan.convictionScore}/100 • คุ้มค่า R:R ${plan.riskReward}x`,
      rx + 24,
      ry + 98
    );

    const tiles: Array<{ label: string; value: string; color: string; bg: string }> = [
      {
        label: plan.action === 'EXIT' ? 'แนวรับเฝ้าระวัง' : 'โซนเข้าซื้อ',
        value: `${formatAssetPrice(plan.entryLow, asset)} – ${formatAssetPrice(plan.entryHigh, asset)}`,
        color: '#FDE047',
        bg: 'rgba(250, 204, 21, 0.12)',
      },
      {
        label: plan.action === 'EXIT' ? 'แนวต้านรีบาวด์' : 'เป้าทำกำไร (TP1)',
        value: formatAssetPrice(plan.takeProfit1, asset),
        color: '#5DF591',
        bg: 'rgba(0, 200, 83, 0.12)',
      },
      {
        label: 'จุดตัดขาดทุน (SL)',
        value: formatAssetPrice(plan.stopLoss, asset),
        color: '#FB7185',
        bg: 'rgba(244, 63, 94, 0.12)',
      },
    ];

    tiles.forEach((tile, idx) => {
      const ty = ry + 122 + idx * 78;
      drawRoundRect(ctx, rx + 20, ty, rw - 40, 64, 14);
      ctx.fillStyle = tile.bg;
      ctx.fill();
      ctx.fillStyle = tile.color;
      ctx.font = `700 12px ${fontBase}`;
      ctx.fillText(tile.label, rx + 34, ty + 23);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 18px ${fontBase}`;
      ctx.fillText(tile.value, rx + 34, ty + 49);
    });
  }

  // 6) Clean Footer Disclaimer
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = `600 12px ${fontBase}`;
  ctx.fillText(
    'สร้างจาก KairoPro (github.com/mrkajorn/kairopro-releases) • ข้อมูลเพื่อประกอบการวิเคราะห์ มิใช่คำแนะนำการลงทุน',
    48,
    H - 30
  );
  ctx.textAlign = 'right';
  ctx.fillText('ซ่อนข้อมูลพอร์ตส่วนตัวอัตโนมัติ 100%', W - 48, H - 30);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
  });
  const safeSym = asset.symbol.replace(/[^A-Za-z0-9_-]/g, '');
  return { blob, filename: `KairoPro-${safeSym}-${timeframe}.png` };
}
