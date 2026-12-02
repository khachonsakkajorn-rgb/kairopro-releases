/**
 * Generates Retina-grade KairoPro Desktop Icons (.png, .icns, .ico),
 * macOS DMG Installer Background, and Windows NSIS Installer BMP banners.
 * Run via: npx electron scripts/generate-installer-assets.cjs
 */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const buildDir = path.join(rootDir, 'build');
fs.mkdirSync(buildDir, { recursive: true });

/** Convert BGRA nativeImage bitmap buffer into standard 24-bit Windows BMP (bottom-up) */
function bgraToBmp24(bgraBuf, width, height) {
  const rowBytes = width * 3;
  const paddedRowBytes = (rowBytes + 3) & ~3;
  const pixelDataSize = paddedRowBytes * height;
  const fileSize = 54 + pixelDataSize;
  const out = Buffer.alloc(fileSize);

  // BITMAPFILEHEADER (14 bytes)
  out.write('BM', 0, 2, 'ascii');
  out.writeUInt32LE(fileSize, 2);
  out.writeUInt32LE(0, 6);
  out.writeUInt32LE(54, 10);

  // BITMAPINFOHEADER (40 bytes)
  out.writeUInt32LE(40, 14);
  out.writeInt32LE(width, 18);
  out.writeInt32LE(height, 22); // positive = bottom-up
  out.writeUInt16LE(1, 26); // planes
  out.writeUInt16LE(24, 28); // 24bpp
  out.writeUInt32LE(0, 30); // BI_RGB
  out.writeUInt32LE(pixelDataSize, 34);
  out.writeInt32LE(2835, 38); // 72 DPI
  out.writeInt32LE(2835, 42);
  out.writeUInt32LE(0, 46);
  out.writeUInt32LE(0, 50);

  for (let y = 0; y < height; y++) {
    const srcRow = (height - 1 - y) * width * 4;
    const dstRow = 54 + y * paddedRowBytes;
    for (let x = 0; x < width; x++) {
      const si = srcRow + x * 4;
      const di = dstRow + x * 3;
      out[di] = bgraBuf[si]; // B
      out[di + 1] = bgraBuf[si + 1]; // G
      out[di + 2] = bgraBuf[si + 2]; // R
    }
  }
  return out;
}

/** Package multiple PNG buffers into a valid multi-resolution Windows .ico file */
function createMultiPngIco(entries) {
  const headerSize = 6 + entries.length * 16;
  const totalSize = headerSize + entries.reduce((sum, e) => sum + e.png.length, 0);
  const out = Buffer.alloc(totalSize);

  out.writeUInt16LE(0, 0); // reserved
  out.writeUInt16LE(1, 2); // type 1 = ICO
  out.writeUInt16LE(entries.length, 4);

  let offset = headerSize;
  entries.forEach((entry, idx) => {
    const dir = 6 + idx * 16;
    out[dir] = entry.size >= 256 ? 0 : entry.size;
    out[dir + 1] = entry.size >= 256 ? 0 : entry.size;
    out[dir + 2] = 0;
    out[dir + 3] = 0;
    out.writeUInt16LE(1, dir + 4); // planes
    out.writeUInt16LE(32, dir + 6); // bpp
    out.writeUInt32LE(entry.png.length, dir + 8);
    out.writeUInt32LE(offset, dir + 12);
    entry.png.copy(out, offset);
    offset += entry.png.length;
  });
  return out;
}

async function renderHtmlToImage(html, width, height) {
  const tmpHtml = path.join(os.tmpdir(), `kairopro-asset-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(tmpHtml, html, 'utf8');
  const win = new BrowserWindow({
    width,
    height,
    useContentSize: true,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: {
      offscreen: true,
      contextIsolation: true,
    },
  });
  await win.loadFile(tmpHtml);
  await new Promise((r) => setTimeout(r, 220));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width, height });
  win.destroy();
  try {
    fs.unlinkSync(tmpHtml);
  } catch {
    // ignore
  }
  return img;
}

const ICON_HTML = `<!doctype html><html><body style="margin:0;padding:0;width:1024px;height:1024px;display:flex;align-items:center;justify-content:center;background:transparent;">
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1A1F26"/>
      <stop offset="52%" stop-color="#111111"/>
      <stop offset="100%" stop-color="#070A0E"/>
    </linearGradient>
    <radialGradient id="glow" cx="72%" cy="22%" r="65%">
      <stop offset="0%" stop-color="#5DF591" stop-opacity="0.34"/>
      <stop offset="60%" stop-color="#00C853" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#00C853" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="mint" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#8BFFB2"/>
      <stop offset="50%" stop-color="#5DF591"/>
      <stop offset="100%" stop-color="#00C853"/>
    </linearGradient>
    <linearGradient id="strokeRim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#5DF591" stop-opacity="0.6"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#00C853" stop-opacity="0.35"/>
    </linearGradient>
  </defs>
  <rect x="44" y="44" width="936" height="936" rx="220" fill="url(#bg)" stroke="url(#strokeRim)" stroke-width="10"/>
  <rect x="44" y="44" width="936" height="936" rx="220" fill="url(#glow)"/>
  <!-- Subtle candlestick / pulse bars in background -->
  <g opacity="0.16" fill="#5DF591">
    <rect x="190" y="610" width="44" height="170" rx="22"/>
    <rect x="275" y="520" width="44" height="260" rx="22"/>
    <rect x="360" y="565" width="44" height="215" rx="22"/>
    <rect x="620" y="450" width="44" height="330" rx="22"/>
    <rect x="705" y="370" width="44" height="410" rx="22"/>
    <rect x="790" y="290" width="44" height="490" rx="22"/>
  </g>
  <!-- Crisp geometric K mark + ascending breakout chevron -->
  <rect x="270" y="235" width="110" height="554" rx="52" fill="#FFFFFF"/>
  <path d="M405 512 L630 260 C656 230 704 234 726 266 C746 294 740 334 714 360 L542 522 L732 710 C758 736 756 778 726 800 C698 820 658 814 634 788 L405 554 Z" fill="url(#mint)"/>
  <!-- Live green signal orb -->
  <circle cx="755" cy="240" r="42" fill="#5DF591"/>
  <circle cx="755" cy="240" r="64" fill="none" stroke="#5DF591" stroke-width="10" opacity="0.38"/>
</svg>
</body></html>`;

const DMG_BG_HTML = `<!doctype html><html><body style="margin:0;padding:0;width:660px;height:400px;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','Sukhumvit Set',sans-serif;overflow:hidden;background:linear-gradient(145deg,#0D1117 0%,#141A22 55%,#0F172A 100%);color:#FFFFFF;position:relative;">
  <div style="position:absolute;top:-110px;right:-80px;width:360px;height:360px;border-radius:50%;background:radial-gradient(circle,rgba(93,245,145,0.22) 0%,rgba(93,245,145,0) 70%);"></div>
  <div style="position:absolute;bottom:-120px;left:-90px;width:340px;height:340px;border-radius:50%;background:radial-gradient(circle,rgba(0,200,83,0.16) 0%,rgba(0,200,83,0) 70%);"></div>

  <!-- Top Branding Header -->
  <div style="position:relative;z-index:2;padding:24px 32px 0;display:flex;align-items:center;justify-content:space-between;">
    <div style="display:flex;align-items:center;gap:12px;">
      <div style="width:36px;height:36px;border-radius:11px;background:#5DF591;color:#111111;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;">K</div>
      <div>
        <div style="font-size:20px;font-weight:900;letter-spacing:-0.4px;">Kairo<span style="color:#5DF591;">Pro</span></div>
        <div style="font-size:11px;font-weight:600;color:#94A3B8;margin-top:1px;">Real-Time Multi-Market &amp; AI Wealth Terminal</div>
      </div>
    </div>
    <div style="padding:5px 12px;border-radius:999px;background:rgba(93,245,145,0.14);border:1px solid rgba(93,245,145,0.35);color:#5DF591;font-size:11px;font-weight:800;">v1.0.0 • macOS</div>
  </div>

  <!-- Center Drop Slots Guide + Glowing Arrow -->
  <div style="position:absolute;top:116px;left:0;right:0;height:190px;display:flex;align-items:center;justify-content:center;">
    <!-- Left slot halo (180, 210) -->
    <div style="position:absolute;left:108px;top:14px;width:144px;height:144px;border-radius:30px;background:rgba(255,255,255,0.04);border:1.5px dashed rgba(255,255,255,0.16);"></div>
    <!-- Right slot halo (480, 210) -->
    <div style="position:absolute;left:408px;top:14px;width:144px;height:144px;border-radius:30px;background:rgba(93,245,145,0.06);border:1.5px dashed rgba(93,245,145,0.36);"></div>

    <!-- Sleek Center Arrow -->
    <svg width="110" height="44" viewBox="0 0 110 44" style="position:relative;z-index:3;margin-top:-12px;">
      <defs>
        <linearGradient id="arr" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#5DF591" stop-opacity="0.25"/>
          <stop offset="100%" stop-color="#5DF591" stop-opacity="1"/>
        </linearGradient>
      </defs>
      <line x1="8" y1="22" x2="88" y2="22" stroke="url(#arr)" stroke-width="5" stroke-linecap="round"/>
      <path d="M74 9 L94 22 L74 35" fill="none" stroke="#5DF591" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  </div>

  <!-- Bottom Instruction Pill + Copyright -->
  <div style="position:absolute;bottom:20px;left:32px;right:32px;display:flex;align-items:center;justify-content:space-between;z-index:2;">
    <div style="font-size:12px;font-weight:700;color:#CBD5E1;">
      ลากไอคอน <span style="color:#5DF591;font-weight:900;">KairoPro</span> ไปวางในโฟลเดอร์ <span style="color:#FFFFFF;font-weight:800;">Applications</span> เพื่อติดตั้ง
    </div>
    <div style="font-size:11px;font-weight:700;color:#64748B;">© Mr.KAJORN</div>
  </div>
</body></html>`;

const NSIS_SIDEBAR_HTML = `<!doctype html><html><body style="margin:0;padding:0;width:164px;height:314px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;overflow:hidden;background:linear-gradient(165deg,#0D1117 0%,#111827 62%,#072318 100%);color:#FFFFFF;position:relative;">
  <div style="position:absolute;top:-30px;right:-40px;width:140px;height:140px;border-radius:50%;background:radial-gradient(circle,rgba(93,245,145,0.3) 0%,rgba(93,245,145,0) 70%);"></div>
  <div style="padding:26px 16px;position:relative;z-index:2;display:flex;flex-direction:column;height:262px;justify-content:space-between;">
    <div>
      <div style="width:48px;height:48px;border-radius:14px;background:#5DF591;color:#111111;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:24px;box-shadow:0 8px 20px rgba(93,245,145,0.3);">K</div>
      <div style="margin-top:14px;font-size:20px;font-weight:900;letter-spacing:-0.4px;">Kairo<span style="color:#5DF591;">Pro</span></div>
      <div style="margin-top:4px;font-size:10px;font-weight:600;color:#94A3B8;line-height:1.45;">
        Real-Time Stocks, Metals, Crypto, Forex &amp; AI Quant Terminal
      </div>
      <div style="margin-top:16px;display:flex;flex-direction:column;gap:6px;font-size:10px;font-weight:700;color:#CBD5E1;">
        <div>● 12,000+ Live Assets</div>
        <div>● AI Trade Plans &amp; OCR</div>
        <div>● Auto-Update Ready</div>
      </div>
    </div>
    <div style="border-top:1px solid rgba(255,255,255,0.12);padding-top:10px;">
      <div style="font-size:10px;font-weight:800;color:#5DF591;">v1.0.0 Windows</div>
      <div style="font-size:10px;font-weight:600;color:#94A3B8;margin-top:2px;">© Mr.KAJORN</div>
    </div>
  </div>
</body></html>`;

const NSIS_HEADER_HTML = `<!doctype html><html><body style="margin:0;padding:0;width:150px;height:57px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;overflow:hidden;background:#111111;color:#FFFFFF;display:flex;align-items:center;justify-content:center;gap:8px;">
  <div style="width:30px;height:30px;border-radius:9px;background:#5DF591;color:#111111;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:16px;">K</div>
  <div>
    <div style="font-size:14px;font-weight:900;line-height:1.1;">Kairo<span style="color:#5DF591;">Pro</span></div>
    <div style="font-size:9px;font-weight:700;color:#94A3B8;">© Mr.KAJORN</div>
  </div>
</body></html>`;

app.on('window-all-closed', (e) => e.preventDefault());

app.whenReady().then(async () => {
  try {
    // 1. Render 1024x1024 Icon PNG
    const iconImg = await renderHtmlToImage(ICON_HTML, 1024, 1024);
    const iconPngPath = path.join(buildDir, 'icon.png');
    fs.writeFileSync(iconPngPath, iconImg.toPNG());

    // Copy 512x512 icon to public/ for PWA manifest too
    const icon512 = iconImg.resize({ width: 512, height: 512, quality: 'best' });
    fs.writeFileSync(path.join(rootDir, 'public', 'icon-512.png'), icon512.toPNG());

    // 2. Build macOS .icns via iconutil
    const iconsetDir = path.join(buildDir, 'KairoPro.iconset');
    fs.rmSync(iconsetDir, { recursive: true, force: true });
    fs.mkdirSync(iconsetDir, { recursive: true });
    const icnsSizes = [
      ['icon_16x16.png', 16],
      ['icon_16x16@2x.png', 32],
      ['icon_32x32.png', 32],
      ['icon_32x32@2x.png', 64],
      ['icon_128x128.png', 128],
      ['icon_128x128@2x.png', 256],
      ['icon_256x256.png', 256],
      ['icon_256x256@2x.png', 512],
      ['icon_512x512.png', 512],
      ['icon_512x512@2x.png', 1024],
    ];
    for (const [fname, sz] of icnsSizes) {
      const resized = sz === 1024 ? iconImg : iconImg.resize({ width: sz, height: sz, quality: 'best' });
      fs.writeFileSync(path.join(iconsetDir, fname), resized.toPNG());
    }
    execFileSync('iconutil', ['-c', 'icns', iconsetDir, '-o', path.join(buildDir, 'icon.icns')]);
    fs.rmSync(iconsetDir, { recursive: true, force: true });

    // 3. Build multi-resolution Windows .ico (16, 24, 32, 48, 64, 128, 256)
    const icoEntries = [16, 24, 32, 48, 64, 128, 256].map((sz) => ({
      size: sz,
      png: iconImg.resize({ width: sz, height: sz, quality: 'best' }).toPNG(),
    }));
    fs.writeFileSync(path.join(buildDir, 'icon.ico'), createMultiPngIco(icoEntries));

    // 4. Render macOS DMG Background (660x400)
    const dmgImg = await renderHtmlToImage(DMG_BG_HTML, 660, 400);
    fs.writeFileSync(path.join(buildDir, 'dmg-background.png'), dmgImg.toPNG());

    // 5. Render Windows NSIS Sidebar (164x314 BMP) & Header (150x57 BMP)
    const sideImg = await renderHtmlToImage(NSIS_SIDEBAR_HTML, 164, 314);
    const sideBmp = bgraToBmp24(sideImg.toBitmap(), 164, 314);
    fs.writeFileSync(path.join(buildDir, 'installerSidebar.bmp'), sideBmp);

    const headImg = await renderHtmlToImage(NSIS_HEADER_HTML, 150, 57);
    const headBmp = bgraToBmp24(headImg.toBitmap(), 150, 57);
    fs.writeFileSync(path.join(buildDir, 'installerHeader.bmp'), headBmp);

    console.log('✅ Generated KairoPro installer assets in build/:');
    console.log('   • build/icon.png (1024x1024)');
    console.log('   • build/icon.icns (macOS Retina)');
    console.log('   • build/icon.ico (Windows multi-res)');
    console.log('   • build/dmg-background.png (660x400)');
    console.log('   • build/installerSidebar.bmp (164x314)');
    console.log('   • build/installerHeader.bmp (150x57)');
    app.exit(0);
  } catch (err) {
    console.error('❌ Asset generation failed:', err);
    app.exit(1);
  }
});
