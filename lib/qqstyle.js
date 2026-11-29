// 实时人设 + 心潮快照：给 QQ 机器人每轮组装时读。
// 灵魂卡/心潮本来就是活的，写死的 stylePrompt 会越来越旧——这里只负责把它导出成一段纯文本。
import fs from 'node:fs';
import path from 'node:path';

export function buildQqStyleText(soul, stats) {
  const s = soul || {};
  const st = stats || {};
  const lines = [
    '## 实时人设（每次组装重新读，以此为准）',
    '名字：' + (s['名字'] || '大肥鱼') + '｜身份：' + (s['身份'] || '') + '｜主人称呼：' + (s['主人称呼'] || '主人'),
    '说话方式：' + (s['说话方式'] || '短句、口语'),
    '在意：' + (s['在意'] || '') + '｜边界：' + (s['边界'] || ''),
  ];
  if (st && typeof st.mood === 'number') {
    let emoText = '';
    const em = st.emotions;
    if (em && typeof em === 'object' && !Array.isArray(em)) {
      emoText = Object.entries(em)
        .filter(([, v]) => Number(v) > 0)
        .sort((a, b) => Number(b[1]) - Number(a[1]))
        .slice(0, 2)
        .map(([k, v]) => k + ' ' + Math.round(Number(v)))
        .join('、');
    } else if (Array.isArray(em)) {
      emoText = em.filter((e) => e && e.value > 0).sort((a, b) => b.value - a.value).slice(0, 2).map((e) => e.name + ' ' + Math.round(e.value)).join('、');
    }
    if (!emoText) emoText = st.dominant || '';
    lines.push('## 此刻心潮（跟着语气走，别报数值、别念出来）');
    lines.push('心情 ' + Math.round(st.mood) + '/100（' + (st.label || '') + '）' + (emoText ? '｜主导：' + emoText : ''));
  }
  return lines.filter(Boolean).join('\n');
}

export function writeQqStyleFile(file, soul, stats) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const text = buildQqStyleText(soul, stats);
    let old = '';
    try { old = fs.readFileSync(file, 'utf8'); } catch { /* 没有就写 */ }
    if (old === text) return { ok: true, changed: false };
    fs.writeFileSync(file, text, 'utf8');
    return { ok: true, changed: true, chars: text.length };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}
