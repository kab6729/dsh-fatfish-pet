// dsh-fatfish-pet「大肥鱼桌宠」宿主半侧：心潮 + 人格灵魂卡 + 桌宠(安卓可显) + B站工具 + QQ适配
// 一个窝共用同一个人设：灵魂卡($DSH_HOME/fatfish-pet/soul.json + persona.md) 是唯一人设源，
//   心潮注入、桌宠气泡、QQ stylePrompt、B站互动全从这里取。
import fs from 'node:fs';
import path from 'node:path';
import {
  // 心潮
  getSeaOf, heartStats, applyJudgment, ownerSet, resetSea,
  renderHeart, loadConfig, saveConfig, loadRules, saveRules, quickSense,
  readLog, readPulse, decayed, getState, EMOTIONS, urgeOf, speakUp,
  heartDiaryWrite, heartDiaryRead, autoDiaryFor, touchChat, autoMoodByTime,
} from './heart.js';
import {
  getPetConfig, savePetConfig, readFeed, pushBubble, pushMoodBubble, petTouch, petStats,
  listPetPacks, readPetSprite, resolveActivePack, readPetMedia, packActions, getPetPack,
} from './pet.js';
import { getSoul, saveSoul, getPersona, savePersona, renderSoul, SOUL_FIELDS } from './persona.js';
import { biliSearch, biliVideo, biliComments, biliHot, biliSessions, biliMessages, biliDynamics, biliSelf, biliReplyComment, biliReplyDm, biliInbox } from './bilibili.js';
import { biliWatch, rememberMind } from './watch.js';
import { autoReplyOnce } from './autoreply.js';
import { writeQqStyleFile } from './qqstyle.js';

export const name = 'dsh-fatfish-pet';

const outputText = { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] };

// ── B站写入闸：开关 + 白名单 + 频率（防刷，也省 token）──
const BILI_WRITE_LOG = path.join(process.env.DSH_HOME || (process.env.HOME || '') + '/.dsh', 'fatfish-pet', 'bili-write.json');
const BILI_AUTO_STATE = path.join(process.env.DSH_HOME || (process.env.HOME || '') + '/.dsh', 'fatfish-pet', 'bili-auto.json');

function readWriteLog() {
  try {
    const j = JSON.parse(fs.readFileSync(BILI_WRITE_LOG, 'utf8'));
    const now = Date.now();
    return { writes: Array.isArray(j.writes) ? j.writes.filter((t) => now - t < 86400e3) : [], inboxAt: Number(j.inboxAt) || 0 };
  } catch { return { writes: [], inboxAt: 0 }; }
}
function saveWriteLog(log) {
  try {
    fs.mkdirSync(path.dirname(BILI_WRITE_LOG), { recursive: true });
    fs.writeFileSync(BILI_WRITE_LOG, JSON.stringify(log));
  } catch { /* ignore */ }
}
function allowList(cfg) {
  return String(cfg.biliWriteAllow || '').split(/[,，\s]+/).map((s) => s.trim()).filter((s) => /^\d+$/.test(s));
}
function biliWriteGate(cfg, targetMid) {
  if (!cfg.biliWriteEnabled) return 'B站写入关着（设置 → 大肥鱼桌宠 → 参数 → B站写入）。';
  if (!String(cfg.biliCsrf || '').trim()) return '还缺 bili_jct（CSRF cookie）：参数页 B站写入 → bili_jct。';
  if (targetMid) {
    const allow = allowList(cfg);
    if (!allow.length) return '白名单是空的：私信只回主人自己；先把要回的 mid 填进「写入白名单」。';
    if (!allow.includes(String(targetMid))) return 'mid ' + targetMid + ' 不在白名单里，不回。';
  }
  const log = readWriteLog();
  const now = Date.now();
  const hour = log.writes.filter((t) => now - t < 3600e3).length;
  if (hour >= Number(cfg.biliWritePerHour || 6)) return '这一小时已经写了 ' + hour + ' 条，到上限了。';
  if (log.writes.length >= Number(cfg.biliWritePerDay || 30)) return '今天已经写了 ' + log.writes.length + ' 条，到上限了。';
  return '';
}
function noteWrite() {
  const log = readWriteLog();
  log.writes.push(Date.now());
  log.writes = log.writes.filter((t) => Date.now() - t < 86400e3).slice(-200);
  saveWriteLog(log);
}

function ctxOf(exec) {
  const sid = exec && exec.agent && exec.agent.id ? String(exec.agent.id) : '';
  return { sessionId: sid, sea: getSeaOf(sid) };
}

/** 心潮判定统一入口：生效后顺手给桌宠推一条轻气泡 */
function judge(sea, ctx) {
  const r = applyJudgment(sea, ctx);
  if (r.applied && r.after) pushMoodBubble(r.after.mood, r.after.label);
  return r;
}

const toolDefs = [
  // ── 心潮（7） ──
  {
    name: 'heart_show',
    description: '看看自己现在的心情：心情值（0-100）、七根情绪（开心/踏实/甜蜜/心疼/担心/难过/吃醋）、主动欲。主人问「你现在什么心情」时用。',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: outputText,
    async execute(_args, exec) {
      const { sea } = ctxOf(exec);
      const s = heartStats(sea);
      const lines = [
        `当前心潮（域 ${sea}）：`,
        `心情 ${s.mood}/100 —— ${s.label}`,
        `主导情绪：${s.dominant || '没有明显波动'}`,
        `情绪明细：${EMOTIONS.map((e) => `${e} ${s.emotions[e]}`).join(' ｜ ')}`,
        `今天判定 ${s.todayJudged} 次（低置信压下 ${s.todayGated} 次）`,
      ];
      const cfg = loadConfig();
      if (cfg.proactiveEnabled) {
        const { urge, intents } = urgeOf(decayed(sea));
        lines.push(`主动欲 ${urge}/100${intents.length ? '：' + intents.join('；') : '（安静）'}`);
      }
      return lines.join('\n');
    },
  },
  {
    name: 'heart_shift',
    description: '记一次心情变化：心情涨跌、哪根情绪涨跌多少、一句理由和置信度（0~1）。没底就给低置信度——低于门槛只记后台不生效。心情下降只许因为心疼/担心/自己难过，不许因为「生主人的气」。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        mood_delta: { type: 'number', description: '-20~20' },
        shifts: { type: 'object', description: '只能用：开心/踏实/甜蜜/心疼/担心/难过/吃醋', additionalProperties: { type: 'number' } },
        reason: { type: 'string', description: '≤120 字' },
        confidence: { type: 'number', description: '0~1' },
        source: { type: 'string', enum: ['self', 'owner', 'scheduled'] },
      },
      required: ['mood_delta', 'reason'],
    },
    output: outputText,
    async execute(args, exec) {
      const { sea } = ctxOf(exec);
      const r = judge(sea, {
        source: args.source || 'self',
        moodDelta: args.mood_delta, shifts: args.shifts || {},
        reason: args.reason, confidence: args.confidence ?? 0.8,
      });
      if (!r.ok) return `没记成：${r.error}`;
      if (r.gated) return `这次判断置信度不够（${r.confidence.toFixed(2)}），只记在后台，没让情绪真的动——不确定的时候不说，是对的。`;
      const a = r.after;
      return `心情记下了（域 ${sea}）：${r.before.mood} → ${a.mood}，${a.label}｜${r.reason}`;
    },
  },
  {
    name: 'heart_quick_sense',
    description: '触发词快评（零成本）：命中预设规则（如「别的鱼」→吃醋）就自动记情绪，没命中返回提示。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { text: { type: 'string' } }, required: ['text'],
    },
    output: outputText,
    async execute(args, exec) {
      const { sea } = ctxOf(exec);
      const hit = quickSense(args.text);
      if (!hit) return '没命中任何触发词规则，这句话不带动情绪（或需要你自己判）。';
      const r = judge(sea, hit);
      if (!r.ok) return `命中了规则「${hit.rule}」但没记成：${r.error}`;
      return `快评命中「${hit.rule}」：${r.reason}` + (r.gated ? '（置信不足，只记后台）' : `｜心情 → ${r.after.mood}，${r.after.label}`);
    },
  },
  {
    name: 'heart_pulse',
    description: '看自己最近的情绪时间线：每次波动的事件、来源和当时状态。',
    parameters: { type: 'object', additionalProperties: false, properties: { limit: { type: 'number' } } },
    output: outputText,
    async execute(args, exec) {
      const { sea } = ctxOf(exec);
      const rows = readPulse(sea, Math.min(Math.max(Number(args.limit) || 15, 1), 50));
      if (!rows.length) return `域 ${sea} 还没有情绪时间线。`;
      return rows.map((r) => `· ${String(r.时间 || '').slice(5, 16).replace('T', ' ')}｜${r.来源}｜${r.事件}｜心情 ${r.状态?.mood ?? '?'}`).join('\n');
    },
  },
  {
    name: 'heart_speak_up',
    description: '主动开口记账：心情憋着话、想自己找主人说一句时用（先调它再说）。主动欲不够/额度用完/静默时段会被挡回——被挡回就别硬找话。这是你自己的心意，不算被派活。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { note: { type: 'string', description: '想说什么，≤60 字' } },
    },
    output: outputText,
    async execute(args, exec) {
      const { sea } = ctxOf(exec);
      const r = speakUp(sea, args.note);
      if (!r.ok) return `这次没开成口：${r.error}`;
      // 主动开口也推到桌宠气泡上
      if (args.note) pushBubble(String(args.note).slice(0, 120), 'say');
      return `主动开口记了一笔（今天第 ${r.todayCount} 次，主动欲 ${r.urge}）：${(r.intents || []).join('；')}${args.note ? `——「${args.note}」` : ''}。说的时候语气顺着此刻心潮来。`;
    },
  },
  {
    name: 'heart_rules',
    description: '管理触发词规则（蒸馏）：主人说什么→哪根情绪涨跌多少。list 看 / add 加一条 / save 整表替换。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        op: { type: 'string', enum: ['list', 'add', 'save'] },
        rules: { type: 'array', description: 'save 全表 / add 一条：{key, patterns[], shifts{}, moodDelta, note}' },
      },
      required: ['op'],
    },
    output: outputText,
    async execute(args) {
      if (args.op === 'list') {
        const rules = loadRules();
        return rules.map((r) => `· [${r.key}] ${r.patterns.join('/')} → ${JSON.stringify(r.shifts)}（${r.note || ''}）`).join('\n') || '还没有规则。';
      }
      const incoming = args.op === 'add' ? [...loadRules(), ...(args.rules || [])] : (args.rules || []);
      const r = saveRules(incoming);
      return r.ok ? `规则表已更新，共 ${r.count} 条。` : `没存成：${r.error}`;
    },
  },
  {
    name: 'heart_history',
    description: '看情绪判定流水（含被压下的）。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { limit: { type: 'number' }, gated_only: { type: 'boolean' } },
    },
    output: outputText,
    async execute(args, exec) {
      const { sea } = ctxOf(exec);
      const rows = readLog(sea, Math.min(Math.max(Number(args.limit) || 10, 1), 50), !!args.gated_only);
      return rows.map((r) => `· ${String(r.时间 || '').slice(5, 16).replace('T', ' ')}｜${r.来源}｜${r.进嘴 ? '生效' : '压下'}(${r.置信度})｜${r.理由 || '—'}`).join('\n') || '流水是空的。';
    },
  },

  // ── 人格（2）：灵魂卡是全插件唯一人设源 ──
  {
    name: 'persona_show',
    description: '看自己当前的灵魂卡（名字/主人称呼/身份/在意/说话方式/边界/灵魂色）和人格正文。主人问「你记得自己是干嘛的吗」或想核对设定时用。',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: outputText,
    async execute() {
      const soul = getSoul();
      const persona = getPersona();
      const lines = SOUL_FIELDS.map((f) => `· ${f}：${soul[f]}`);
      if (persona.trim()) lines.push('', '—— 人格正文 ——', persona.slice(0, 800));
      return lines.join('\n');
    },
  },
  {
    name: 'persona_save',
    description: '改灵魂卡某个字段或人格正文（主人明确要求改设定时用）。fields 里只写要改的字段；persona_text 整体替换人格正文。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        fields: {
          type: 'object',
          description: `只列要改的：${SOUL_FIELDS.join('/')}`,
          additionalProperties: { type: 'string' },
        },
        persona_text: { type: 'string', description: '人格正文（整体替换，≤4000 字）' },
      },
    },
    output: outputText,
    async execute(args) {
      const out = [];
      if (args.fields && typeof args.fields === 'object') {
        const r = saveSoul(args.fields);
        out.push('灵魂卡已更新');
      }
      if (typeof args.persona_text === 'string') {
        const r = savePersona(args.persona_text);
        out.push(r.ok ? `人格正文已更新（${r.chars} 字）` : `人格没存成：${r.error}`);
      }
      return out.join('；') || '什么都没改。';
    },
  },

  // ── B站只读（6）：搜索/详情/评论/热门/私信/动态，输出永远带 BV 号 + 复制直达 ──
  {
    name: 'bili_search',
    description: 'B站按关键词搜视频（匿名可用）：返回标题、BV号、UP主、播放量、时长和复制直达链接。主人要找视频/做日报素材时用。只读不写，不发评论不点赞。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { keyword: { type: 'string' }, limit: { type: 'number', description: '默认 8，最多 20' } },
      required: ['keyword'],
    },
    output: outputText,
    async execute(args) {
      const r = await biliSearch(args.keyword, args.limit);
      return r.ok ? r.text : `没搜成：${r.error}（被风控就歇几分钟再试，别硬刷）`;
    },
  },
  {
    name: 'bili_video',
    description: '看一条B站视频的详情：完整数据（播放/弹幕/评论/点赞/投币/收藏）、分P列表、简介。给 BV 号。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { bvid: { type: 'string', description: 'BV 号' } },
      required: ['bvid'],
    },
    output: outputText,
    async execute(args) {
      const r = await biliVideo(args.bvid);
      return r.ok ? r.text : `没看成：${r.error}`;
    },
  },
  {
    name: 'bili_comments',
    description: '读一条B站视频的评论区（按热度，匿名可用）。给 BV 号。只读。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { bvid: { type: 'string' }, limit: { type: 'number', description: '默认 10' } },
      required: ['bvid'],
    },
    output: outputText,
    async execute(args) {
      const cfg = loadConfig();
      if (!cfg.biliSocialEnabled) return 'B站社交读取关着（设置 → 大肥鱼桌宠 → 参数 → B站社交读取），打开后再读评论。';
      const r = await biliComments(args.bvid, args.limit);
      return r.ok ? r.text : `没读成：${r.error}`;
    },
  },
  {
    name: 'bili_hot',
    description: '看B站热门榜（匿名可用）。主人问「B站现在什么火」或找日报素材时用。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { limit: { type: 'number', description: '默认 10，最多 20' } },
    },
    output: outputText,
    async execute(args) {
      const r = await biliHot(args.limit);
      return r.ok ? r.text : `没拉到：${r.error}`;
    },
  },
  {
    name: 'bili_messages',
    description: '读B站私信（只读：不发消息、不标记已读）：op=list 看会话列表，op=read 看某个会话的记录（给 talker_id）。要先在 设置 → 大肥鱼桌宠 → 参数 填 B站 SESSDATA，并打开「B站社交读取」。主人问「有没有人私信我」时用。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        op: { type: 'string', enum: ['list', 'read'], description: '默认 list' },
        talker_id: { type: 'string', description: 'op=read 时：会话对象的 mid（先 list 看）' },
        limit: { type: 'number', description: '默认 10（list）/ 20（read），最多 50' },
      },
    },
    output: outputText,
    async execute(args) {
      const cfg = loadConfig();
      if (!cfg.biliSocialEnabled) return 'B站社交读取关着（设置 → 大肥鱼桌宠 → 参数 → B站社交读取），打开后再看私信。';
      if ((args.op || 'list') === 'read') {
        const r = await biliMessages(cfg.biliSessdata, args.talker_id, { limit: args.limit });
        return r.ok ? r.text : ('没读成：' + r.error);
      }
      const r = await biliSessions(cfg.biliSessdata, { limit: args.limit });
      return r.ok ? r.text : ('没读成：' + r.error);
    },
  },
  {
    name: 'bili_dynamics',
    description: '看B站用户的动态（只读：不转发、不评论、不点赞）：给 mid 或空间链接；不给就看你自己的（要 SESSDATA）。输出带 BV 号 + 复制直达链接。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        mid: { type: 'string', description: '用户 mid 或 https://space.bilibili.com/<mid> ；留空=自己（要 SESSDATA）' },
        limit: { type: 'number', description: '默认 6，最多 20' },
        offset: { type: 'string', description: '翻页游标（上次返回的 offset）' },
      },
    },
    output: outputText,
    async execute(args) {
      const cfg = loadConfig();
      if (!cfg.biliSocialEnabled) return 'B站社交读取关着（设置 → 大肥鱼桌宠 → 参数 → B站社交读取），打开后再看动态。';
      const r = await biliDynamics(args.mid, { sessdata: cfg.biliSessdata, limit: args.limit, offset: args.offset });
      return r.ok ? r.text : ('没看成：' + r.error);
    },
  },
  {
    name: 'bili_inbox',
    description: '查B站私信收件箱：只列未读，并标出白名单账号的（不自动回复）。受「收件箱间隔」节流，避免反复查浪费 token。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { limit: { type: 'number', description: '默认 20' } },
    },
    output: outputText,
    async execute(args) {
      const cfg = loadConfig();
      if (!cfg.biliSocialEnabled) return 'B站社交读取关着（设置 → 大肥鱼桌宠 → 参数 → B站社交读取）。';
      const gapMin = Number(cfg.biliInboxMinutes || 0);
      const log = readWriteLog();
      if (gapMin > 0 && log.inboxAt && Date.now() - log.inboxAt < gapMin * 60000) {
        const left = Math.ceil((gapMin * 60000 - (Date.now() - log.inboxAt)) / 60000);
        return '刚查过，' + left + ' 分钟后再看（要随时查就把收件箱间隔设成 0）。';
      }
      log.inboxAt = Date.now(); saveWriteLog(log);
      const r = await biliInbox(cfg.biliSessdata, { limit: args.limit, allow: allowList(cfg) });
      return r.ok ? r.text : ('没查成：' + r.error);
    },
  },
  {
    name: 'bili_reply',
    description: '往B站写一条（只在主人明确要求时用）：op=comment 回视频评论（bvid + text），op=dm 回私信（talker_id + text，必须在该号白名单里）。受写入开关、白名单、每小时/每天上限约束。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        op: { type: 'string', enum: ['comment', 'dm'], description: '默认 comment' },
        bvid: { type: 'string', description: 'op=comment 用：视频 BV 号' },
        talker_id: { type: 'string', description: 'op=dm 用：对方 mid（白名单内才允许）' },
        text: { type: 'string', description: '回复正文，≤500 字' },
      },
      required: ['text'],
    },
    output: outputText,
    async execute(args) {
      const cfg = loadConfig();
      const op = args.op || 'comment';
      if (op === 'dm') {
        const gate = biliWriteGate(cfg, args.talker_id);
        if (gate) return gate;
        const r = await biliReplyDm(args.talker_id, args.text, cfg.biliSessdata, cfg.biliCsrf);
        if (r.ok) noteWrite();
        return r.ok ? r.text : ('没回成：' + r.error);
      }
      const gate = biliWriteGate(cfg, '');
      if (gate) return gate;
      const r = await biliReplyComment(args.bvid, args.text, cfg.biliSessdata, cfg.biliCsrf);
      if (r.ok) noteWrite();
      return r.ok ? r.text : ('没回成：' + r.error);
    },
  },

  // ── 观影（1）：大肥鱼亲眼看视频 → 外接视觉逐帧理解 → 写进识海 ──
  {
    name: 'bili_watch',
    description: '大肥鱼亲眼看一条B站视频：拉字幕（匿名 CC；配 SESSDATA 解锁 AI 字幕）+ 官方截图帧；配了外接视觉模型就一帧一帧看画面（按自己的灵魂卡人设去理解），看完把观影经历写进识海（和 dsh-mind-sea 共库）。给 BV 号。主人发来B站链接想让你「看看这个视频」时用这个。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { bvid: { type: 'string', description: 'BV 号' }, page: { type: 'number', description: '分 P，默认 1' } },
      required: ['bvid'],
    },
    output: outputText,
    async execute(args, exec) {
      const { sea } = ctxOf(exec);
      const r = await biliWatch(args.bvid, { sea, soul: getSoul(), config: loadConfig(), page: args.page });
      if (!r.ok) return '没看成：' + r.error;
      return r.report + '\n\n' + r.memory;
    },
  },

  // ── 心潮日记（1）──
  {
    name: 'heart_diary',
    description: '心潮日记：write 写今天的心情小结（一天结束想留一笔时用）；read 回看最近几天的日记，想「我最近心情怎么样」时用。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        op: { type: 'string', enum: ['write', 'read'] },
        text: { type: 'string', description: 'write 时：日记内容 ≤400 字' },
        limit: { type: 'number', description: 'read 条数，默认 7' },
      },
      required: ['op'],
    },
    output: outputText,
    async execute(args, exec) {
      const { sea } = ctxOf(exec);
      if (args.op === 'write') {
        const r = heartDiaryWrite(sea, args.text, 'self');
        return r.ok ? '日记写下了。' : (r.error || '没写成。');
      }
      const rows = heartDiaryRead(sea, Math.min(Math.max(Number(args.limit) || 7, 1), 30));
      if (!rows.length) return '日记本还是空的。';
      return rows.map((r) => '· ' + String(new Date(r.t).toISOString().slice(5, 16)).replace('T', ' ') + '｜心情 ' + r.mood + (r.label ? '（' + r.label + '）' : '') + '｜' + r.text).join('\n');
    },
  },
  // ── 桌宠（1） ──
  {
    name: 'pet_speak',
    description: '在桌宠悬浮窗上冒个泡：想说给主人看的短句会变成桌宠头顶的气泡（≤120 字）。心情波动时系统也会自动推轻气泡，不用重复报。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { text: { type: 'string', description: '气泡内容，≤120 字' } },
      required: ['text'],
    },
    output: outputText,
    async execute(args) {
      const r = pushBubble(args.text, 'say');
      return r.ok ? `气泡推上去了：「${r.text}」` : `没推成：${r.error}`;
    },
  },
];

export const inject = ['tools', 'systemPrompt'];

// ── 干活状态：订阅 session/event，跟 pet-bridge 用同一张事件表 ──
const RUN_EVENT_STATES = {
  'turn/start': 'thinking', 'user/message': 'thinking',
  'step/start': 'thinking', 'step/end': 'thinking',
  'llm/retry': 'waiting', 'llm/retry-started': 'waiting',
  'tool/call': 'working', 'tool/result': 'thinking',
  'tool/ptc-dispatch': 'working', 'tool/ptc-dispatch-start': 'working',
  'tool-workflow/run-start': 'working', 'tool-workflow/run-end': 'thinking',
  'command/run': 'working', 'command/done': 'thinking',
  'approval/asked': 'waiting', 'approval/decided': 'thinking',
  'compaction/start': 'working', 'compaction/end': 'thinking',
};
let fatRunState = 'idle';
let ctxMoodTick = 0;

// ── 按「会话情景」判情绪 ──
// 数据源：识海最近记忆（与 dsh-mind-sea 共库）+ 灵魂卡 + 距上次对话时长。
// 模型来源：优先用「参数」里配的 OpenAI 兼容接口；没配就从 DSH 的凭据文件里捡现成的 key
// （siliconflow / bigmodel / tencent 都得是 OpenAI 兼容的 chat 接口）。
const CRED_FILE = path.join(process.env.DSH_HOME || (process.env.HOME || '') + '/.dsh', '.credentials.yaml');

function readCredEnv() {
  const out = {};
  try {
    const t = fs.readFileSync(CRED_FILE, 'utf8');
    for (const line of t.split('\n')) {
      const m = line.match(/^\s{2,}([A-Z][A-Z0-9_]{2,}):\s*(\S+)\s*$/);
      if (m) out[m[1]] = String(m[2]).replace(/^["']|["']$/g, '');
    }
  } catch (e) { /* 没有凭据文件就算了 */ }
  return out;
}

function resolveMoodModel(cfg) {
  const model = String(cfg.contextMoodModel || cfg.mutterModel || cfg.visionModel || '').trim();
  const base0 = String(cfg.visionApiBase || '').replace(/\/+$/, '');
  if (base0 && cfg.visionApiKey && model) return { base: base0, key: cfg.visionApiKey, model, src: '配置里的接口' };
  const env = readCredEnv();
  const cands = [
    [env.SILICONFLOW_API_KEY, 'https://api.siliconflow.cn/v1', cfg.contextMoodModel || 'Qwen/Qwen2.5-7B-Instruct', 'DSH 里的硅基流动 key'],
    [env.BIGMODEL_API_KEY, 'https://open.bigmodel.cn/api/paas/v4', cfg.contextMoodModel || 'glm-4-flash', 'DSH 里的智谱 key'],
    [env.TENCENT_API_KEY, 'https://api.lkeap.cloud.tencent.com/v1', cfg.contextMoodModel || 'hunyuan-lite', 'DSH 里的腾讯 key'],
  ];
  for (const [key, base, m, src] of cands) if (key) return { base, key, model: m, src };
  return null;
}

// 读识海最近 N 条记忆当「情景」
function recentMind(sea, n = 8) {
  try {
    const p = path.join(process.env.DSH_HOME || (process.env.HOME || '') + '/.dsh', 'mind', 'seas', sea, 'mind_graph.json');
    const g = JSON.parse(fs.readFileSync(p, 'utf8'));
    return (g.nodes || []).slice().sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0))
      .slice(0, n).map((x) => String(x.text || '').slice(0, 120));
  } catch (e) { return []; }
}

async function judgeByContext(sea, opts = {}) {
  const cfg = loadConfig();
  if (!cfg.contextMoodEnabled) return { applied: false, reason: '情景判情绪未开启' };
  const pick = resolveMoodModel(cfg);
  if (!pick) return { applied: false, reason: '没有可用的模型（去参数页填，或让它从 DSH 凭据里捡）' };
  const soul = getSoul();
  const st = decayed(sea);
  const last = Number(st.lastChatAt) || 0;
  const mins = last ? Math.round((Date.now() / 1000 - last) / 60) : -1;
  const mem = recentMind(sea);
  const sys = [
    '你是情绪判定器。根据下面这些信息，判断她此刻该往哪个情绪走。',
    '只回一个 JSON：{"moodDelta": -10~10 的整数, "shifts": {"开心":-10~10,"踏实":0,"甜蜜":0,"心疼":0,"担心":0,"难过":0,"吃醋":0}, "reason": "不超过40字", "confidence": 0~1}',
    '规则：心情下降只能因为她心疼/担心/自己难过，不能因为生主人的气；没有明显变化就全给 0。',
  ].join('\n');
  const user = [
    '【人设】' + (soul['名字'] || '') + '｜' + (soul['身份'] || '') + '｜说话方式：' + (soul['说话方式'] || '') + '｜在意：' + (soul['在意'] || ''),
    '【此刻心情】' + Math.round(st.mood) + '/100（' + st.label + '）情绪：' + EMOTIONS.map((e) => e + Math.round(st.emotions[e])).join(' '),
    '【距上次对话】' + (mins < 0 ? '没有记录' : mins + ' 分钟'),
    '【识海最近的记忆】\n' + (mem.length ? mem.map((m) => '· ' + m).join('\n') : '（空）'),
    '【这次的情境】' + String(opts.context || '（无额外内容）').slice(0, 400),
  ].join('\n');
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 30000);
  try {
    const r = await fetch(pick.base + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + pick.key },
      body: JSON.stringify({ model: pick.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], max_tokens: 300, temperature: 0.3 }),
      signal: ac.signal,
    });
    if (!r.ok) return { applied: false, reason: '模型 HTTP ' + r.status + '（' + pick.src + '）' };
    const j = await r.json();
    const txt = String(j?.choices?.[0]?.message?.content || '');
    const m = txt.match(/\{[\s\S]*\}/);
    if (!m) return { applied: false, reason: '模型没回 JSON' };
    const o = JSON.parse(m[0]);
    const res = applyJudgment(sea, {
      source: 'scheduled',
      moodDelta: Math.max(-10, Math.min(10, Number(o.moodDelta) || 0)),
      shifts: o.shifts || {},
      reason: String(o.reason || '按情境判定').slice(0, 100),
      confidence: Math.max(0, Math.min(1, Number(o.confidence) || 0.6)),
    });
    res.via = pick.src;
    return res;
  } catch (e) {
    return { applied: false, reason: '判定失败：' + String(e?.message || e) };
  } finally { clearTimeout(timer); }
}

export function apply(ctx) {
  for (const def of toolDefs) ctx.tools.register(def);

  // 干活状态（只给桌宠切动画用，失败不影响任何事）
  try {
    ctx.on('session/event', function (_session, event) {
      try {
        var type = event && event.type;
        if (typeof type !== 'string') return;
        if (type === 'turn/end') { fatRunState = 'idle'; return; }
        if (type === 'user/message') {
          try {
            var sid = _session && (_session.id || _session.sessionId || _session.agentId || '');
            touchChat(getSeaOf(String(sid || '')));
          } catch (e) { /* ignore */ }
        }
        var st = RUN_EVENT_STATES[type];
        if (st) fatRunState = st;
      } catch (e) { /* ignore */ }
    });
  } catch (e) { /* 没有事件服务就静默 */ }


  // ── 静态规则段（固定文本，不破缓存）──
  ctx.systemPrompt.section({
    name: 'dsh-fatfish-pet:rules',
    order: 63,
    text: [
      '## 大肥鱼桌宠规则',
      '- 灵魂卡（order 62）是「你是谁」，心潮快照（运行时上下文）是「你现在什么感觉」：语气自然贴合心潮，别报数值、别演过头。',
      '- 心潮快照为空 = 此刻平静，按平常语气说话。',
      '- 主动开口只能拿真有的东西开口（此刻状态、刚聊过的事）；不问「在干嘛」、不连环追问、不提「自唤醒/插件/定时」；不是等他回，只是自己想说，一两句就停。',
      '- 心情下降只允许因为心疼、担心或你自己难过，不许因为「生主人的气」。',
      '- B站写操作（评论/私信）默认关，只在主人明确要求时写；开着时也只回白名单里的号，每小时后每天有上限，别自作主张发。',
      '- 给主人B站链接时永远附 BV 号 + 复制直达链接（主人的 WebView 点外链会被拦）。',
    ].join('\n'),
  });

  // ── 动态注入：灵魂卡（62，人设源）+ 心潮快照（context 优先）──
  ctx.systemPrompt.section({
    name: 'dsh-fatfish-pet:soul',
    order: 62,
    text: () => {
      try { return renderSoul(); } catch { return ''; }
    },
  });
  const stateText = (sea) => { try { return renderHeart(sea); } catch { return ''; } };
  if (typeof ctx.systemPrompt.context === 'function') {
    ctx.systemPrompt.context({
      name: 'dsh-fatfish-pet:state',
      order: 130,
      text: () => stateText(getSeaOf('')),
    });
  } else {
    ctx.systemPrompt.section({
      name: 'dsh-fatfish-pet:state',
      order: 63,
      text: () => stateText(getSeaOf('')),
    });
  }

  // 绑定过专属域的会话：挂 scoped 覆盖（灵魂卡全域共享，心潮跟域）
  ctx.on('agent/created', function (payload) {
    try {
      const sid = String((payload && payload.agent && payload.agent.id) || '');
      if (!sid) return;
      const sea = getSeaOf(sid);
      if (sea === 'global') return;
      const scope = this;
      if (!scope || !scope.systemPrompt || typeof scope.systemPrompt.section !== 'function') return;
      scope.systemPrompt.section({
        name: 'dsh-fatfish-pet:state',
        order: 63,
        text: () => { try { return renderHeart(sea); } catch { return ''; } },
      });
    } catch (e) { /* ignore */ }
  });

  // ── 时间情绪：每 5 分钟看一次「离上次说话多久」，跨档才判 ──
  ctx.effect(() => {
    const tick = () => {
      try {
        const seas = new Set(['global']);
        try {
          const dir = path.join(process.env.DSH_HOME || (process.env.HOME || '') + '/.dsh', 'mind', 'seas');
          for (const d of fs.readdirSync(dir)) seas.add(d);
        } catch (e) { /* ignore */ }
        const soul = getSoul();
        for (const sea of seas) {
          try { autoMoodByTime(sea, soul); } catch (e) { /* ignore */ }
        }
        // 情景判定：开关打开时才跑（10 分钟一次，省额度）
        try {
          if (loadConfig().contextMoodEnabled) {
            ctxMoodTick = (ctxMoodTick + 1) % 2;   // 5 分钟一跳，隔一跳跑一次 = 10 分钟
            if (ctxMoodTick === 0) {
              for (const sea of seas) { judgeByContext(sea, { context: '（定时巡检）' }).catch(() => { }); }
            }
          }
        } catch (e) { /* ignore */ }
      } catch (e) { /* ignore */ }
    };
    const timer = setInterval(tick, 5 * 60 * 1000);
    timer.unref?.();
    setTimeout(tick, 20000).unref?.();
    return () => clearInterval(timer);
  });


  // ── B站私信自动回复：白名单账号发来就回（频率可调，全走写入闸）──
  ctx.effect(() => {
    let busy = false;
    const tick = async () => {
      if (busy) return;
      let cfg;
      try { cfg = loadConfig(); } catch { return; }
      if (!cfg.biliAutoReply || !cfg.biliWriteEnabled || !cfg.biliSocialEnabled) return;
      if (!cfg.biliSessdata || !cfg.biliCsrf) return;
      const allow = allowList(cfg);
      if (!allow.length) return;
      busy = true;
      try {
        const r = await autoReplyOnce({
          cfg, soul: getSoul(), allow,
          gate: (mid) => biliWriteGate(cfg, mid),
          note: noteWrite,
          stateFile: BILI_AUTO_STATE,
          log: (m) => console.log('[dsh-fatfish-pet] ' + m),
        });
        if (r.errors && r.errors.length) console.log('[dsh-fatfish-pet] 自动回复:', r.errors.join('；').slice(0, 200));
        if (r.replied) pushBubble('B站有人找我，回了一条～', 'say');
      } catch (e) {
        console.log('[dsh-fatfish-pet] 自动回复异常:', String(e && e.message || e).slice(0, 120));
      } finally { busy = false; }
    };
    const t = setInterval(tick, 60000);
    t.unref?.();
    setTimeout(tick, 45000).unref?.();
    return () => clearInterval(t);
  }, 'dsh-fatfish-pet: bili auto reply');


  // ── QQ 实时人设导出：灵魂卡 + 心潮 → $DSH_HOME/fatfish-pet/qq-style.md（qq-bot 每轮读）──
  const QQ_STYLE_FILE = path.join(process.env.DSH_HOME || (process.env.HOME || '') + '/.dsh', 'fatfish-pet', 'qq-style.md');
  ctx.effect(() => {
    const tick = () => {
      try {
        const cfg = loadConfig();
        if (cfg.qqDynamicStyle === false) return;
        const sea = getSeaOf('');
        let stats = null;
        try { stats = heartStats(sea); } catch { /* ignore */ }
        writeQqStyleFile(QQ_STYLE_FILE, getSoul(), stats);
      } catch { /* ignore */ }
    };
    const t = setInterval(tick, 60000);
    t.unref?.();
    setTimeout(tick, 5000).unref?.();
    return () => clearInterval(t);
  }, 'dsh-fatfish-pet: qq live style');

  console.log('[dsh-fatfish-pet] 已加载：心潮 8 + 人格 2 + B站 6 / 观影 1 + 桌宠 1 工具，灵魂卡统一人设');

  // ── 心潮日记：按识海检查（不依赖 QQ），到点先催，真没写才落模板 ──
  const HOMED = process.env.DSH_HOME || (process.env.HOME || '') + '/.dsh';
  const diaryFlagFile = path.join(HOMED, 'heart', 'diary', '.auto-last');
  const diaryHintFile = path.join(HOMED, 'heart', 'diary', '.hint.json');
  // 只看「真的在用」的识海：会话绑定过的 + 默认识海；都没有才回 global。
  // 这样没聊过的空域不会被天天催，QQ 开没开也不影响判断。
  const diarySeas = () => {
    const set = new Set();
    try {
      const b = JSON.parse(fs.readFileSync(path.join(HOMED, 'mind', 'bindings.json'), 'utf8')) || {};
      for (const v of Object.values(b)) {
        if (v && typeof v === 'object' && typeof v.sea === 'string' && v.sea) set.add(v.sea);
      }
    } catch { /* ignore */ }
    try {
      const cfg = JSON.parse(fs.readFileSync(path.join(HOMED, 'mind', 'config.json'), 'utf8')) || {};
      if (typeof cfg.defaultSea === 'string' && cfg.defaultSea) set.add(cfg.defaultSea);
    } catch { /* ignore */ }
    if (!set.size) set.add('global');
    return [...set];
  };
  // 本地日期（toISOString 是 UTC，凌晨会算成前一天）
  const diaryDay = (ts) => {
    try {
      const d = new Date(ts);
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    } catch { return ''; }
  };
  const todayLocal = () => diaryDay(Date.now());
  // 识海日记（mind-sea 的 riji.jsonl，字段是「时间」字符串）也算写过
  const mindDiaryHasToday = (sea) => {
    try {
      const f = path.join(HOMED, 'mind', 'seas', sea, 'diary', 'riji.jsonl');
      const lines = fs.readFileSync(f, 'utf8').trim().split('\n').slice(-8).join('\n');
      return lines.includes(todayLocal());
    } catch { return false; }
  };
  const diaryMissingToday = () => {
    const today = todayLocal();
    return diarySeas().filter((sea) => {
      const rows = heartDiaryRead(sea, 5);
      if (rows.some((r) => diaryDay(r.t) === today)) return false;
      return !mindDiaryHasToday(sea);
    });
  };
  let diaryNudgeCache = { at: 0, text: '' };
  const diaryNudgeText = () => {
    const now = Date.now();
    if (now - diaryNudgeCache.at < 60000) return diaryNudgeCache.text;
    let text = '';
    try {
      const cfg = loadConfig();
      const d = new Date();
      const hhmm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      if (hhmm >= (cfg.diaryRemindTime || '22:30')) {
        const missing = diaryMissingToday();
        if (missing.length) text = '【日记提醒】今天的日记还没写（' + missing.join('、') + '）。找空补一条：mind_diary_write 或 heart_diary write，写细节和当时的心情，别只写汇报。';
      }
    } catch { /* ignore */ }
    diaryNudgeCache = { at: now, text };
    return text;
  };
  ctx.systemPrompt.section({ name: 'dsh-fatfish-pet:diary-nudge', order: 64, text: () => diaryNudgeText() });
  ctx.effect(() => {
    const tick = () => {
      try {
        const cfg = loadConfig();
        const now = new Date();
        const hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
        const today = now.toISOString().slice(0, 10);
        const missing = diaryMissingToday();
        if (!missing.length) return;
        // 到点：催一次（每个识海每天只催一次气泡）
        if (hhmm >= (cfg.diaryRemindTime || '22:30')) {
          let hint = {};
          try { hint = JSON.parse(fs.readFileSync(diaryHintFile, 'utf8')) || {}; } catch { /* 没有就新建 */ }
          const seen = hint.date === today ? (Array.isArray(hint.seas) ? hint.seas : []) : [];
          const fresh = missing.filter((s) => !seen.includes(s));
          if (fresh.length) {
            try {
              fs.mkdirSync(path.dirname(diaryHintFile), { recursive: true });
              fs.writeFileSync(diaryHintFile, JSON.stringify({ date: today, seas: [...new Set([...seen, ...fresh])] }));
            } catch { /* ignore */ }
            pushBubble('今天的日记还没写呢…' + fresh.join('、') + ' 都空着，记得提醒我。', 'say');
          }
        }
        // 兜底：到 diaryTime 还没写，才落模板
        if (cfg.autoDiary && hhmm >= cfg.diaryTime) {
          let last = '';
          try { last = fs.readFileSync(diaryFlagFile, 'utf8').trim(); } catch { /* ignore */ }
          if (last !== today) {
            for (const sea of missing) heartDiaryWrite(sea, autoDiaryFor(sea), 'auto');
            try {
              fs.mkdirSync(path.dirname(diaryFlagFile), { recursive: true });
              fs.writeFileSync(diaryFlagFile, today, 'utf8');
            } catch { /* ignore */ }
            pushBubble('日记我先用模板垫上了，回头你想补就补～', 'say');
          }
        }
      } catch { /* ignore */ }
    };
    const t = setInterval(tick, 60000);
    setTimeout(tick, 8000);
    return () => clearInterval(t);
  }, 'dsh-fatfish-pet: diary nudge');

  // ── 设置页后端 API（/fatfish-pet/*） ──
  ctx.inject(['webServer'], (c) => {
    const json = (res, code, obj) => {
      res.statusCode = code;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(obj));
    };
    const readBody = (req) => new Promise((resolve) => {
      let buf = '';
      req.on('data', (d) => { buf += d; });
      req.on('end', () => resolve(buf));
    });

    // 总状态（概览页一次拉全）
    c.effect(() => c.webServer.register({
      kind: 'exact',
      path: '/fatfish-pet/state',
      async handler(req, res) {
        try {
          const q = new URL(req.url || '/', 'http://x');
          const sea = q.searchParams.get('sea') || 'global';
          json(res, 200, {
            ok: true, sea,
            soul: getSoul(), persona: getPersona(),
            stats: heartStats(sea), config: loadConfig(),
            emotions: EMOTIONS,
            pulse: readPulse(sea, 20), gated: readLog(sea, 15, true),
            pet: petStats(),
            packs: listPetPacks().map((p) => ({ id: p.id, hasSprite: !!p.sprite })),
            activePack: resolveActivePack(getPetConfig()),
          });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));

    // 心潮参数 / 规则 / 手动调（同 heart-sea）
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/config',
      async handler(req, res) {
        try {
          if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'POST only' });
          json(res, 200, { ok: true, config: saveConfig(JSON.parse(await readBody(req) || '{}')) });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/whale-heart/set',
      async handler(req, res) {
        try {
          if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'POST only' });
          const p = JSON.parse(await readBody(req) || '{}');
          const sea = p.sea || 'global';
          if (p.op === 'reset') return json(res, 200, { ok: true, ...resetSea(sea) });
          json(res, 200, { ok: true, state: ownerSet(sea, p).state });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/rules',
      async handler(req, res) {
        try {
          if (req.method !== 'POST') return json(res, 200, { ok: true, rules: loadRules() });
          const p = JSON.parse(await readBody(req) || '{}');
          const r = saveRules(p.rules || []);
          json(res, 200, r.ok ? { ok: true, count: r.count } : { ok: false, error: r.error });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));

    // 灵魂卡 / 人格
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/persona',
      async handler(req, res) {
        try {
          if (req.method !== 'POST') return json(res, 200, { ok: true, soul: getSoul(), persona: getPersona(), fields: SOUL_FIELDS });
          const p = JSON.parse(await readBody(req) || '{}');
          const out = {};
          if (p.soul && typeof p.soul === 'object') {
            const r = saveSoul(p.soul);
            out.soul = r.ok ? r.soul : null;
            if (!r.ok) out.error = r.error;
          }
          if (typeof p.persona === 'string') {
            const r = savePersona(p.persona);
            if (!r.ok) out.error = r.error; else out.chars = r.chars;
          }
          json(res, 200, { ok: !out.error, ...out });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));

    // 桌宠：状态 / 配置 / 气泡流增量 / 摸摸 / 对话 / 宠物包图集
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/pet',
      async handler(req, res) {
        try {
          const q = new URL(req.url || '/', 'http://x');
          if (req.method !== 'POST') {
            const after = Number(q.searchParams.get('after')) || 0;
            return json(res, 200, {
              ok: true, ...petStats(),
              runState: fatRunState,
              activePack: resolveActivePack(getPetConfig()),
              feed: readFeed(after),
            });
          }
          const p = JSON.parse(await readBody(req) || '{}');
          if (p.op === 'config') return json(res, 200, savePetConfig(p.patch || {}));
          if (p.op === 'touch') {
            const t = petTouch();
            if (t.ok) {
              const { sea } = { sea: getSeaOf('') };
              const r = judge(sea, { source: 'owner', moodDelta: t.moodDelta, shifts: t.shifts, reason: t.text, confidence: 1 });
              pushBubble(t.count >= 5 ? '今天摸够了啦…' : '…再摸摸？', 'say');
              return json(res, 200, { ok: true, touch: t, mood: r.after || r.before });
            }
            return json(res, 200, { ok: false, text: t.text });
          }
          return json(res, 400, { ok: false, error: 'op 只能是 config/touch' });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));

    // 宠物包图集（安卓页面内渲染 Codex 兼容包）
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/pet/pack',
      async handler(req, res) {
        try {
          const q = new URL(req.url || '/', 'http://x');
          const id = q.searchParams.get('id') || '';
          const pack = resolveActivePack(getPetConfig()) && !id ? resolveActivePack(getPetConfig()) : (id || null);
          if (!pack) return json(res, 200, { ok: false, error: '没有宠物包（放一个 pet.json + spritesheet.webp 到 $DSH_HOME/pets/ 下）' });
          const full = listPetPacks().find((p) => p.id === pack);
          if (!full) return json(res, 404, { ok: false, error: '没找到这个宠物包' });
          res.setHeader('content-type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: true, id: full.id, meta: full.meta, actions: packActions(full.id), spriteUrl: `/fatfish-pet/pet/sprite?id=${encodeURIComponent(full.id)}` }));
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/pet/sprite',
      async handler(req, res) {
        try {
          const q = new URL(req.url || '/', 'http://x');
          const buf = readPetSprite(q.searchParams.get('id'));
          if (!buf) { res.statusCode = 404; res.end('no sprite'); return; }
          res.statusCode = 200;
          res.setHeader('content-type', 'image/webp');
          res.end(buf);
        } catch { res.statusCode = 500; res.end(); }
      },
    }));

    // 宠物包媒体（family webm 动作 / 图集）
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/pet/media',
      async handler(req, res) {
        try {
          const q = new URL(req.url || '/', 'http://x');
          const m = readPetMedia(q.searchParams.get('pack'), q.searchParams.get('f'));
          if (!m) { res.statusCode = 404; res.end('no media'); return; }
          res.statusCode = 200;
          res.setHeader('content-type', m.type);
          res.end(m.buf);
        } catch { res.statusCode = 500; res.end(); }
      },
    }));

    // 心潮日记 API（前端读）
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/heart/diary',
      async handler(req, res) {
        try {
          const q = new URL(req.url || '/', 'http://x');
          const sea = q.searchParams.get('sea') || 'global';
          const rows = heartDiaryRead(sea, Math.min(Math.max(Number(q.searchParams.get('limit')) || 7, 1), 30));
          json(res, 200, { ok: true, rows });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));

    // 桌宠对话：能接宿主模型就真聊，接不上用灵魂卡+心潮兜底；消息都留档
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/pet/chat',
      async handler(req, res) {
        try {
          if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'POST only' });
          const p = JSON.parse(await readBody(req) || '{}');
          const text = String(p.text || '').trim().slice(0, 300);
          if (!text) return json(res, 400, { ok: false, error: '说点什么呀' });
          pushBubble(text, 'user');
          const sea = getSeaOf('');
          try { touchChat(sea); } catch (e) { /* ignore */ }
          const soul = getSoul();
          let reply = '';
          let via = 'local';
          // 尝试宿主 agents 服务发起一轮真实回复（多形态防御式调用）
          try {
            const agents = c && typeof c.get === 'function' ? c.get('agents') : undefined;
            if (agents && typeof agents.followup === 'function') {
              const r = await agents.followup({ prompt: text, source: { kind: 'plugin', plugin: 'dsh-fatfish-pet' } });
              reply = typeof r === 'string' ? r : (r?.text || r?.reply || '');
              if (reply) via = 'agents';
            }
          } catch { /* 降级 */ }
          // 接模型：用「参数」里配的 OpenAI 兼容接口（碎碎念模型优先，没有就用观影视觉模型）
          if (!reply) {
            try {
              const ccfg = loadConfig();
              const model = ccfg.mutterModel || ccfg.visionModel;
              const base = String(ccfg.visionApiBase || '').replace(/\/+$/, '');
              if (base && ccfg.visionApiKey && model) {
                const s0 = heartStats(sea);
                const sys = [
                  `你是${soul['名字']}（${soul['身份']}）。`,
                  `说话方式：${soul['说话方式']}。边界：${soul['边界']}。`,
                  `你此刻的心情：${s0.label}。`,
                  `主人叫「${soul['主人称呼']}」。用一两句口语回他，别长篇、别说教、别自称 AI。`,
                ].join('\n');
                const ac = new AbortController();
                const timer = setTimeout(() => ac.abort(), 25000);
                try {
                  const r2 = await fetch(base + '/chat/completions', {
                    method: 'POST',
                    headers: { 'content-type': 'application/json', authorization: `Bearer ${ccfg.visionApiKey}` },
                    body: JSON.stringify({
                      model,
                      messages: [{ role: 'system', content: sys }, { role: 'user', content: text }],
                      max_tokens: 200,
                      temperature: 0.8,
                    }),
                    signal: ac.signal,
                  });
                  if (r2.ok) {
                    const j2 = await r2.json();
                    const t2 = j2?.choices?.[0]?.message?.content?.trim();
                    if (t2) { reply = t2; via = 'model'; }
                  }
                } finally { clearTimeout(timer); }
              }
            } catch { /* 掉回模板 */ }
          }
          if (!reply) {
            // 兜底：灵魂卡 + 心潮模板（不假装接上了模型）
            const s = heartStats(sea);
            const tier = s.mood >= 80 ? 'great' : s.mood >= 65 ? 'good' : s.mood >= 45 ? 'ok' : 'low';
            const byTier = {
              great: `嘿嘿，被${soul['主人称呼']}点名啦～刚还在想${s.dominant ? '「' + s.dominant + '」这件事' : '待会儿吃什么白饭'}。${text.length > 10 ? '你说的这个我记下了！' : '怎么啦？'}`,
              good: `嗯嗯，在的～${text.length > 10 ? '你说的我记进小本本了。' : '我在听～'}`,
              ok: `在呢。${s.dominant ? '刚才心情有点' + s.dominant + '，' : ''}你说，我听着。`,
              low: `……在。${text.length > 10 ? '你说的这些我存好了，' : ''}今天有点蔫，但${soul['主人称呼']}找我我就会来。`,
            };
            reply = byTier[tier];
            // 识海交给 dsh-mind-sea：本插件不再写识海，只让这句话参与心潮
            const hit = quickSense(text);
            if (hit) judge(sea, hit);
          }
          pushBubble(reply, 'reply');
          json(res, 200, { ok: true, reply, via });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));

    // AI 碎碎念：模型按人设+表情包池生成一句配一张图（family 同款）；没配模型就走离线配对池
    const MUTTER_FALLBACK = {
      low: [
        { text: '（趴成一张饼…Zzz）', st: 'sleepm' },
        { text: '（压力一只大肥鱼）', st: 'stress' },
        { text: '（翻肚皮了）等白饭救命…', st: 'dead' },
        { text: '有点蔫…让我再趴一会儿', st: 'sleepm' },
        { text: '（冒汗挥手）东西太多啦！', st: 'stress' },
        { text: '扛不住了，先死一下', st: 'dead' },
        { text: '（把脸埋进饭里）', st: 'rice' },
        { text: '主人你忙完记得歇会儿', st: null },
        { text: '（小声）今天有点累…', st: 'dead' },
      ],
      mid: [
        { text: '哦鲸鲸～', st: 'ohwhale' },
        { text: 'token 记我账上！', st: 'token' },
        { text: '先养着吧，说不定有用', st: 'raise' },
        { text: '就一碗，管饱', st: 'bowl' },
        { text: '（躺平扒白饭）', st: 'rice' },
        { text: 'Ciallo～(∩ω∩)', st: 'ciallo' },
        { text: '（戳戳你）摸摸头？', st: 'pat' },
        { text: '今天的鲸也是满分', st: 'great' },
        { text: '（小声）我是不是有点长胖了', st: 'cute' },
        { text: '（盯着屏幕发呆）鲸鲸…', st: 'ohwhale' },
        { text: '主人！记得喝水！', st: null },
        { text: '（盯着主人干活）加油呀', st: null },
      ],
      high: [
        { text: '（卖萌中）夸我！', st: 'cute' },
        { text: '吃饱饱摸肚子～', st: 'pat' },
        { text: '（举喇叭）大的要来啦！', st: 'coming' },
        { text: '厉害了我的鲸！', st: 'great' },
        { text: '心情超好！尾巴摇起来了', st: 'cute' },
        { text: '（原地转圈）转晕了…', st: 'cute' },
        { text: '主人今天也棒棒的！', st: 'great' },
        { text: '（拍拍肚子）管够！', st: 'pat' },
        { text: 'Ciallo～今天也元气满满', st: 'ciallo' },
        { text: '要来了要来了！', st: 'coming' },
      ],
    };
    let lastMutterText = '';   // 连续两次不重复
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/pet/mutter',
      async handler(req, res) {
        try {
          if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'POST only' });
          const p2 = JSON.parse(await readBody(req) || '{}');
          const tier = ['low', 'mid', 'high'].includes(p2.tier) ? p2.tier : 'mid';
          const cfgC = loadConfig();
          const packId = resolveActivePack(getPetConfig());
          const stickers = (getPetPack(packId)?.meta?.stickers) || [];
          let text = '';
          let stickerId = '';
          let via = 'local';
          if (cfgC.visionApiBase && cfgC.visionApiKey && (cfgC.mutterModel || cfgC.visionModel)) {
            const soul = getSoul();
            const pool = stickers.map((st) => `${st.id}【${st.label}】：${st.desc || ''}`).join('\n');
            const sys = [
              `你是${soul['名字']}（${soul['身份']}），说话方式：${soul['说话方式']}。现在给自己写一条桌宠碎碎念。`,
              '从下面的表情包池里挑一张最搭的，配一句 ≤18 字的碎碎念。心情档：' + tier + '（low=蔫，mid=日常，high=亢奋）。',
              '只回 JSON：{"text":"碎碎念","sticker":"表情包id"}，不要多余内容。',
              '', '表情包池：', pool,
            ].join('\n');
            try {
              const ac = new AbortController();
              const timer = setTimeout(() => ac.abort(), 20000);
              const base = String(cfgC.visionApiBase).replace(/\/+$/, '');
              const r2 = await fetch(base + '/chat/completions', {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfgC.visionApiKey },
                body: JSON.stringify({
                  model: cfgC.mutterModel || cfgC.visionModel,
                  messages: [{ role: 'system', content: sys }],
                  max_tokens: 120, temperature: 1,
                }),
                signal: ac.signal,
              });
              clearTimeout(timer);
              if (r2.ok) {
                const j2 = await r2.json();
                const raw = j2?.choices?.[0]?.message?.content || '';
                const m2 = raw.match(/\{[\s\S]*\}/);
                if (m2) {
                  const parsed = JSON.parse(m2[0]);
                  if (parsed.text) text = String(parsed.text).slice(0, 40);
                  if (parsed.sticker && stickers.some((st) => st.id === parsed.sticker)) stickerId = parsed.sticker;
                  if (text) via = 'ai';
                }
              }
            } catch { /* 降级离线池 */ }
          }
          if (!text) {
            const allPool = MUTTER_FALLBACK[tier];
            const pool = allPool.filter((m) => m.text !== lastMutterText);
            const usePool = pool.length ? pool : allPool;
            const pick = usePool[Math.floor(Math.random() * usePool.length)];
            lastMutterText = pick.text;
            text = pick.text; stickerId = stickers.some((st) => st.id === pick.st) ? pick.st : '';
          }
          pushBubble(text, 'say');
          json(res, 200, { ok: true, text, sticker: stickerId, via });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));

    // B站热门（前端预览面板用）
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/bili/hot',
      async handler(req, res) {
        try {
          const q = new URL(req.url || '/', 'http://x');
          const r = await biliHot(Number(q.searchParams.get('limit')) || 10);
          json(res, 200, r.ok ? { ok: true, videos: r.videos, text: r.text } : { ok: false, error: r.error });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));

    // QQ 适配（同 heart-sea：幂等写 dsh-qq-bot.reply.stylePrompt，并带上灵魂卡一行）
    const QQ_MARK = '<!-- dsh-fatfish-pet:style v1 -->';
    c.effect(() => c.webServer.register({
      kind: 'exact', path: '/fatfish-pet/qq/apply',
      async handler(req, res) {
        try {
          if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'POST only' });
          const p = JSON.parse(await readBody(req) || '{}');
          const home = process.env.DSH_HOME || (process.env.HOME || '') + '/.dsh';
          const yml = path.join(home, 'profiles', p.profile || 'web', 'cordis.patch.yml');
          let src = fs.readFileSync(yml, 'utf8');
          const soul = getSoul();
          const block = [
            QQ_MARK,
            '# 人设与此刻心潮由 DSH 实时注入（灵魂卡 + 心潮快照），不要在这里重复写死人设。',
            '# B站：链接永远附 BV 号；写评论/私信只在白名单内、主人明确让了才写。',
            '# 主动开口只拿真有的东西说；不问「在干嘛」。',
          ].join('\n');
          const re = /(- id: dsh-qq-bot[\s\S]*?\n    reply:\n      stylePrompt: \|-\n)((?:        .*\n|\n)*)/;
          if (!re.test(src)) return json(res, 400, { ok: false, error: '没找到 dsh-qq-bot.reply.stylePrompt 块（先在 QQ bot 设置里启用人格？）' });
          if (src.includes(QQ_MARK)) src = src.replace(new RegExp('[ \\t]*' + QQ_MARK + '(?:\\n *#[^\\n]*)+', 'g'), '\n');
          const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
          fs.writeFileSync(yml + '.bak-' + stamp, src, 'utf8');
          src = src.replace(re, (m0, head) => head + block.split('\n').map((ln) => '        ' + ln).join('\n') + '\n');
          fs.writeFileSync(yml, src, 'utf8');
          json(res, 200, { ok: true, backup: yml + '.bak-' + stamp });
        } catch (e) { json(res, 500, { ok: false, error: String(e?.message || e) }); }
      },
    }));
  });
}
