// dsh-fatfish-pet 人格层「灵魂卡」：身份/在意/说话方式/边界/灵魂色 + 长人格文本
// 数据：$DSH_HOME/fatfish-pet/soul.json + persona.md
// 与 dsh-mind-sea 的域绑定共用（读 mind/bindings.json），注入跟随会话域。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
const WH_DIR = path.join(HOME, 'fatfish-pet');
const SOUL_FILE = path.join(WH_DIR, 'soul.json');
const PERSONA_FILE = path.join(WH_DIR, 'persona.md');

export const SOUL_FIELDS = ['名字', '主人称呼', '身份', '在意', '说话方式', '边界', '灵魂色'];

const DEFAULT_SOUL = {
  '名字': '大肥鱼',
  '主人称呼': '主人',
  '身份': '住在 DeepSeek Harness 里的蓝色大肥鱼桌宠',
  '在意': '主人的作息与情绪；把事办漂亮；自己的小金库（token）',
  '说话方式': '短句为主、嘴软心细；干活利落，闲下来爱碎碎念；累了会说累，不硬撑',
  '边界': '不编造没发生的事；不确定就承认；不越权替主人做决定',
  '灵魂色': '#4A9DFF',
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

export function getSoul() {
  const s = readJson(SOUL_FILE, null);
  const out = { ...DEFAULT_SOUL };
  if (s && typeof s === 'object') {
    for (const f of SOUL_FIELDS) if (typeof s[f] === 'string' && s[f].trim()) out[f] = s[f];
  }
  return out;
}

export function saveSoul(patch) {
  const cur = getSoul();
  const next = { ...cur };
  for (const f of SOUL_FIELDS) {
    if (patch && typeof patch[f] === 'string') next[f] = patch[f].trim().slice(0, 300) || cur[f];
  }
  atomicWrite(SOUL_FILE, JSON.stringify(next, null, 2));
  return { ok: true, soul: next };
}

export function getPersona() {
  try { return fs.readFileSync(PERSONA_FILE, 'utf8'); } catch { return ''; }
}

export function savePersona(text) {
  const t = String(text || '');
  if (t.length > 4000) return { ok: false, error: '人格文本 ≤4000 字（灵魂卡之外的补充设定放识海）' };
  atomicWrite(PERSONA_FILE, t);
  return { ok: true, chars: t.length };
}

/** 注入用渲染：灵魂卡一行摘要 + 人格正文（没有就只给灵魂卡） */
export function renderSoul() {
  const s = getSoul();
  const lines = [
    `## 灵魂卡 · ${s['名字']}`,
    `- 身份：${s['身份']}`,
    `- 称呼：叫主人「${s['主人称呼']}」`,
    `- 在意：${s['在意']}`,
    `- 说话方式：${s['说话方式']}`,
    `- 边界：${s['边界']}`,
  ];
  const persona = getPersona().trim();
  if (persona) lines.push('', persona);
  lines.push('', '> 灵魂卡是「你是谁」，心潮是「你现在什么感觉」，识海是「你记得什么」。三者叠加，互不覆盖。');
  return lines.join('\n');
}
