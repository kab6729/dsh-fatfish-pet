// dsh-fatfish-pet 桌宠层「悬浮球」：安卓端页面内悬浮层（不依赖 Electron/PowerShell）
// 电脑悬浮窗插件（dsh-pet 系）依赖 Windows 分层窗口——安卓上不可用。
// 这里改为：浏览器/WebView 内的置顶悬浮层 + 触摸拖拽，配置全存服务端
// （绕开安卓 WebView 不持久化 localStorage 的坑），气泡内容由宿主事件推送。
//
//   $DSH_HOME/fatfish-pet/pet/config.json   外观/开关/位置
//   $DSH_HOME/fatfish-pet/pet/feed.jsonl    气泡流（心潮波动/主动开口/她说的话）
//   $DSH_HOME/fatfish-pet/pet/touch.json    摸摸计数（每日递减收益）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
const PET_DIR = path.join(HOME, 'fatfish-pet', 'pet');
const CONFIG_FILE = path.join(PET_DIR, 'config.json');
const FEED_FILE = path.join(PET_DIR, 'feed.jsonl');
const TOUCH_FILE = path.join(PET_DIR, 'touch.json');

const CONFIG_DEFAULTS = {
  enabled: true,
  scale: 1,            // 0.6 ~ 1.6
  pos: { x: -1, y: 90 },               // 悬浮球自由落点（x=-1=首次：贴右侧居上）
  bubbleMs: 6000,      // 气泡停留毫秒
  quietStart: '23:00',
  quietEnd: '08:00',
  locked: false,         // 锁定：点击穿透（越过她点界面），但她继续动画与漫游
  roam: true,            // family 式屏幕漫游：她自己在屏幕上溜达
  randomActions: true,   // family 式随机动作：发呆一会儿自己打个盹/吃白饭/转圈
  packId: '',            // 使用的宠物包（空=自动选第一个；都没有=内置 SVG 小鲸鱼）
  roamFreqSec: 60,       // 漫游频率：多少秒一次（0=关）
  mutterEnabled: true,   // family 式碎碎念：隔一会儿冒一句带颜文字的气泡
  workAnim: false,       // 干活时切「写代码」动画（跟随 agent 运行状态，默认关）
  idleActFreqSec: 30,   // 待机随机小动作的间隔秒数（0=关；和漫游互斥，漫游优先）
  runFreqSec: 15,        // 跑步（边边移动）的间隔秒数（0=关）
  roamPrepSec: 2,        // 移动前先播几秒「准备动作」（这段不位移，播完才开跑）
  mutterFreqSec: 30,    // 碎碎念频率：0=关
};

function readJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
}
function atomicWrite(p, text) {
  try { fs.mkdirSync(path.dirname(p), { recursive: true }); } catch { /* ignore */ }
  const tmp = p + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, p);
}

// ⚠️ 读回时**必须覆盖全部字段**：以前只解析了 enabled/scale/pos/bubbleMs/安静时段这几项，
// 其余（roam / roamFreqSec / mutterFreqSec / idleActFreqSec / workAnim / locked / packId…）
// 保存进了文件、读回来却还是默认值 —— 症状是设置页的滑条一松手就弹回原位。
const RANGE = {
  scale: [0.6, 1.6],
  bubbleMs: [2000, 30000],
  roamFreqSec: [0, 3600],
  runFreqSec: [0, 3600],
  roamPrepSec: [0, 8],
  mutterFreqSec: [0, 3600],
  idleActFreqSec: [0, 3600],
};
const STRING_KEYS = ['packId', 'quietStart', 'quietEnd'];
const BOOL_KEYS = ['enabled', 'locked', 'roam', 'randomActions', 'mutterEnabled', 'workAnim'];

export function getPetConfig() {
  const c = readJson(CONFIG_FILE, null);
  const out = { ...CONFIG_DEFAULTS };
  if (!c || typeof c !== 'object') return out;
  for (const k of BOOL_KEYS) if (typeof c[k] === 'boolean') out[k] = c[k];
  for (const k of STRING_KEYS) if (typeof c[k] === 'string') out[k] = c[k];
  for (const k of Object.keys(RANGE)) {
    if (Number.isFinite(Number(c[k]))) out[k] = Math.max(RANGE[k][0], Math.min(RANGE[k][1], Number(c[k])));
  }
  if (c.pos && typeof c.pos === 'object') {
    var px = Number(c.pos.x), py = Number(c.pos.y);
    if (Number.isFinite(px) && Number.isFinite(py)) out.pos = { x: Math.round(px), y: Math.round(py) };
    else out.pos = { side: c.pos.side === 'left' ? 'left' : 'right', offset: Math.max(0, Math.min(9999, Number(c.pos.offset) || 0)) };
  }
  if (out.packId) out.packId = String(out.packId).replace(/[/\\]/g, '').slice(0, 64);
  return out;
}

export function savePetConfig(patch) {
  const cur = getPetConfig();
  const next = { ...cur };
  if (patch && typeof patch.enabled === 'boolean') next.enabled = patch.enabled;
  if (patch && Number.isFinite(Number(patch.scale))) next.scale = Math.max(0.6, Math.min(1.6, Number(patch.scale)));
  if (patch && patch.pos && typeof patch.pos === 'object') {
    var px = Number(patch.pos.x), py = Number(patch.pos.y);
    if (Number.isFinite(px) && Number.isFinite(py)) {
      // 前端拖完存的是绝对坐标 —— 以前这里只认 side/offset，x/y 被丢掉，
      // 下一次 render 读到 pos.x undefined 就"回到默认位置"。
      next.pos = { x: Math.max(0, Math.min(9999, Math.round(px))), y: Math.max(0, Math.min(9999, Math.round(py))) };
    } else {
      next.pos = {
        side: patch.pos.side === 'left' ? 'left' : 'right',
        offset: Math.max(0, Math.min(9999, Number(patch.pos.offset) || 150)),
      };
    }
  }
  if (patch && Number.isFinite(Number(patch.bubbleMs))) next.bubbleMs = Math.max(2000, Math.min(30000, Number(patch.bubbleMs)));
  if (patch && typeof patch.quietStart === 'string') next.quietStart = patch.quietStart.slice(0, 5);
  if (patch && typeof patch.quietEnd === 'string') next.quietEnd = patch.quietEnd.slice(0, 5);
  if (patch && typeof patch.roam === 'boolean') next.roam = patch.roam;
  if (patch && typeof patch.randomActions === 'boolean') next.randomActions = patch.randomActions;
  if (patch && typeof patch.packId === 'string') next.packId = patch.packId.replace(/[/\\]/g, '').slice(0, 64);
  if (patch && typeof patch.locked === 'boolean') next.locked = patch.locked;
  if (patch && Number.isFinite(Number(patch.roamFreqSec))) next.roamFreqSec = Math.max(0, Math.min(3600, Number(patch.roamFreqSec)));
  if (patch && typeof patch.mutterEnabled === 'boolean') next.mutterEnabled = patch.mutterEnabled;
  if (patch && typeof patch.workAnim === 'boolean') next.workAnim = patch.workAnim;
  if (patch && Number.isFinite(Number(patch.idleActFreqSec))) next.idleActFreqSec = Math.max(0, Math.min(3600, Number(patch.idleActFreqSec)));
  if (patch && Number.isFinite(Number(patch.runFreqSec))) next.runFreqSec = Math.max(0, Math.min(3600, Number(patch.runFreqSec)));
  if (patch && Number.isFinite(Number(patch.roamPrepSec))) next.roamPrepSec = Math.max(0, Math.min(8, Number(patch.roamPrepSec)));
  if (patch && Number.isFinite(Number(patch.mutterFreqSec))) next.mutterFreqSec = Math.max(0, Math.min(3600, Number(patch.mutterFreqSec)));
  if (patch && patch.pos && typeof patch.pos === 'object') {
    if (Number.isFinite(Number(patch.pos.x))) next.pos.x = Math.max(0, Math.min(9999, Number(patch.pos.x)));
    if (Number.isFinite(Number(patch.pos.y))) next.pos.y = Math.max(0, Math.min(9999, Number(patch.pos.y)));
  }
  atomicWrite(CONFIG_FILE, JSON.stringify(next, null, 2));
  return { ok: true, config: next };
}

// ── 气泡流 ──
function appendFeed(entry) {
  try {
    fs.mkdirSync(PET_DIR, { recursive: true });
    fs.appendFileSync(FEED_FILE, JSON.stringify({ t: Date.now(), ...entry }) + '\n', 'utf8');
  } catch { /* ignore */ }
}

let feedSeq = 0;
export function feedCount() {
  try {
    const lines = fs.readFileSync(FEED_FILE, 'utf8').trim().split('\n').filter(Boolean);
    feedSeq = lines.length;
    return feedSeq;
  } catch { return 0; }
}

/** 读气泡流：after 之后的新条目（客户端轮询增量） */
export function readFeed(after = 0, limit = 5) {
  try {
    const lines = fs.readFileSync(FEED_FILE, 'utf8').trim().split('\n').filter(Boolean);
    const idx = Math.max(0, after);
    return { total: lines.length, items: lines.slice(idx, idx + limit).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean) };
  } catch { return { total: 0, items: [] }; }
}

/** 推一条气泡（宿主/工具调用） */
export function pushBubble(text, kind = 'say') {
  const t = String(text || '').trim().slice(0, 120);
  if (!t) return { ok: false, error: '气泡内容不能为空' };
  appendFeed({ kind, text: t });
  return { ok: true, text: t };
}

/** 心潮波动时同步一条轻气泡（index.js 在 heart 判定后调用） */
export function pushMoodBubble(mood, label) {
  appendFeed({ kind: 'mood', mood: Math.round(mood), text: label || '' });
}

// ── 摸摸（每日递减收益，借鉴 lulu23316 的互动上限） ──
const TOUCH_MULTIPLIERS = [1, 0.7, 0.4, 0.2, 0.05];
function todayKey() { return new Date().toISOString().slice(0, 10); }

export function petTouch() {
  const st = readJson(TOUCH_FILE, { date: '', count: 0 });
  const t = todayKey();
  if (st.date !== t) { st.date = t; st.count = 0; }
  const n = st.count;
  if (n >= TOUCH_MULTIPLIERS.length) {
    return { ok: false, text: '今天摸够了，再摸就要起茧子了…（明天再来）', count: n, mult: 0 };
  }
  st.count += 1;
  atomicWrite(TOUCH_FILE, JSON.stringify(st, null, 2));
  const mult = TOUCH_MULTIPLIERS[n];
  return { ok: true, count: st.count, mult, text: `被摸了（今天第 ${st.count} 次）`, shifts: { 踏实: Math.round(3 * mult), 甜蜜: Math.round(2 * mult) }, moodDelta: +(1 * mult).toFixed(1) };
}

export function petStats() {
  const cfg = getPetConfig();
  const st = readJson(TOUCH_FILE, { date: '', count: 0 });
  const touchedToday = st.date === todayKey() ? st.count : 0;
  return { config: cfg, touchedToday, touchMultipliersLeft: Math.max(0, TOUCH_MULTIPLIERS.length - touchedToday), feedTotal: feedCount() };
}

// ── Codex 兼容宠物包（借鉴 dsh-pet 的零转换复用） ──
// 目录约定同 dsh-pet：~/.codex/pets 与 $DSH_HOME/pets 下，每个宠物一个文件夹：
//   pet.json（含 sprite 图集行映射与帧参数）+ spritesheet.webp
// 宿主只负责把包转交给浏览器半侧渲染（安卓 WebView 内即可显示，无需任何桌面依赖）。
// 插件自带形象包（family 素材：VP9-alpha webm，随包分发，开箱即用）
const BUNDLED_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');

export function listPetPacks() {
  const dirs = [
    BUNDLED_DIR,
    path.join(HOME, 'pets'),
    path.join(os.homedir(), '.codex', 'pets'),
  ];
  const out = [];
  for (const dir of dirs) {
    try {
      for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!d.isDirectory()) continue;
        const pj = path.join(dir, d.name, 'pet.json');
        if (!fs.existsSync(pj)) continue;
        try {
          const meta = JSON.parse(fs.readFileSync(pj, 'utf8'));
          out.push({
            id: d.name,
            dir: path.join(dir, d.name),
            meta,
            sprite: fs.existsSync(path.join(dir, d.name, 'spritesheet.webp')) ? 'spritesheet.webp' : null,
          });
        } catch { /* skip bad json */ }
      }
    } catch { /* dir missing */ }
  }
  return out;
}

export function getPetPack(id) {
  const found = listPetPacks().find((p) => p.id === String(id || '').replace(/[/\\]/g, ''));
  if (!found) return null;
  return { id: found.id, dir: found.dir, meta: found.meta, spriteFile: found.sprite ? path.join(found.dir, found.sprite) : null };
}

export function readPetSprite(id) {
  const pack = getPetPack(id);
  if (!pack || !pack.spriteFile) return null;
  try { return fs.readFileSync(pack.spriteFile); } catch { return null; }
}

export function resolveActivePack(cfg) {
  const packs = listPetPacks();
  if (cfg.packId) {
    const hit = packs.find((p) => p.id === cfg.packId);
    if (hit) return hit.id;
  }
  return packs[0]?.id || null;
}

/** 宠物包里的媒体文件（webm 动画 / spritesheet），防目录穿越。 */
export function readPetMedia(packId, file) {
  const pack = getPetPack(packId);
  if (!pack || !pack.dir) return null;
  const name = String(file || '').replace(/[/\\]/g, '');
  if (!/\.(webm|png|webp|gif)$/i.test(name)) return null;
  try {
    const buf = fs.readFileSync(path.join(pack.dir, name));
    const type = /\.webm$/i.test(name) ? 'video/webm' : /\.png$/i.test(name) ? 'image/png' : /\.webp$/i.test(name) ? 'image/webp' : 'image/gif';
    return { buf, type };
  } catch { return null; }
}

/** 包的动作清单（pet.json 里的 actions: [{id,label,webm?}]，没有就 []） */
export function packActions(packId) {
  const pack = getPetPack(packId);
  const acts = pack && Array.isArray(pack.meta?.actions) ? pack.meta.actions : [];
  return acts.filter((a) => a && a.id).slice(0, 20).map((a) => ({ id: String(a.id), label: String(a.label || a.id), webm: a.webm ? String(a.webm) : '' }));
}
