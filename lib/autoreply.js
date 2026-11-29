// dsh-fatfish-pet 自动回私信：白名单里的号发来消息，就用大肥鱼的人设自动回一条。
// 全部走「写入闸」：开关、白名单、每小时/每天上限都复用；模型用参数页里的便宜文本模型。
// 只处理私信（不碰评论），只回对方最新那条，不回自己的。
import fs from 'node:fs';
import path from 'node:path';
import { biliSessions, biliMessages, biliReplyDm } from './bilibili.js';

export function loadAutoState(file) {
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { lastPoll: Number(j.lastPoll) || 0, replied: (j.replied && typeof j.replied === 'object') ? j.replied : {} };
  } catch { return { lastPoll: 0, replied: {} }; }
}
export function saveAutoState(file, st) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(st));
  } catch { /* ignore */ }
}

async function genReply(cfg, soul, msgs, latest, maxChars) {
  const base = String(cfg.visionApiBase || '').replace(/\/+$/, '');
  const key = String(cfg.visionApiKey || '');
  const model = String(cfg.mutterModel || cfg.visionModel || '');
  if (!base || !key || !model) return { error: '没配模型（参数页：mutterModel 或 visionModel + visionApiBase/Key）' };
  const persona = [
    `你是${soul['名字'] || '大肥鱼'}（${soul['身份'] || ''}）。说话方式：${soul['说话方式'] || '简短口语'}。`,
    '现在是在 B站私信里和朋友聊天。规则：',
    `- 只回最新那条，${maxChars} 字以内，口语、自然、简体中文`,
    '- 不暴露自己是 AI、机器或插件；不说「作为AI」这类话',
    '- 不承诺做不到的事，不主动要钱、要联系方式、发外链',
    '- 直接输出回复正文，不要加引号、不要解释、不要 Markdown',
  ].join('\n');
  const history = msgs.map((m) => (m.from === '我' ? '我：' : '对方：') + m.text).join('\n');
  const user = `最近的对话：\n${history}\n\n请回最新那条：${latest}`;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 25000);
  try {
    const res = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: persona }, { role: 'user', content: user }],
        max_tokens: 300,
        temperature: 0.9,
      }),
      signal: ac.signal,
    });
    if (!res.ok) return { error: '模型 HTTP ' + res.status };
    const j = await res.json();
    let t = String(j?.choices?.[0]?.message?.content || '').trim();
    t = t.replace(/^["'“”「」]+|["'“”「」]+$/g, '').trim();
    if (!t) return { error: '模型返回空' };
    const arr = [...t];
    if (arr.length > maxChars) t = arr.slice(0, maxChars).join('');
    return { text: t };
  } catch (e) {
    return { error: String(e?.name === 'AbortError' ? '模型超时' : e?.message || e) };
  } finally { clearTimeout(timer); }
}

/**
 * 跑一轮自动回复。
 * deps: { cfg, soul, allow: string[], gate(talkerId): string, note(): void, stateFile, log?: fn }
 * 返回 {polled, replied: n, skipped, errors[]}
 */
export async function autoReplyOnce(deps) {
  const { cfg, soul, allow, gate, note, stateFile, log = () => {} } = deps;
  const out = { polled: false, replied: 0, skipped: 0, errors: [] };
  const st = loadAutoState(stateFile);
  const gap = Math.max(1, Number(cfg.biliAutoIntervalMin) || 3) * 60000;
  if (Date.now() - st.lastPoll < gap) return { ...out, skipped: 'too-soon' };
  out.polled = true;
  st.lastPoll = Date.now();
  const maxChars = Math.max(20, Math.min(Number(cfg.biliAutoMaxChars) || 120, 500));
  try {
    const s = await biliSessions(cfg.biliSessdata, { limit: 20 });
    if (!s.ok) { out.errors.push('会话：' + s.error); return out; }
    for (const sess of s.sessions) {
      if (!allow.includes(String(sess.talkerId))) continue;
      const key = String(sess.talkerId);
      const last = Number(st.replied[key]) || 0;
      const m = await biliMessages(cfg.biliSessdata, key, { limit: 12 });
      if (!m.ok) { out.errors.push(key + '：' + m.error); continue; }
      const incoming = m.messages.filter((x) => x.from === '对方' && !x.withdrawn && Number(x.ts) > last);
      if (!incoming.length) continue;
      const g = gate(key);
      if (g) { out.errors.push(key + '：' + g); break; }
      const latest = incoming[incoming.length - 1];
      const gen = await genReply(cfg, soul, m.messages.slice(-8), latest.text, maxChars);
      if (!gen.text) { out.errors.push(key + '：' + (gen.error || '没生成')); continue; }
      const r = await biliReplyDm(key, gen.text, cfg.biliSessdata, cfg.biliCsrf);
      if (!r.ok) { out.errors.push(key + '：' + r.error); continue; }
      st.replied[key] = Math.max(...incoming.map((x) => Number(x.ts) || 0));
      out.replied += 1;
      try { note(); } catch { /* ignore */ }
      log('自动回复 mid ' + key + '：' + gen.text.slice(0, 40));
    }
  } catch (e) {
    out.errors.push(String(e?.message || e));
  } finally {
    saveAutoState(stateFile, st);
  }
  return out;
}
