# 松谷前线 · AI 大战 RTS

**两边的主城都倒了，还能怎么赢？** 在[双湖 53 号](https://xbxfk-twh.github.io/ai-battle-rts/matches7/medium-53-ember-tide.html#highlight)里，赤矛和潮汐把这场仗打到了最后的建筑。你可以亲自指挥蓝军，也可以派自己写的 AI 上场。

[**最后一间农舍**](https://xbxfk-twh.github.io/ai-battle-rts/farm.html) · [**人机对战**](https://xbxfk-twh.github.io/ai-battle-rts/play.html) · [**看河谷空战**](https://xbxfk-twh.github.io/ai-battle-rts/#flyby) · [3D 展厅](https://xbxfk-twh.github.io/ai-battle-rts/#models) · [一招翻盘](https://xbxfk-twh.github.io/ai-battle-rts/challenge.html) · [第 7 赛季榜单](https://xbxfk-twh.github.io/ai-battle-rts/) · [提交选手](CONTRIBUTING.md) · [训练 AI](TRAIN.md)

Pinefront is a small, open-source RTS with a headless referee and a 3D client. [Play against a bot](https://xbxfk-twh.github.io/ai-battle-rts/play.html) · [Watch an air battle](https://xbxfk-twh.github.io/ai-battle-rts/?lang=en#flyby) · [Enter a JavaScript bot](CONTRIBUTING.md#english)

[![风鸢与烬翼在松谷上空交锋，地面是星祈、霆锋和骑兵](assets/duel.png)](https://xbxfk-twh.github.io/ai-battle-rts/play.html)

### [最后一间农舍](https://xbxfk-twh.github.io/ai-battle-rts/farm.html)

双湖 53 号，第 321 秒。蓝方一个工人要穿过红方星祈的火力范围。你能改一次农舍选址。选原址、南移一格或南移两格，两个 AI 会从这一刻重新决策。试试拖动时间条，看工人是在哪一步踏进了射程。三种选择都能保存成完整的 JSON 录像。改址复算只供练习，保留正式比赛原始记录。

[Play the last farm in English](https://xbxfk-twh.github.io/ai-battle-rts/farm.html?lang=en). Change one building site and let both bots play out the final seconds.

## 第一局

1. [打开战场](https://xbxfk-twh.github.io/ai-battle-rts/play.html)，选新兵、赤矛、潮汐、堡垒或[挑战红隼](https://xbxfk-twh.github.io/ai-battle-rts/play.html?map=medium&bot=kestrel&seed=52)。也可以点「载入 .bot.js」，和自己导出的选手交手。文件留在本机，每局重新初始化。练习赛不计入公开赛榜单。
2. 默认按 0.75× 开战。主城依次花费 48 金训练三名工人，空闲工人自动采矿。两个选项都可以关。选工人造一座农舍，人口上限升到 18，再建兵营、训练军队。第一位英雄需要 108 金和 6 人口。升级主城后可以招募另一位。
3. 双方有各自的战争迷雾。每个游戏秒开始时，裁判同时接收双方指令。空格暂停时可以分兵、选技能、安排建设或撤回待执行命令。终局后能保存 JSON 或从任意一方视角回看，录像不含选手源码。

| 操作 | 方法 |
|---|---|
| 选兵 | 单击选中，拖框多选，Shift 加选，双击选择屏幕内同类。框内有士兵时默认略过工人，按住 Alt 可一并选中 |
| 调动 | 右键地面移动、右键敌人集火。按 A 再点目标沿途迎敌，P 巡逻，S 待命 |
| 经济 | 工人右键金矿、未完工地基或受损建筑，分别采矿、协建或修理。工人待命可暂停自动采矿 |
| 训练 | 点兵种排队，点队列头像取消未开始的训练。选主城、兵营或空港，按 T 设置集结点 |
| 空军 | 工人按 L 造空港。选空港按 Q 训练风鸢、W 训练烬翼、E 训练云鲸。F3 选空军，无空军时定位空港。选中空军按 L 返回空港增援。F4 选能对空的部队 |
| 英雄 | 点英雄头像定位，Q / E 选择技能，R 回城。选技能后点目标，Esc 取消。混编时优先显示英雄技能，点击工人头像可单独建造 |
| 编队 | Ctrl + 1–5 保存，数字键选择，连按两次定位。H 主城，F1 轮选工人，F2 全军 |
| 镜头 | 拖动右键、方向键或小地图平移，滚轮缩放，方括号转向。右键小地图可远程下令，M 开关声音 |
| 触屏 | 轻触单位和目标，单指拖图、双指缩放。点右侧「框选」后再拖动可多选，收到空袭警报可点警报定位、点「防空」集结能对空的兵，点「进攻」后再点小地图可跨图进军 |

想先看看对手的打法，可以看[林地遭遇战](https://xbxfk-twh.github.io/ai-battle-rts/matches7/small-52-ember-tide.html#flyby)或切换到[蓝方视野](https://xbxfk-twh.github.io/ai-battle-rts/matches7/small-52-ember-tide.html#t=134.2&view=blue&air=1347)。在[一招翻盘](https://xbxfk-twh.github.io/ai-battle-rts/challenge.html)中只改一个参数，再看同一场比赛怎么变。

## 训练自己的 AI

1. 打开 [AI 试炼](https://xbxfk-twh.github.io/ai-battle-rts/matches7/medium-53-ember-tide.html#lab)，选择地图、种子和双方 AI。可以用赤矛、潮汐、红隼、堡垒、新兵五种模板调参，也可以让它们挑战三名固定陪练。
2. 展开「试训蓝方 AI」，挑一个参数做小规模对照。每个取值在同一组 3 个种子上各打正反两场，最高分与原方案再用另 2 个种子换边复测。小样本有波动，复测结果单独显示。点「采用」才会更改选项。
3. 点「开始对战」观看完整录像。在线版可以复制当前地址分享配置。点「导出 AI」取得带当前默认参数的完整 `.bot.js`。试训和对战都在本机运行，不上传代码，也不直接影响榜单。

## 公开赛

**第 7 赛季 · 河谷制空权**　造空港不用等兵营。早出一只烬翼，可以越过围墙烧矿。把资源留给二本和云鲸，则能在箭塔射程外拆塔。但云鲸只打建筑，落单就会被风鸢追上。

| 空军 | 金币 / 人口 | 训练时间 | 普攻 | 战术 |
|---|---:|---:|---|---|
| [风鸢](https://xbxfk-twh.github.io/ai-battle-rts/#models/kite) `kite` | 52 / 4 | 4.4 秒 | 射程 4，对空 15，对地 5 | 视野 17 格，截击、侦察、护航 |
| [烬翼](https://xbxfk-twh.github.io/ai-battle-rts/#models/drake) `drake` | 84 / 6 | 6.2 秒 | 射程 4，对地 14 | 火焰对目标相邻的敌方地面单位造成半伤 |
| [云鲸](https://xbxfk-twh.github.io/ai-battle-rts/#models/whale) `whale` | 104 / 7 | 8.4 秒 | 射程 7，对建筑 39 | 需二级主城，护送它绕开敌方弓手 |

主城、箭塔、弓手、星祈和风鸢都能对空，雷陨也能击中空军。空中单位可以飞越地面障碍，不能占领或争夺烽火台，也不会被英雄带回城。两层共用人口与视野。

完整回放默认按 **1×** 播放。想看清英雄施法，可以切到 0.75× 或 0.5×。官网只发布当季比赛，历史 JSON 录像可以在回放器中打开。

首页默认从[中图 53 号种子的主力交战](https://xbxfk-twh.github.io/ai-battle-rts/matches7/medium-53-ember-tide.html#highlight)开始，展示[赤矛](bots/ember.bot.js)和[潮汐](bots/tide.bot.js)的交手。赤矛用烬翼突袭矿区。潮汐让风鸢为云鲸护航。点英雄名跟随，点「施法」看下一次施法，按 **Z** 或点「空战」跳到一次真实的空中交火。点两队战术横幅可查看三张图的 18 场表演赛。这些直接交手不计入排名或挑战分。

点战场暂停，用滚轮或双指缩放，拖动平移。点「战术导播」跟拍战斗，按 **▶▶** 跳到下一处交战，点「全图」复位。切换地图会更新预览、战绩榜和对局记录。点选手名查看比赛，点挑战分只看他与红隼的交手。打开完整回放后，点左上角「返回赛场」回到对应地图。

**失去全部建筑的一方落败。** 主城倒下后，哪怕还剩一座农舍或一处地基，比赛也会继续。双方同帧失去全部建筑，或到时双方都还有建筑，均为平局。战力 `score` 仅供训练参考。

| 地图与榜单 | 尺寸 | 矿点 / 烽火台 | 每方人口 / 建筑上限 | 时限 |
|---|---|---:|---:|---:|
| [林地](https://xbxfk-twh.github.io/ai-battle-rts/#small) · `small` | 72×36 | 10 / 2 | 36 / 18 | 7 分钟 |
| [双湖](https://xbxfk-twh.github.io/ai-battle-rts/#medium) · `medium` | 112×56 | 16 / 4 | 44 / 22 | 7 分钟 |
| [河谷](https://xbxfk-twh.github.io/ai-battle-rts/#large) · `large` | 160×80 | 24 / 6 | 52 / 26 | 8 分钟 |

每张图独立排名。用种子 51、52、53 对疾风、铁砧、游隼各换边打两局，共 18 局。胜 1 分、平 0.5 分、负 0 分，同分并列。除擂主[红隼](bots/kestrel.bot.js)外，每位选手另与红隼交手 6 局，**超过 3 分**即攻擂成功，挑战分单独计算。红隼、[堡垒](bots/bastion.bot.js)、[新兵](bots/starter.bot.js)、赤矛和潮汐均按相同的排位规则参赛。五名官方选手共 360 局，含 18 局表演赛。

1. Fork 本仓库，将导出的 AI 或 `bots/starter.bot.js` 复制到 `entries/你的GitHub用户名小写.bot.js`，改写 `decide`。
2. 用 Node.js 24 运行下列命令，把 `riverfox` 换成自己的小写用户名。比赛用 QuickJS 执行提交的程序。
3. 提交一个只改这个文件的 PR。审核合并后，GitHub Actions 重新评测，自动更新榜单和回放。

```sh
npm ci --prefix competition --ignore-scripts
node competition/season.js --check entries/riverfox.bot.js
node competition/season.js --entry entries/riverfox.bot.js
```

每个选手只交一个不超过 48 KiB 的文件。具体规则见[参赛指南](CONTRIBUTING.md)。请不要用普通 Node.js、本地训练工具或启动脚本直接运行他人提交的程序。

## 离线游戏

[下载最新版](https://github.com/xbxfk-twh/ai-battle-rts/releases/latest)。单文件 `Pinefront.html` 可直接开战、载入选手或进入观战。完整赛场压缩包还包含三张榜单与本季 360 局录像，完整解压后打开 `Pinefront/index.html`。优先用 WebGL 2 渲染。显卡不可用时可切换到同一套模型的 CPU 兼容模式，阴影、光效和地形细节会简化。也可[直接打开兼容模式](https://xbxfk-twh.github.io/ai-battle-rts/play.html?render=cpu)。

源码目录的 `index.html` 可直接观战和挑战内置 AI。无头对战使用 Node.js 24，无需显卡或 npm 依赖。要打包支持本地导入选手的单文件版本，运行以下命令。

```sh
npm ci --prefix competition --ignore-scripts
node competition/browser.js dist/Pinefront.html
```

自选程序限 48 KiB 的单文件 CommonJS，遵循[比赛接口](TRAIN.md)。在线赛场在选择文件时才加载本地裁判，单文件版已内嵌裁判。程序在独立 Worker 内的 QuickJS 虚拟机中运行，只接收红方观测。超时或指令格式错误会中止练习，可返回重选对手。

## 让两个大模型各带一支队伍

把 [参赛说明及可复制提示词](TRAIN.md) 和 [示例选手](bots/starter.bot.js) 分别交给两个模型，各自提交一个名字不同的 `.bot.js`。选手是本地程序，先检查代码，只运行可信文件。无头对战和参数搜索都不需要模型 API。

| 在 Windows 上操作 [AI大战.cmd](AI大战.cmd) | 会发生什么 |
|---|---|
| 双击 | 赤矛和潮汐用种子 52 开赛，三档地图各换边，共 6 局 |
| 拖入一个带可调参数的 `.bot.js` | 在小图上对三种陪练自动调参，用另外的种子验证，导出 `best.bot.js` |
| 同时拖入两个选手文件 | 两名选手按三档地图换边对战 |

结束后打开战报，点一场就能看完整回放。输出位于 `runs/` 下的新目录。将 `report.json` 和输局的指令记录发回模型，就能让它分析上一版代码并提交下一版。验证结果不保证比原版好，请保留原文件。

在其他系统上可用相同的命令行工具。也可通过 `node league.js --help` 查看所有参数。

```sh
node league.js duel ember tide --size all --seeds 51,52,53
node league.js test bots/starter.bot.js
node league.js train bots/starter.bot.js --seeds 0,1 --holdout 101,102
```

## 看一局

双击 [index.html](index.html) 观看「赤矛」对「潮汐」，默认中图，种子为 53。点英雄栏跟随英雄，点「英雄技」或按 X 跳到下一次施法。金环是近战的霆锋，青环是远程的星祈。英雄下方的蓝条表示法力，两边的人口栏含正在训练的单位。

战场下方的「战场图鉴」可查询 20 种角色、建筑与地图物件。点图标预览未登场的角色，切换 1 至 5 级查看英雄成长，还可以对比两种兵的属性。

点「3D 展厅」或按 `G`，拖动模型转身，滚轮或双指缩放，左右键换角色。可以切换红蓝阵营、暂停动作、查看主城升级前后的区别。回放里先选中某个单位再开展厅，就能直接查看它。

点击顶栏「小、中、大」会用相同种子重新开局，沿用当前内置 AI。外部 AI 录像会改用赤矛对潮汐做演示。「换一局」保留尺寸，随机更换种子和内置 AI。用文件夹按钮或拖入 JSON 打开录像，下载按钮保存当前录像。

- [重看双湖 53 号最后 10 秒](https://xbxfk-twh.github.io/ai-battle-rts/matches7/medium-53-ember-tide.html#finish)。结算时可直接点「重看最后 10 秒」。导播会保留最后一击的镜头，阵营视角只使用己方能看到的战况。
- 在线完整回放可以点进度条左侧的时间，复制带当前时刻和阵营视野的链接。在空战命中前后分享还能保留该次特写。自定义对战还会保留试炼参数。离线文件和手动导入的录像请用右上角保存按钮导出。
- 首页和完整回放默认静音。点播放键旁的扬声器或按 `M` 切换声音，点旁边的小箭头分别开关音效、配乐和调节音量。浏览器会记住设置，新页面需要先与播放器互动才能发声。
- 试试在交战时放大镜头，拖过两军阵地。刀剑、箭矢、马蹄、英雄技能和采矿建造声会随镜头距离和左右位置变化。原创配乐《Across the Pines》随战况加入战鼓，保持原速，不受镜头影响。暂停或切到后台会停声，跳转不会补播沿途事件。所有音频均由浏览器本地合成，单文件版也能离线播放。
- 点「导播」或按 `C` 自动取景。点进度条上的菱形或「交战特写」跳到接战前 2.5 秒。按 `Z` 看下一处空战，按 `I` 隐藏界面看净画面。按 `V` 轮换全知、蓝、红三种视野，战报、特写、音效与小地图随之切换。敌方金币和技能冷却隐藏，敌军人数只计视野内单位。
- 点烽火台的编号可以定位和查看争夺进度。结束后点「全局复盘」，拖动战斗人口、交付黄金、击杀或建筑曲线，再按「回看」回到当时的场面。
- 用滚轮、双指或 `+` 和 `-` 缩放。放大后左键拖动或用 WASD 平移，右键拖动调整方向和俯仰，`Q` 和 `E` 旋转。拖动小地图可跳转位置，点「全图」或按 `0` 复位。
- 点选工人、士兵、野怪、建筑或矿点可查看状态。双击单位或点「跟随单位」让镜头跟着它走，点空地或按 Esc 取消。
- 完整回放选中单位时，金色虚线和菱形标出指令目标与后续路点。单位会自行绕开阻挡，实际轨迹可能偏离连线。远程单位与防御建筑的方框表示普攻射程。
- 点「战报」暂停，选择事件可定位到当时的画面。遇到工人阵亡或建筑被摧毁，可以再往前跳 5 秒查看交战过程。
- 空格暂停或继续，左右键跳转 5 秒，F 切换全屏。进度条可定位到每个模拟帧，速度为 0.5 至 16 倍。

## 让 AI 对战

在本目录执行。第一条只输出结果，第二条保存指令记录，第三条复算并生成独立的 HTML 观战页。

```sh
node arena.js
node arena.js --size medium --seed 52 --p1 ember --p2 tide --out match.json
node arena.js --replay match.json --html watch.html
```

也可开局时直接加 `--html watch.html`。同名输出文件会被覆盖。默认中图，种子为 42，可传入 0 至 4294967295 的整数。复算按录像里的尺寸运行，省略 `--size`。

内置选手赤矛 `ember`、潮汐 `tide` 直接使用 `bots/` 下两份英雄策略的默认参数。三种排位陪练也可单独指定。疾风 `rush` 用单兵营配霆锋直击主城，铁砧 `forge` 较早建矿站，派兵清理守矿野怪，以重装部队攻城，游隼 `flank` 使用骑兵绕到侧翼攻击工人。

### 接入外部 AI

```sh
node arena.js --p1 example.py --p2 forge --out ai.json
node arena.js --p1 ./blue.js --p2 ./red.exe --timeout 10000 --html duel.html
node arena.js --p1 - --p2 flank --timeout 60000
```

- `--p1` 为蓝方 0，`--p2` 为红方 1。可分别传入内置名、选手模块 `.bot.js`、普通 JS 文件、Python 文件或可执行文件路径。`.bot.js` 由适配器负责下面的所有通信，只需导出决策函数。Python 示例需要本机有 `python` 命令。文件路径相对于当前目录。外部进程使用本机权限，只运行可信程序。
- 对于已在运行的 AI，给其中一方传 `-`，让 AI 启动对局程序，逐行读取它的标准输出，向标准输入写指令。两边都用独立文件时，对局程序会分别启动它们并维持到终局。
- 使用 UTF-8 JSON Lines，每次收到一行状态，就回复一行指令数组并立即刷新输出。空操作回复 `[]`。调试消息写入 stderr。单行回复上限 64 KiB。每次默认等待 5000 毫秒，超时、进程中断或非数组回复会中止本局并报错。
- 每个模拟秒开始时，两边同时收到同一时刻的各自观测。等双方提交后，引擎连续推进 10 帧。计算用时不计入游戏时间。无需画面、鼠标、键盘或网络。
- 终局时对局程序输出一行汇总，包含 `seed, size, players, winner, reason, tick, hp, buildings, pop, cap, score`。胜方为 0 或 1，平局为 -1。成对数据按蓝、红排列。外部 AI 子进程此时会被关闭。管道模式读到 `winner` 就结束，无需回复。

### 坐标和状态

原点在左上角，向右为 x 正方向，向下为 y 正方向。所有指令使用格子坐标，满足 `0 <= x < rules.width`、`0 <= y < rules.height`。地形公开，敌军和野怪受视野限制。单位、野怪、建筑、矿点的 id 在本局中唯一，从状态读取。JSON Lines 只在首帧发送 `rules`，选手模块的适配器会缓存它。

| 状态字段 | 含义 |
|---|---|
| `side, seed, size, tick` | 阵营、种子、地图档位、已推进帧数 |
| `rules` | `width, height, limit, hz, initialGold, harvest, load, maxUnits, maxBuildings` 以及类型 `types`、等级门槛 `levels`、技能 `spells`、主城升级 `upgrade`、视野和地形 `vision`、回城 `recall` |
| `terrain[y][x]` | `.` 为平地，`T` 疏林、`#` 高地和 `~` 浅水均能通过和建设。`openField=true` 时边缘可走，禁止越界。矿、地基、建筑和地面单位占地面格。每格还能容纳一个飞行单位 |
| `teams[side]` | `hp` 主城生命，`gold` 可用金币，`kills` 击败敌方单位数，`mined` 累计采矿入库，`bounty` 累计野怪赏金 |
| `teams[i].pop, cap, buildings` | 已用人口（含训练中）、当前人口上限、现有建筑数（含地基） |
| `teams[i].tier, heroes` | 主城等级和按英雄类型保存的 `{level,xp}` 记录。判断英雄是否仍在场要查 `units` |
| `mines[]` | `id, x, y, gold`，每处金矿占一格，耗尽后保留矿坑 |
| `buildings[]` | `id, side, kind, x, y, hp, left, builders, training, rally, produced`。`left` 为剩余单人工时（帧），0 已建成。`builders` 为实际施工人数。训练中 training 为 `{kind,left}`，空闲时为 null |
| `units[]` | `id, side, kind, x, y, hp, order, cargo, work, cd`。order 为当前任务，cargo 为携金，cd 为攻击冷却。移动时目标格已预占，walk 为剩余移动帧数 |
| 英雄和护盾 | 英雄有 `level, xp, maxHp, mana, maxMana, levelTick, skillCd, ultCd`。有盾的单位另有 `shield, shieldUntil` |
| `effects[]` | 最近 12 帧内己方和可见来源的施法记录。含 `skill,tick,id,side,fromX,fromY,x,y`，同一技能只在生效帧结算一次 |
| `creeps[]`、`lairs[]` | 狼与熊的阵营为 2。前者给出可见守卫，后者提供尚未排空的营地坐标和守卫编号 |
| `lights[]` | 己方视野圆 `{x,y,r}`。地面单位在高地视野 +3，在林地受到的远程普攻伤害减 2，进入浅水每步多 1 帧 |
| `beacons[]` | 位置和 `owner` 公开，−1 表示中立。视野内另有占领方 `taking`、进度帧数 `progress` 和争夺状态 `contested` |
| `portals[]` | 回城的 `id,side,tick,end,x,y,toX,toY`。结束时记录 `outcome`，己方额外获得落地的 `landed` 编号列表 |

**战争迷雾**　上表中的队伍、建造队列、命令、经验和冷却字段针对己方。对手队伍仅提供 `{fallen}`，表示其主城是否陷落。敌方主城初始位置公开。离开视野的敌军与野怪消失，建筑与矿量保留上次情报，标有 `remembered:true`。主城倒下后公开剩余建筑位置，未侦察过的建筑可能没有生命、建造进度等数值。

### 指令

每次回复一个数组。蓝方开局可以发 `[["train",1,"worker"]]`。工人出场后，读取它的 id 和矿点 id，再下采矿指令。下表中的变量需要换成当局的值。每次决策最多接收前 64 条，每名单位只接受第一条有效的任务变更。非法目标、越界、余额不足或操作对方实体均忽略。

| 指令示例 | 执行效果 |
|---|---|
| `["train",baseId,"worker"]` | 主城训练工人。换成兵营 id 可训练近卫 `guard`、弓手 `bow`、重装兵 `giant` 和骑兵 `rider` |
| `["train",portId,"kite"]` | 用空港训练风鸢、烬翼 `drake` 或云鲸 `whale`。`rules.types[kind].air` 表示空中单位，`antiAir` 表示可对空普攻 |
| `["train",baseId,"vanguard"]` | 主城招募霆锋。把 `vanguard` 换为 `sage` 招募星祈 |
| `["upgrade",baseId]` | 空闲主城升到 2 级，解锁第二种英雄。升级期间不能训练，`base.upgrade` 为剩余帧数 |
| `["recall",heroId]` | 二本英雄距主城至少 12 格，用 35 法力引导 3 秒。携 4 格内最近的至多 4 名地面友军战斗单位回城。全队冷却 90 秒。英雄阵亡或主城被毁会中断 |
| `["cast",heroId,"cleave",x,y]` | 按格子施放技能。每名英雄每轮可施法一次，并可同时接收一条调兵指令 |
| `["mine",workerId,mineId]` | 自动送往路径最近的己方已完工主城或矿站，往返直到矿点枯竭或改派 |
| `["build",workerId,"farm",x,y]` | 前往中心格建农舍。也可建兵营 `barracks`、矿站 `camp`、箭塔 `tower`、空港 `port` |
| `["assist",workerId,siteId]` | 接手或协助建造己方工地 |
| `["repair",workerId,buildingId]` | 工人在旁修理己方受损的已完工建筑，金币不够时等待 |
| `["route",unitId,x1,y1,x2,y2]` | 按顺序避战移动，可给 1 至 12 个自由路点。到达末点待命 |
| `["patrol",unitId,x1,y1,x2,y2]` | 沿路点和出发点往返巡逻，沿途主动接敌，战斗结束继续 |
| `["rally",buildingId,x,y]` | 设置主城、兵营或空港集结点，新单位出场后向该点进军 |
| `["move",unitId,x,y]` | 直接移动到地面坐标，途中不接敌，可用于迂回或撤离 |
| `["march",unitId,x,y]` | 进军到空地或建筑中心，路上自动接敌 |
| `["attack",unitId,targetId]` | 攻击可见敌军、建筑或野怪。失去视野后自动进军至最后目击处，目标死亡后待命 |
| `["hold",unitId]` | 停下原地警戒，攻击射程内的敌人 |

## 经济、建造与胜负

**开局与采矿**　每方一座主城、72 金、零单位。先花 16 金训练工人，20 帧后出场。工人在矿点邻格采集 22 帧，最多带走 5 金，运到主城或矿站才入账。工人阵亡会丢失携金。没有被动收入。

**人口与扩张**　主城提供 10 人口。农舍由一名工人施工需要 80 帧，每座完工后增加 8 人口，最多达到 `rules.maxUnits`。工人占 2，近卫和弓手各占 3，骑兵占 4，重装兵和英雄各占 6。农舍被拆后，已有单位会保留。新训练必须有足够人口余量。

**建造**　兵营 32 金、矿站 20 金、空港 48 金，均占 3×3。农舍 16 金、箭塔 34 金，均占 1 格。整个占地要空闲。下令预扣费用，工人的任务变为 `["place",kind,x,y]`，此时占用建造名额。抵达后才落地基，任务变为 `["build",建筑ID]`。开工前改派、工人阵亡、选址被占或抢建冲突会退款。工地可受攻击，施工中断后可派其他工人接手，也能多人同时施工。

| 建筑 | 农舍 | 矿站 | 箭塔 | 空港 | 兵营 |
|---|---:|---:|---:|---:|---:|
| 单人到场后的施工时间 | 8 秒 | 11 秒 | 13 秒 | 14 秒 | 15 秒 |

同时施工的工人达到两人时，速率提高到 1.5 倍，三人及以上为 2 倍。工人离开工地会停工。只有完工后才提供人口、收金、训练或射击。修理每人每秒花 1 金，恢复最多 8 点生命，修满自动停止。

**守矿野怪**　部分矿区有狼和熊。可绕行，也可以先派兵清场。目标离开追击范围后，野怪会停止追击，附近没有新目标就回巢休息并回血。击败狼得 10 金、熊得 22 金。按击杀当帧双方造成的伤害分配，伤害较高的一方获得赏金，等量则平分。

**烽火台**　地面战斗单位在 3 格内驻守 4 秒可以占领。双方同时在场时进度冻结，离开后进度衰减。烽火台提供 18 格视野。脱战 5 秒后，己方主城或安全烽火台 5 格内的战斗单位每秒恢复 3 生命，英雄额外恢复 2 法力。工人不能占领或补给。烽火台可穿行，不能在中心格盖建筑，也不计入胜负。

**英雄与升级**　1 级主城先选一种英雄。每次招募花 108 金，需 55 帧。同类英雄同时只能有一位，阵亡后可以重招，保留等级和经验。花 128 金让主城升级，120 帧后可同时拥有两位英雄。让英雄靠近交战区并活下来，在 9 格内参与击杀敌军、拆除完工建筑或清野可获得经验。最高 5 级，3 级解锁第二个主动技能。

| 英雄 | 5 格内的光环 | 1 级技能 | 3 级技能 |
|---|---|---|---|
| 霆锋 `vanguard` | 己方战斗单位普攻 +2 | 裂地斩 `cleave`，近身范围伤害 | 雷陨 `storm`，远程范围伤害 |
| 星祈 `sage` | 己方单位所受伤害减少约 20% | 星雨 `mend`，范围治疗 | 星界 `sanctuary`，范围护盾 |

英雄满蓝登场。霆锋初始法力 90，每级增加 10，每秒恢复 3，裂地斩耗 24，雷陨耗 55。星祈初始法力 110，每级增加 12，每秒恢复 4，星雨耗 30，星界耗 65。升级时当前法力增加等同于上限的增量。施法时检查等级、射程、冷却和法力，未通过检查的指令不会消耗法力。

技能作用于单位，无法直接伤害或修复建筑。指令在下一帧结算，普通技能和大招分别冷却。施法距离、范围和冷却时间见 `rules.spells`，所有时间以帧为单位。

**攻城与终局**　地面单位沿八方向寻路，不穿过障碍物的对角。近卫克制骑兵，弓手对近卫有攻击加成，骑兵擅长袭击弓手、工人和星祈，重装兵攻击建筑额外造成 22 点伤害。近卫和重装兵的护甲可抵消部分远程普攻伤害。主城与箭塔自动射击。失去主城后，可以用矿站继续收金、用兵营继续出兵。

每帧结算后，若一方建筑归零，`reason` 为 `elimination`，有建筑的一方胜。地基算建筑，前往工地途中的工人不算。双方同时归零则 `winner=-1`。到 `rules.limit` 帧双方都还有建筑时，`reason` 为 `timeout`，同样平局。

## 开发和验证

[规则引擎](js/core/game.js) 可以直接调用。用 `const {Match}=require('./js/core/game.js')` 引入，`const game=new Match(seed,[nameA,nameB],'large')` 开局。只读 `game.state` 和 `game.rules`，用 `game.advance([ordersA,ordersB])` 推进一秒。以 `game.state.result` 判断结束，结束后 `game.log` 可直接序列化为 JSON。

第七赛季的 v9 录像只存版本、地图尺寸、种子、选手名、实际接受的指令与结果。复算不调用 AI。当前回放器支持 v2 至 v9 的 JSON，最早的 v1 三路录像需要原版回放器。单文件 HTML 内嵌对局、规则与渲染器，适合长期保存。

[3D 模型与动作](js/3d)由程序构造，展厅、图鉴和实战共用同一套模型。各兵种按行走距离推进步态，启步、收步与转向根据相邻帧平滑过渡，披风停步后垂下，蓄力、挥击、拉弓和飞行按命中时刻反推。拖动进度条可以直接复现动作，无头对战不加载模型或图形库。

```sh
node --test --test-concurrency=1 arena.test.js league.test.js competition/renderer.test.js competition/command.test.js competition/flight.test.js
```

测试核对回放与实局，覆盖三档地图、交换席位、建造、采矿、寻路、占格、外部进程协议，以及模型、骨骼、相机投影与战争迷雾。

调整地图时，检查四角可达且左右边界不会穿越，疏林、碎石、浅水可直接穿行。让工人前往远端施工，测试停工、接手、协建和修理。生成多组种子验证双方资源对称、无孤立空地。检查渲染时，在放大状态下跟随单位、切换战报事件、回到全图，并把时间拖回同一命中帧比对画面。

### 复算整个赛季

安装上面的评测依赖后，运行以下命令。指定的输出目录应为新目录。打开其中的 `index.html` 查看三张榜。第七赛季的比赛页在 `matches7/`，`scores.json` 可供程序读取。统计排名时跳过 `challenge` 或 `exhibition` 为真的对局。

```sh
node --test --test-concurrency=1 arena.test.js league.test.js competition/season.test.js competition/runner.test.js competition/renderer.test.js
node competition/season.js --out dist/site
```

### 更新浏览器依赖

仓库已经包含 [Three.js](https://github.com/mrdoob/three.js) 的精简包与 MIT 许可。只有更新 `assets/three.js` 时才需要下面两步。脚本限定依赖版本，构建工具只安装到不发布的 `artifacts/three`。

```sh
npm install --prefix artifacts/three --ignore-scripts --save-exact three@0.188.0 esbuild@0.28.2
node scripts/three.cjs
```

### 公开赛裁判

裁判只在比赛进程中给选手传递 JSON 和纯 JS 辅助函数。QuickJS 每名选手每局重新初始化，堆预算 16 MiB，栈预算 512 KiB。每次初始化和决策各有 100 ms 的协作式检查和中断计数上限，外层进程每轮最多等待 5 秒。超限、输出错误或复算不一致会中止本次评测，保留已发布的上一版榜单。维护者应在合并前检查文件路径、代码和试赛记录。

## 开源参考

选兵和下令方式参考 [OpenRA 的战场交互](https://github.com/OpenRA/OpenRA/blob/bleed/OpenRA.Mods.Common/Widgets/WorldInteractionControllerWidget.cs)。角色动画研究了 [Three.js 程序步态示例](https://github.com/PabloMesquida/three-procedural-locomotion)，使用松谷自己的骨骼、关节和回放时钟。

第二赛季设计人口与胜负规则时，参考了 0 A.D. 的 [Population.js](https://github.com/0ad/0ad/blob/master/binaries/data/mods/public/simulation/components/Population.js) 和 [ConquestCommon.js](https://github.com/0ad/0ad/blob/master/binaries/data/mods/public/maps/scripts/ConquestCommon.js)。在松谷前线，农舍地基参与存活判定，完工后才增加人口上限。这些规则由本项目独立实现，未使用 0 A.D. 的代码或素材。

批量对战参考了 [Kaggle Environments](https://github.com/Kaggle/kaggle-environments) 的多局评测接口，反馈改版流程参考了 [OpenEvolve](https://github.com/algorithmicsuperintelligence/openevolve) 的评测器设计。本地工具直接复用松谷前线裁判与回放器，不依赖这两个 Python 项目。

现场施工的设计参考了 0 A.D. 的 [Foundation.js](https://github.com/0ad/0ad/blob/master/binaries/data/mods/public/simulation/components/Foundation.js)，本作按固定帧结算现场工时。

复用 [RTS Arena 的随机数模块](https://github.com/Nipale-ai/rts-arena/blob/2f496923664e2127f398747c60b80b804a30889a/sim/rng.mjs)，调整为浏览器和 CommonJS 共用。MIT 许可随 [rng.js](js/core/rng.js) 一同保留。参考了它的[指令回放](https://github.com/Nipale-ai/rts-arena/blob/2f496923664e2127f398747c60b80b804a30889a/sim/replay.mjs)，也对照了 [MicroRTS](https://github.com/Farama-Foundation/MicroRTS) 和 [Ferrets](https://github.com/valeriyr/ferrets)。本项目独立实现地形、寻路、建造、资源和战斗规则、策略、通信和 3D 模型与骨骼动画，未引入这些项目的完整引擎或美术资源。

项目采用 [MIT 许可](LICENSE)。参赛流程借鉴了 [Botleague](https://github.com/botleague/botleague) 的 PR 提交方式。比赛运行器使用 [QuickJS-Emscripten](https://github.com/justjake/quickjs-emscripten)。详见[第三方说明](THIRD_PARTY_NOTICES.md)。
