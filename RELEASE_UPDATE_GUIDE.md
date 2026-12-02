# คู่มือการติดตั้ง แจกจ่าย และอัปเดตอัตโนมัติ (KairoPro Auto-Update)

> **KairoPro** — Real-Time Multi-Market & AI Wealth Terminal  
> ลิขสิทธิ์โดย **Mr.KAJORN** (`© Mr.KAJORN`)

---

## 1. ไฟล์ตัวติดตั้งที่พร้อมใช้งาน (โฟลเดอร์ `release/`)

- **macOS (Apple Silicon M1/M2/M3/M4)**: `KairoPro-1.0.0-arm64.dmg` (เปิดไฟล์แล้วลาก KairoPro ไปวางใน `Applications` ติดตั้งเสร็จทันที)
- **macOS (Intel Mac)**: `KairoPro-1.0.0-x64.dmg`
- **macOS Auto-Update Package**: `KairoPro-1.0.0-arm64-mac.zip`, `KairoPro-1.0.0-x64-mac.zip`, `latest-mac.yml`
- **Windows (64-bit)**:
  - `KairoPro-1.0.0-Windows-x64-Portable.zip` (แตกไฟล์แล้วดับเบิลคลิก `KairoPro.exe` ใช้งานได้ทันทีบน Windows)
  - **Windows Setup Installer (`.exe` NSIS Wizard เต็มรูปแบบ)**: สร้างได้ 2 วิธี:
    1. **อัตโนมัติผ่าน GitHub Actions** (แนะนำที่สุด — รันบน Windows จริงโดยตรง ดูหัวข้อที่ 2)
    2. **บิลด์บนเครื่อง Mac นี้**: ติดตั้ง Rosetta 2 ครั้งเดียวด้วยคำสั่ง `softwareupdate --install-rosetta --agree-to-license` แล้วรัน `npm run desktop:build:win` จะได้ไฟล์ `KairoPro-Setup-1.0.0-Windows-x64.exe` พร้อมหน้าต่างติดตั้ง Wizard, ไอคอน, แถบข้าง KairoPro, ข้อตกลงลิขสิทธิ์ `© Mr.KAJORN`, ช็อตคัตหน้าจอ Desktop และ `latest.yml` ทันที

---

## 2. ตั้งค่า GitHub Releases Auto-Update (ทำครั้งเดียว — บิลด์ครบทั้ง Windows `.exe` และ macOS `.dmg` อัตโนมัติ!)

ระบบตั้งค่าช่องทางเริ่มต้นไว้แล้วที่:
`https://github.com/khachonsakkajorn-rgb/kairopro-releases/releases/latest/download`

1. สร้าง Repository บน GitHub ชื่อ **`kairopro-releases`** (ตั้งเป็น **Public** เพื่อให้เครื่องที่ติดตั้งแอปโหลดอัปเดตได้ฟรีไม่จำกัด)
   - *(หากชื่อบัญชี GitHub ของคุณไม่ใช่ `mrkajorn` ให้แก้คำว่า `mrkajorn` ใน `electron-builder.json`, `electron/main.cjs`, และ `src/data/appVersion.ts` เป็นชื่อบัญชีของคุณ)*
2. อัปโหลดโค้ดโปรเจกต์ขึ้น GitHub แล้วสร้าง Tag เวอร์ชันแรก:
   ```bash
   git init
   git add .
   git commit -m "Release KairoPro v1.0.0"
   git remote add origin https://github.com/khachonsakkajorn-rgb/kairopro-releases.git
   git push -u origin main
   git tag v1.0.0
   git push origin v1.0.0
   ```
3. **GitHub Actions (`.github/workflows/release.yml`) จะทำงานให้อัตโนมัติ**:
   - สร้าง **Windows Installer (`KairoPro-Setup-1.0.0-Windows-x64.exe` + `latest.yml`)** บนเครื่อง Windows จริง
   - สร้าง **macOS Installer (`KairoPro-1.0.0-arm64.dmg` + `.zip` + `latest-mac.yml`)** บนเครื่อง macOS จริง
   - อัปโหลดทุกไฟล์ + `version.json` ขึ้นหน้า **GitHub Releases** ให้พร้อมดาวน์โหลดและอัปเดตอัตโนมัติทันที!

---

## 3. วิธีปล่อยอัปเดตเวอร์ชันใหม่ในอนาคต (ทุกเครื่องกดอัปเดตได้ใน 1 คลิก!)

เมื่อคุณเพิ่มฟีเจอร์หรือแก้บั๊กเสร็จ:
```bash
npm run release:bump -- 1.0.1 "สรุปฟีเจอร์ใหม่หรือการแก้ไขในเวอร์ชันนี้"
git add .
git commit -m "Release v1.0.1"
git tag v1.0.1
git push origin main --tags
```
ภายใน ~3-5 นาที GitHub Releases จะมีเวอร์ชัน `v1.0.1` พร้อมให้ทุกคนที่ติดตั้ง **KairoPro** บน Windows และ macOS กดปุ่ม **`v1.0.0` → ตรวจสอบอัปเดต → ดาวน์โหลดและรีสตาร์ตทันที** โดยพอร์ตและรายการโปรดทั้งหมดยังอยู่ครบ!
