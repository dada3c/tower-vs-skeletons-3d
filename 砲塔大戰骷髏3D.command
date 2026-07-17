#!/bin/bash
# 砲塔大戰骷髏 3D — 雙擊啟動器
# 沒伺服器就開一個，然後自動打開瀏覽器。關掉這個終端機視窗 = 關伺服器。

PORT=8643
DIR="$HOME/dadaAI/Developer/playground/2026-07-11_pvz-3d"
URL="http://localhost:$PORT"

# 伺服器已經在跑 → 直接開遊戲就好
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "✅ 伺服器已經在跑了，直接幫你開遊戲。"
  echo "   這個視窗可以關掉。"
  open "$URL"
  exit 0
fi

echo "🏹 砲塔大戰骷髏 3D"
echo "   伺服器啟動中：$URL"
echo "   ⚠️ 玩的時候請保持這個視窗開著；玩完關掉視窗（或按 Ctrl+C）就會關伺服器。"

# 等伺服器起來再開瀏覽器
( sleep 1; open "$URL" ) &

exec python3 -m http.server "$PORT" --directory "$DIR"
