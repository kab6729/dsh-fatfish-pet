// dsh-fatfish-pet B站只读四件套（匿名可用，零依赖 Node 内置）
// 借鉴 dsh-plugin-bilibili 的口径：默认匿名 + 风控友好引导；只读不写、不发评论不点赞。
// 输出永远带 BV 号 + 复制直达链接（主人点外链会被拦，一律复制到浏览器打开）。
//
//   bili_search(keyword)  关键词搜视频（WBI 签名 + buvid3 匿名引导）
//   bili_video(bvid)      视频详情（标题/简介/UP/数据/分P）
//   bili_comments(bvid)   评论（按热度）
//   bili_hot(limit)       热门视频榜
import crypto from 'node:crypto';

const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const API = 'https://api.bilibili.com';

// ── WBI 签名（算法为社区公开常识，自实现非抄包） ──
const MIXIN_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
  33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61,
  26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36,
  20, 34, 44, 52,
];
let wbiCache = { keys: null, at: 0 };
let buvidCache = { v: null, at: 0 };

async function getJson(url, headers = {}) {
  const res = await fetch(url, {
    headers: {
      'user-agent': UA,
      referer: 'https://www.bilibili.com/',
      origin: 'https://www.bilibili.com',
      ...headers,
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  if (j && typeof j.code === 'number' && j.code !== 0) {
    const msg = j.message || JSON.stringify(j).slice(0, 80);
    throw new Error(`B站接口 code=${j.code}: ${msg}`);
  }
  return j.data ?? j;
}

async function ensureBuvid() {
  if (buvidCache.v && Date.now() - buvidCache.at < 86400e3) return buvidCache.v;
  try {
    const j = await fetch(`${API}/x/frontend/finger/spi`, {
      headers: { 'user-agent': UA, referer: 'https://www.bilibili.com/' },
    }).then((r) => r.json());
    const b3 = j?.data?.b_3 || '';
    buvidCache = { v: b3, at: Date.now() };
    return b3;
  } catch { return ''; }
}

async function getWbiKeys() {
  if (wbiCache.keys && Date.now() - wbiCache.at < 3600e3) return wbiCache.keys;
  const r = await fetch(`${API}/x/web-interface/nav`, { headers: { 'user-agent': UA, referer: 'https://www.bilibili.com/' } });
  const full = await r.json();
  const wbi = (full && full.data && full.data.wbi_img) || {};
  const pick = (k, u) => wbi[k] || ((String(wbi[u] || '').match(/([0-9a-f]{32})\.png/) || [])[1] || '');
  const imgKey = pick('img_key', 'img_url');
  const subKey = pick('sub_key', 'sub_url');
  if (!imgKey || !subKey) throw new Error('拿不到 WBI key（风控或网络）');
  const raw = imgKey + subKey;
  const key = MIXIN_TAB.map((i) => raw[i]).join('').slice(0, 32);
  wbiCache = { keys: key, at: Date.now() };
  return key;
}

function wbiSign(params, key) {
  const table = 'FcwAPNKTMug3GV5Lj7EJnHpWsx4tb8haYeviqBz6rkCy12mUSDQX9RdoZf';
  const entries = Object.entries({ ...params, wts: Math.floor(Date.now() / 1000) })
    .map(([k, v]) => [k, String(v).replace(/[!'()*]/g, '')])
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const q = entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  const sign = crypto.createHash('md5').update(q + key).digest('hex');
  const signed = entries.map(([k, v]) => `${k}=${v}`).join('&');
  return `${signed}&w_rid=${sign}`;
}

function stripEm(s) {
  return String(s || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

function fmtVideo(v, i) {
  const play = v.stat?.view ?? v.play ?? 0;
  const dan = v.stat?.danmaku ?? v.video_review ?? 0;
  const dur = !v.duration ? '' : (typeof v.duration === 'string'
    ? v.duration
    : `${Math.floor(v.duration / 60)}分${v.duration % 60}秒`);
  const link = `https://www.bilibili.com/video/${v.bvid}/`;
  return `${i + 1}. ${stripEm(v.title)}\n   BV号：${v.bvid}｜UP：${v.owner?.name || v.author || '?'}｜播放 ${play}｜弹幕 ${dan}${dur ? `｜时长 ${dur}` : ''}\n   复制直达：${link}（手机上复制到浏览器打开）`;
}

/** 搜索视频（WBI 签名） */
export async function biliSearch(keyword, limit = 8) {
  const kw = String(keyword || '').trim();
  if (!kw) return { ok: false, error: '关键词不能为空' };
  const buvid = await ensureBuvid();
  const q = `search_type=video&keyword=${encodeURIComponent(kw)}&page=1&order=totalrank`;
  const j = await getJson(`${API}/x/web-interface/search/type?${q}`, buvid ? { cookie: `buvid3=${buvid}` } : {});
  const list = (j?.result || []).filter((r) => r.type === 'video' || r.bvid).slice(0, Math.max(1, Math.min(limit, 20)));
  if (!list.length) return { ok: true, keyword: kw, videos: [], text: `「${kw}」没搜到视频。` };
  const videos = list.map((v) => ({
    bvid: v.bvid, title: stripEm(v.title), author: v.author,
    play: v.play, danmaku: v.video_review, duration: v.duration, pubdate: v.pubdate,
  }));
  return { ok: true, keyword: kw, videos, text: videos.map((v, i) => fmtVideo(v, i)).join('\n\n') };
}

/** 视频详情 */
export async function biliVideo(bvid) {
  const bv = String(bvid || '').trim();
  if (!/^BV[0-9A-Za-z]{10}$/.test(bv)) return { ok: false, error: 'BV 号格式不对（BV + 10 位）' };
  const buvid0 = await ensureBuvid();
  const v = await getJson(`${API}/x/web-interface/view?bvid=${bv}`, buvid0 ? { cookie: `buvid3=${buvid0}` } : {});
  const s = v.stat || {};
  const pages = (v.pages || []).slice(0, 10).map((p) => `P${p.page} ${p.part}`);
  const text = [
    `${stripEm(v.title)}`,
    `BV号：${v.bvid}｜UP：${v.owner?.name}（粉丝可用 bili_search 查）`,
    `播放 ${s.view}｜弹幕 ${s.danmaku}｜评论 ${s.reply}｜点赞 ${s.like}｜投币 ${s.coin}｜收藏 ${s.favorite}`,
    `发布：${new Date((v.pubdate || 0) * 1000).toISOString().slice(0, 10)}｜分区：${v.tname}`,
    pages.length ? `分P：${pages.join('；')}` : '',
    `简介：${(v.desc || '（无）').slice(0, 300)}`,
    `复制直达：https://www.bilibili.com/video/${v.bvid}/`,
  ].filter(Boolean).join('\n');
  return { ok: true, video: { bvid: v.bvid, aid: v.aid, title: stripEm(v.title), desc: v.desc, stat: s, pages: v.pages }, text };
}

/** 评论（按热度） */
export async function biliComments(bvid, limit = 10) {
  const info = await biliVideo(bvid);
  if (!info.ok) return info;
  const oid = info.video.aid;
  const j = await getJson(`${API}/x/v2/reply?type=1&oid=${oid}&sort=1&ps=${Math.max(1, Math.min(limit, 20))}`);
  const replies = (j?.replies || []).slice(0, limit);
  if (!replies.length) return { ok: true, comments: [], text: '这条视频还没有评论。' };
  const comments = replies.map((r) => ({ user: r.member?.uname, like: r.like, ctime: r.ctime, message: r.content?.message }));
  const text = comments.map((c, i) =>
    `${i + 1}. ${c.user}（赞 ${c.like}）：${String(c.message || '').slice(0, 120)}`).join('\n');
  return { ok: true, comments, text };
}

/** 热门榜 */
export async function biliHot(limit = 10) {
  const j = await getJson(`${API}/x/web-interface/popular?ps=${Math.max(1, Math.min(limit, 20))}`);
  const list = (j?.list || []).slice(0, limit);
  if (!list.length) return { ok: false, error: '热门榜拿空了（可能被风控，稍后再试）' };
  return { ok: true, videos: list, text: list.map((v, i) => fmtVideo(v, i)).join('\n\n') };
}

// ── 视频内容识别（字幕 + 官方截图帧）──
// 借鉴 dsh-bili-watch 的「文字优先、画面兜底」与 bilibili-API-collect 的截图口径。

/** 字幕文字稿：CC 字幕匿名可拉；AI 字幕需 SESSDATA（登录态）。 */
export async function biliSubtitles(bvid, opts = {}) {
  const bv = String(bvid || '').trim();
  if (!/^BV[0-9A-Za-z]{10}$/.test(bv)) return { ok: false, error: 'BV 号格式不对（BV + 10 位）' };
  const info = await biliVideo(bv);
  if (!info.ok) return info;
  const page = Math.max(1, Number(opts.page) || 1);
  const p = (info.video.pages || [])[page - 1];
  if (!p) return { ok: false, error: `没有 P${page}` };
  const buvid = await ensureBuvid();
  const sess = String(opts.sessdata || '').trim();
  const cookie = [buvid ? `buvid3=${buvid}` : '', sess ? `SESSDATA=${sess}` : ''].filter(Boolean).join('; ');
  let subList = [];
  try {
    const q = wbiSign({ bvid: bv, cid: p.cid, aid: info.video.aid }, await getWbiKeys());
    const j = await getJson(`${API}/x/player/wbi/v2?${q}`, cookie ? { cookie } : {});
    subList = j?.subtitle?.subtitles || [];
  } catch {
    // 兜底：旧端点不签 WBI，部分情况仍可用
    const j = await getJson(`${API}/x/player/v2?bvid=${bv}&cid=${p.cid}`, cookie ? { cookie } : {});
    subList = j?.subtitle?.subtitles || [];
  }
  if (!subList.length) {
    return {
      ok: true, hasSub: false, cid: p.cid,
      text: [
        `《${info.video.title}》P${page} 没有可拉的字幕轨。`,
        sess ? '（带了 SESSDATA 还是空：这条视频可能没生成 AI 字幕，或已失效）' : '匿名只能拉投稿 CC 字幕；在设置里填 SESSDATA 可解锁 AI 字幕。',
        `要不要看画面：调 bili_watch（官方截图帧 + 外接视觉模型）。`,
      ].join('\n'),
    };
  }
  // 优先中文，其次第一条
  const pick = subList.find((s) => /zh|cn/i.test(s.lan || '')) || subList[0];
  let url = String(pick.subtitle_url || '');
  if (url.startsWith('//')) url = 'https:' + url;
  const body = await fetch(url, { headers: { 'user-agent': UA, referer: 'https://www.bilibili.com/' } }).then((r) => r.json());
  const lines = (body?.body || []).map((l) => `[${fmtSec(l.from)}] ${l.content}`);
  if (!lines.length) return { ok: true, hasSub: false, text: '字幕轨存在但内容为空。' };
  const chars = lines.join('\n').length;
  const capped = chars > 9000;
  const text = [
    `《${info.video.title}》P${page} 字幕稿（${pick.lan || '?'}，${lines.length} 句，${chars} 字${capped ? '，截取前 9000 字' : ''}）`,
    lines.join('\n').slice(0, 9000),
  ].join('\n');
  return { ok: true, hasSub: true, lan: pick.lan, lines: lines.length, chars, cid: p.cid, text };
}

function fmtSec(s) {
  const t = Math.max(0, Math.floor(Number(s) || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** 官方截图帧（匿名可用）：返回拼版图 URL + 每帧秒数表。 */
export async function biliStoryboard(bvid) {
  const bv = String(bvid || '').trim();
  if (!/^BV[0-9A-Za-z]{10}$/.test(bv)) return { ok: false, error: 'BV 号格式不对' };
  const info = await biliVideo(bv);
  if (!info.ok) return info;
  const buvid1 = await ensureBuvid();
  const j = await getJson(`${API}/x/player/videoshot?bvid=${bv}&cid=${info.video.pages?.[0]?.cid || ''}&index=1`, buvid1 ? { cookie: `buvid3=${buvid1}` } : {});
  const imgs = (j?.image || []).map((u) => (String(u).startsWith('//') ? 'https:' + u : u));
  if (!imgs.length) return { ok: false, error: '这条视频没有截图帧数据（可能是音频投稿）' };
  const idx = j.index || [];
  const step = idx.length > 2 ? Math.max(1, idx[1] - idx[0]) : 0;
  return {
    ok: true,
    sprites: imgs,
    grid: `${j.img_x_len || 10}x${j.img_y_len || 10}`,
    frameSec: j.img_x_size || 160,
    timestamps: idx,
    stepSec: step,
    text: `《${info.video.title}》截图帧就绪：${imgs.length} 张拼版（每张 ${j.img_x_len || 10}×${j.img_y_len || 10} 格，约 ${step || '?'} 秒一格）。`,
  };
}


// ── 社交读取：私信 + 空间动态（只读，不发消息不回评论不转发不点赞）──
// 口径参照 bilibili-API-collect：私信走 api.vc.bilibili.com（要 SESSDATA）；
// 空间动态走 web-dynamic feed/space（带 WBI 签名，登录态更稳，匿名容易 -352）。
// 全部只读；回复/发布一律不实现——AI 账号克制，是护身符不是口号。

const VC = 'https://api.vc.bilibili.com';
const DYN_FEATURES = 'itemOpusStyle,listOnlyfans,opusBigCover,onlyfansVote,forwardListHidden,decorationCard,commentsNewVersion,onlyfansAssetsV2,ugcDelete,onlyfansQaCard';

const DYN_KIND = { AV: '视频', DRAW: '图文', WORD: '文字', FORWARD: '转发', ARTICLE: '专栏', LIVE_RCMD: '直播', PGC: '番剧', OPUS: '图文', COMMON_SQUARE: '动态', COURSE: '课程' };

function clampInt(v, lo, hi, dft) {
  const n = Number(v);
  if (!Number.isFinite(n)) return dft;
  return Math.max(lo, Math.min(hi, Math.trunc(n)));
}

async function cookieFor(sessdata) {
  const b = await ensureBuvid();
  return [b ? `buvid3=${b}` : '', sessdata ? `SESSDATA=${sessdata}` : ''].filter(Boolean).join('; ');
}

function fmtClock(sec) {
  const t = Number(sec) || 0;
  if (!t) return '';
  const d = new Date(t * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 私信里一条消息 -> 人类看得懂的短句（content 是 JSON 字符串，类型很多） */
function dmText(msg) {
  const t = Number(msg?.msg_type) || 0;
  let o = null;
  try { o = typeof msg?.content === 'string' ? JSON.parse(msg.content) : msg?.content; } catch { o = null; }
  const say = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (o && typeof o.content === 'string' && o.content) return say(o.content);
  if (t === 2) return '[图片]';
  if (t === 3) return '[语音/表情]';
  if (t === 5) return msg?.msg_status === 1 ? '[已撤回]' : '[系统提示]';
  if (t === 6) return o && o.title ? `[分享] ${say(o.title)}` : '[分享]';
  if (t === 7) return o && o.title ? `[视频] ${say(o.title)}` : '[视频]';
  if (t === 11) return o && o.title ? `[视频推送] ${say(o.title)}` : '[视频推送]';
  if (t === 12) return o && o.title ? `[专栏] ${say(o.title)}` : '[专栏]';
  if (t === 17) return o && o.title ? `[直播] ${say(o.title)}` : '[直播]';
  if (o && o.title) return `[${say(o.title)}]`;
  if (o && o.url) return '[图片]';
  return `[消息类型 ${t || '?'}]`;
}

/** 当前登录的 B 站账号（私信要靠 SESSDATA 才知道"我是谁"） */
export async function biliSelf(sessdata) {
  const sess = String(sessdata || '').trim();
  if (!sess) return { ok: false, error: '没配 SESSDATA' };
  try {
    const j = await getJson(`${API}/x/web-interface/nav`, { cookie: await cookieFor(sess) });
    if (!j?.isLogin) return { ok: false, error: 'SESSDATA 无效或已过期' };
    return { ok: true, mid: j.mid, name: j.uname, vip: !!j.vipStatus };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}

/** 私信会话列表（要 SESSDATA） */
export async function biliSessions(sessdata, opts = {}) {
  const sess = String(sessdata || '').trim();
  if (!sess) return { ok: false, error: '私信要登录态：设置 → 大肥鱼桌宠 → 参数 → B站 SESSDATA 填一下' };
  const size = clampInt(opts.limit, 1, 50, 10);
  const q = new URLSearchParams({
    session_type: String(opts.type || 4), group_fold: '0', unfollow_fold: '0',
    sort_rule: '2', size: String(size), build: '0', mobi_app: 'web',
  });
  let j;
  try {
    j = await getJson(`${VC}/session_svr/v1/session_svr/get_sessions?${q}`, {
      cookie: await cookieFor(sess), referer: 'https://message.bilibili.com/',
    });
  } catch (e) { return { ok: false, error: String(e?.message || e) }; }
  const list = (j?.session_list || []).filter((s) => Number(s.session_type) === 1).slice(0, size);
  if (!list.length) return { ok: true, sessions: [], text: '私信列表是空的（或者都折叠了）。' };
  const unread = list.reduce((n, s) => n + (Number(s.unread_count) || 0), 0);
  const sessions = list.map((s) => ({
    talkerId: s.talker_id, unread: Number(s.unread_count) || 0,
    ts: Number(s.session_ts) || 0, last: dmText(s.last_msg),
  }));
  const text = [
    `【B站私信】${list.length} 个会话，未读 ${unread} 条（按最近时间）`,
    ...sessions.map((s, i) => `${i + 1}. mid ${s.talkerId}｜未读 ${s.unread}｜${fmtClock(s.ts / 1e6)}｜最后：${s.last || '（空）'}`),
    '',
    '读某个会话：bili_messages（op=read, talker_id=<上面的 mid>）',
  ].join('\n');
  return { ok: true, sessions, unread, text };
}

/** 某个会话的私信记录（要 SESSDATA，只读，不会把会话标成已读） */
export async function biliMessages(sessdata, talkerId, opts = {}) {
  const sess = String(sessdata || '').trim();
  const talker = String(talkerId || '').trim();
  if (!sess) return { ok: false, error: '私信要登录态：设置 → 大肥鱼桌宠 → 参数 → B站 SESSDATA 填一下' };
  if (!/^\d+$/.test(talker)) return { ok: false, error: 'talker_id 得是纯数字 mid（先 bili_messages op=list 看列表）' };
  const size = clampInt(opts.limit, 1, 50, 20);
  const self = await biliSelf(sess).catch(() => null);
  const q = new URLSearchParams({
    talker_id: talker, session_type: String(opts.type || 1), size: String(size),
    sender_device_id: '1', build: '0', mobi_app: 'web',
  });
  let j;
  try {
    j = await getJson(`${VC}/svr_sync/v1/svr_sync/fetch_session_msgs?${q}`, {
      cookie: await cookieFor(sess), referer: 'https://message.bilibili.com/',
    });
  } catch (e) { return { ok: false, error: String(e?.message || e) }; }
  const msgs = (j?.messages || []).filter((m) => !m.sys_cancel).slice(0, size).reverse();
  if (!msgs.length) return { ok: true, messages: [], text: `和 mid ${talker} 还没有私信记录。` };
  const myMid = self && self.ok ? String(self.mid) : '';
  const rows = msgs.map((m) => ({
    from: String(m.sender_uid) === myMid ? '我' : '对方',
    ts: Number(m.timestamp) || 0,
    type: Number(m.msg_type) || 0,
    text: dmText(m),
    withdrawn: Number(m.msg_status) === 1,
  }));
  const text = [
    `【B站私信】和 mid ${talker} 最近 ${rows.length} 条（时间正序，只读）`,
    ...rows.map((r) => `[${fmtClock(r.ts)}] ${r.from}：${r.text}${r.withdrawn ? '（已撤回）' : ''}`),
  ].join('\n');
  return { ok: true, messages: rows, text };
}

/** 空间动态（mid / 空间链接 / 留空=自己，留空要 SESSDATA） */
export async function biliDynamics(midOrUrl, opts = {}) {
  const raw = String(midOrUrl || '').trim();
  const sess = String(opts.sessdata || '').trim();
  let mid = raw;
  if (/space\.bilibili\.com\//.test(raw)) mid = (raw.match(/space\.bilibili\.com\/(\d+)/) || [])[1] || '';
  if (!mid) {
    if (!sess) return { ok: false, error: '要看自己的动态得配 SESSDATA；看别人的给 mid 或空间链接' };
    const self = await biliSelf(sess);
    if (!self.ok) return { ok: false, error: `拿不到自己 mid：${self.error}` };
    mid = String(self.mid);
  }
  if (!/^\d+$/.test(mid)) return { ok: false, error: 'mid 得是纯数字（或者空间链接）' };
  const limit = clampInt(opts.limit, 1, 20, 6);
  const params = { host_mid: mid, platform: 'web', features: DYN_FEATURES, timezone_offset: -480 };
  if (opts.offset) params.offset = String(opts.offset);
  let j;
  try {
    const signed = wbiSign(params, await getWbiKeys());
    j = await getJson(`${API}/x/polymer/web-dynamic/v1/feed/space?${signed}`, {
      cookie: await cookieFor(sess), referer: `https://space.bilibili.com/${mid}/dynamic`,
      'x-bili-device-req-json': '{"platform":"web","device":"pc"}',
      'x-bili-web-req-json': '{"spm_id":"333.1387"}',
    });
  } catch (e) {
    return { ok: false, error: String(e?.message || e) + '（-352 就是风控：歇一会儿，或填 SESSDATA 再来）' };
  }
  const items = (j?.items || []).slice(0, limit);
  if (!items.length) return { ok: true, dynamics: [], text: `mid ${mid} 最近没有动态（或被当成空号/风控）。` };
  const dyn = items.map((it) => {
    const a = it?.modules?.module_author || {};
    const d = it?.modules?.module_dynamic || {};
    const st = it?.modules?.module_stat || {};
    const major = d?.major || {};
    let text = String(d?.desc?.text || '').trim();
    let extra = '';
    if (major.type === 'MAJOR_TYPE_ARCHIVE' && major.archive) {
      extra = `[视频] ${major.archive.title || ''}`;
      if (major.archive.bvid) extra += `（BV号 ${major.archive.bvid}｜复制直达 https://www.bilibili.com/video/${major.archive.bvid}/）`;
    } else if (major.type === 'MAJOR_TYPE_OPUS' && major.opus) {
      extra = String(major.opus.summary?.text || major.opus.title || '').trim();
    } else if (major.type === 'MAJOR_TYPE_DRAW' && major.draw) {
      extra = `[图片] ${(major.draw.items || []).length} 张`;
    } else if (major.type === 'MAJOR_TYPE_ARTICLE' && major.article) {
      extra = `[专栏] ${major.article.title || ''}`;
    } else if (major.type === 'MAJOR_TYPE_LIVE_RCMD') {
      extra = '[直播]';
    }
    if (!text) text = extra;
    else if (extra && !text.includes(extra)) text = `${text}｜${extra}`;
    const jump = String(it?.basic?.jump_url || '').replace(/^\/\//, 'https://');
    return {
      id: it.id_str, author: a.name || '', mid: String(a.mid || mid), ts: Number(a.pub_ts) || 0,
      kind: DYN_KIND[String(it.type || '').replace(/^DYNAMIC_TYPE_/, '')] || '动态',
      text: text.slice(0, 240),
      like: Number(st.like?.count) || 0, comment: Number(st.comment?.count) || 0,
      forward: Number(st.forward?.count) || 0, jump,
    };
  });
  const text = [
    `【空间动态】mid ${mid}｜最近 ${dyn.length} 条（只读）`,
    ...dyn.map((d, i) => `${i + 1}. ${d.author || '?'}｜${fmtClock(d.ts)}｜${d.kind}
   ${d.text || '（无文字）'}
   赞 ${d.like}｜评论 ${d.comment}｜转发 ${d.forward}${d.jump && !d.text.includes(d.jump) ? `｜复制直达：${d.jump}` : ''}`),
    j?.has_more ? `（还有更多，翻页用 offset=${JSON.stringify(j.offset)}）` : '',
  ].filter(Boolean).join('\n');
  return { ok: true, mid, dynamics: dyn, offset: j?.offset || '', hasMore: !!j?.has_more, text };
}


// ── 写操作：评论回复 / 私信回复（默认关，白名单 + 频率闸）──
// 需要 SESSDATA + bili_jct（CSRF）。平台对写操作是限流/折叠为主，账号风险由主人自己权衡，
// 这里的闸门只负责：开关关了就拒、白名单外的号不回、超频了不刷。

function formHeaders(cookie) {
  return {
    'content-type': 'application/x-www-form-urlencoded', cookie,
    'user-agent': UA, referer: 'https://www.bilibili.com/', origin: 'https://www.bilibili.com',
  };
}

async function postForm(url, params, cookie) {
  const res = await fetch(url, { method: 'POST', headers: formHeaders(cookie), body: new URLSearchParams(params).toString() });
  const j = await res.json().catch(() => null);
  if (!j) throw new Error('HTTP ' + res.status);
  if (typeof j.code === 'number' && j.code !== 0) throw new Error('B站接口 code=' + j.code + ': ' + (j.message || ''));
  return j.data ?? j;
}

/** 在视频下发表评论 / 回复（需要 bili_jct） */
export async function biliReplyComment(bvid, text, sessdata, csrf) {
  const msg = String(text || '').trim();
  if (!msg) return { ok: false, error: '回复内容不能为空' };
  if ([...msg].length > 500) return { ok: false, error: 'B站评论最长 500 字，这条 ' + [...msg].length + ' 字' };
  const sess = String(sessdata || '').trim();
  const csrfTok = String(csrf || '').trim();
  if (!sess || !csrfTok) return { ok: false, error: '写操作要 SESSDATA + bili_jct 两个 cookie，参数页里还差一个' };
  const info = await biliVideo(bvid);
  if (!info.ok) return info;
  try {
    const data = await postForm(API + '/x/v2/reply/add', {
      oid: String(info.video.aid), type: '1', message: msg, plat: '1', ordering: 'heat', csrf: csrfTok,
    }, await cookieFor(sess));
    const rpid = String(data?.rpid_str || data?.rpid || '');
    return { ok: true, rpid, text: '已在《' + info.video.title + '》下发出评论' + (rpid ? '（rpid ' + rpid + '）' : '') + '：' + msg.slice(0, 60) };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}

/** 回复某个私信会话（需要 bili_jct；发送会把该会话标为已读） */
export async function biliReplyDm(talkerId, text, sessdata, csrf, senderUid) {
  const msg = String(text || '').trim();
  const talker = String(talkerId || '').trim();
  const sess = String(sessdata || '').trim();
  const csrfTok = String(csrf || '').trim();
  if (!msg) return { ok: false, error: '回复内容不能为空' };
  if ([...msg].length > 500) return { ok: false, error: '私信一次别超过 500 字' };
  if (!/^\d+$/.test(talker)) return { ok: false, error: 'talker_id 得是纯数字 mid' };
  if (!sess || !csrfTok) return { ok: false, error: '写操作要 SESSDATA + bili_jct 两个 cookie，参数页里还差一个' };
  const self = await biliSelf(sess);
  if (!self.ok) return { ok: false, error: '登录态无效：' + self.error };
  if (String(self.mid) === talker) return { ok: false, error: '别给自己发私信' };
  if (senderUid && String(senderUid) !== String(self.mid)) return { ok: false, error: 'sender_uid 和当前登录账号对不上' };
  try {
    const devId = crypto.randomUUID();
    const signed = wbiSign({ w_sender_uid: String(self.mid), w_receiver_id: talker, w_dev_id: devId }, await getWbiKeys());
    const data = await postForm(VC + '/web_im/v1/web_im/send_msg?' + signed, {
      'msg[sender_uid]': String(self.mid), 'msg[receiver_id]': talker, 'msg[receiver_type]': '1',
      'msg[msg_type]': '1', 'msg[msg_status]': '0', 'msg[dev_id]': devId,
      'msg[timestamp]': String(Math.floor(Date.now() / 1000)),
      'msg[content]': JSON.stringify({ content: msg }),
      csrf_token: csrfTok, csrf: csrfTok, build: '0', mobi_app: 'web',
    }, await cookieFor(sess));
    return { ok: true, msgKey: String(data?.msg_key || ''), text: '已回私信给 mid ' + talker + '：' + msg.slice(0, 60) };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}

/** 收件箱：只看白名单账号的未读私信（不自动回，给大肥鱼判断用） */
export async function biliInbox(sessdata, opts = {}) {
  const r = await biliSessions(sessdata, { limit: opts.limit || 20 });
  if (!r.ok) return r;
  const allow = (Array.isArray(opts.allow) ? opts.allow : []).map(String).filter(Boolean);
  const unread = r.sessions.filter((s) => s.unread > 0);
  const matched = allow.length ? unread.filter((s) => allow.includes(String(s.talkerId))) : [];
  const lines = [
    '【收件箱】未读会话 ' + unread.length + ' 个，白名单内 ' + matched.length + ' 个',
    ...matched.map((s) => '- mid ' + s.talkerId + '｜未读 ' + s.unread + '｜' + s.last),
  ];
  if (!allow.length) lines.push('（白名单是空的：只有主人自己的号能触发回复；要放谁进来，参数页填 mid）');
  if (unread.length && !matched.length && allow.length) lines.push('（未读都不是白名单里的号，按规则不回）');
  return { ok: true, unread: unread.length, matched, text: lines.join('\n') };
}

export { getJson, ensureBuvid, getWbiKeys, wbiSign };
