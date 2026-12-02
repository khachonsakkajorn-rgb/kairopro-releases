# คู่มือการแจกจ่ายและอัปเดตอัตโนมัติ KairoPro (แบบ 2 ไฟล์เรียบง่าย)

> **KairoPro** — Real-Time Multi-Market & AI Wealth Terminal  
> ลิขสิทธิ์โดย **Mr.KAJORN** (`© Mr.KAJORN`)

---

## 1. หน้าดาวน์โหลดสำหรับผู้ใช้งานทั่วไป (เห็นแค่ 2 ไฟล์)

บนหน้า GitHub Releases (`https://github.com/khachonsakkajorn-rgb/kairopro-releases/releases`) จะแสดงไฟล์ให้เลือกโหลดเพียง **2 ไฟล์เท่านั้น** ไม่มีไฟล์เทคนิคปะปน:

1. **`KairoPro-<version>-Windows.exe`** — สำหรับเครื่อง Windows (ดับเบิลคลิกติดตั้งได้ทันที)
2. **`KairoPro-<version>-macOS.dmg`** — สำหรับเครื่อง Mac ทุกรุ่น (รวม Apple Silicon M1–M4 และ Intel ในไฟล์เดียว)

---

## 2. วิธีปล่อยอัปเดตเวอร์ชันใหม่ (Auto-Update ทำงานอัตโนมัติทุกเครื่อง!)

ระบบ Auto-Update ภายในแอป (`electron/main.cjs`) จะตรวจสอบเวอร์ชันล่าสุดจากไฟล์ `public/version.json` บน GitHub และดาวน์โหลดไฟล์ `.exe` หรือ `.dmg` จากหน้า Release โดยอัตโนมัติ

เมื่อต้องการปล่อยเวอร์ชันใหม่ (เช่น `1.0.1`):
```bash
npm run release:bump -- 1.0.1 "สรุปสิ่งใหม่หรือการแก้ไข"
git add -A
git commit -m "Release KairoPro v1.0.1"
git push origin main
git tag v1.0.1
git push origin v1.0.1
```
จากนั้น **GitHub Actions** จะบิลด์ **`KairoPro-1.0.1-Windows.exe`** และ **`KairoPro-1.0.1-macOS.dmg`** ขึ้นหน้า Releases ให้อัตโนมัติ (เหลือแค่ 2 ไฟล์เช่นเดิม) และทุกเครื่องที่ติดตั้งไปแล้วจะกดอัปเดตในแอปได้ทันที!
