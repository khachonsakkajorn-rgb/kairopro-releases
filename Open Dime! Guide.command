#!/bin/zsh

# Load common Node/Homebrew paths when launched from Finder
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
fi

APP_DIR="/Users/kajorn/Desktop/dime-wealth-mvp"
URL="http://127.0.0.1:5173/"

echo "=========================================="
echo "   Dime! Guide — กำลังเปิดใช้งานแอป..."
echo "=========================================="

if [ ! -d "$APP_DIR" ]; then
  echo "❌ ไม่พบโฟลเดอร์โปรเจกต์ที่: $APP_DIR"
  read -k 1 "?กดปุ่มใดๆ เพื่อปิด..."
  exit 1
fi

cd "$APP_DIR" || exit 1

# Check if already running on port 5173
if lsof -i :5173 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "✅ เซิร์ฟเวอร์กำลังทำงานอยู่แล้ว กำลังเปิดเบราว์เซอร์..."
  open "$URL"
  exit 0
fi

echo "🚀 กำลังเริ่มต้นเซิร์ฟเวอร์ (รอสักครู่)..."

# Open browser automatically once Vite responds
(
  for i in {1..30}; do
    if curl -s "$URL" >/dev/null 2>&1; then
      open "$URL"
      break
    fi
    sleep 0.5
  done
) &

echo "🌐 เปิดหน้าเว็บที่: $URL"
echo "💡 (เปิดหน้าต่างนี้ค้างไว้ขณะใช้งานแอป — กด Ctrl+C หรือปิดหน้าต่างนี้เมื่อต้องการหยุด)"
echo ""

npm run dev -- --host 127.0.0.1 --port 5173
