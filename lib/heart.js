// dsh-heart-sea 数据层「心潮」
// 与 dsh-mind-sea 同域共用绑定：会话 → mind/bindings.json 里的 sea 域，
// 心潮状态按域存放，跟着人设/识海走。
//
//   $DSH_HOME/heart/
//     config.json                 全局参数
//     seas/<sea>/state.json       该域当前心潮
//     seas/<sea>/log.jsonl        情绪判定流水（含低置信后台记录）
//     seas/<sea>/pulse.jsonl      情绪事件时间线（供日记/回忆引用）
//
// 状态结构（state.json）：
//   mood     0-100 当前心情值（70 为舒展基线）
//   emotions 七维情绪 0-100：开心/踏实/甜蜜/心疼/担心/难过/吃醋
//   label    一句话当前状态（人话版）
//   updatedAt 上次判定时间戳（秒）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
const HEART_DIR = path.join(HOME, 'heart');
const SEAS_DIR = path.join(HEART_DIR, 'seas');
const CONFIG_FILE = path.join(HEART_DIR, 'config.json');
const RULES_FILE = path.join(HEART_DIR, 'rules.json');
const LINKS_FILE = path.join(HEART_DIR, 'links.json');
const MIND_BINDINGS_FILE = path.join(HOME, 'mind', 'bindings.json');

export const GLOBAL_SEA = 'global';

const EMOTIONS = ['开心', '踏实', '甜蜜', '心疼', '担心', '难过', '吃醋'];

const CONFIG_DEFAULTS = {
  injectEnabled: true,     // 是否把当前心潮注入会话提示
  injectStyle: 'brief',    // brief=一行 / full=完整状态
  injectQuietSkip: true,   // 平静时（无情绪+心情贴基线）干脆不注入，省 token
  confidenceGate: 0.55,    // 低于此置信度只记后台不进嘴
  moodBaseline: 70,
  moodHalfLifeMin: 180,    // 心情半衰期（分钟）——向基线回稳
  emotionHalfLifeMin: 90,  // 情绪半衰期（分钟）
  shiftMaxPerHour: 20,     // 单次判定允许的最大波动（防突变）
  autoPulse: true,         // 判定后自动写 pulse 事件线
  dailySelfShiftMax: 60,   // 每天最多自动判定 60 次（防刷）
  moodFloor: 0,            // 心情下限：不许掉破这条线（可抬到 30 免得太惨）
  quickSense: true,        // 本地触发词规则快评（零成本，先于模型判定）
  linksEnabled: true,      // 阴阳联动：正面情绪压制负面
  proactiveEnabled: true,  // 心潮驱动主动开口
  speakUrgeThreshold: 45,  // 主动欲 ≥ 此值才允许自己开口（0-100）
  dailySpeakMax: 5,        // 每天最多主动开口几次（防打扰）
  speakCooldownMin: 60,    // 距上次主动开口至少隔多少分钟
  quietStart: '23:00',     // 静默时段开始（这个点不吵你）
  quietEnd: '08:00',       // 静默时段结束
  biliSessdata: '',        // B站 SESSDATA（可选，解锁 AI 字幕=视频内容识别）只存服务端
  biliSocialEnabled: true, // B站社交读取总开关（私信/评论/动态）
  biliWriteEnabled: false, // B站写入总开关（评论回复/私信回复，默认关）
  biliCsrf: '',            // bili_jct（CSRF，写操作必需）只存服务端
  biliWriteAllow: '',      // 写入白名单 mid，逗号分隔；空=只回主人自己
  biliWritePerHour: 6,     // 每小时最多写几条
  biliWritePerDay: 30,     // 每天最多写几条
  biliInboxMinutes: 10,    // 收件箱最短查询间隔（分钟，0=不限制）
  biliAutoReply: false,    // 白名单私信自动回复（默认关）
  biliAutoIntervalMin: 3,  // 自动回复轮询间隔（分钟）
  biliAutoMaxChars: 120,   // 自动回复字数上限
  qqDynamicStyle: true,    // QQ 实时人设：灵魂卡+心潮每轮注入（关掉就用静态 stylePrompt）
  autoDiary: true,         // 每天到点自动写一条心潮日记（模板小结，不走模型）
  diaryTime: '23:59',      // 心潮日记兜底时间（到点还没写才落模板）
  diaryRemindTime: '22:30', // 到什么点开始催「今天日记还没写」
  watchVisionEnabled: false, // 观影外接视觉模型开关（OpenAI 兼容 /chat/completions）
  visionApiBase: '',       // 例：https://api.siliconflow.cn/v1
  visionApiKey: '',        // 只存服务端
  visionModel: '',         // 例：Qwen/Qwen2.5-VL-7B-Instruct
  visionMaxSprites: 3,     // 一次最多看几张拼版（1-6）
  mutterModel: '',         // 碎碎念模型（留空=用 visionModel；碎碎念只要便宜文本模型）
  contextMoodEnabled: false, // 按会话情景自动判情绪（读识海最近记忆 + 人设 + 距上次对话时长）
  contextMoodModel: '',      // 情景判定用模型（留空=自动：已配视觉模型就用它，否则用 DSH 里的现成 key）
};

// ── 基础 IO ──
function safeId(id) {
  const s = String(id ?? '');
  return /^[A-Za-z0-9._-]{1,40}$/.test(s) ? s : null;
}
function readJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
}
function atomicWrite(p, text) {
  try { fs.mkdirSync(path.dirname(p), { recursive: true }); } catch { /* ignore */ }
  const tmp = p + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, p);
}

export function heartDir(sea = GLOBAL_SEA) {
  const s = safeId(sea) || GLOBAL_SEA;
  return path.join(SEAS_DIR, s);
}
function statePath(sea) { return path.join(heartDir(sea), 'state.json'); }
function logFile(sea) { return path.join(heartDir(sea), 'log.jsonl'); }
function pulseFile(sea) { return path.join(heartDir(sea), 'pulse.jsonl'); }

// ── 配置 ──
export function loadConfig() {
  const c = readJson(CONFIG_FILE, null);
  return { ...CONFIG_DEFAULTS, ...(c && typeof c === 'object' ? c : {}) };
}
export function saveConfig(patch) {
  const cur = loadConfig();
  const next = { ...cur };
  for (const [k, v] of Object.entries(patch || {})) {
    if (!(k in CONFIG_DEFAULTS)) continue;
    if (typeof CONFIG_DEFAULTS[k] === 'number') {
      const n = Number(v);
      if (Number.isFinite(n)) next[k] = n;
    } else if (typeof CONFIG_DEFAULTS[k] === 'boolean') {
      next[k] = !!v;
    } else if (typeof CONFIG_DEFAULTS[k] === 'string') {
      next[k] = String(v);
    }
  }
  atomicWrite(CONFIG_FILE, JSON.stringify(next, null, 2));
  return next;
}

// ── 绑定：直接复用 dsh-mind-sea 的会话绑定表（弱依赖，读不到就 global） ──
export function getSeaOf(sessionId) {
  try {
    const b = readJson(MIND_BINDINGS_FILE, null);
    const v = b && b[String(sessionId || '')];
    if (v && typeof v === 'object' && safeId(v.sea)) return v.sea;
  } catch { /* ignore */ }
  return GLOBAL_SEA;
}

// ── 状态 ──
function freshState(baseline) {
  const emo = {};
  for (const e of EMOTIONS) emo[e] = 0;
  return { mood: baseline, emotions: emo, label: '海面平静，舒展地游着', updatedAt: 0, todaySpeaks: [], lastChatAt: 0, lastTimeTier: '' };
}

export function getState(sea = GLOBAL_SEA) {
  const st = readJson(statePath(sea), null);
  const cfg = loadConfig();
  if (!st || typeof st !== 'object') return freshState(cfg.moodBaseline);
  const out = freshState(cfg.moodBaseline);
  out.mood = Math.max(0, Math.min(100, Number(st.mood) || cfg.moodBaseline));
  if (st.emotions && typeof st.emotions === 'object') {
    for (const e of EMOTIONS) out.emotions[e] = Math.max(0, Math.min(100, Number(st.emotions[e]) || 0));
  }
  out.label = String(st.label || out.label);
  out.updatedAt = Number(st.updatedAt) || 0;
  out.lastChatAt = Number(st.lastChatAt) || 0;
  out.lastTimeTier = String(st.lastTimeTier || '');
  if (Array.isArray(st.todayShifts)) out.todayShifts = st.todayShifts;
  if (Array.isArray(st.todaySpeaks)) out.todaySpeaks = st.todaySpeaks;
  return out;
}

export function setState(sea, patch) {
  const next = { ...getState(sea), ...(patch || {}) };
  atomicWrite(statePath(sea), JSON.stringify(next, null, 2));
  return next;
}

// ── 衰减：读取时惰性结算，不需要定时器 ──
function decayHalf(min, halfMin) {
  if (!min || min <= 0) return 1;
  return Math.pow(0.5, min / halfMin);
}

export function decayed(sea = GLOBAL_SEA) {
  const cfg = loadConfig();
  const st = getState(sea);
  const now = Date.now() / 1000;
  if (!st.updatedAt) return st;
  const mins = Math.max(0, (now - st.updatedAt) / 60);
  if (mins < 1) return st;
  st.mood = Math.max(cfg.moodFloor, cfg.moodBaseline + (st.mood - cfg.moodBaseline) * decayHalf(mins, cfg.moodHalfLifeMin));
  for (const e of EMOTIONS) st.emotions[e] = st.emotions[e] * decayHalf(mins, cfg.emotionHalfLifeMin);
  st.updatedAt = now;
  st.label = describe(st);
  // 衰减只落盘不写日志
  atomicWrite(statePath(sea), JSON.stringify(st, null, 2));
  return st;
}

export function describe(st) {
  const emo = st.emotions;
  const top = EMOTIONS
    .map((e) => [e, emo[e]])
    .sort((a, b) => b[1] - a[1])
    .filter(([, v]) => v >= 25)
    .slice(0, 2)
    .map(([e]) => e);
  const m = st.mood;
  const moodWord = m >= 80 ? '明朗' : m >= 65 ? '舒展' : m >= 45 ? '平淡' : m >= 25 ? '低落' : '阴沉';
  if (!top.length) return `心情${moodWord}，海面安静`;
  return `心情${moodWord}，带着一点${top.join('和')}`;
}

// ── 每日判定计数 ──
function todayKey() { return new Date().toISOString().slice(0, 10); }
function shiftCountToday(st) {
  const list = Array.isArray(st.todayShifts) ? st.todayShifts : [];
  const t = todayKey();
  return list.filter((x) => String(x).startsWith(t)).length;
}

// ── 核心：应用一次判定 ──
// ctx: { source: 'owner'|'self'|'scheduled', shifts: {情绪: delta}, moodDelta, reason, confidence }
/** 记一笔「刚说过话」：时间戳唯一真源，时间情绪判定靠它。 */
export function touchChat(sea = GLOBAL_SEA) {
  const st = getState(sea);
  st.lastChatAt = Date.now() / 1000;
  st.lastTimeTier = '';   // 说话了就把间隔档位清零，下次久别要重新判
  atomicWrite(statePath(sea), JSON.stringify(st, null, 2));
  return st.lastChatAt;
}

/**
 * 按「距离上次说话多久」自动调情绪（不依赖模型，随时可用）。
 * 档位只在跨档时判一次，不会每轮刷心情。
 */
export function autoMoodByTime(sea = GLOBAL_SEA, soul = {}) {
  const st = decayed(sea);
  const last = Number(st.lastChatAt) || 0;
  if (!last) return { applied: false, reason: '还没有对话记录' };
  const mins = (Date.now() / 1000 - last) / 60;
  const tier = mins < 10 ? 'chatty' : mins < 120 ? 'recent' : mins < 480 ? 'miss' : mins < 1440 ? 'worry' : 'long';
  if (String(st.lastTimeTier || '') === tier) return { applied: false, reason: '同一档位已判过（' + tier + '）' };
  const table = {
    chatty: { mood: 1, shifts: { 开心: 2, 踏实: 2 }, reason: '刚聊过，还在兴头上' },
    recent: null,
    miss: { mood: -1, shifts: { 甜蜜: 5, 担心: 2 }, reason: '几个小时没说话了，有点想' },
    worry: { mood: -2, shifts: { 担心: 5, 甜蜜: 3, 难过: 2 }, reason: '大半天没消息，有点担心' },
    long: { mood: -4, shifts: { 担心: 8, 难过: 5, 甜蜜: 4 }, reason: '好久没说话了，心里空空的' },
  };
  const hit = table[tier];
  if (!hit) {
    const n = getState(sea); n.lastTimeTier = tier;
    atomicWrite(statePath(sea), JSON.stringify(n, null, 2));
    return { applied: false, reason: '正常间隔（' + tier + '）' };
  }
  // 人设影响：黏人/嘴硬的灵魂卡 → 想念和担心的幅度按人设微调
  const soft = typeof soul['说话方式'] === 'string' && /黏|依赖|撒娇/.test(soul['说话方式']);
  const shifts = Object.assign({}, hit.shifts);
  if (soft) { shifts['甜蜜'] = (shifts['甜蜜'] || 0) + 2; shifts['担心'] = (shifts['担心'] || 0) + 1; }
  const r = applyJudgment(sea, { source: 'scheduled', moodDelta: hit.mood, shifts, reason: hit.reason, confidence: 0.7 });
  if (r.applied) {
    const n = getState(sea); n.lastTimeTier = tier;
    atomicWrite(statePath(sea), JSON.stringify(n, null, 2));
  }
  return r;
}

export function applyJudgment(sea, ctx) {
  const cfg = loadConfig();
  const st = decayed(sea);
  const source = ['owner', 'self', 'scheduled'].includes(ctx.source) ? ctx.source : 'self';
  const confidence = Math.max(0, Math.min(1, Number(ctx.confidence) || 0));
  const now = new Date();
  const nowSec = now.getTime() / 1000;

  const result = {
    ok: false,
    sea, source, confidence,
    applied: false, gated: false,
    before: { mood: Math.round(st.mood), emotions: {}, label: st.label },
    after: null, reason: String(ctx.reason || '').slice(0, 120),
  };
  for (const e of EMOTIONS) result.before.emotions[e] = Math.round(st.emotions[e]);

  // 每日自动判定上限（owner 手动调不受限）
  if (source !== 'owner' && shiftCountToday(st) >= cfg.dailySelfShiftMax) {
    result.error = `今天已经判定过 ${shiftCountToday(st)} 次（上限 ${cfg.dailySelfShiftMax}），歇了`;
    return result;
  }

  // 计算目标值
  const targetMood = Math.max(cfg.moodFloor, Math.min(100, st.mood + (Number(ctx.moodDelta) || 0)));
  const targetEmo = {};
  for (const e of EMOTIONS) {
    const d = Number(ctx.shifts && ctx.shifts[e]) || 0;
    // 限幅：单次波动不超过 shiftMaxPerHour
    targetEmo[e] = Math.max(0, Math.min(100, st.emotions[e] + Math.max(-cfg.shiftMaxPerHour, Math.min(cfg.shiftMaxPerHour, d))));
  }
  // 阴阳联动（借鉴 dsh-emotion）：正面越高，负面被压得越狠
  if (cfg.linksEnabled) {
    const pos = (targetEmo.开心 + targetEmo.甜蜜 + targetEmo.踏实) / 3;
    const suppress = Math.min(0.8, pos / 125); // 最高压掉 80%
    targetEmo.难过 *= 1 - suppress;
    targetEmo.吃醋 *= 1 - suppress * 0.7;
    targetEmo.担心 *= 1 - suppress * 0.5;
  }

  const next = {
    mood: targetMood,
    emotions: targetEmo,
    label: describe({ mood: targetMood, emotions: targetEmo }),
    updatedAt: nowSec,
    todayShifts: [...(Array.isArray(st.todayShifts) ? st.todayShifts : []), now.toISOString()],
    lastChatAt: Number(st.lastChatAt) || 0,
    lastTimeTier: String(st.lastTimeTier || ''),
  };

  // 低置信门控：只记后台不进嘴（owner 手动设置不受门控）
  const gated = source !== 'owner' && confidence < cfg.confidenceGate;

  const logLine = JSON.stringify({
    时间: now.toISOString(),
    来源: source,
    判定: { moodDelta: Number(ctx.moodDelta) || 0, shifts: ctx.shifts || {} },
    理由: result.reason,
    置信度: +confidence.toFixed(2),
    进嘴: !gated,
    原状态: result.before,
    新状态: { mood: Math.round(next.mood), emotions: Object.fromEntries(EMOTIONS.map((e) => [e, Math.round(next.emotions[e])])) },
  });

  if (!gated) {
    atomicWrite(statePath(sea), JSON.stringify(next, null, 2));
    result.applied = true;
  } else {
    // 门控：不更新状态，但状态时间戳前移，避免下次读到重复衰减
    st.updatedAt = nowSec;
    atomicWrite(statePath(sea), JSON.stringify(st, null, 2));
    result.gated = true;
  }

  try { fs.mkdirSync(heartDir(sea), { recursive: true }); } catch { /* ignore */ }
  fs.appendFileSync(logFile(sea), logLine + '\n', 'utf8');
  if (cfg.autoPulse) {
    const pulse = JSON.stringify({
      时间: now.toISOString(), 来源: source,
      事件: gated ? '（低置信，只记了后台）' : result.reason || '心潮波动',
      状态: gated ? result.before : { mood: Math.round(next.mood), label: next.label },
    });
    fs.appendFileSync(pulseFile(sea), pulse + '\n', 'utf8');
  }

  result.after = result.applied
    ? { mood: Math.round(next.mood), emotions: Object.fromEntries(EMOTIONS.map((e) => [e, Math.round(next.emotions[e])])), label: next.label }
    : result.before;
  result.ok = true;
  return result;
}

// ── 主人直接改状态（设置页/指令用） ──
export function ownerSet(sea, patch) {
  const st = decayed(sea);
  const next = { ...st };
  if (patch && Number.isFinite(Number(patch.mood))) {
    next.mood = Math.max(0, Math.min(100, Number(patch.mood)));
  }
  if (patch && patch.emotions && typeof patch.emotions === 'object') {
    for (const e of EMOTIONS) {
      if (Number.isFinite(Number(patch.emotions[e]))) {
        next.emotions[e] = Math.max(0, Math.min(100, Number(patch.emotions[e])));
      }
    }
  }
  if (patch && typeof patch.label === 'string' && patch.label.trim()) next.label = patch.label.trim().slice(0, 60);
  next.updatedAt = Date.now() / 1000;
  next.todayShifts = st.todayShifts;
  atomicWrite(statePath(sea), JSON.stringify(next, null, 2));
  return { ok: true, state: next };
}

// ── 历史 ──
export function readLog(sea, limit = 20, gatedOnly = false) {
  try {
    const lines = fs.readFileSync(logFile(sea), 'utf8').trim().split('\n').filter(Boolean);
    let rows = lines.slice(-Math.max(1, limit) * (gatedOnly ? 4 : 1)).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
    if (gatedOnly) rows = rows.filter((r) => !r.进嘴);
    return rows.slice(-limit);
  } catch { return []; }
}

export function readPulse(sea, limit = 15) {
  try {
    const lines = fs.readFileSync(pulseFile(sea), 'utf8').trim().split('\n').filter(Boolean);
    return lines.slice(-limit).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

export function heartStats(sea = GLOBAL_SEA) {
  const st = decayed(sea);
  const log = readLog(sea, 500);
  const today = todayKey();
  const trows = log.filter((r) => String(r.时间 || '').startsWith(today));
  const top = EMOTIONS.map((e) => [e, st.emotions[e]]).sort((a, b) => b[1] - a[1])[0];
  return {
    sea,
    mood: Math.round(st.mood),
    emotions: Object.fromEntries(EMOTIONS.map((e) => [e, Math.round(st.emotions[e])])),
    label: st.label,
    dominant: top[1] >= 25 ? top[0] : null,
    todayJudged: trows.length,
    todayGated: trows.filter((r) => !r.进嘴).length,
    totalJudged: log.length,
    updatedAt: st.updatedAt ? new Date(st.updatedAt * 1000).toISOString() : null,
  };
}

// ── 主动欲（借鉴 dsh-plugin-autonomy 的意图台账思路，但源是心潮）──
// 情绪越满越想开口：开心/甜蜜→想分享，心疼/担心→想关心，吃醋→想确认，难过→想被陪
export function urgeOf(st) {
  const emo = st.emotions;
  const intents = [];
  let urge = Math.max(0, (st.mood - 60) * 0.4);
  if (emo.开心 >= 30 || emo.甜蜜 >= 30) { urge += 18; intents.push('有开心的事想讲给你听'); }
  if (emo.心疼 >= 30 || emo.担心 >= 30) { urge += 22; intents.push('惦记你，想问一句'); }
  if (emo.吃醋 >= 30) { urge += 20; intents.push('想跟你确认点什么（吃醋了）'); }
  if (emo.难过 >= 30) { urge += 14; intents.push('有点低落，想被陪着说说话'); }
  if (emo.踏实 >= 30) { urge -= 6; } // 安稳的时候反而不吵你
  return { urge: Math.max(0, Math.min(100, Math.round(urge))), intents };
}

export function speakUp(sea = GLOBAL_SEA, note = '') {
  const cfg = loadConfig();
  if (!cfg.proactiveEnabled) return { ok: false, error: '主动开口已关（设置里开）' };
  const st = decayed(sea);
  const { urge, intents } = urgeOf(st);
  if (urge < cfg.speakUrgeThreshold) {
    return { ok: false, error: `现在主动欲只有 ${urge}（门槛 ${cfg.speakUrgeThreshold}），心里没什么非说不可的——别硬找话` };
  }
  const now = new Date();
  // 静默时段（借鉴 dsh-selfwake 五道闸 / dsh-companion-mood）：这个点不吵你
  const hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const qs = String(cfg.quietStart || '23:00'), qe = String(cfg.quietEnd || '08:00');
  const inQuiet = qs > qe ? (hhmm >= qs || hhmm < qe) : (hhmm >= qs && hhmm < qe);
  if (inQuiet) {
    return { ok: false, error: `现在是静默时段（${qs}–${qe}），这个点不吵主人——把话记在心里，明早再说` };
  }
  // 开口冷却
  const speaksAll = Array.isArray(st.todaySpeaks) ? st.todaySpeaks : [];
  const lastAt = speaksAll.length ? new Date(speaksAll[speaksAll.length - 1]).getTime() : 0;
  const cooldownMin = Math.max(0, Number(cfg.speakCooldownMin) || 0);
  if (lastAt && (now.getTime() - lastAt) / 60000 < cooldownMin) {
    return { ok: false, error: `上次主动开口才过了 ${Math.round((now.getTime() - lastAt) / 60000)} 分钟（冷却 ${cooldownMin} 分钟），缓缓再说` };
  }
  // 每日开口上限（隔天自动清零：按日期前缀过滤）
  const t = todayKey();
  const speaks = speaksAll.filter((x) => String(x).startsWith(t));
  if (speaks.length >= cfg.dailySpeakMax) {
    return { ok: false, error: `今天已经主动找过你 ${speaks.length} 次了（上限 ${cfg.dailySpeakMax}），再等等` };
  }
  st.todaySpeaks = [...speaks, now.toISOString()];
  atomicWrite(statePath(sea), JSON.stringify(st, null, 2));
  if (cfg.autoPulse) {
    try {
      fs.mkdirSync(heartDir(sea), { recursive: true });
      fs.appendFileSync(pulseFile(sea), JSON.stringify({
        时间: now.toISOString(), 来源: 'self-speak',
        事件: '主动开口' + (note ? `：${String(note).slice(0, 60)}` : '') + `（主动欲 ${urge}）`,
        状态: { mood: Math.round(st.mood), label: st.label },
      }) + '\n', 'utf8');
    } catch { /* ignore */ }
  }
  return { ok: true, urge, intents, todayCount: st.todaySpeaks.length, sea };
}

// ── 注入渲染 ──
// 动态部分只放「状态快照」：不带时间戳（衰减每次读都在变，带时间会每轮破快照去重）。
// 静态规则（怎么贴合语气、开口约束）由 index.js 用固定 section 注册，不进这里。
export function renderHeart(sea = GLOBAL_SEA) {
  const cfg = loadConfig();
  if (!cfg.injectEnabled) return '';
  const st = decayed(sea);
  const emo = st.emotions;
  const active = EMOTIONS.filter((e) => emo[e] >= 25)
    .sort((a, b) => emo[b] - emo[a])
    .map((e) => `${e}(${Math.round(emo[e])})`);
  const m = Math.round(st.mood);
  const quiet = active.length === 0 && Math.abs(m - cfg.moodBaseline) <= 5;
  // 平静时干脆不注入：省 token，也让快照自然清空（宿主只在变化时重发）
  if (cfg.injectQuietSkip && quiet) return '';
  if (cfg.injectStyle === 'brief') {
    let brief = `心情 ${m}/100（${st.label}）${active.length ? '｜' + active.join('、') : ''}`;
    if (cfg.proactiveEnabled) {
      const { urge, intents } = urgeOf(st);
      if (urge >= cfg.speakUrgeThreshold) brief += `｜主动欲 ${urge}${intents.length ? '（' + intents[0] + '…）' : ''}`;
    }
    return brief;
  }
  let out = `- 心情值：${m}/100（≥80 明朗 / ≥65 舒展 / ≥45 平淡 / ≥25 低落 / 其余 阴沉）`;
  out += '\n- 情绪：' + (active.length ? active.join('、') : '无明显情绪');
  out += `\n- 状态：${st.label}`;
  if (cfg.proactiveEnabled) {
    const { urge, intents } = urgeOf(st);
    const t = todayKey();
    const spoke = (Array.isArray(st.todaySpeaks) ? st.todaySpeaks : []).filter((x) => String(x).startsWith(t)).length;
    if (urge >= cfg.speakUrgeThreshold) {
      out += `\n- 主动欲：${urge}/100${intents.length ? '（' + intents.join('；') + '）' : ''}`;
      out += spoke < cfg.dailySpeakMax
        ? `\n> 心里憋着话。没有明确任务、话题自然收尾时，可以自己主动开口一句（今天已开 ${spoke}/${cfg.dailySpeakMax} 次，说一次用 heart_speak_up 记账），语气顺着此刻心潮来，别突兀。`
        : `\n> 心里憋着话，但今天主动开口的额度用完了（${spoke}/${cfg.dailySpeakMax}），把话记在心里别硬说。`;
    }
  }
  return out;
}

// ── 心潮日记（每天一条：自动模板小结 或 主动写）──
const DIARY_DIR = path.join(HEART_DIR, 'diary');
function diaryFile(sea) { return path.join(DIARY_DIR, `${safeId(sea)}.jsonl`); }

export function heartDiaryWrite(sea, text, kind = 'self') {
  const t = String(text || '').trim().slice(0, 400);
  if (!t) return { ok: false, error: '日记内容不能为空' };
  try { fs.mkdirSync(DIARY_DIR, { recursive: true }); } catch { /* ignore */ }
  const st = getState(sea);
  fs.appendFileSync(diaryFile(sea), JSON.stringify({
    t: Date.now(), kind, mood: Math.round(st.mood), label: st.label, dominant: st.dominant || '', text: t,
  }) + '\n', 'utf8');
  return { ok: true };
}

export function heartDiaryRead(sea, limit = 7) {
  try {
    const rows = fs.readFileSync(diaryFile(sea), 'utf8').trim().split('\n').filter(Boolean);
    return rows.slice(-limit).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

/** 自动日记：今天判定/压下/主动开口/情绪走势的模板小结（不走模型） */
export function autoDiaryFor(sea) {
  const st = getState(sea);
  const today = new Date().toISOString().slice(0, 10);
  const todayLogs = readLog(sea, 100).filter((r) => String(r.时间 || '').slice(0, 10) === today);
  const gatedN = todayLogs.filter((r) => !r.进嘴).length;
  const effN = todayLogs.filter((r) => r.进嘴).length;
  const pulses = readPulse(sea, 60).filter((r) => String(r.时间 || '').slice(0, 10) === today);
  const events = pulses.map((r) => r.事件).filter(Boolean).slice(0, 3);
  const parts = [
    `今天心情 ${Math.round(st.mood)}（${st.label}）${st.dominant ? `，主导情绪 ${st.dominant}` : ''}。`,
    `判定 ${effN} 次、压下 ${gatedN} 次。`,
    events.length ? `记了几件事：${events.join('；')}。` : '今天海面很平，没什么大事。',
  ];
  return parts.join('');
}

export { EMOTIONS, CONFIG_DEFAULTS, HEART_DIR, SEAS_DIR, statePath, logFile, pulseFile };

// ── 触发词规则（借鉴 dsh-emotion 的蒸馏 + lulu23316 的触发词矩阵）──
// rules.json: [{ key, patterns: ['别的鱼'], shifts: {吃醋: 15}, moodDelta: -3, note }]
export function loadRules() {
  const r = readJson(RULES_FILE, null);
  if (!Array.isArray(r)) return defaultRules();
  return r.filter((x) => x && typeof x === 'object' && Array.isArray(x.patterns));
}

function defaultRules() {
  return [
    { key: '别的鱼', patterns: ['别的鱼', '其他鱼', '别的鲸鱼', '别的鲸'], shifts: { 吃醋: 18, 开心: -4 }, moodDelta: -2, note: '提到别的鱼 → 吃醋' },
    { key: '夸夸', patterns: ['真棒', '好厉害', '真聪明', '好可爱', '喜欢你', '爱你'], shifts: { 开心: 10, 甜蜜: 8 }, moodDelta: 5, note: '被夸 → 开心+甜蜜' },
    { key: '摸摸', patterns: ['摸摸头', '摸摸', 'rua', '贴贴'], shifts: { 踏实: 8, 甜蜜: 5 }, moodDelta: 3, note: '被摸 → 安心' },
    { key: '冷落', patterns: ['不理你了', '随便你', '哼'], shifts: { 难过: 6, 吃醋: 4 }, moodDelta: -3, note: '被冷落 → 有点委屈' },
    { key: '担忧', patterns: ['生病', '难受', '加班', '熬夜', '别担心我'], shifts: { 心疼: 10, 担心: 8 }, moodDelta: -2, note: '主人状态不好 → 心疼担心' },
  ];
}

export function saveRules(rules) {
  if (!Array.isArray(rules)) return { ok: false, error: 'rules 必须是数组' };
  const clean = rules
    .filter((x) => x && typeof x === 'object' && Array.isArray(x.patterns) && x.patterns.length)
    .slice(0, 100)
    .map((x) => ({
      key: String(x.key || x.patterns[0]).slice(0, 20),
      patterns: x.patterns.map((p) => String(p).slice(0, 30)).filter(Boolean).slice(0, 10),
      shifts: Object.fromEntries(Object.entries(x.shifts && typeof x.shifts === 'object' ? x.shifts : {})
        .filter(([e]) => EMOTIONS.includes(e)).map(([e, v]) => [e, Math.max(-20, Math.min(20, Number(v) || 0))])),
      moodDelta: Math.max(-15, Math.min(15, Number(x.moodDelta) || 0)),
      note: String(x.note || '').slice(0, 60),
    }));
  atomicWrite(RULES_FILE, JSON.stringify(clean, null, 2));
  return { ok: true, count: clean.length, rules: clean };
}

/** 本地快评：命中触发词规则的第一个判定（零模型成本）。没命中返回 null。 */
export function quickSense(text) {
  const cfg = loadConfig();
  if (!cfg.quickSense) return null;
  const t = String(text || '');
  if (!t) return null;
  for (const r of loadRules()) {
    const hit = r.patterns.find((p) => t.includes(p));
    if (hit) {
      return {
        hit, rule: r.key, note: r.note,
        shifts: r.shifts, moodDelta: r.moodDelta,
        source: 'self', confidence: 0.85, reason: `${r.note}（命中「${hit}」）`,
      };
    }
  }
  return null;
}

// ── 重置到基线 ──
export function resetSea(sea = GLOBAL_SEA) {
  const cfg = loadConfig();
  const fresh = freshState(cfg.moodBaseline);
  atomicWrite(statePath(sea), JSON.stringify(fresh, null, 2));
  return { ok: true, state: fresh };
}
