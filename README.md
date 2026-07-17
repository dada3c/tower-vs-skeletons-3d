# 砲塔大戰骷髏 3D（網頁版）

《植物大戰殭屍》玩法的 3D 網頁遊戲，用免費 CC0 圖庫模型（KayKit 骷髏 + Kenney 砲塔）重新打造的「砲塔 vs 怪物」版本。2026-07-11 初版（程序化建模）、2026-07-12 改版（圖庫模型 + 難度選單）。

## 直接玩（已部署）

🎮 **線上版：https://dada3c.github.io/tower-vs-skeletons-3d/**（GitHub Pages，push 到 main 會自動重新部署）
📦 原始碼：https://github.com/dada3c/tower-vs-skeletons-3d

## 本機玩

雙擊專案裡的「砲塔大戰骷髏3D.command」（桌面也有一份），或手動：

```bash
cd ~/dadaAI/Developer/playground/2026-07-11_pvz-3d
python3 -m http.server 8643
# 瀏覽器開 http://localhost:8643
```

（ES module 需要走 http，不能直接雙擊 index.html）

## 玩法

- 主選單先選難度：🌱 簡單 / ⚔️ 普通 / 💀 困難（影響怪物數量、出怪速度、移動速度、能量掉落頻率、初始能量）
- 點上方卡片選砲塔 → 點草地蓋；右鍵取消選擇
- 點掉落的 ☀️ 能量累積資源（天上會掉、能量水晶也會生產）
- 骷髏從右邊來，別讓它走進左邊的房子；每排一台除草機當最後防線
- 🪏 鏟子可移除砲塔
- ⏸️ 暫停鍵（或 Esc / P / 空白鍵）：全場凍結，可從暫停畫面回主選單、之後用「繼續」接著打

## 砲塔（每 5 關解鎖一種新武器）

| 砲塔 | 解鎖 | 費用 | 功能 |
|---|---|---|---|
| 💎 能量水晶 | Lv1 | 50 | 定期生產 25 能量（簡單 12s／普通 15s／困難 16s） |
| 🏹 弩砲 | Lv1 | 100 | 對同排怪物射箭（20 傷害） |
| ❄️ 寒冰機砲 | Lv1 | 175 | 冰彈附帶減速 50%（5 秒） |
| 🪨 巨石牆 | Lv1 | 50 | 高血量肉盾（4000 HP），受損會縮小 |
| 💣 爆裂炸彈 | Lv1 | 150 | 1.2 秒後爆炸，3×3 範圍 1800 傷害 |
| 💥 加農砲 | Lv5 | 200 | 直擊 70 + 濺射 45（半徑 1 格、含上下排），每 3 秒一發 |
| ☄️ 投石機 | Lv10 | 250 | 拋物線轟同排「最遠」的怪，落點直擊 90 + 濺射 60 |
| 🔥 烈焰機砲 | Lv15 | 275 | 每 0.5 秒連射火彈（15 傷害），單體 DPS 王 |

## 怪物（每 5 關新增一種）

| 怪物 | 登場 | HP | 特性 |
|---|---|---|---|
| 💀 骷髏小兵 | Lv1 | 200 | 基本款 |
| 💀 骷髏盜賊 | Lv1 | 560 | 路障級 |
| 💀 骷髏戰士 | Lv1 | 1300 | 鐵桶級、較慢 |
| 💀 骷髏法師 | Lv5 | 350 | 速度快 1.6 倍 |
| ⚔️ 詛咒騎士 | Lv10 | 2000 | 重甲坦克、慢 |
| 🪓 狂戰士 | Lv15 | 800 | 又快又啃得兇（1.8 倍啃咬） |
| 👹 巨人骷髏 | Lv20 | 3500 | 迷你 boss：巨大、極慢、2.5 倍啃咬，該關後半才出現 |

每關怪物更多更強，結尾有「最後一波」總攻；過關延續同難度進下一關。
進度自動存在瀏覽器 localStorage — 關掉重開可從主選單「▶ 繼續」接著打。

## 全球排行榜與計分

- **擊殺得分**：怪物最大 HP ÷ 10 × 難度倍率（簡單 ×1／普通 ×1.5／困難 ×2）
- **過關獎勵**：100 × 關卡數 × 難度倍率
- 一次 run = 從選難度（或繼續）開始、到輸掉為止；分數跨關累積，中途回主選單再「繼續」也會接著算
- 成績存**雲端資料庫**（所有玩家共用、無法從遊戲端清除）：
  - 架構：遊戲（GitHub Pages）→ Vercel Serverless API（`server/api/board.js`）→ GitHub Gist（board.json，留前 100 名）
  - API：`https://tower-skeleton-board.vercel.app/api/board`（GET 看榜／POST 交分數，有防灌水驗證與 CORS 白名單）
  - 只有 Gist 擁有者本人能改資料；玩家端沒有任何刪除入口
  - 離線時顯示上次快取的榜單、成績不會上傳
- 主選單「🏆 排行榜」看全球前 10、改顯示名稱；榜上綠色那筆是你最近的 run

### 排行榜維運（開發者）

- 資料庫：`gh gist view aead1d989aff64d415be31e737fe6872 -f board.json`
- 手動清榜／改資料：`gh api -X PATCH gists/aead1d989aff64d415be31e737fe6872 -f 'files[board.json][content]={"entries":[]}'`
- API 部署：`cd server && npx vercel deploy --prod --yes`（環境變數 GH_TOKEN／GIST_ID 在 Vercel 專案 tower-skeleton-board）

## 技術

- **3D**：Three.js r160（本地檔，離線可玩）+ GLTFLoader / SkeletonUtils
- **模型**（全部 CC0，見 `assets/CREDITS.md`）：
  - 骷髏角色（含走路／攻擊／死亡骨骼動畫）：KayKit Character Pack – Skeletons
  - 砲塔／石牆／水晶／箭矢：Kenney Tower Defense Kit
  - 背景造景（房子、鐵圍籬、墓園、枯樹、秋季松樹、南瓜、油燈）：KayKit Halloween Bits + City Builder Bits
- **音效**：Web Audio API 即時合成（射擊、擊中、蓋塔、怪物呻吟、啃咬、爆炸、除草機、勝敗音樂 + 背景音樂），右上 🔊 靜音
- **零建置**：純 HTML + ES module，一個靜態伺服器就能跑

實作備註：
- KayKit 角色的 bind pose bbox 差異很大（Minion 量出來只有 1.04），縮放用固定基準高度 2.75 統一處理，不能各自用 bbox 正規化
- Kenney GLB 引用外部 `Textures/colormap.png`，模型檔搬家時貼圖資料夾要跟著
- 寒冰機砲／巨石牆用「移除貼圖 + 純色」上色 — Kenney 貼圖是乘法混色蓋不掉底色
- 分頁在背景時 rAF 暫停 = 遊戲自動暫停（跟原版 PvZ 行為一致）

## 除錯

Console 有 `window.__pvz`：`.info`（狀態）、`.addSun(n)`、`.plant(type,row,col)`、`.spawn(kind,row)`、`.step(秒)`（手動快轉，測試用）、`.clips()`／`.sizes()`（模型資訊）、`.lookAt(x,z)`／`.resetCam()`（鏡頭）。
