// 砲塔大戰骷髏 3D — 全球排行榜 API（Vercel Serverless Function）
// 資料庫：GitHub Gist（board.json）。玩家端只能 GET（看榜）跟 POST（交分數），
// 沒有任何刪除／清空入口 — 資料只有 Gist 擁有者本人能動。
//
// 環境變數：GH_TOKEN（GitHub token）、GIST_ID（Gist 識別碼）

const FILE = 'board.json';
const ALLOWED_ORIGINS = [
  'https://dada3c.github.io',
  'http://localhost:8643',
];
const MAX_SCORE = 10_000_000; // 防灌水上限
const KEEP = 100;             // 榜上留前 100 名

async function gistRequest(method, body) {
  const r = await fetch(`https://api.github.com/gists/${process.env.GIST_ID}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.GH_TOKEN}`,
      'User-Agent': 'skeleton-board',
      Accept: 'application/vnd.github+json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!r.ok) throw new Error(`gist ${method} ${r.status}`);
  return r.json();
}

async function readBoard() {
  const g = await gistRequest('GET');
  try {
    const entries = JSON.parse(g.files[FILE].content).entries;
    return Array.isArray(entries) ? entries : [];
  } catch (e) {
    return [];
  }
}

async function writeBoard(entries) {
  await gistRequest('PATCH', {
    files: { [FILE]: { content: JSON.stringify({ entries }) } },
  });
}

module.exports = async (req, res) => {
  const origin = req.headers.origin || '';
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      const entries = await readBoard();
      return res.status(200).json({ entries: entries.slice(0, 10) });
    }

    if (req.method === 'POST') {
      const b = req.body || {};
      const id = String(b.id || '').replace(/[^\w-]/g, '').slice(0, 32);
      const name = String(b.name || '').trim().slice(0, 12) || '無名英雄';
      const score = Math.floor(Number(b.score));
      const level = Math.min(999, Math.max(1, Math.floor(Number(b.level)) || 1));
      const diff = ['easy', 'normal', 'hard'].includes(b.diff) ? b.diff : 'normal';
      if (!id || !Number.isFinite(score) || score <= 0 || score > MAX_SCORE) {
        return res.status(400).json({ error: 'bad payload' });
      }

      // 同一次 run（同 id）更新同一筆，不重複佔榜
      let entries = (await readBoard()).filter(e => e.id !== id);
      entries.push({ id, name, score, level, diff, date: new Date().toISOString().slice(0, 10) });
      entries.sort((a, b2) => b2.score - a.score);
      entries = entries.slice(0, KEEP);
      await writeBoard(entries);

      const rank = entries.findIndex(e => e.id === id) + 1;
      return res.status(200).json({ rank: rank || null, entries: entries.slice(0, 10) });
    }

    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
};
