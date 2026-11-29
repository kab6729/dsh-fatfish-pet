// dsh-fatfish-pet 观影层「大肥鱼看视频」：
// 字幕（CC 匿名 / AI 字幕带 SESSDATA）→ 官方截图帧拼版 → 外接视觉模型逐帧理解 → 写进识海。
// 识海走 dsh-mind-sea 同一份数据（$DSH_HOME/mind/seas/<sea>/mind_graph.json），
// 节点格式与其 remember() 完全兼容——本插件不自建识海，只往原识海里记。
// 借鉴（均未复制代码）：dsh-bili-eyes（故事板直出让模型像看过一样回答）、
//   dsh-bili-watch（文字优先降级链）、dsh-bilibili-video-summary（画面文字互相校正）。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { biliVideo, biliSubtitles, biliStoryboard } from './bilibili.js';

const HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
const SEAS_DIR = path.join(HOME, 'mind', 'seas');

// ── 识海写入（mind-sea 兼容层）──
function safeId(id) {
  const s = String(id ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  return s || 'global';
}
function atomicWrite(p, text) {
  try { fs.mkdirSync(path.dirname(p), { recursive: true }); } catch { /* ignore */ }
  const tmp = p + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, p);
}
function readJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
}
function graphPath(sea) { return path.join(SEAS_DIR, safeId(sea), 'mind_graph.json'); }
function baseWeight(level) { return level === 'core' ? 10 : level === 'important' ? 3 : 1; }

const LIMITS = { maxNodes: 5000, dailySelfMax: 8, edgeWeight: 0.6 };

function loadGraph(sea) {
  const g = readJson(graphPath(sea), null);
  if (!g || !Array.isArray(g.nodes)) return { version: 1, nodes: [], edges: [] };
  if (!Array.isArray(g.edges)) g.edges = [];
  return g;
}

/** 识海记忆（与 dsh-mind-sea remember() 同格式写同一份图） */
export function rememberMind(sea, text, level = 'normal', tags = [], source = 'self', raw = '') {
  const s = safeId(sea);
  const t = String(text || '').trim();
  if (!t) return { ok: false, error: 'text 不能为空' };
  const t2 = t.length > 200 ? t.slice(0, 200) : t;
  const lv = ['core', 'important', 'normal'].includes(level) ? level : 'normal';
  if (source === 'self' && lv === 'core') return { ok: false, error: '自己不能写 core（要主人确认）' };
  const g = loadGraph(s);
  if (source === 'self') {
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    const n = g.nodes.filter((x) => x.source === 'self' && (x.created * 1000) >= dayStart.getTime()).length;
    if (n >= LIMITS.dailySelfMax) return { ok: false, error: `这个识海今天已经记了 ${n} 条（上限 ${LIMITS.dailySelfMax}），明天再记` };
  }
  const now = Date.now() / 1000;
  const node = {
    id: 'n' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    text: t2, level: lv,
    tags: (Array.isArray(tags) ? tags : []).filter(Boolean).slice(0, 8),
    source: ['owner', 'self', 'group', 'web'].includes(source) ? source : 'self',
    created: now, updated: now,
    weight: baseWeight(lv), hits: 0,
    raw: String(raw || '').slice(0, 80),
  };
  g.nodes.push(node);
  for (const other of g.nodes) {
    if (other.id === node.id) continue;
    const shared = node.tags.filter((x) => (other.tags || []).includes(x));
    if (shared.length) g.edges.push([node.id, other.id, LIMITS.edgeWeight, shared[0]]);
  }
  if (g.nodes.length > LIMITS.maxNodes) {
    const nowSec = Date.now() / 1000;
    const decay = (n2) => Math.exp(-(nowSec - (n2.updated || n2.created || 0)) / (86400 * 14));
    const score = (n2) => (n2.weight || baseWeight(n2.level)) * (n2.source === 'owner' ? 1.8 : 1) * decay(n2);
    g.nodes.sort((a, b) => score(b) - score(a));
    const keep = new Set(g.nodes.slice(0, LIMITS.maxNodes).map((x) => x.id));
    g.nodes = g.nodes.filter((x) => keep.has(x.id));
  }
  atomicWrite(graphPath(s), JSON.stringify(g, null, 2));
  return { ok: true, node, sea: s };
}

// ── 外接视觉模型（OpenAI 兼容 /chat/completions）──
async function visionDescribe(cfg, soul, meta, subExcerpt, sprites, stepSec) {
  if (!cfg.watchVisionEnabled || !cfg.visionApiBase || !cfg.visionApiKey || !cfg.visionModel) return null;
  const sys = [
    `你是${soul['名字']}（${soul['身份']}），说话方式：${soul['说话方式']}。现在替${soul['主人称呼']}亲眼看一条B站视频。`,
    `画面帧按拼版给出：每张拼版 ${meta.grid}，从左到右、从上到下排列，约每 ${stepSec || 6} 秒一格。`,
    '任务：按顺序一帧一句地说（每张拼版从左到右、从上到下，一格一句，不超过帧数×1 句），',
    '最后加一句总观感（贴你的说话方式）。要求：',
    '· 每句都写新东西，禁止把同一句换个字重复；重复的句子会被系统丢弃；',
    '· 字幕与画面对不上就直说；没看清的格子就承认没看清，不编；',
    '· 总长 ≤400 字，不要分点编号，不要写成分段报告。',
  ].join('\n');
  const content = [
    { type: 'text', text: `《${meta.title}》UP：${meta.up}｜时长 ${Math.round(meta.durationSec / 60)} 分钟｜字幕摘录：\n${subExcerpt || '（无字幕）'}` },
    ...sprites.map((url) => ({ type: 'image_url', image_url: { url } })),
  ];
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 90000);
  try {
    const base = String(cfg.visionApiBase).replace(/\/+$/, '');
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.visionApiKey}` },
      body: JSON.stringify({
        model: cfg.visionModel,
        messages: [{ role: 'system', content: sys }, { role: 'user', content }],
        max_tokens: 700, temperature: 0.3,
      }),
      signal: ac.signal,
    });
    if (!res.ok) return { error: `视觉模型 HTTP ${res.status}` };
    const j = await res.json();
    const text = j?.choices?.[0]?.message?.content?.trim();
    if (!text) return { error: '视觉模型返回空' };
    const seen = new Set(); const kept = [];
    for (const line of text.split(/\n+/)) {
      const k = line.replace(/[\s，。,.!！?？~～、]/g, '');
      if (!k || seen.has(k)) continue;
      seen.add(k); kept.push(line.trim());
    }
    return { text: kept.join('\n') };
  } catch (e) {
    return { error: String(e?.name === 'AbortError' ? '视觉模型超时(90s)' : e?.message || e) };
  } finally { clearTimeout(timer); }
}

// ── 主流程：看一条视频 ──
// opts: { sea, soul, config, focus?, page? }
export async function biliWatch(bvid, opts = {}) {
  const bv = String(bvid || '').trim();
  if (!/^BV[0-9A-Za-z]{10}$/.test(bv)) return { ok: false, error: 'BV 号格式不对（BV + 10 位）' };
  const info = await biliVideo(bv);
  if (!info.ok) return info;
  const meta = {
    title: info.video.title, up: info.video.owner?.name || '?',
    aid: info.video.aid, durationSec: (info.video.pages?.[0]?.duration) || 0,
    grid: '',
  };
  const cfg = opts.config || {};
  const soul = opts.soul || { '名字': '大肥鱼', '主人称呼': '主人', '身份': '蓝色大肥鱼', '说话方式': '短句软萌' };
  const sea = opts.sea || 'global';

  // 1. 字幕（文字优先）
  const sub = await biliSubtitles(bv, { sessdata: cfg.biliSessdata, page: opts.page || 1 }).catch((e) => ({ ok: false, error: String(e?.message || e) }));
  const subExcerpt = sub && sub.ok && sub.hasSub ? sub.text.split('\n').slice(1).join('\n').slice(0, 1200) : '';

  // 2. 官方截图帧
  const sb = await biliStoryboard(bv).catch((e) => ({ ok: false, error: String(e?.message || e) }));
  meta.grid = sb.ok ? sb.grid : '';

  // 3. 外接视觉模型逐帧理解（最多 3 张拼版，均匀取样）
  let vision = null;
  let spritesUsed = [];
  if (sb.ok) {
    const max = Math.max(1, Math.min(Number(cfg.visionMaxSprites) || 3, 6));
    const all = sb.sprites || [];
    if (all.length <= max) spritesUsed = all;
    else {
      const stepN = (all.length - 1) / (max - 1);
      spritesUsed = Array.from({ length: max }, (_, i) => all[Math.round(i * stepN)]);
    }
    vision = await visionDescribe(cfg, soul, meta, subExcerpt, spritesUsed, sb.stepSec);
  }

  // 4. 汇总观影报告
  const lines = [
    `【观影】《${meta.title}》｜UP：${meta.up}｜时长 ${Math.round(meta.durationSec / 60)} 分钟｜BV号：${bv}`,
    `复制直达：https://www.bilibili.com/video/${bv}/`,
    '',
    sub.ok ? (sub.hasSub ? `—— 字幕稿（${sub.lines} 句）——\n${sub.text}` : `—— 字幕 ——\n${sub.text}`) : `—— 字幕 ——\n没拉到：${sub.error}`,
    '',
    sb.ok
      ? (vision && vision.text
        ? `—— 逐帧观影理解（${cfg.visionModel}，看了 ${spritesUsed.length} 张拼版）——\n${vision.text}`
        : `—— 画面 ——\n${sb.text}${vision && vision.error ? `\n视觉模型没接上：${vision.error}（在 设置 → 大肥鱼桌宠 → 参数 里配 visionApiBase/apiKey/model）` : '（未接视觉模型：只读了字幕，画面细节先别下结论）'}`)
      : `—— 画面 ——\n没拉到截图帧：${sb.error}`,
  ];
  const report = lines.join('\n');

  // 5. 写进识海（原识海，与 mind-sea 共库）
  const digestParts = [`看完B站视频《${meta.title}》（${meta.up}）`];
  if (sub.ok && sub.hasSub) digestParts.push(`字幕 ${sub.lines} 句`);
  if (sb.ok) digestParts.push(`截图帧 ${sb.sprites.length} 张拼版`);
  if (vision && vision.text) digestParts.push('已逐帧理解');
  let memory = { ok: false, error: '未尝试' };
  const digest = digestParts.join('｜');
  memory = rememberMind(sea, digest, 'normal', ['观影', (meta.up || '').slice(0, 12)].filter(Boolean), 'self', 'bili_watch');

  return {
    ok: true, bvid: bv, report,
    memory: memory.ok ? `已写进识海（${sea}）：${digest}` : `识海没记上：${memory.error}（不影响本次观影报告）`,
    visionUsed: !!(vision && vision.text),
  };
}
