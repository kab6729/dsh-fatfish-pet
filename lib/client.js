// dsh-fatfish-pet — 统一前端（browser half）
// 两块：① 设置页（插件页/设置页都能进）7 页签：概览/人格/心潮/桌宠/B站/QQ/参数
//       ② 悬浮球桌宠：页面内置顶悬浮层，触摸拖拽（安卓 WebView 可用），
//          点按展开菜单（摸摸/点播动作/聊天/设置/收起），长按同款菜单，身上带对话输入框。
//          支持 Codex 兼容宠物包（pet.json + spritesheet.webp，零转换），没有包就画内置 SVG 小鲸鱼。
//          配置全存服务端，绕开安卓 WebView 不持久化 localStorage 的坑。
window.__ModuleLoader__.load({
  id: 'dsh-fatfish-pet',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
    var React = require('react');
    var h = React.createElement;
    var useState = React.useState;
    var useEffect = React.useEffect;
    var useCallback = React.useCallback;

    var API = '/fatfish-pet';
    function post(path, body) {
      return fetch(API + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
      }).then(function (r) { return r.json(); });
    }
    function get(path) {
      return fetch(API + path).then(function (r) { return r.json(); });
    }

    var css = [
      '.wh-page{display:flex;flex-direction:column;gap:14px;padding:2px 2px 28px;box-sizing:border-box;max-width:780px}',
      '.wh-page *{box-sizing:border-box}',
      '.wh-tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));padding-bottom:8px}',
      '.wh-tab{border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary,inherit);border-radius:9px;padding:6px 14px;font-size:13px;cursor:pointer}',
      '.wh-tab:hover{background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.08))}',
      '.wh-tab.on{background:var(--dsw-alias-brand-primary,#4a7dff);color:#fff;font-weight:600}',
      '.wh-card{border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));border-radius:12px;padding:14px 16px;background:var(--dsw-alias-bg-layer-1,transparent)}',
      '.wh-title{font-weight:600;font-size:13.5px;margin:0 0 4px}',
      '.wh-sub{font-size:11.5px;color:var(--dsw-alias-label-secondary,inherit);line-height:1.6;margin:0}',
      '.wh-hint{font-size:11px;color:var(--dsw-alias-label-secondary,inherit);line-height:1.55;margin-top:4px}',
      '.wh-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}',
      '.wh-row:first-of-type{border-top:0}',
      '.wh-label{font-size:12.5px}',
      '.wh-num{width:74px;padding:5px 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));background:var(--dsw-alias-bg-layer-2,transparent);color:inherit;font-size:12.5px;text-align:right}',
      '.wh-btn{border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.06));color:inherit;border-radius:9px;padding:6px 13px;font-size:12.5px;cursor:pointer}',
      '.wh-btn:hover{background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.12))}',
      '.wh-btn:disabled{opacity:.5;cursor:default}',
      '.wh-btn.primary{background:var(--dsw-alias-brand-primary,#4a7dff);border-color:transparent;color:#fff}',
      '.wh-btn.danger{color:var(--dsw-alias-state-error-primary,#e5484d)}',
      '.wh-btn.sm{padding:3px 9px;font-size:11.5px;border-radius:7px}',
      '.wh-list{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));border-radius:12px;overflow:hidden}',
      '.wh-item{display:flex;gap:10px;align-items:flex-start;padding:10px 13px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}',
      '.wh-item:first-child{border-top:0}',
      '.wh-item-body{flex:1;min-width:0}',
      '.wh-item-text{font-size:12.5px;line-height:1.55;word-break:break-word}',
      '.wh-item-meta{font-size:10.5px;color:var(--dsw-alias-label-secondary,inherit);margin-top:3px;word-break:break-all}',
      '.wh-pill{display:inline-block;font-size:10px;padding:1.5px 7px;border-radius:999px;margin-right:6px;border:1px solid currentColor;opacity:.85}',
      '.wh-pill.on{background:var(--dsw-alias-brand-primary,#4a7dff);color:#fff;border-color:transparent;opacity:1}',
      '.wh-pill.gated{color:var(--dsw-alias-state-error-primary,#e5484d)}',
      '.wh-ok{font-size:11.5px;color:var(--dsw-alias-state-success-primary,#30a46c)}',
      '.wh-err{font-size:11.5px;color:var(--dsw-alias-state-error-primary,#e5484d)}',
      '.wh-ta{width:100%;min-height:120px;padding:8px 10px;border-radius:9px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));background:var(--dsw-alias-bg-layer-2,transparent);color:inherit;font-size:12.5px;font-family:inherit;resize:vertical}',
      '.wh-flex{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
      '.wh-scroll{max-height:340px;overflow:auto}',
      '.wh-moodbar{height:12px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.15));overflow:hidden}',
      '.wh-moodfill{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary,#4a7dff);transition:width .3s}',
      '.wh-emobar{display:flex;align-items:center;gap:8px;margin-top:7px}',
      '.wh-emobar-label{width:36px;font-size:11.5px;color:var(--dsw-alias-label-secondary,inherit);flex:none}',
      '.wh-emobar-track{flex:1;height:9px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.15));overflow:hidden}',
      '.wh-emobar-fill{height:100%;border-radius:999px}',
      '.wh-emobar-val{width:30px;text-align:right;font-size:10.5px;color:var(--dsw-alias-label-secondary,inherit);flex:none}',
      '.wh-input{flex:1;min-width:120px;padding:6px 10px;border-radius:9px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));background:var(--dsw-alias-bg-layer-2,transparent);color:inherit;font-size:12.5px;font-family:inherit}',
      // ── 悬浮球 ──
      '.wh-ball{position:fixed;z-index:2147483000;right:14px;top:90px;width:58px;height:58px;border-radius:50%;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:none;background:transparent;border:0;box-shadow:none;transition:transform .15s}',
      '.wh-ball:active{transform:scale(.92)}',
      '.wh-ball svg{width:100%;height:100%;display:block}',
      '.wh-flip{position:relative;width:100%;height:100%;overflow:hidden;border-radius:inherit}',
      '.wh-ball.wh-bob{animation:wh-bob 3s ease-in-out infinite}',
      '@keyframes wh-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}',
      '@keyframes wh-spin{0%{transform:rotate(0)}100%{transform:rotate(360deg)}}',
      '@keyframes wh-snore{0%,100%{opacity:.35}50%{opacity:1}}',
      '@keyframes wh-squish{0%{transform:scale(1)}35%{transform:scale(1.25,.72)}65%{transform:scale(.85,1.15)}100%{transform:scale(1)}}',
      '@keyframes wh-wiggle{0%,100%{transform:rotate(0)}25%{transform:rotate(-8deg)}75%{transform:rotate(8deg)}}',
      '.wh-ball.wh-squish{animation:wh-squish .45s ease}',
      '.wh-ball.wh-wiggle{animation:wh-wiggle .7s ease}',
      '.wh-ball.wh-droop{filter:saturate(.5) brightness(.92);transform:rotate(-4deg)}',
      '.wh-ball video{border-radius:inherit;background:transparent}',
      '.wh-chatbox{position:absolute;z-index:2147483004;left:50%;transform:translateX(-50%);top:calc(100% + 10px);display:flex;gap:6px;padding:6px 8px;border-radius:12px;background:var(--dsw-alias-bg-overlay,#fff);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.25));box-shadow:0 6px 20px rgba(0,0,0,.22);white-space:nowrap;pointer-events:auto}',
      '.wh-chatbox input,.wh-chatbox button{touch-action:auto}',
      '.wh-chatbox-input{width:150px;padding:5px 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));background:transparent;color:inherit;font-size:12.5px;font-family:inherit}',
      '.wh-chatbox-send{padding:5px 10px;border-radius:8px;border:0;background:var(--dsw-alias-brand-primary,#4a7dff);color:#fff;font-size:12.5px;cursor:pointer}',
      '.wh-unlock{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:46%;height:46%;border-radius:50%;background:transparent;pointer-events:auto;touch-action:none;z-index:2147483005}',
      '.wh-toast{position:absolute;z-index:2147483003;left:50%;bottom:calc(100% + 10px);transform:translateX(-50%);width:max-content;max-width:168px;min-width:64px;box-sizing:border-box;padding:8px 10px;border-radius:14px;background:var(--dsw-alias-bg-overlay,#fff);color:var(--dsw-alias-label-primary,inherit);font-size:12.5px;line-height:1.5;box-shadow:0 4px 16px rgba(0,0,0,.22);border:1px solid rgba(128,128,128,.25);pointer-events:none;text-align:center;white-space:normal;word-break:break-word}',
      '.wh-toast img{max-width:200px;max-height:96px;border-radius:8px;display:block;margin:0 auto 5px}',
      '.wh-toast.wh-toast-down{bottom:auto;top:calc(100% + 10px)}',
      '.wh-toast.wh-toast-down::after{bottom:auto;top:-7px;border-top:none;border-bottom:7px solid var(--dsw-alias-bg-overlay,#fff)}',
      '.wh-toast::after{content:"";position:absolute;left:50%;bottom:-7px;transform:translateX(-50%);border:7px solid transparent;border-top-color:var(--dsw-alias-bg-overlay,#fff);border-bottom:none}',
      '.wh-ball.wh-spin{animation:wh-spin .9s linear infinite}',
      '.wh-ball.wh-snore{animation:wh-bob 3s ease-in-out infinite}',
      '.wh-ball .wh-snore-z{position:absolute;top:-4px;right:-2px;font-size:11px;color:#9ab;animation:wh-snore 2s infinite}',
      '.wh-menu{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px 10px 2px}',
      '.wh-menu button{border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));background:transparent;color:inherit;border-radius:9px;padding:7px 4px;font-size:12px;cursor:pointer}',
      '.wh-menu button:hover{background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.1))}',
      '.wh-bubble-log{max-height:120px;overflow:auto;font-size:11.5px;line-height:1.6;padding:6px 10px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}',
      '.wh-bubble-log .u{color:var(--dsw-alias-state-info-primary,#5B84B1)}',
      '.wh-bubble-log .r{color:var(--dsw-alias-state-success-primary,#30a46c)}',
      '.wh-ctxmenu{position:fixed;z-index:2147483002;max-height:min(70vh,460px);overflow-y:auto;overscroll-behavior:contain;background:var(--dsw-alias-bg-overlay,#fff);color:var(--dsw-alias-label-primary,inherit);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.3));border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.3);padding:6px;display:flex;flex-direction:column;min-width:130px}',
      '.wh-ctxmenu button{border:none;background:transparent;color:inherit;text-align:left;padding:8px 12px;font-size:12.5px;border-radius:8px;cursor:pointer}',
      '.wh-ctxmenu button:hover{background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.1))}',
      '.wh-sprite{width:100%;height:100%;background-repeat:no-repeat;image-rendering:auto}',
    ].join('\n');

    // ── 内置 SVG 小鲸鱼（无宠物包时的兜底）──
    function whaleSvg(mood, soulColor) {
      var mouth = mood >= 80 ? 'M24 34 q8 7 16 0' : mood >= 45 ? 'M27 35 q5 3 10 0' : mood >= 25 ? 'M25 36 q7 -4 14 0' : 'M25 36 q7 -5 14 0';
      return '<svg viewBox="0 0 64 64">'
        + '<circle cx="32" cy="32" r="29" fill="' + (soulColor || '#4A9DFF') + '" opacity=".95"/>'
        + '<path d="M8 30c4-8 12-13 22-13 4 0 8 .5 11 1.4-2-3-4.6-5.2-8-6.4l7-2.6-1.6 6.8c5.6 2.4 9.6 7 9.6 13.2C48.6 39 40 44 30 44c-9 0-17.4-4-22-14z" fill="#fff" opacity=".16"/>'
        + '<ellipse cx="32" cy="34" rx="17" ry="13" fill="#fff" opacity=".92"/>'
        + '<circle cx="26" cy="29" r="2.6" fill="#26262b"/><circle cx="38" cy="29" r="2.6" fill="#26262b"/>'
        + '<path d="M14 27 q4 -6 10 -4" stroke="' + (soulColor || '#4A9DFF') + '" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
        + '<path d="' + mouth + '" stroke="#26262b" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
        + '<path d="M49 30 q6 -2 8 -6 q-1 7 -6 9z" fill="' + (soulColor || '#4A9DFF') + '"/>'
        + '</svg>';
    }

    // ── 悬浮球桌宠（vanilla DOM）──
    function mountPet(ctx) {
      var pollAfter = 0;
      var cfg = { enabled: true, scale: 1, pos: { x: -1, y: 90 }, bubbleMs: 6000, roam: true, randomActions: true, locked: false, roamFreqSec: 60, mutterEnabled: true, mutterFreqSec: 30, packId: '', workAnim: false, idleActFreqSec: 30, runFreqSec: 15, roamPrepSec: 2 };
      var soulColor = '#4A9DFF';
      var mood = 70;
      var packView = null; // {id, actions:[], stickers:[{id,label,url,mood}], idleUrl}
      var videoEl = null, packAspect = 635 / 360;
      var animKind = '';   // '' | 'touch'（点击回应，最高优先）| 'action'（小动作/菜单点播）| 'roam'（漫游）
      // 移动动作按方向自动选（跟 family 的 moves 三种动画一一对应），不做成设置项
      var MOVE_H = 'fam-095';   // 以水平为主：螃蟹走路（左右镜像）
      var MOVE_V = 'fam-021';   // 以竖直为主：原地漂浮踏步（上下浮动）
      var moveUrl = '';    // 当前「移动动作」的 url（由 cfg.moveAction 决定）
      var facing = 1;      // 1=朝右，-1=朝左（奔跑方向决定，重建后要还原）
      var videoPool = {};   // url -> <video>，切换只切 display；常驻集之外的按 LRU 淘汰
      var poolOrder = [];
      var POOL_MAX = 16;    // 同时最多留 16 个解码实例（116 个动作不可能全预加载）
      var pinnedPool = {};  // 常驻：idle + 5 套点击回应 —— 点击随时要响应，必须预加载好
      function pinAct(u) { if (u && !pinnedPool[u]) { pinnedPool[u] = true; ensureVideo(u); } }
      function ensureRoamLoop(v, force) {
        if (!v) return;
        var prep = Number(cfg.roamPrepSec);
        prep = Number.isFinite(prep) ? Math.max(0, Math.min(8, prep)) : 2;   // 准备动作几秒
        var total = Number(v.duration) || 0;
        if (!total) return;                 // 元数据还没到，下次再算
        var startAt = Math.max(0, Math.min(total - 0.3, prep));
        if (v._roamLoopReady && !force && Math.abs((v._loopStart || -1) - startAt) < 0.01) return;
        v._roamLoopReady = true;
        v._loopStart = startAt;             // 跑段从「准备动作结束」开始
      }

      // seek 之后再显示，避免「先看到上一轮的结尾画面，然后才跳到起点」
      function seekRoamThen(v, cb) {
        var fired = false;
        var done = function () { if (!fired) { fired = true; cb(); } };
        try { v.currentTime = v._loopStart || 0; } catch (e) { done(); return; }
        v.addEventListener('seeked', done, { once: true });
        setTimeout(done, 260);
      }

      // 预热：把移动动画真正解码到可播状态，并停在准备动作结束的位置。
      // 这样到点触发时是「接着跑」，不是「现场开始加载」。
      function prewarmMove(v) {
        if (!v || v._warmed) return;
        v._warmed = true;
        v.muted = true;
        var go = function () {
          try {
            ensureRoamLoop(v);
            if (v._loopStart != null) v.currentTime = v._loopStart;   // 停在准备动作末尾
            var p = v.play();
            if (p && p.then) p.then(function () {
              try { v.pause(); if (v._loopStart != null) v.currentTime = v._loopStart; } catch (e) { }
            }).catch(function () { });
          } catch (e) { }
        };
        if (v.readyState >= 1) go();
        else v.addEventListener('loadedmetadata', go, { once: true });
        try { v.load(); } catch (e) { }   // 强制走一遍加载
      }

      function ensureVideo(url) {
        if (videoPool[url]) return videoPool[url];
        if (poolOrder.length >= POOL_MAX) {
          for (var i = 0; i < poolOrder.length; i++) {
            if (!pinnedPool[poolOrder[i]]) {
              var old = poolOrder.splice(i, 1)[0];
              var ov = old && videoPool[old];
              if (ov) { try { ov.pause(); } catch (e) { } if (ov.parentNode) ov.parentNode.removeChild(ov); delete videoPool[old]; }
              break;
            }
          }
        }
        var v = makeVideo(url);
        videoPool[url] = v;
        poolOrder.push(url);
        return v;
      }

      function makeVideo(url) {
        var v = document.createElement('video');
        v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
        v.setAttribute('playsinline', '');
        v.setAttribute('webkit-playsinline', '');
        v.setAttribute('disablepictureinpicture', '');
        v.src = url;
        v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none;pointer-events:none;background:transparent';
        // 奔跑素材前半段是铺垫，后半段才是「预备起跑 + 已经在跑」的完整位移：
        // 移动时只在 [准备动作结束, 结尾] 之间循环；准备动作本身在触发瞬间先从头播一遍。
        if (/roam\.webm/.test(url) || /fam-(095|019|021)\.webm/.test(url)) {
          v.loop = false;
          // 用 ended 驱动循环，而不是 timeupdate 里反复 seek：
          // timeupdate 才 ~250ms 一次，跳到接近结尾时常常已经播完停住，看着就是「人在动、画面卡死」。
          v.addEventListener('loadedmetadata', function () { ensureRoamLoop(v); });
          v.addEventListener('ended', function () {
            ensureRoamLoop(v, true);
            seekRoamThen(v, function () { var p2 = v.play(); if (p2 && p2.catch) p2.catch(function () { }); });
          });
        }
        v.addEventListener('loadedmetadata', function () {
          if (v.videoWidth && v.videoHeight) {
            var ar = v.videoWidth / v.videoHeight;
            if (Math.abs(ar - packAspect) > 0.01) { packAspect = ar; render(); }
          }
        });
        return v;
      }
      var animOverride = null, animOverrideUntil = 0; // 正在播的一次性动作，render 时不许打回待机
      var animState = 'idle';
      var roamTimer = null, stateTimer = null;
      var roamT = null, mutterT = null, roamActive = false, actionWatchdog = null, roomPrepTimer = null;

      var root = document.createElement('div');
      root.id = 'wh-pet-root';
      var style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
      document.body.appendChild(root);

      // ── family 式碎碎念：表情包+气泡文字（AI 优先 /pet/mutter，离线配对池兜底）──
      function stickerUrl(id) {
        if (!packView || !id) return null;
        var hit = (packView.stickers || []).filter(function (s) { return s.id === id; })[0];
        return hit ? hit.url : null;
      }
      var lastMutterKey = '';
      var lastStickerId = '';
      function mutterPool() {
        var low = [
          { text: '（趴成一张饼…Zzz）', st: 'sleepm' },
          { text: '（压力一只大肥鱼）', st: 'stress' },
          { text: '（翻肚皮了）等白饭救命…', st: 'dead' },
          { text: '有点蔫…让我再趴一会儿', st: 'sleepm' },
          { text: '（冒汗挥手）东西太多啦！', st: 'stress' },
          { text: '扛不住了，先死一下', st: 'dead' },
          { text: '（把脸埋进饭里）', st: 'rice' },
          { text: '主人你忙完记得歇会儿', st: null },
        ];
        var mid = [
          { text: '哦鲸鲸～', st: 'ohwhale' },
          { text: 'token 记我账上！', st: 'token' },
          { text: '先养着吧，说不定有用', st: 'raise' },
          { text: '就一碗，管饱', st: 'bowl' },
          { text: '（躺平扒白饭）', st: 'rice' },
          { text: 'Ciallo～(∩ω∩)', st: 'ciallo' },
          { text: '（盯着主人干活）加油呀', st: null },
          { text: '主人！记得喝水！', st: null },
          { text: '（戳戳你）摸摸头？', st: 'pat' },
          { text: '今天的鲸也是满分', st: 'great' },
          { text: '（小声）我是不是有点长胖了', st: 'cute' },
          { text: '（盯着屏幕发呆）鲸鲸…', st: 'ohwhale' },
        ];
        var high = [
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
        ];
        var pool = mood < 30 ? low : mood >= 75 ? high.concat(mid) : mid;
        // 连续两句不重复：记上一句（文字+表情）一起排除
        var cand = pool.filter(function (m) { return (m.text + '|' + (m.st || '')) !== lastMutterKey; });
        var pick = (cand.length ? cand : pool)[Math.floor(Math.random() * (cand.length ? cand.length : pool.length))];
        lastMutterKey = pick.text + '|' + (pick.st || '');
        return pick;
      }

      // ── 气泡 toast（表情包+文字）──
      function showToast(text, stickerId) {
        var raw = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        text = raw.length > 40 ? raw.slice(0, 40) + '…' : raw;   // 气泡最多三四十个字
        var old = document.getElementById('wh-toast');
        if (old) old.remove();
        var ball = root.querySelector('.wh-ball');
        if (!ball) return;
        var r = ball.getBoundingClientRect();
        var url = stickerUrl(stickerId);
        var t = document.createElement('div');
        t.className = 'wh-toast';
        t.id = 'wh-toast';
        if (url) {
          var img = document.createElement('img');
          img.src = url;
          img.alt = '';
          t.appendChild(img);
        }
        var span = document.createElement('div');
        span.textContent = text;
        t.appendChild(span);
        ball.appendChild(t);
        if (r.top < 150) { t.classList.add('wh-toast-down'); }
        else { t.classList.remove('wh-toast-down'); }
        var hide = cfg.bubbleMs || 6000;
        setTimeout(function () { var el = document.getElementById('wh-toast'); if (el) el.remove(); }, hide);
      }
      function showBubble(text, stickerId) {
        showToast(text, stickerId);
      }

      // ── 动作系统 ──
      function setState(s, ms) {
        animState = s;
        clearTimeout(stateTimer);
        if (ms) stateTimer = setTimeout(function () { animState = 'idle'; render(); }, ms);
        render();
      }
      // 换动画统一走这里：只切 display，绝不改 src（改 src 就要重新加载，就会闪播放图标）
      function setBallVideo(url, fromStart) {
        if (!url) return;
        if (!videoPool[url]) ensureVideo(url);
        var wrap = root.querySelector('.wh-flip');
        var target = videoPool[url];
        // 懒加载建出来的 <video> 还没进 DOM，必须挂进去才看得见
        // （不挂就直接 display:block，等于把球里原来的画面关掉、新画面又不在 → 变透明）
        if (wrap && target && target.parentNode !== wrap) wrap.appendChild(target);
        Object.keys(videoPool).forEach(function (u) {
          var v = videoPool[u];
          if (u === url) { v.style.display = 'block'; }
          else { v.style.display = 'none'; try { v.pause(); } catch (e) { } }
        });
        var vv = videoPool[url];
        var isRoam = !!(moveUrl && url === moveUrl) || /roam\.webm/.test(url);
        if (isRoam) {
          ensureRoamLoop(vv);
          if (fromStart) {
            // 准备动作：从 0 开始播（这段不位移）
            try { vv.currentTime = 0; } catch (e) { }
            var p0 = vv.play(); if (p0 && p0.catch) p0.catch(function () { });
            return;
          }
          // 跑段：seek 到准备动作结束的位置再播，杜绝"先结尾后开头"
          if (vv && vv._loopStart != null && (vv.currentTime < vv._loopStart - 0.05 || vv.ended || vv.currentTime > vv._loopStart + 0.05)) {
            seekRoamThen(vv, function () {
              var p = vv.play(); if (p && p.catch) p.catch(function () { });
            });
            return;
          }
        }
        var p = vv.play(); if (p && p.catch) p.catch(function () { });
      }

      function playAction(id) {
        playAction.lastDur = 4200;
        stopRoamNow();   // 手动点播也打断漫游
        var acts = (packView && packView.actions) || [];
        var hit = acts.filter(function (a) { return a.id === id; })[0];
        if (packView && hit && hit.webmUrl) {
          var ball = root.querySelector('.wh-ball');
          if (ball) {
            {
              var dur = 4200;
              try {
                var ev = videoPool[hit.webmUrl];
                if (ev && ev.duration && isFinite(ev.duration)) dur = Math.min(12000, Math.max(800, Math.round(ev.duration * 1000)));
              } catch (e) { }
              animOverride = hit.webmUrl; animOverrideUntil = Date.now() + dur;
              animKind = 'action';
              animState = 'action';   // 占住状态，漫游/待机小动作的定时器看到非 idle 就不会插进来
              clearTimeout(actionWatchdog);
              actionWatchdog = setTimeout(function () {
                // 兜底：视频没就绪/没触发 canplay 时，状态也不能永久卡死，否则她再也不动了
                if (animState === 'action') { animState = 'idle'; animOverride = null; animKind = ''; render(); }
              }, dur + 2500);
              playAction.lastDur = dur;
              var pv = ensureVideo(hit.webmUrl);
              var fire = function () {
                setBallVideo(hit.webmUrl);   // 挂进 DOM + 切 display，都在加载完成之后
                clearTimeout(stateTimer);
                stateTimer = setTimeout(function () { animState = 'idle'; animOverride = null; animKind = ''; render(); }, dur);
              };
              if (pv && pv.readyState >= 2) fire();
              else if (pv) {
                // 加载期间保持当前画面不动（别关旧的），就绪了再切
                pv.addEventListener('canplay', fire, { once: true });
                pv.addEventListener('loadeddata', fire, { once: true });
              } else fire();
            }
          }
          return;   // 播动作就是播动作，不配气泡文字
        }
        var map = { sleep: 'sleep', spin: 'spin', eat: 'eat' };
        setState(map[id] || 'spin', id === 'spin' ? 1200 : 4200);
      }

      // ── 漫游（水平溜达，撞边回头；锁定也继续走）──
      function startRoam() {
        if (animState !== 'idle') return 0;
        // 点击回应优先级最高：她在回应你的时候，漫游这次直接跳过，等它播完再说
        if (animOverride && animKind === 'touch') return 0;
        // 优先级：点击回应 > 漫游 > 待机小动作 —— 小动作让位给漫游
        if (animOverride) { animOverride = null; }
        roamActive = true; animKind = 'roam';
        var ball = root.querySelector('.wh-ball');
        if (!ball) { animState = 'idle'; roamActive = false; return 0; }
        var rect = ball.getBoundingClientRect();
        var w = rect.width || 58, h = rect.height || 70;
        // 奔跑固定跑 5~8 秒（素材本身短也没关系，video 是 loop 的，一直循环到时间到）
        var dur = 5000 + Math.round(Math.random() * 3000);
        // ── 先随机定点，再算走向：目标点在启动前就定好（"路线"提前算完，跑起来不临时拐弯）──
        var maxX = window.innerWidth - w - 6, maxY = window.innerHeight - h - 8;
        var curX = parseFloat(ball.style.left) || 6, curY = parseFloat(ball.style.top) || 8;
        var tx = 6 + Math.random() * Math.max(1, maxX - 6);
        var ty = 8 + Math.random() * Math.max(1, maxY - 8);
        var dx = tx - curX, dy = ty - curY;
        // 按走向挑动作：以水平为主 → 螃蟹走路（横向，左右镜像）；以竖直为主 → 原地漂浮踏步（上下）
        var useHoriz = Math.abs(dx) >= Math.abs(dy);
        var mvId = useHoriz ? MOVE_H : MOVE_V;
        var mvHit = (packView && packView.actions) ? packView.actions.filter(function (a) { return a.id === mvId; })[0] : null;
        if (!mvHit) mvHit = (packView && packView.actions) ? packView.actions.filter(function (a) { return a.id === 'roam'; })[0] : null;
        if (!mvHit) { animState = 'idle'; roamActive = false; animKind = ''; return 0; }
        moveUrl = mvHit.webmUrl;
        var ra = mvHit;
        var rv = ensureVideo(ra.webmUrl);
        prewarmMove(rv);   // 万一预热没赶上，这里再补一次（幂等）
        var dLen = Math.sqrt(dx * dx + dy * dy) || 1;
        var spd = 80 + Math.random() * 60;              // px/s
        var vx = (dx / dLen) * spd;
        var vy = (dy / dLen) * spd;
        var prepSec = Number(cfg.roamPrepSec);
        prepSec = Number.isFinite(prepSec) ? Math.max(0, Math.min(8, prepSec)) : 2;
        animOverride = ra.webmUrl; animOverrideUntil = Date.now() + dur + prepSec * 1000 + 800;
        // ① 先播「准备动作」：从 0 开始，这段人不动
        setBallVideo(ra.webmUrl, true);
        var t0 = null;
        var last = Date.now();
        function faceByVx(v) {
          var fl = ball.querySelector('.wh-flip');
          // 竖直为主的移动用的是正面动画（原地漂浮踏步），镜像过去看着像倒着跑，所以不翻
          if (!useHoriz) {
            facing = 1;
            if (fl) fl.style.transform = '';
            return;
          }
          if (Math.abs(v) <= 5) return;
          facing = v < 0 ? -1 : 1;
          if (fl) fl.style.transform = facing < 0 ? 'scaleX(-1)' : '';
        }
        faceByVx(vx);
        function step(ts) {
          if (!root.contains(ball)) return;
          if (!t0) t0 = ts;
          var now = Date.now();
          var dt = Math.min(48, now - last); last = now;
          var x = parseFloat(ball.style.left) + (vx * dt) / 1000;
          var y = parseFloat(ball.style.top) + (vy * dt) / 1000;
          var maxX = window.innerWidth - w - 6, maxY = window.innerHeight - h - 8;
          if (x < 6) { x = 6; vx = Math.abs(vx); faceByVx(vx); }
          else if (x > maxX) { x = maxX; vx = -Math.abs(vx); faceByVx(vx); }
          if (y < 8) { y = 8; vy = Math.abs(vy); }
          else if (y > maxY) { y = maxY; vy = -Math.abs(vy); }
          ball.style.left = x + 'px';
          ball.style.top = y + 'px';
          // 到点了就停（提前收工），没到就一直走到时间用完
          var remain = Math.sqrt((tx - x) * (tx - x) + (ty - y) * (ty - y));
          if (remain < 6 || (ts - t0) / dur >= 1) {
            var fl2 = ball.querySelector('.wh-flip');
            if (fl2) fl2.style.transform = '';
            facing = 1;   // 停下就回正（待机动画是正面，别留着上次的镜像）
            animState = 'idle'; animOverride = null; animKind = ''; roamActive = false; savePos(); render();
          } else roamTimer = requestAnimationFrame(step);
        }
        // ② 准备动作播完才开始位移，位移期间循环的是「准备动作之后」的跑段
        var moveTimer = setTimeout(function () {
          if (!root.contains(ball)) return;
          try { var vv = videoPool[ra.webmUrl]; if (vv) { ensureRoamLoop(vv); vv.currentTime = vv._loopStart || 0; var p = vv.play(); if (p && p.catch) p.catch(function () { }); } } catch (e) { }
          roamTimer = requestAnimationFrame(step);
        }, Math.round(prepSec * 1000));
        roomPrepTimer = moveTimer;
        return dur;
      }
      function scheduleRoam(waitMs) {
        clearTimeout(roamT);
        var f = Number(cfg.runFreqSec != null ? cfg.runFreqSec : 15) || 0;
        if (!f) return;   // 跑步频率 0 = 关
        var jitter = f * 1000 + Math.random() * f * 500;
        roamT = setTimeout(function () {
          var started = 0;
          if (animState === 'idle' && cfg.enabled && !document.hidden) {
            try { started = startRoam(); }
            catch (e) { started = 0; roamActive = false; animState = 'idle'; animKind = ''; }  // 出错也要把状态还回来
          }
          // 走了就等走完再开始算下一轮；没走（被点击占着/不在待机）就过一会儿重试
          scheduleRoam(started ? started + jitter : 2000);
        }, waitMs != null ? waitMs : jitter);
      }
      function scheduleMutter() {
        clearTimeout(mutterT);
        var f = Number(cfg.mutterFreqSec) || 0;
        if (!cfg.mutterEnabled || !f) return;
        mutterT = setTimeout(function () {
          if (animState === 'idle' && cfg.enabled && !document.hidden) {
            var m = mutterPool();
            // 没点名表情的句子随机配一张（family 的「随机抽一张配图」玩法）
            var st = m.st;
            if (!st && packView && packView.stickers && packView.stickers.length) {
              var pool2 = packView.stickers.filter(function (x) { return x.id !== lastStickerId; });
              var arr = pool2.length ? pool2 : packView.stickers;
              var pickSt = arr[Math.floor(Math.random() * arr.length)];
              st = pickSt.id; lastStickerId = st;
            } else { lastStickerId = st || lastStickerId; }
            showToast(m.text, st);
          }
          scheduleMutter();
        }, f * 1000 + Math.random() * f * 600);
      }
      // 待机自己随机做点小动作（family 的 categories 随机动作池）；碎碎念不带动作了
      var idleActT = null, lastIdleAct = '';
      function scheduleIdleAction(waitMs) {
        clearTimeout(idleActT);
        if (!cfg.randomActions) return;
        var f = Number(cfg.idleActFreqSec);
        if (!f) return;   // 0 = 关
        var jitter = f * 1000 + Math.random() * f * 500;
        idleActT = setTimeout(function () {
          if (animState === 'idle' && cfg.enabled && !document.hidden && !animOverride && !roamActive) {
            var acts = (packView && packView.actions) || [];
            var pool = acts.filter(function (a) {
              return a.id !== 'idle' && a.id !== 'roam' && !/^click-/.test(a.id) && a.id !== lastIdleAct;
            });
            if (!pool.length) pool = acts.filter(function (a) { return a.id !== 'idle' && a.id !== 'roam'; });
            if (pool.length) {
              var pick = pool[Math.floor(Math.random() * pool.length)];
              lastIdleAct = pick.id;
              playAction(pick.id);
              // 播完之后才开始算下一个间隔
              scheduleIdleAction((playAction.lastDur || 3000) + jitter);
              return;
            }
          }
          scheduleIdleAction(2000);   // 这次没播成（在忙），两秒后重试
        }, waitMs != null ? waitMs : jitter);
      }

      function startLoops() { scheduleRoam(); scheduleMutter(); scheduleIdleAction(); }
      function stopLoops() {
        clearTimeout(roamT); clearTimeout(mutterT); clearTimeout(idleActT); clearTimeout(roomPrepTimer);
        if (roamTimer) cancelAnimationFrame(roamTimer);
        clearTimeout(stateTimer);
      }


      function render() {
        if (!cfg.enabled) { root.innerHTML = ''; return; }
        // ⚠️ 奔跑/漫游进行中绝不重建 DOM：
        //    rAF 里抓着的是旧 ball，一旦被换掉，step 里的 root.contains(ball) 就 false → 移动中止，
        //    而 roamActive 还是 true → 状态卡住。表现就是「跑两步被打断、然后又不动了」。
        if (roamActive) return;
        var keepToast = document.getElementById('wh-toast');   // 气泡要活过这次重建
        var keepChat = document.getElementById('wh-chatbox');  // 输入框同理
        var oldBall = root.querySelector('.wh-ball');
        var keepPos = oldBall ? { x: parseFloat(oldBall.style.left), y: parseFloat(oldBall.style.top) } : null;
        root.innerHTML = '';
        // pos 可能是旧格式 {side,offset}：这时别把球拽回默认位置，用重建前的实际位置
        if (!cfg.pos || !isFinite(Number(cfg.pos.x)) || Number(cfg.pos.x) < 0) {
          var kx = keepPos && isFinite(keepPos.x) ? keepPos.x : Math.max(6, window.innerWidth - 76);
          var ky = keepPos && isFinite(keepPos.y) ? keepPos.y : 90;
          cfg.pos = { x: kx, y: ky };
        }
        var ball = document.createElement('div');
        var stateClass = animState === 'sleep' ? 'wh-snore' : animState === 'spin' ? 'wh-spin' : 'wh-bob';
        if (mood < 30) stateClass += ' wh-droop';
        ball.className = 'wh-ball ' + stateClass;
        var scale = cfg.scale || 1;
        var hasPack = !!(packView && packView.idleUrl);
        var base = hasPack ? 124 : 58;      // 宽度基准（视觉大小按这个算）
        var CONTENT_ASPECT = 1.15;          // 内容区宽高比：比素材的 1.76 窄 → 左右各裁掉约 17% 的空白
        var bh0 = hasPack ? Math.round(base / (packAspect || 1.76)) : base;
        var bw = hasPack ? Math.round(bh0 * CONTENT_ASPECT * scale) : Math.round(base * scale);
        var bh = hasPack ? Math.round(bh0 * scale) : Math.round(base * scale);
        ball.style.width = bw + 'px';
        ball.style.height = bh + 'px';
        ball.style.borderRadius = hasPack ? '14px' : '50%';
        ball.style.left = Math.max(6, Math.min(window.innerWidth - bw - 6, Number(cfg.pos.x))) + 'px';
        ball.style.top = Math.max(8, Math.min(window.innerHeight - bh - 8, Number(cfg.pos.y))) + 'px';
        var inner = document.createElement('div');
        inner.className = 'wh-flip';
        if (facing < 0) inner.style.transform = 'scaleX(-1)';
        if (hasPack) {
          var want = (animOverride && Date.now() < animOverrideUntil) ? animOverride : packView.idleUrl;
          ensureVideo(packView.idleUrl);
          if (want) ensureVideo(want);
          Object.keys(videoPool).forEach(function (u) {
            var v = videoPool[u];
            if (v.parentNode !== inner) inner.appendChild(v);
            if (u === want) { v.style.display = 'block'; }
            else { v.style.display = 'none'; try { v.pause(); } catch (e) { } }
          });
          if (want && videoPool[want]) {
            var wv = videoPool[want];
            if ((!!moveUrl && want === moveUrl) || /roam\.webm|fam-(095|019|021)\.webm/.test(want)) ensureRoamLoop(wv);
            var isR = (!!moveUrl && want === moveUrl) || /roam\.webm/.test(want);
            if (isR && wv._loopStart != null && (Math.abs(wv.currentTime - wv._loopStart) > 0.05 || wv.ended)) {
              seekRoamThen(wv, function () { var p2 = wv.play(); if (p2 && p2.catch) p2.catch(function () { }); });
            } else {
              var pw = wv.play(); if (pw && pw.catch) pw.catch(function () { });
            }
          }
        } else {
          inner.innerHTML = whaleSvg(mood, soulColor);
        }
        ball.appendChild(inner);
        if (keepToast) ball.appendChild(keepToast);
        if (keepChat) ball.appendChild(keepChat);
        attachBall(ball);
        root.appendChild(ball);
        updateUnlockSpot();   // 重建后把解锁热区挂回去（否则锁定时热区会随重建消失）
      }

      function savePos() {
        var ball = root.querySelector('.wh-ball');
        if (!ball) return;
        cfg.pos.x = Math.round(parseFloat(ball.style.left) || 12);
        cfg.pos.y = Math.round(parseFloat(ball.style.top) || 90);
        post('/pet', { op: 'config', patch: { pos: { x: cfg.pos.x, y: cfg.pos.y } } });
      }

      function attachBall(ball) {
        var downX = 0, downY = 0, grabX = 0, grabY = 0, lastX = 0, lastY = 0, lastT = 0, vx = 0, vy = 0, moved = false, longTimer = null, downT = 0;
        ball.addEventListener('pointerdown', function (e) {
          if (cfg.locked) return;
          // 点在输入框/按钮上：交给她自己处理（不捕获指针、不启长按、不算摸摸）
          if (e.target && e.target.closest && e.target.closest('.wh-chatbox')) return;
          moved = false;
          downX = e.clientX; downY = e.clientY;
          grabX = e.clientX - (parseFloat(ball.style.left) || 0);
          grabY = e.clientY - (parseFloat(ball.style.top) || 0);
          lastX = e.clientX; lastY = e.clientY; lastT = Date.now(); downT = Date.now();
          vx = vy = 0;
          try { ball.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
          if (roamTimer) cancelAnimationFrame(roamTimer);
          clearTimeout(longTimer);
          longTimer = setTimeout(function () { openMenu(e.clientX, e.clientY); }, 550);
        });
        ball.addEventListener('pointermove', function (e) {
          if (cfg.locked) return;
          if (e.target && e.target.closest && e.target.closest('.wh-chatbox')) return;
          if (!ball.hasPointerCapture || !ball.hasPointerCapture(e.pointerId)) return;
          if (Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 16) {
            if (!moved) {
              // 被拎起来：用「东张西望」（跑步只留给自主漫游）
              var dragAct = ((packView && packView.actions) || []).filter(function (a) { return a.id === 'look'; })[0];
              if (dragAct && dragAct.webmUrl) {
                animOverride = dragAct.webmUrl; animOverrideUntil = Date.now() + 3000;
                setBallVideo(dragAct.webmUrl);
              }
            }
            moved = true;
            clearTimeout(longTimer);
            var now = Date.now();
            var dt = Math.max(1, now - lastT);
            vx = (e.clientX - lastX) / dt; vy = (e.clientY - lastY) / dt;
            lastX = e.clientX; lastY = e.clientY; lastT = now;
            var w = (ball.getBoundingClientRect().width) || 58;
            ball.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, e.clientX - grabX)) + 'px';
            ball.style.top = Math.max(8, Math.min(window.innerHeight - w - 8, e.clientY - grabY)) + 'px';
          }
        });
        ball.addEventListener('pointerup', function (e) {
          if (cfg.locked) return;
          if (e.target && e.target.closest && e.target.closest('.wh-chatbox')) return;
          clearTimeout(longTimer);
          var speed = Math.hypot(vx, vy);
          var tapDist = Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY);
          var quickTap = Date.now() - downT < 400 && tapDist < 22;
          // 不要弹射：松手就停在原地（甩抛会让它乱飞，还要求猛拽才触发，干脆去掉）
          if (moved && !quickTap) { savePos(); return; }
          ball.classList.add('wh-squish');
          setTimeout(function () { ball.classList.remove('wh-squish'); }, 450);
          doTouch();
        });
        ball.addEventListener('contextmenu', function (e) { if (cfg.locked) return; e.preventDefault(); openMenu(e.clientX, e.clientY); });
      }

      // 轻点 = 摸摸：从「点击回应池」随机抽一个（family 的 clicks 池玩法），连点不重样
      // 直接照抄 family 的 clicks 池：5 套「点击回应」专用动画
      var TOUCH_POOL = ['click-happy', 'click-shy', 'click-angry', 'click-tickle', 'click-wave'];
      var lastTouchId = '';
      function stopRoamNow() {
        if (!roamActive) return false;
        roamActive = false;
        if (roamTimer) { cancelAnimationFrame(roamTimer); roamTimer = null; }
        animState = 'idle';
        return true;
      }

      function playTouchReaction() {
        stopRoamNow();   // 点击最高优先级：漫游立刻停，改播回应
        var acts = (packView && packView.actions) || [];
        var pool = TOUCH_POOL.map(function (id) {
          return acts.filter(function (a) { return a.id === id; })[0];
        }).filter(Boolean);
        if (!pool.length) pool = acts.filter(function (a) { return a.id !== 'idle'; });
        if (!pool.length) return;
        var cand = pool.filter(function (a) { return a.id !== lastTouchId; });
        var pick = (cand.length ? cand : pool)[Math.floor(Math.random() * (cand.length ? cand.length : pool.length))];
        lastTouchId = pick.id;
        if (!pick.webmUrl) return;
        animKind = 'touch';   // 最高优先级
        var url = pick.webmUrl;
        // 再点一次就打断旧的：先掐掉上一个动作的回落定时器
        clearTimeout(stateTimer);
        var v = ensureVideo(url);
        var fire = function () {
          var dur = 3000;
          try {
            if (v && v.duration && isFinite(v.duration)) dur = Math.min(15000, Math.max(800, Math.round(v.duration * 1000)));
          } catch (e) { }
          animOverride = url; animOverrideUntil = Date.now() + dur;
          setBallVideo(url);
          clearTimeout(stateTimer);
          stateTimer = setTimeout(function () { animState = 'idle'; animOverride = null; animKind = ''; render(); }, dur);
        };
        if (v && v.readyState >= 2) fire();
        else if (v) v.addEventListener('canplay', fire, { once: true });
        else fire();
      }

      // 轻点 = 摸摸（不给它弹菜单，菜单全归长按）
      function doTouch() {
        playTouchReaction();   // 只播回应动作，不冒话（说话只走定时碎碎念 / 输入框）
        post('/pet', { op: 'touch' }).then(function () { refreshState(); }).catch(function () { });
      }

      // ── 迷你输入框：只有主动打字她才回话（不常驻、不弹面板）──
      function openChatBox() {
        var old = document.getElementById('wh-chatbox');
        if (old) { old.remove(); return; }
        var box = document.createElement('div');
        box.className = 'wh-chatbox';
        box.id = 'wh-chatbox';
        var input = document.createElement('input');
        input.className = 'wh-chatbox-input';
        input.placeholder = '跟她说句话…';
        input.autocapitalize = 'off'; input.autocomplete = 'off';
        var send = document.createElement('button');
        send.className = 'wh-chatbox-send';
        send.textContent = '发送';
        function go() {
          var text = (input.value || '').trim();
          if (!text || input.disabled) return;
          input.value = '';
          input.disabled = true;
          post('/pet/chat', { text: text }).then(function (r) {
            input.disabled = false;
            input.focus();
            if (r && r.reply) showToast(r.reply, null);
            else showToast((r && r.error) || '（她没搭话）', 'stress');
          }).catch(function () { input.disabled = false; });
        }
        send.onclick = go;
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
        box.appendChild(input);
        box.appendChild(send);
        var ball = root.querySelector('.wh-ball');
        (ball || root).appendChild(box);
        input.focus();
      }


      // 长按/右键菜单
      function openMenu(x, y) {
        var menu = document.createElement('div');
        menu.className = 'wh-ctxmenu';
        [
          ['摸摸', function () { post('/pet', { op: 'touch' }).then(function (r) { showBubble(r.ok ? '…嗯…' : (r.text || '摸够啦'), r.ok ? 'pat' : 'stress'); refreshState(); }); closeMenu(); }],
          ['看看心情', function () { showBubble('心情 ' + Math.round(mood) + '/100' + (mood < 30 ? '，有点蔫…' : ''), mood < 30 ? 'stress' : 'ohwhale'); closeMenu(); }],
          ['🎬 动作 ▸', function () {
            var acts = ((packView && packView.actions) || []).filter(function (a) { return a.id !== 'idle'; });
            if (!acts.length) acts = [{ id: 'sleep', label: '打瞌睡', category: '基础' }, { id: 'spin', label: '转圈圈', category: '基础' }];
            menu.innerHTML = '';
            var back = document.createElement('button');
            back.textContent = '‹ 返回';
            back.className = 'wh-menu-back';
            back.onclick = function () { closeMenu(); openMenu(x, y); };
            menu.appendChild(back);
            var cats = [];
            acts.forEach(function (a) { var c = a.category || '其他'; if (cats.indexOf(c) < 0) cats.push(c); });
            cats.forEach(function (c) {
              var n = acts.filter(function (a) { return (a.category || '其他') === c; }).length;
              var b2 = document.createElement('button');
              b2.textContent = c + ' (' + n + ')';
              b2.onclick = function () {
                menu.innerHTML = '';
                var back2 = document.createElement('button');
                back2.textContent = '‹ 分类';
                back2.className = 'wh-menu-back';
                back2.onclick = function () { closeMenu(); openMenu(x, y); };
                menu.appendChild(back2);
                acts.filter(function (a) { return (a.category || '其他') === c; }).forEach(function (a) {
                  var b3 = document.createElement('button');
                  b3.textContent = a.label || a.id;
                  b3.onclick = function () { playAction(a.id); closeMenu(); };
                  menu.appendChild(b3);
                });
              };
              menu.appendChild(b2);
            });
          }],
          ['散个步', function () { startRoam(); closeMenu(); }],
          ['💬 说句话', function () { openChatBox(); closeMenu(); }],
          ['😀 表情 ▸', function () {
            var sticks = (packView && packView.stickers) || [];
            menu.innerHTML = '';
            var back = document.createElement('button');
            back.textContent = '‹ 返回';
            back.className = 'wh-menu-back';
            back.onclick = function () { closeMenu(); openMenu(x, y); };
            menu.appendChild(back);
            if (!sticks.length) {
              var e = document.createElement('button');
              e.textContent = '（没装表情包）';
              e.onclick = function () { closeMenu(); };
              menu.appendChild(e);
            }
            sticks.forEach(function (st) {
              var b2 = document.createElement('button');
              b2.textContent = st.label || st.id;
              b2.onclick = function () { showToast(st.label || '', st.id); closeMenu(); };
              menu.appendChild(b2);
            });
          }],
          ['🎲 随便一句', function () { var m = mutterPool(); showToast(m.text, m.st); closeMenu(); }],
          ['🔒 ' + (cfg.locked ? '解锁' : '锁定'), function () {
            cfg.locked = !cfg.locked;
            post('/pet', { op: 'config', patch: { locked: cfg.locked } });
            showToast(cfg.locked ? '锁定了～点穿过去，我接着溜达' : '解锁了', null);
            render(); closeMenu();
          }],
          ['收起来', function () { cfg.enabled = false; post('/pet', { op: 'config', patch: { enabled: false } }); render(); closeMenu(); }],
        ].forEach(function (item) {
          var b = document.createElement('button');
          b.textContent = item[0];
          b.onclick = item[1];
          menu.appendChild(b);
        });
        menu.style.left = Math.min(x, window.innerWidth - 150) + 'px';
        menu.style.top = Math.min(y, window.innerHeight - 340) + 'px';
        menu.id = 'wh-ctxmenu';
        document.body.appendChild(menu);
        function closeMenu() { var m = document.getElementById('wh-ctxmenu'); if (m) m.remove(); document.removeEventListener('pointerdown', onDoc, true); }
        function onDoc(e) { if (!menu.contains(e.target)) closeMenu(); }
        setTimeout(function () { document.addEventListener('pointerdown', onDoc, true); }, 0);
      }

      var stateCache = null;
      function refreshState() {
        get('/state?sea=global').then(function (d) {
          if (!d.ok) return;
          stateCache = d;
          mood = (d.stats && d.stats.mood) || 70;
          soulColor = (d.soul && d.soul['灵魂色']) || soulColor;
          if (d.pet && d.pet.config) {
            var legacy = d.pet.config.pos && d.pet.config.pos.side !== undefined;
            cfg = d.pet.config;
            if (legacy) cfg.pos = { x: d.pet.config.pos.side === 'right' ? window.innerWidth - 76 : 12, y: d.pet.config.pos.offset || 90 };
          }
          applyLock();
          loadPack();
          render();
        }).catch(function () { });
      }
      var lastLockedState = null;
      function applyLock() {
        var changed = (lastLockedState !== cfg.locked);
        lastLockedState = cfg.locked;
        root.style.pointerEvents = cfg.locked ? 'none' : '';
        root.style.opacity = cfg.locked ? '0.92' : '';
        updateUnlockSpot();
        // ⚠️ 只有锁定状态真的变了才重排定时器。
        // 以前这里是无条件 scheduleRoam()/scheduleMutter()，而 pollFeed 每 4 秒就会调一次 applyLock，
        // 等于每 4 秒把 15 秒的跑步计时器清掉重来 —— 跑步和碎碎念永远等不到触发。
        if (changed) { scheduleRoam(); scheduleMutter(); }
      }

      // 锁定后整只球是穿透的（点她会点到后面的界面），所以留中心一小块当解锁钮：
      // 按住 4 秒 → 解锁。其余区域照旧穿透。
      function updateUnlockSpot() {
        var old = document.getElementById('wh-unlock');
        if (old) old.remove();
        if (!cfg.locked) return;
        var ball = root.querySelector('.wh-ball');
        if (!ball) return;
        var spot = document.createElement('div');
        spot.id = 'wh-unlock';
        spot.className = 'wh-unlock';
        var holdTimer = null;
        function cancel() { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } }
        spot.addEventListener('pointerdown', function (e) {
          e.stopPropagation();
          cancel();
          holdTimer = setTimeout(function () {
            holdTimer = null;
            cfg.locked = false;
            post('/pet', { op: 'config', patch: { locked: false } });
            applyLock();
            showToast('解锁啦～可以摸我了', null);
          }, 4000);
        });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
          spot.addEventListener(ev, cancel);
        });
        ball.appendChild(spot);
      }
      function loadPack() {
        get('/pet/pack').then(function (d) {
          if (!d.ok || !d.id) { packView = null; render(); return; }
          var acts = (d.meta && d.meta.actions) || [];
          var withUrl = acts.map(function (a) {
            return { id: a.id, label: a.label || a.id, category: a.category || '其他', webmUrl: API + '/pet/media?pack=' + encodeURIComponent(d.id) + '&f=' + encodeURIComponent(a.webm || a.id + '.webm') };
          });
          var sticks = ((d.meta && d.meta.stickers) || []).slice(0, 20).map(function (st) {
            return { id: st.id, label: st.label || st.id, mood: st.mood || 'mid', url: API + '/pet/media?pack=' + encodeURIComponent(d.id) + '&f=' + encodeURIComponent(st.file || st.id + '.png') };
          });
          // 待机和奔跑是两个动作：待机用 idle，频率触发的奔跑用 roam
          var idle = withUrl.filter(function (a) { return a.id === 'idle'; })[0]
            || withUrl.filter(function (a) { return a.id === 'roam'; })[0] || withUrl[0];
          packView = { id: d.id, actions: withUrl, stickers: sticks, idleUrl: idle ? idle.webmUrl : null };
          // 移动动作：设置里选的（默认 fam-095 螃蟹走路），没有就退回 roam
          var mvH = withUrl.filter(function (a) { return a.id === MOVE_H; })[0];
          var mvV = withUrl.filter(function (a) { return a.id === MOVE_V; })[0];
          moveUrl = (mvH && mvH.webmUrl) || (mvV && mvV.webmUrl) || '';
          // 常驻预加载：待机 + 5 套点击回应 + 移动动作（到点就得立刻动，不能等加载）
          if (packView.idleUrl) pinAct(packView.idleUrl);
          withUrl.forEach(function (a) {
            if (/^click-/.test(a.id)) pinAct(a.webmUrl);
          });
          ['fam-095', 'fam-019', 'fam-021', 'roam'].forEach(function (id) {
            var hit = withUrl.filter(function (a) { return a.id === id; })[0];
            if (hit) { pinAct(hit.webmUrl); prewarmMove(videoPool[hit.webmUrl]); }
          });
          render();
        }).catch(function () { packView = null; });
      }

      // ── 干活时切「写代码」动画（开关在设置里，默认关）──
      var lastRunState = '';
      function handleRunState(st) {
        if (!st || st === lastRunState) return;
        lastRunState = st;
        if (!cfg.workAnim) return;
        var acts = (packView && packView.actions) || [];
        var work = acts.filter(function (a) { return a.id === 'work'; })[0];
        if (!work || !work.webmUrl) return;
        var busy = (st === 'working' || st === 'thinking');
        if (busy) {
          if (animState === 'idle' && !(animOverride && Date.now() < animOverrideUntil)) {
            animState = 'work';
            animOverride = work.webmUrl; animOverrideUntil = Date.now() + 20000;
            setBallVideo(work.webmUrl);
            clearTimeout(stateTimer);
            stateTimer = setTimeout(function () { animState = 'idle'; animOverride = null; render(); }, 20000);
          }
        } else if (animState === 'work') {
          animState = 'idle'; animOverride = null; render();
        }
      }

      function pollFeed() {
        get('/pet?after=' + pollAfter).then(function (d) {
          if (!d.ok) return;
          if (d.config) { cfg = d.config; applyLock(); }
          if (d.runState) handleRunState(d.runState);
          var items = (d.feed && d.feed.items) || [];
          pollAfter = d.feed ? d.feed.total : pollAfter;
          var wiggled = false;
          items.forEach(function (m) {
            if (m.kind === 'mood') { mood = m.mood || mood; wiggled = true; }
            else if (m.text) showToast(m.text, null);   // 服务端推来的话也走头顶气泡
          });
          if (items.length) {
            render();
            if (wiggled) {
              var ball = root.querySelector('.wh-ball');
              if (ball) { ball.classList.add('wh-wiggle'); setTimeout(function () { ball.classList.remove('wh-wiggle'); }, 700); }
              if (packView && animState === 'idle') {
                if (mood < 30) playAction('sad');
                else if (mood >= 85 && Math.random() < 0.6) playAction('cheer');
              }
            }
          }
        }).catch(function () { });
      }

      refreshState();
      pollFeed();
      startLoops();
      var timer = setInterval(pollFeed, 4000);
      return function unmount() {
        clearInterval(timer);
        stopLoops();
        root.remove();
        style.remove();
      };
    }

    // ── 设置页 ──
    exports.inject = ['slots'];
    exports.apply = function apply(ctx) {
      var slots = ctx.get('slots');
      if (slots !== undefined) {
        ctx.effect(function () {
          return slots.inject('settings.section', function () {
            return slots.register(
              { name: 'settings.section', id: 'fatfish-pet', order: 17, label: '大肥鱼桌宠' },
              Page
            );
          });
        }, 'dsh-fatfish-pet: settings section');
      }
      // 悬浮球桌宠（含卸载清理）
      ctx.effect(function () {
        if (document.body) return mountPet(ctx);
        var t = setTimeout(function () { mountPet(ctx); }, 300);
        return function () { clearTimeout(t); };
      }, 'dsh-fatfish-pet: floating pet');
    };

    function Page() {
      var [tab, setTab] = useState('overview');
      var [data, setData] = useState(null);
      var [cfg, setCfg] = useState(null);
      var [petCfg, setPetCfg] = useState(null);
      var [rulesText, setRulesText] = useState('');
      var [soul, setSoul] = useState(null);
      var [persona, setPersona] = useState('');
      var [busy, setBusy] = useState(false);
      var [msg, setMsg] = useState('');
      var [err, setErr] = useState('');
      var [biliList, setBiliList] = useState(null);
      var [diary, setDiary] = useState(null);

      var load = useCallback(function () {
        get('/state?sea=global').then(function (d) {
          if (!d.ok) { setErr(d.error || '读取失败'); return; }
          setData(d); setCfg(d.config); setErr('');
        }).catch(function (e) { setErr(String(e)); });
        get('/persona').then(function (d) {
          if (d.ok) { setSoul(d.soul); setPersona(d.persona || ''); }
        }).catch(function () { });
        get('/rules').then(function (d) {
          if (d.ok) setRulesText(JSON.stringify(d.rules, null, 2));
        }).catch(function () { });
        get('/pet').then(function (d) {
          if (!d.ok || !d.config) return;
          // 服务端的配置打底，页面上已经拖过/勾过的值优先 —— 否则任何一次刷新（act 之后也会刷新）
          // 都会把滑条和开关打回服务端的旧值，看着就像"保存完又重置了"。
          setPetCfg(function (prev) {
            if (!prev) return d.config;
            var keep = ['enabled', 'scale', 'locked', 'roam', 'randomActions', 'mutterEnabled',
                        'roamFreqSec', 'mutterFreqSec', 'idleActFreqSec', 'workAnim', 'packId'];
            var out = Object.assign({}, d.config);
            keep.forEach(function (k) { if (prev[k] !== undefined) out[k] = prev[k]; });
            if (prev.pos) out.pos = prev.pos;
            return out;
          });
        }).catch(function () { });
        get('/heart/diary?sea=global&limit=7').then(function (d) {
          if (d.ok) setDiary(d.rows || []);
        }).catch(function () { });
      }, []);

      useEffect(function () { load(); }, [load]);

      function act(promise, okText) {
        setBusy(true); setMsg(''); setErr('');
        promise.then(function (d) {
          setBusy(false);
          if (d && d.ok === false) setErr(d.error || '失败');
          else { if (okText) setMsg(okText); load(); }
          return d;
        }).catch(function (e) { setBusy(false); setErr(String(e)); });
      }

      if (!data) return h('div', { className: 'wh-page' }, h('div', { className: 'wh-card' }, h('p', { className: 'wh-sub' }, err || '读取大肥鱼桌宠中…')));

      var st = data.stats;
      var tabs = [['overview', '概览'], ['soul', '人格'], ['heart', '心潮'], ['pet', '桌宠'], ['bili', 'B站'], ['qq', 'QQ'], ['config', '参数']];
      var tabBar = h('div', { className: 'wh-tabs' }, tabs.map(function (t) {
        return h('button', {
          key: t[0], className: 'wh-tab' + (tab === t[0] ? ' on' : ''),
          onClick: function () { setTab(t[0]); setMsg(''); setErr(''); },
        }, t[1]);
      }));

      // ── 概览 ──
      var moodPct = Math.max(0, Math.min(100, st.mood));
      var overview = h('div', null,
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, '当前心潮 · ' + (data.soul && data.soul['名字'] || '小鲸鱼')),
          h('p', { className: 'wh-sub' }, st.label + (st.dominant ? ' · 主导：' + st.dominant : '')),
          h('div', { className: 'wh-moodbar', style: { marginTop: 10 } }, h('div', { className: 'wh-moodfill', style: { width: moodPct + '%' } })),
          h('div', { className: 'wh-hint', style: { marginTop: 4 } }, '心情 ' + st.mood + '/100 · 今天判定 ' + st.todayJudged + ' 次（压下 ' + st.todayGated + '）'),
          (data.emotions || []).map(function (e) {
            var v = (st.emotions && st.emotions[e]) || 0;
            return h('div', { className: 'wh-emobar', key: e },
              h('span', { className: 'wh-emobar-label' }, e),
              h('div', { className: 'wh-emobar-track' }, h('div', { className: 'wh-emobar-fill', style: { width: Math.min(100, v) + '%' } })),
              h('span', { className: 'wh-emobar-val' }, Math.round(v)));
          }),
          h('div', { className: 'wh-flex', style: { marginTop: 12 } },
            h('button', { className: 'wh-btn', disabled: busy, onClick: function () { load(); } }, '刷新'),
            h('button', {
              className: 'wh-btn danger', disabled: busy,
              onClick: function () { if (confirm('重置心情到基线？')) act(post('/whale-heart/set', { op: 'reset', sea: 'global' }), '已重置'); },
            }, '重置到基线')),
          h('p', { className: 'wh-hint', style: { marginTop: 10 } },
            '悬浮球在屏幕边上，点它展开菜单：摸摸 / 点播动作 / 聊天 / 设置。长按也是这个菜单。')),
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, '情绪时间线'),
          (data.pulse || []).length === 0
            ? h('p', { className: 'wh-sub' }, '还没有波动。聊两句就有了。')
            : h('div', { className: 'wh-scroll' }, data.pulse.slice().reverse().map(function (r, i) {
              return h('div', { className: 'wh-item', key: i },
                h('div', { className: 'wh-item-body' },
                  h('div', { className: 'wh-item-text' }, r.事件 || '—'),
                  h('div', { className: 'wh-item-meta' }, String(r.时间 || '').slice(5, 16).replace('T', ' ') + ' · ' + (r.来源 || '') + ' · 心情 ' + (r.状态 && r.状态.mood != null ? r.状态.mood : '?'))));
            })))
      );

      // ── 人格（灵魂卡）──
      var soulPage = soul ? h('div', null,
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, '灵魂卡'),
          h('p', { className: 'wh-sub' }, '这是全插件唯一的人设源：心潮注入、桌宠气泡、QQ 人格行、B站互动语气都从这里取。改这里 = 全家一起变。'),
          ['名字', '主人称呼', '身份', '在意', '说话方式', '边界', '灵魂色'].map(function (f) {
            return h('div', { className: 'wh-row', key: f },
              h('div', { className: 'wh-label', style: { width: 88, flex: 'none' } }, f),
              f === '灵魂色'
                ? h('input', { type: 'color', value: soul[f] || '#4A9DFF', onChange: function (e) { setSoul(Object.assign({}, soul, { '灵魂色': e.target.value })); }, style: { width: 40, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' } })
                : h('input', {
                  className: 'wh-input', value: soul[f] || '',
                  onChange: function (e) { setSoul(Object.assign({}, soul, (function (o) { o[f] = e.target.value; return o; })({}))); },
                }));
          }),
          h('div', { className: 'wh-flex', style: { marginTop: 10 } },
            h('button', { className: 'wh-btn primary', disabled: busy, onClick: function () { act(post('/persona', { soul: soul }), '灵魂卡已保存'); } }, '保存灵魂卡'))),
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, '人格正文（可选）'),
          h('p', { className: 'wh-sub' }, '灵魂卡之外的补充设定，≤4000 字。和 dsh-mind-sea 同时装时，把其中一边的常驻人格注入关掉，别两份人设打架。'),
          h('textarea', { className: 'wh-ta', style: { minHeight: 160 }, value: persona, onChange: function (e) { setPersona(e.target.value); } }),
          h('div', { className: 'wh-flex', style: { marginTop: 8 } },
            h('button', { className: 'wh-btn primary', disabled: busy, onClick: function () { act(post('/persona', { persona: persona }), '人格已保存 ' + persona.length + ' 字'); } }, '保存人格'),
            h('span', { className: 'wh-hint' }, persona.length + ' 字')))
      ) : null;

      // ── 心潮 ──
      var heartPage = cfg ? h('div', null,
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, '心潮参数'),
          ['置信度门槛|confidenceGate|0–1|0.05', '基线心情|moodBaseline|0–100|1', '心情下限|moodFloor|0–100|1', '心情半衰期(分)|moodHalfLifeMin|10–1440|1', '情绪半衰期(分)|emotionHalfLifeMin|5–1440|1', '单次波动限幅|shiftMaxPerHour|1–50|1', '每天判定上限|dailySelfShiftMax|0–300|1', '主动欲门槛|speakUrgeThreshold|0–100|1', '每天开口上限|dailySpeakMax|0–30|1', '开口冷却(分)|speakCooldownMin|0–600|1'].map(function (def) {
            var parts = def.split('|');
            return h('div', { className: 'wh-row', key: parts[1] },
              h('div', null, h('div', { className: 'wh-label' }, parts[0])),
              h('input', { className: 'wh-num', type: 'number', min: parts[2].split('–')[0], max: parts[2].split('–')[1], step: parts[3], value: cfg[parts[1]], onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o[parts[1]] = Number(e.target.value); return o; })({}))); } }));
          }),
          [['心情注入', 'injectEnabled'], ['平静时不注入', 'injectQuietSkip'], ['触发词快评', 'quickSense'], ['阴阳联动', 'linksEnabled'], ['主动开口', 'proactiveEnabled'], ['自动心潮日记', 'autoDiary']].map(function (d) {
            return h('div', { className: 'wh-row', key: d[1] },
              h('div', { className: 'wh-label' }, d[0]),
              h('input', { type: 'checkbox', checked: !!cfg[d[1]], onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o[d[1]] = e.target.checked; return o; })({}))); } }));
          }),
          h('div', { className: 'wh-row', key: 'diaryTime' },
            h('div', { className: 'wh-label' }, '日记时间'),
            h('input', { className: 'wh-num', value: cfg.diaryTime || '23:59', onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.diaryTime = e.target.value; return o; })({}))); } })),
          h('div', { className: 'wh-flex', style: { marginTop: 12 } },
            h('button', { className: 'wh-btn primary', disabled: busy, onClick: function () { act(post('/config', cfg), '已保存'); } }, '保存'))),
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, '心潮日记'),
          h('p', { className: 'wh-sub' }, '每天自动写一条小结（模板，不走模型）。会话里她也能用 heart_diary 主动写。'),
          (diary && diary.length) ? h('div', { className: 'wh-list wh-scroll', style: { marginTop: 10 } }, diary.slice().reverse().map(function (r, i) {
            return h('div', { className: 'wh-item', key: i },
              h('div', { className: 'wh-item-body' },
                h('div', { className: 'wh-item-text' }, r.text || ''),
                h('div', { className: 'wh-item-meta' }, String(new Date(r.t).toISOString().slice(5, 16)).replace('T', ' ') + ' · 心情 ' + r.mood + (r.label ? '（' + r.label + '）' : '') + (r.kind === 'auto' ? ' · 自动' : ''))));
          })) : h('p', { className: 'wh-hint', style: { marginTop: 8 } }, '还没有日记，今晚 ' + (cfg.diaryTime || '23:59') + ' 见。')))
      : null;

      // ── 桌宠 ──
      var petPage = petCfg ? h('div', null,
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, '悬浮球桌宠（安卓友好）'),
          h('p', { className: 'wh-sub' }, '屏幕边上的悬浮球：点按展开菜单、长按同款菜单、拖到哪算哪（位置存服务端）。点播动作、摸摸、身上带输入框直接聊。不放 Electron、不碰 PowerShell——安卓 WebView 里就能跑。'),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '显示悬浮球'),
            h('input', { type: 'checkbox', checked: !!petCfg.enabled, onChange: function (e) { var v = e.target.checked; setPetCfg(Object.assign({}, petCfg, { enabled: v })); post('/pet', { op: 'config', patch: { enabled: v } }).then(function () { setMsg('已' + (v ? '显示' : '隐藏')); }).catch(function () { }); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '大小（0.6–1.6×）'),
            h('input', { className: 'wh-num', type: 'number', step: 0.1, min: 0.6, max: 1.6, value: petCfg.scale, onChange: function (e) { setPetCfg(Object.assign({}, petCfg, { scale: Number(e.target.value) })); act(post('/pet', { op: 'config', patch: { scale: Number(e.target.value) } }), '已调整'); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '锁定（点穿透过去；锁定后按住她中心 4 秒解锁）'),
            h('input', { type: 'checkbox', checked: !!petCfg.locked, onChange: function (e) { var v = e.target.checked; setPetCfg(Object.assign({}, petCfg, { locked: v })); post('/pet', { op: 'config', patch: { locked: v } }).then(function () { setMsg(v ? '已锁定：点她会穿过去' : '已解锁'); }).catch(function () { }); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '跑步间隔（秒，跑起来就移动到动作结束）'),
            h('input', { type: 'range', min: 1, max: 60, step: 1, className: 'wh-range', style: { flex: 1 }, value: (petCfg.runFreqSec == null ? 15 : petCfg.runFreqSec), onChange: function (e) { var v = Number(e.target.value); var n = Object.assign({}, petCfg); n.runFreqSec = v; setPetCfg(n); var pt = {}; pt.runFreqSec = v; post('/pet', { op: 'config', patch: pt }); } }),
            h('span', { className: 'wh-num' }, String(petCfg.runFreqSec == null ? 15 : petCfg.runFreqSec) + 's')),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '碎碎念（表情包+气泡）'),
            h('input', { type: 'checkbox', checked: !!petCfg.mutterEnabled, onChange: function (e) { var v = e.target.checked; setPetCfg(Object.assign({}, petCfg, { mutterEnabled: v })); post('/pet', { op: 'config', patch: { mutterEnabled: v } }).then(function () { setMsg('碎碎念已' + (v ? '打开' : '关掉')); }).catch(function () { }); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '碎碎念间隔（秒）'),
            h('input', { type: 'range', min: 1, max: 60, step: 1, className: 'wh-range', style: { flex: 1 }, value: (petCfg.mutterFreqSec == null ? 30 : petCfg.mutterFreqSec), onChange: function (e) { var v = Number(e.target.value); var n = Object.assign({}, petCfg); n.mutterFreqSec = v; setPetCfg(n); var pt = {}; pt.mutterFreqSec = v; post('/pet', { op: 'config', patch: pt }); } }),
            h('span', { className: 'wh-num' }, String(petCfg.mutterFreqSec == null ? 30 : petCfg.mutterFreqSec) + 's')),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '随机动作（自己玩）'),
            h('input', { type: 'checkbox', checked: !!petCfg.randomActions, onChange: function (e) { var v = e.target.checked; setPetCfg(Object.assign({}, petCfg, { randomActions: v })); post('/pet', { op: 'config', patch: { randomActions: v } }).then(function () { setMsg('已' + (v ? '打开' : '关掉') + '随机动作'); }).catch(function () { }); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '准备动作时长（秒，播完这段才开始位移）'),
            h('input', { type: 'range', min: 0, max: 8, step: 0.5, className: 'wh-range', style: { flex: 1 }, value: (typeof petCfg.roamPrepSec === 'number' ? petCfg.roamPrepSec : 2), onChange: function (e) { var v = Number(e.target.value); var n = Object.assign({}, petCfg); n.roamPrepSec = v; setPetCfg(n); post('/pet', { op: 'config', patch: { roamPrepSec: v } }); } }),
            h('span', { className: 'wh-num' }, String(typeof petCfg.roamPrepSec === 'number' ? petCfg.roamPrepSec : 2) + 's')),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '待机小动作间隔（秒）'),
            h('input', { type: 'range', min: 1, max: 60, step: 1, className: 'wh-range', style: { flex: 1 }, value: (petCfg.idleActFreqSec == null ? 30 : petCfg.idleActFreqSec), onChange: function (e) { var v = Number(e.target.value); var n = Object.assign({}, petCfg); n.idleActFreqSec = v; setPetCfg(n); var pt = {}; pt.idleActFreqSec = v; post('/pet', { op: 'config', patch: pt }); } }),
            h('span', { className: 'wh-num' }, String(petCfg.idleActFreqSec == null ? 30 : petCfg.idleActFreqSec) + 's')),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '宠物包（family 形象）'),
            h('select', { className: 'wh-num', value: petCfg.packId || '', onChange: function (e) { setPetCfg(Object.assign({}, petCfg, { packId: e.target.value })); act(post('/pet', { op: 'config', patch: { packId: e.target.value } }), '已切换形象'); } },
              [h('option', { key: '_', value: '' }, '自动（第一个包）')].concat((data.packs || []).map(function (p) { return h('option', { key: p.id, value: p.id }, p.id); })))),
          h('p', { className: 'wh-hint', style: { marginTop: 10 } },
            '今天摸了 ' + (data.pet.touchedToday || 0) + ' 次（收益递减，5 次封顶）｜当前形象：' + (data.activePack || '内置 SVG 小鲸鱼') + '｜已装包 ' + ((data.packs || []).length) + ' 个'),
          h('div', { className: 'wh-flex', style: { marginTop: 10 } },
            h('button', { className: 'wh-btn primary', disabled: busy, onClick: function () { act(post('/pet', { op: 'config', patch: petCfg }), '桌宠配置已保存'); } }, '保存桌宠配置'),
            h('span', { className: 'wh-hint' }, '开关和滑条本来就是即时保存的，这个按钮是把当前这一页整体再写一遍')),
          h('p', { className: 'wh-hint' },
            '装形象：把 dsh-pet-to-family 的包放 $DSH_HOME/pets/<名字>/（pet.json 里 actions 列表写动画名，动作 webm 同目录），悬浮球就播 webm 动画；Codex 图集包同样自动识别。')),
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, '「应用外」悬浮的实话'),
          h('p', { className: 'wh-sub' }, 'dsh-pet 的应用外悬浮是 Windows 专属（PowerShell + 系统分层窗口），安卓上任何 DSH 插件都拿不到系统级悬浮窗权限。安卓最接近「应用外」的做法是浏览器画中画（PiP）：把悬浮球页面用 Chrome 打开，视频画中画能缩成小窗浮在别的应用上面。等 TA 想要，下一步可以加「PiP 模式」按钮。'))
      ) : null;

      // ── B站 ──
      var biliPage = h('div', null,
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, 'B站只读七件套'),
          h('p', { className: 'wh-sub' }, '搜索 / 视频详情 / 评论 / 热门 / 私信 / 动态，匿名可用；写操作（评论/私信回复）在参数页单独开关，默认关。输出永远带 BV 号 + 复制直达链接。'),
          h('div', { className: 'wh-flex', style: { marginTop: 10 } },
            h('button', { className: 'wh-btn', disabled: busy, onClick: function () { setBusy(true); get('/bili/hot?limit=10').then(function (d) { setBusy(false); setBiliList(d.ok ? d.text : d.error); }).catch(function (e) { setBusy(false); setBiliList(String(e)); }); } }, '拉热门榜'),
            h('span', { className: 'wh-hint' }, '会话里让她们用 bili_search / bili_video / bili_comments / bili_hot / bili_watch / bili_messages / bili_dynamics')),
          biliList ? h('pre', { className: 'wh-sub', style: { whiteSpace: 'pre-wrap', marginTop: 10, fontSize: 11.5 } }, biliList) : null)
      );

      // ── QQ ──
      var qqPage = h('div', { className: 'wh-card' },
        h('p', { className: 'wh-title' }, 'dsh-qq-bot 适配（0.14.x）'),
        h('p', { className: 'wh-sub' }, '把「灵魂卡一行 + 心潮规则 + B站克制条款」幂等写进 dsh-qq-bot.reply.stylePrompt。不覆盖已有人格卡，写入前自动备份 cordis.patch.yml。'),
        h('div', { className: 'wh-flex', style: { marginTop: 10 } },
          h('button', { className: 'wh-btn primary', disabled: busy, onClick: function () { if (confirm('写入 QQ 人格（自动备份）？')) act(post('/qq/apply', { profile: 'web' }), '已写入'); } }, '写入 QQ 人格'))
      );

      // ── 参数（规则表 + 被压流水）──
      var configPage = h('div', null,
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, '触发词规则（蒸馏）'),
          h('textarea', { className: 'wh-ta', value: rulesText, onChange: function (e) { setRulesText(e.target.value); } }),
          h('div', { className: 'wh-flex', style: { marginTop: 8 } },
            h('button', { className: 'wh-btn primary', disabled: busy, onClick: function () {
              var parsed;
              try { parsed = JSON.parse(rulesText); } catch (e) { setErr('JSON 解析失败：' + e.message); return; }
              if (!Array.isArray(parsed)) { setErr('顶层必须是数组'); return; }
              act(post('/rules', { rules: parsed }), '规则已保存');
            } }, '保存规则表'))),
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, '观影与字幕（视频内容识别）'),
          h('p', { className: 'wh-sub' }, 'bili_watch：字幕（匿名 CC；填 SESSDATA 解锁 AI 字幕）→ 官方截图帧 → 外接视觉模型逐帧理解 → 写进识海。视觉模型用任意 OpenAI 兼容接口（硅基流动可用）。'),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, 'B站 SESSDATA（可选）'),
            h('input', { className: 'wh-input', type: 'password', value: cfg.biliSessdata || '', placeholder: '网页版 Cookie 里的 SESSDATA', onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.biliSessdata = e.target.value; return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '外接视觉模型'),
            h('input', { type: 'checkbox', checked: !!cfg.watchVisionEnabled, onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.watchVisionEnabled = e.target.checked; return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, 'API Base'),
            h('input', { className: 'wh-input', value: cfg.visionApiBase || '', placeholder: 'https://api.siliconflow.cn/v1', onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.visionApiBase = e.target.value; return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, 'API Key'),
            h('input', { className: 'wh-input', type: 'password', value: cfg.visionApiKey || '', onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.visionApiKey = e.target.value; return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '模型'),
            h('input', { className: 'wh-input', value: cfg.visionModel || '', placeholder: 'Qwen/Qwen2.5-VL-7B-Instruct', onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.visionModel = e.target.value; return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '一次看几张拼版(1–6)'),
            h('input', { className: 'wh-num', type: 'number', min: 1, max: 6, value: cfg.visionMaxSprites || 3, onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.visionMaxSprites = Number(e.target.value); return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '按会话情景自动判情绪'),
            h('input', { type: 'checkbox', checked: !!cfg.contextMoodEnabled, onChange: function (e) { var v = e.target.checked; setCfg(Object.assign({}, cfg, (function (o) { o.contextMoodEnabled = v; return o; })({}))); post('/config', (function (o) { o.contextMoodEnabled = v; return o; })(Object.assign({}, cfg))).then(function () { setMsg(v ? '情景判情绪已打开' : '情景判情绪已关闭'); }).catch(function () { }); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '情景判定模型（留空＝自动）'),
            h('input', { className: 'wh-input', value: cfg.contextMoodModel || '', placeholder: '留空：先用上面的视觉模型；没配就自动用 DSH 里现成的官方 key', onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.contextMoodModel = e.target.value; return o; })({}))); } })),
          h('p', { className: 'wh-hint' },
            '打开后每 10 分钟按「识海最近记忆 + 灵魂卡 + 距上次对话时长 + 当前情境」判一次七维情绪；不填模型也能用（自动挑 DSH 凭据里的 key）。'),
          h('div', { className: 'wh-flex', style: { marginTop: 8 } },
            h('button', { className: 'wh-btn primary', disabled: busy, onClick: function () { act(post('/config', cfg), '观影配置已保存'); } }, '保存观影配置'))),
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, 'B站社交读取（私信 / 评论 / 动态）'),
          h('p', { className: 'wh-sub' }, '总开关：打开后 bili_messages（私信）、bili_dynamics（空间动态）、bili_comments（视频评论）才能用。全程只读——不发私信、不评论、不转发、不点赞。私信和「自己的动态」要登录态，先在上面填 SESSDATA。'),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '开启社交读取'),
            h('input', { type: 'checkbox', checked: cfg.biliSocialEnabled !== false, onChange: function (e) { var v = e.target.checked; var next = Object.assign({}, cfg, (function (o) { o.biliSocialEnabled = v; return o; })({})); setCfg(next); post('/config', next).then(function () { setMsg(v ? '社交读取已打开' : '社交读取已关闭'); }).catch(function () { }); } })),
          h('p', { className: 'wh-hint' }, '关掉后这几个工具会直接回「关着」，连请求都不发——省得半夜忘了关，它们还去翻你的私信。')),
        h('div', { className: 'wh-card' },
          h('p', { className: 'wh-title' }, 'B站写入（评论回复 / 私信回复）'),
          h('p', { className: 'wh-sub' }, '默认关。打开后大肥鱼才能回评论/私信——只在主人明确要求时写，且私信只回白名单里的号；每小时后每天有上限，超了就停，防刷也省 token。'),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '开启写入'),
            h('input', { type: 'checkbox', checked: !!cfg.biliWriteEnabled, onChange: function (e) { var v = e.target.checked; var next = Object.assign({}, cfg, (function (o) { o.biliWriteEnabled = v; return o; })({})); setCfg(next); post('/config', next).then(function () { setMsg(v ? 'B站写入已打开' : 'B站写入已关闭'); }).catch(function () { }); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, 'bili_jct（CSRF）'),
            h('input', { className: 'wh-input', type: 'password', value: cfg.biliCsrf || '', placeholder: '网页版 Cookie 里的 bili_jct', onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.biliCsrf = e.target.value; return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '写入白名单 mid'),
            h('input', { className: 'wh-input', value: cfg.biliWriteAllow || '', placeholder: '逗号分隔，如 123456,789012；空=只回自己', onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.biliWriteAllow = e.target.value; return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '每小时上限'),
            h('input', { className: 'wh-num', type: 'number', min: 0, max: 60, value: cfg.biliWritePerHour, onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.biliWritePerHour = Number(e.target.value); return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '每天上限'),
            h('input', { className: 'wh-num', type: 'number', min: 0, max: 500, value: cfg.biliWritePerDay, onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.biliWritePerDay = Number(e.target.value); return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '收件箱间隔(分钟)'),
            h('input', { className: 'wh-num', type: 'number', min: 0, max: 1440, value: cfg.biliInboxMinutes, onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.biliInboxMinutes = Number(e.target.value); return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '白名单私信自动回复'),
            h('input', { type: 'checkbox', checked: !!cfg.biliAutoReply, onChange: function (e) { var v = e.target.checked; var next = Object.assign({}, cfg, (function (o) { o.biliAutoReply = v; return o; })({})); setCfg(next); post('/config', next).then(function () { setMsg(v ? '白名单自动回复已打开' : '白名单自动回复已关闭'); }).catch(function () { }); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '自动回复间隔(分钟)'),
            h('input', { className: 'wh-num', type: 'number', min: 1, max: 120, value: cfg.biliAutoIntervalMin || 3, onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.biliAutoIntervalMin = Number(e.target.value); return o; })({}))); } })),
          h('div', { className: 'wh-row' },
            h('div', { className: 'wh-label' }, '回复字数上限'),
            h('input', { className: 'wh-num', type: 'number', min: 20, max: 500, value: cfg.biliAutoMaxChars || 120, onChange: function (e) { setCfg(Object.assign({}, cfg, (function (o) { o.biliAutoMaxChars = Number(e.target.value); return o; })({}))); } })),
          h('p', { className: 'wh-hint' }, '自动回复用的是参数页里的文本模型（mutterModel，留空用 visionModel）+ visionApiBase/Key；间隔越短越及时，也越费 token。bili_jct 和 SESSDATA 一起抄，白名单空着时私信一律不回。'),
          h('div', { className: 'wh-flex', style: { marginTop: 8 } },
            h('button', { className: 'wh-btn primary', disabled: busy, onClick: function () { act(post('/config', cfg), '写入配置已保存'); } }, '保存写入配置'))),
        h('div', { className: 'wh-card', style: { padding: 0, border: 'none', background: 'transparent' } },
          h('p', { className: 'wh-title', style: { marginBottom: 10 } }, '被置信度门槛压下的判定'),
          h('div', { className: 'wh-list wh-scroll' },
            (data.gated || []).length === 0
              ? h('div', { className: 'wh-item' }, h('div', { className: 'wh-item-body' }, h('div', { className: 'wh-item-text' }, '没有压下的记录。')))
              : data.gated.slice().reverse().map(function (r, i) {
                return h('div', { className: 'wh-item', key: i },
                  h('div', { className: 'wh-item-body' },
                    h('div', { className: 'wh-item-text' }, r.理由 || '—'),
                    h('div', { className: 'wh-item-meta' }, h('span', { className: 'wh-pill gated' }, '压下 ' + r.置信度), String(r.时间 || '').slice(5, 16).replace('T', ' '))));
              })))
      );

      var body = tab === 'overview' ? overview : tab === 'soul' ? soulPage : tab === 'heart' ? heartPage : tab === 'pet' ? petPage : tab === 'bili' ? biliPage : tab === 'qq' ? qqPage : configPage;
      return h('div', { className: 'wh-page' }, tabBar, body,
        msg ? h('p', { className: 'wh-ok' }, msg) : null,
        err ? h('p', { className: 'wh-err' }, err) : null);
    }

    return module.exports;
  },
});
