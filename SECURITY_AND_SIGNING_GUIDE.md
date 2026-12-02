# คู่มือความปลอดภัยและการลงนามดิจิทัล (Security & Code Signing Guide) — KairoPro

เอกสารนี้สรุประบบป้องกันความปลอดภัยที่ติดตั้งอยู่ใน **KairoPro** และขั้นตอนที่ถูกต้องตามมาตรฐานสากลเพื่อทำให้ **Windows SmartScreen / Windows Defender**, **macOS Gatekeeper** และ **Android Play Protect** เชื่อถือไฟล์ติดตั้งโดย **ไม่ขึ้นแจ้งเตือนไวรัสหรือแอปที่ไม่รู้จัก** เมื่อนำไปติดตั้งบนเครื่องใหม่

---

## 1. มาตรการความปลอดภัยที่ติดตั้งไว้ในตัวแอปแล้ว (v1.0.14+)

### แอปเดสก์ท็อป (Windows & macOS — Electron)
- **Chromium OS Sandbox + Context Isolation (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`)**: แยกหน้าเว็บออกจากระบบปฏิบัติการโดยสมบูรณ์ ป้องกันการรันโค้ดอันตราย
- **ล็อกสิทธิ์อุปกรณ์ (Permission Lockdown)**: ปฏิเสธสิทธิ์กล้อง, ไมโครโฟน, พิกัด GPS, USB, MIDI และ `<webview>` ทั้งหมดโดยอัตโนมัติ (อนุญาตเฉพาะ `notifications` สำหรับแจ้งเตือนราคา TP1/SL)
- **ป้องกันการเปิดลิงก์หรือโปรโตคอลอันตราย**: ตรวจสอบ URL ให้เปิดภายนอกได้เฉพาะ `https://` / `http://` และล็อกหน้าต่างหลักไม่ให้เด้งออกไปยังเว็บภายนอก (`will-navigate`)
- **Local Server ป้องกัน Path Traversal + Security Headers**: ผูกเซิร์ฟเวอร์เฉพาะ `127.0.0.1` พร้อมส่วนหัว `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`
- **Auto-Updater ปลอดภัยระดับโปรดักชัน**:
  - บังคับใช้ **HTTPS เท่านั้น** และอนุญาตเฉพาะโดเมน GitHub Releases อย่างเป็นทางการ (`github.com` / `*.githubusercontent.com`)
  - ตรวจสอบโครงสร้างไฟล์ติดตั้ง (`PE/MZ` header และขนาดไฟล์ขั้นต่ำ) + ตรวจสอบรหัส **SHA-256** หากไฟล์ผิดปกติจะลบทิ้งและยกเลิกการติดตั้งทันที
- **ลดคะแนน False Positive ของ Antivirus บน Windows**: ตั้งค่า `requestedExecutionLevel: "asInvoker"` (ไม่ขอสิทธิ์ Admin เกินจำเป็น) และฝังข้อมูลลิขสิทธิ์ `Mr.KAJORN` ลงในไฟล์ `.exe` อย่างถูกต้อง
- **ความเป็นส่วนตัว 100%**: ข้อมูลพอร์ตและการสแกนสลิป OCR ประมวลผลบนเครื่องทั้งหมด ไม่ส่งข้อมูลการเงินขึ้นเซิร์ฟเวอร์ภายนอก

### แอปมือถือ (Android)
- ขอสิทธิ์เพียง **1 รายการเท่านั้น** คือ `INTERNET` (ไม่ขอกล้อง, ไมค์, รายชื่อ, SMS หรือไฟล์ในเครื่อง)
- ปิดการส่งข้อมูลไม่เข้ารหัส (`android:usesCleartextTraffic="false"` และ `allowMixedContent: false`)
- ปิด `android:allowBackup="false"` ป้องกันการดูดข้อมูลพอร์ตผ่าน ADB (ให้ใช้ปุ่มสำรองข้อมูล JSON/CSV ภายในแอปแทน)

---

## 2. ทำไมเครื่องใหม่ถึงขึ้นเตือน SmartScreen / Antivirus ทั้งที่ไม่มีไวรัส?

ระบบปฏิบัติการสมัยใหม่ (Windows Defender SmartScreen และ macOS Gatekeeper) **ไม่ได้บล็อกเพราะเจอไวรัส** แต่บล็อกเพราะ **"ไฟล์ยังไม่มีใบรับรองดิจิทัล (Code Signing Certificate) ที่รับรองโดย Microsoft / Apple"** ทำให้ระบบแสดงข้อความ *"Windows protected your PC"* หรือ *"Unknown developer"* โดยอัตโนมัติ

> ไม่มีวิธีแก้ไขโค้ดฟรีใด ๆ ที่สามารถข้าม SmartScreen หรือ Gatekeeper บนเครื่องใหม่ได้ 100% วิธีเดียวที่ถูกต้องและถาวรคือการ **ลงนามดิจิทัล (Code Signing)** ซึ่งระบบ CI (`.github/workflows/release.yml`) ของ KairoPro ได้ต่อสายรองรับไว้ครบทุกแพลตฟอร์มแล้ว เพียงเพิ่ม GitHub Secrets ด้านล่างครั้งเดียว ทุกเวอร์ชันถัดไปจะถูก Sign อัตโนมัติ

---

## 3. ขั้นตอนปิดคำเตือน Antivirus / SmartScreen / Gatekeeper

### A. Windows (แก้แจ้งเตือน SmartScreen สีฟ้า & Windows Defender)

#### วิธีที่ 1: ฟรีทันที (ลดแจ้งเตือน Windows Defender False Positive)
หลังออกเวอร์ชันใหม่ ให้ส่งไฟล์ `KairoPro-x.x.x-Windows.exe` ไปยืนยันความสะอาดกับ Microsoft ฟรี:
1. ไปที่ **Microsoft Security Intelligence**: https://www.microsoft.com/en-us/wdsi/filesubmission
2. เลือก **"Software developer"** → อัปโหลดไฟล์ `.exe` → ระบุว่า *"Incorrectly detected as malware/PUA (False Positive)"*
3. Microsoft จะตรวจสอบและเพิ่มไฟล์เข้าฐานข้อมูลปลอดภัยภายใน ~12–24 ชั่วโมง
4. *(เสริมความน่าเชื่อถือให้ผู้ใช้)* นำไฟล์สแกนบน https://www.virustotal.com เพื่อแนบลิงก์ยืนยันว่าสะอาด

#### วิธีที่ 2: ถาวร ไม่ขึ้นเตือน SmartScreen บนเครื่องใหม่อีกเลย (แนะนำที่สุด)
ใช้บริการ **Microsoft Azure Trusted Signing** (~$9.99/เดือน — ได้ความน่าเชื่อถือ SmartScreen ทันทีตั้งแต่วันแรก ถูกกว่าซื้อ EV Certificate รายปีมาก):
1. สมัคร **Azure Trusted Signing** (หรือซื้อใบรับรอง OV/EV `.pfx` จาก Sectigo / SSL.com / DigiCert)
2. เข้า GitHub Repo → **Settings → Secrets and variables → Actions → New repository secret** แล้วใส่ค่าชุดใดชุดหนึ่ง:
   - **กรณีใช้ Azure Trusted Signing:**
     - `AZURE_TENANT_ID`
     - `AZURE_CLIENT_ID`
     - `AZURE_CLIENT_SECRET`
     - `AZURE_CODE_SIGNING_ENDPOINT` (เช่น `https://eus.codesigning.azure.net`)
     - `AZURE_CODE_SIGNING_ACCOUNT`
     - `AZURE_CODE_SIGNING_PROFILE`
   - **กรณีใช้ใบรับรอง `.pfx` (OV/EV):**
     - `WIN_CSC_LINK` (เนื้อหาไฟล์ `.pfx` ที่แปลงเป็น Base64)
     - `WIN_CSC_KEY_PASSWORD` (รหัสผ่านไฟล์ `.pfx`)
3. ปล่อย tag เวอร์ชันใหม่ ระบบ GitHub Actions จะลงนาม + ประทับเวลา RFC3161 ให้อัตโนมัติทันที!

---

### B. macOS (แก้แจ้งเตือน Gatekeeper "ไม่สามารถยืนยันผู้พัฒนา")

1. สมัคร **Apple Developer Program** ($99/ปี) ที่ https://developer.apple.com
2. สร้างใบรับรอง **Developer ID Application** ใน Keychain Access แล้ว Export เป็นไฟล์ `.p12` และแปลงเป็น Base64:
   ```bash
   base64 -i DeveloperID.p12 | pbcopy
   ```
3. สร้าง **App-Specific Password** ที่ https://appleid.apple.com
4. เพิ่ม 5 Secrets ใน GitHub Repo (**Settings → Secrets and variables → Actions**):
   - `MAC_CERTS` (Base64 ของ `.p12`)
   - `MAC_CERTS_PASSWORD` (รหัสผ่าน `.p12`)
   - `APPLE_ID` (อีเมล Apple ID)
   - `APPLE_APP_SPECIFIC_PASSWORD`
   - `APPLE_TEAM_ID` (รหัส Team 10 หลัก)
5. ปล่อย tag เวอร์ชันใหม่ ระบบจะเปิด `Hardened Runtime` + ใช้ `build/entitlements.mac.plist` + ทำ **Apple Notarization** ให้อัตโนมัติ เครื่อง Mac ใหม่เปิดใช้งานได้ทันทีโดยไม่ติด Gatekeeper!

---

### C. Android (เพิ่มความเชื่อถือ Play Protect & อัปเดตทับได้ทันทีโดยไม่เสียข้อมูล)

สร้าง Keystore ถาวรเพียงครั้งเดียว (สำคัญมาก เพื่อให้ทุกเวอร์ชันใช้ลายเซ็นเดียวกัน ไม่ต้องลบแอปเก่าทิ้งก่อนอัปเดต):
1. รันคำสั่งบนเครื่อง Mac เพื่อสร้าง Keystore ถาวร (เก็บไฟล์ `.jks` และรหัสผ่านไว้ในที่ปลอดภัย ห้ามทำหาย):
   ```bash
   keytool -genkey -v -keystore kairopro-permanent.jks -alias kairopro -keyalg RSA -keysize 2048 -validity 10000
   base64 -i kairopro-permanent.jks | pbcopy
   ```
2. เพิ่ม 4 Secrets ใน GitHub Repo (**Settings → Secrets and variables → Actions**):
   - `ANDROID_KEYSTORE_BASE64` (ค่า Base64 ที่คัดลอกไว้)
   - `ANDROID_KEYSTORE_PASS` (รหัสผ่าน Keystore)
   - `ANDROID_KEY_ALIAS` (`kairopro`)
   - `ANDROID_KEY_PASS` (รหัสผ่าน Key)
3. ปล่อย tag เวอร์ชันใหม่ ระบบจะลงนาม APK ด้วย Keystore ถาวรให้อัตโนมัติ และพิมพ์รหัส **SHA-256** ของทุกไฟล์ไว้ในหน้า GitHub Release ให้ผู้ใช้ตรวจสอบได้ทุกเวอร์ชัน!
