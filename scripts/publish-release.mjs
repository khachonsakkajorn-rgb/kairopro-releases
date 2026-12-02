#!/usr/bin/env node
/**
 * KairoPro Release Version Bumper
 * Usage:
 *   npm run release:bump -- 1.0.1 "ปรับปรุงความแม่นยำ AI และเพิ่มแร่ธาตุใหม่"
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const nextVersion = (process.argv[2] || '').replace(/^v/i, '').trim();
const releaseNote = (process.argv[3] || '').trim();
const downloadUrl = (process.argv[4] || '').trim();

if (!/^\d+\.\d+\.\d+$/.test(nextVersion)) {
  console.error('❌ กรุณาระบุเลขเวอร์ชันให้ถูกต้อง เช่น:');
  console.error('   npm run release:bump -- 1.0.1 "ข้อความสรุปการอัปเดต"');
  process.exit(1);
}

// 1. Update package.json
const pkgPath = path.join(rootDir, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const prevVersion = pkg.version;
pkg.version = nextVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

// 2. Update src/data/appVersion.ts
const appVerPath = path.join(rootDir, 'src', 'data', 'appVersion.ts');
let appVerSrc = fs.readFileSync(appVerPath, 'utf8');
appVerSrc = appVerSrc.replace(
  /export const APP_VERSION = ['"][^'"]+['"];/,
  `export const APP_VERSION = '${nextVersion}';`
);
fs.writeFileSync(appVerPath, appVerSrc, 'utf8');

// 3. Update public/version.json
const manifestPath = path.join(rootDir, 'public', 'version.json');
const manifest = fs.existsSync(manifestPath)
  ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  : { appName: 'KairoPro', copyright: '© Mr.KAJORN', notesThai: [] };

manifest.version = nextVersion;
manifest.releasedAt = new Date().toISOString();
manifest.downloadUrl = `https://github.com/khachonsakkajorn-rgb/kairopro-releases/releases/download/v${nextVersion}`;
manifest.winAssetUrl = `https://github.com/khachonsakkajorn-rgb/kairopro-releases/releases/download/v${nextVersion}/KairoPro-${nextVersion}-Windows.exe`;
manifest.macAssetUrl = `https://github.com/khachonsakkajorn-rgb/kairopro-releases/releases/download/v${nextVersion}/KairoPro-${nextVersion}-macOS.dmg`;
if (downloadUrl) manifest.downloadUrl = downloadUrl;
if (releaseNote) {
  manifest.notesThai = [releaseNote, ...(manifest.notesThai || []).slice(0, 7)];
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

console.log(`✅ อัปเดตเวอร์ชัน KairoPro จาก v${prevVersion} → v${nextVersion} เรียบร้อยแล้ว!`);
console.log('   • package.json');
console.log('   • src/data/appVersion.ts');
console.log('   • public/version.json');
console.log('');
console.log('ขั้นตอนถัดไปเมื่อพร้อมปล่อยอัปเดตให้เครื่องอื่น:');
console.log('   • macOS:   npm run desktop:build:mac');
console.log('   • Windows: npm run desktop:build:win');
console.log('   • Publish: อัปโหลดไฟล์ในโฟลเดอร์ release/ และ public/version.json ขึ้น GitHub Releases หรือเซิร์ฟเวอร์ของคุณ');
