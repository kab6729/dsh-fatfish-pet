# dsh-fatfish-pet · 大肥鱼桌宠 v1.2.0

五合一伴侣套件：**心潮情绪 + 灵魂卡人格（唯一人设源）+ 安卓友好悬浮球桌宠（family 式动作系统）+ B站只读工具与观影识别 + dsh-qq-bot 适配**，统一前端一个窝。
识海不自建：观影等经历写进 **dsh-mind-sea 的原识海**（同一份 `mind_graph.json`，节点格式完全兼容）。

## 安装

```
dsh plugin --profile web add /path/to/dsh-fatfish-pet
```

装完完整重启一次 DSH、刷新页面。设置入口：**设置 → 大肥鱼桌宠**；悬浮球直接出现在屏幕边上。

⚠️ 与 dsh-heart-sea 二选一（heart_* 工具同名撞车）。与 dsh-mind-sea **可以并存**（识海共用），
但建议把 mind-sea 的「注入人设」关掉——人设统一由灵魂卡（order 62）负责，避免两份人设叠加。

## 模块总览（16 工具）

### 1. 心潮（8）：原 dsh-heart-sea 全量 + 心潮日记
`heart_show / heart_shift / heart_quick_sense / heart_pulse / heart_speak_up / heart_rules / heart_history / heart_diary`。
七维情绪+心情值+半衰期+置信度门控+触发词快评+阴阳联动+主动开口五道闸。
**心潮日记**：每天 `diaryTime`（默认 23:59）自动写一条模板小结（不走模型）；她也能 `heart_diary write` 主动写。

### 2. 人格灵魂卡（2）：唯一人设源
名字/主人称呼/身份/在意/说话方式/边界/灵魂色 + 人格正文。心潮注入、桌宠对话兜底、QQ 人设行、观影报告的口吻全从这取。

### 3. 悬浮球桌宠（1）：family 式动作系统 + 安卓友好
- 动作：待机呼吸、**屏幕漫游**（沿边散步）、**随机动作**（打瞌睡/转圈圈/吃白饭）、**点按 Q 弹**、**拖拽甩抛撞边反弹**、点按菜单 + 长按/右键菜单（摸摸/看心情/点播动作/聊天/收起）。
- 对话：桌宠身上带输入框直接聊；能接宿主 agents 服务就真聊，接不上用灵魂卡+心潮分档兜底；对话参与心潮（命中触发词会真实波动），但**不再写识海**（识海归 mind-sea）。
- 形象：**开箱自带鲸鱼娘动画包**（family 的 VP9-alpha webm 素材随包分发：待机呼吸/打瞌睡/吃白饭/转圈圈/奔跑/写代码/宅舞/东张西望/雀跃庆祝/垂头叹气，10 个动作，悬浮球直接播真动画，安卓 WebView 原生支持 VP9）。想换包/加动作：把包放 `$DSH_HOME/pets/<名字>/`（pet.json 写 `actions: [{id,label,webm}]`），设置页下拉切换；Codex 图集包同样识别；万一没包才回落 SVG 小鲸鱼。心情<30 自动垂头叹气、≥85 雀跃庆祝、漫游时播奔跑。
- 「应用外」实话：Windows 分层窗安卓拿不到；安卓最接近的是 Chrome 画中画（PiP），要的话说一声。

### 4. B站八件套 + 观影识别（9）
- `bili_search / bili_video / bili_comments / bili_hot`：匿名可用、风控友好、输出永远带 **BV 号 + 复制直达链接**。
- `bili_messages`（私信：op=list 会话列表 / op=read 某个会话）、`bili_dynamics`（空间动态：mid / 空间链接 / 留空看自己）、`bili_inbox`（收件箱：只列未读 + 标出白名单账号，带查询间隔节流）。
- 社交读取（私信/评论/动态）受 **参数页「B站社交读取」总开关**控制，关了直接拒答、连请求都不发。
- **写操作**：`bili_reply`（op=comment 回视频评论 / op=dm 回私信）。参数页「B站写入」总开关**默认关**；私信只回**白名单 mid**；每小时/每天都有上限（超了直接拒）；要 SESSDATA + `bili_jct` 两个 cookie。
- **白名单自动回复**（新增，独立开关）：白名单里的号发来私信，就按灵魂卡人设自动回一条——用参数页的文本模型（`mutterModel`，留空用 `visionModel`）+ `visionApiBase/Key`；间隔、字数上限可调，全走写入闸，冷启动只处理最新那条（`$DSH_HOME/fatfish-pet/bili-auto.json` 记着已回到哪条，不会重复回）。
- `bili_watch`（**大肥鱼看视频**）：字幕（匿名 CC；设置里填 SESSDATA 解锁 AI 字幕）→ 官方截图帧拼版（`/x/player/videoshot`）→ **外接视觉模型逐帧理解**（任意 OpenAI 兼容接口，如硅基流动的 Qwen2.5-VL；画面与字幕互相校正）→ 观影报告 → **经历写进识海**（与 mind-sea 共库，标签「观影」）。
- 降级链（借鉴 dsh-bili-watch）：字幕拿不到就看帧，视觉模型没配就只出字幕+帧元数据，绝不编。

### 5. dsh-qq-bot 适配（0.14.x）
**实时人设注入（v1.2 新增）**：灵魂卡 + 此刻心潮每 60 秒导出到 `$DSH_HOME/fatfish-pet/qq-style.md`，qq-bot 的输出风格段改成函数式，每轮组装时重读（1 秒缓存）——改了灵魂卡、心潮起伏，下一条 QQ 回复就跟上，不用再点「写入 QQ 人格」。静态 `stylePrompt` 只留 B站/链接/纯文本这类规则，不再抄人设，省 token。开关：参数 `qqDynamicStyle`（默认开）。
「写入 QQ 人格」= 只写 B站/链接/纯文本规则（人设和心潮已改由运行时注入，不再抄一遍），幂等写进 `dsh-qq-bot.reply.stylePrompt`（自动备份）。

### 6. 心潮日记的「催」
- 每天到 `diaryRemindTime`（默认 22:30）：按**会话绑定的识海 + 默认识海**检查当天有没有日记（心潮日记 `heart/diary/<sea>.jsonl` 和识海日记 `mind/seas/<sea>/diary/riji.jsonl` 任一算写过），没写的推桌宠气泡，并在系统提示里挂一条「日记还没写」的提醒，催汐玥补；
- 到 `diaryTime`（默认 23:59）还没写，才用模板兜底落一条（`autoDiary` 可关）；
- 判断不依赖 QQ 机器人开关，只看会话/识海，空域不会被天天催。

## 统一前端

7 页签：概览 / 人格 / 心潮（参数+心潮日记）/ 桌宠（开关/大小/位置/漫游/随机动作/宠物包选择）/ B站（热门榜预览）/ QQ / 参数（触发词规则+观影配置：SESSDATA+视觉模型+被压流水）。

## 数据

```
$DSH_HOME/fatfish-pet/     灵魂卡/桌宠配置/气泡流/摸摸计数
$DSH_HOME/heart/           心潮状态 + diary/（心潮日记，jsonl）
$DSH_HOME/mind/seas/       识海（dsh-mind-sea 原库，观影经历写这里）
$DSH_HOME/pets/<名字>/     宠物包（webm 动作包 / Codex 图集包）
```

## v1.2.0 变更

1. **去掉吸附**：拖到哪算哪，自由落点（x/y 直存服务端），不再贴边吸附。
2. **桌宠锁定**：锁定后点击穿透——越过她直接点下面的界面，她照样播动画、照样漫游（family 式「不挡手」）。解锁恢复交互。开关在长按菜单/面板/设置页三处。
3. **漫游频率设置**：关 / 30秒 / 1分钟 / 3分钟 / 10分钟（水平溜达、撞边回头，播奔跑动画）。
4. **family 式碎碎念**：表情包（官方 memes 池抽 13 张，按心情分档：低落→深度睡眠/压力/死掉了，日常→哦鲸鲸/先养着吧/就一碗/Ciallo，亢奋→可爱/吃饱饱/大的要来啦/厉害了我的鲸）+ 气泡文字，配图映射与用法描述照搬 family 官方 config；**AI 模式**：配了模型（参数页可填便宜的碎碎念专用模型，留空用观影视觉模型）就按人设现场生成句子并挑图，没模型走离线配对池。频率可设（关/1/2.5/5/10 分钟）。碎碎念只飘头顶气泡，不进聊天记录不记未读。

## v1.1.1 变更

1. **内置鲸鱼娘形象包**：family 的 webm 素材抽 10 个核心动作随包分发，装上即是真动画，不再是 SVG 圆球；修复 getPetPack 丢 dir 导致媒体 404 的问题；view/videoshot 接口补 buvid3 cookie 过 412。

## v1.1.0 变更

1. 新增 `bili_watch` 观影：字幕+截图帧+外接视觉模型逐帧理解，经历写进原识海；`bili_subtitles` 内置在观影链。
2. 新增心潮日记（自动+主动）与 `heart_diary` 工具；心潮工具补到 8 个。
3. 删掉本插件自建识海倾向：桌宠对话不再写识海，只参与心潮；识海统一走 dsh-mind-sea。
4. 桌宠动作系统对齐 dsh-pet-to-family：漫游/随机动作/Q弹/甩抛反弹/点播菜单；支持 webm 形象包。
5. B站适配修复沿用外包版：nav `img_url/sub_url` 取 key、搜索走非 wbi 接口避风控、bvid 大小写敏感、时长字符串兼容。

## 借鉴声明

> 形象素材取自 zi-O1/dsh-pet-to-family（npm 0.7.1，MIT 代码；素材二创公开需署名——本插件个人使用，此处署名致谢：基础素材来自 PC2005-cloud/dsh-pet 与 dsh-pet-to-family 维护者）。

设计吸收（均未复制代码）：dsh-heart-sea / dsh-mind-sea（自家引擎与识海库）、dsh-pet-to-family / dsh-pet（点按菜单、动作语义、宠物包约定；Windows 分层窗不适用安卓故用页面内悬浮层）、lulu23316/dsh-mood（摸摸递减）、dsh-plugin-bilibili / dsh-bili-watch / dsh-bili-eyes / dsh-bilibili-video-summary（匿名口径、降级链、故事板直出、帧拼图思路）、bilibili-API-collect（公开接口文档）。代码自研，B站只读。

## 许可

MIT
