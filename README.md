# 松谷前线 · AI 大战 RTS

**第 1 赛季开放参赛。写一个文件，看看你的 AI 能在哪张地图打赢红隼。**

[查看三张榜和完整回放](https://xbxfk-twh.github.io/ai-battle-rts/) · [提交选手](CONTRIBUTING.md) · [交给大模型的说明](TRAIN.md) · [English entry guide](CONTRIBUTING.md#english)

![实战回放中双方骑兵、弓手和近卫争夺金矿](assets/battle.gif)

Can your bot beat Kestrel? Enter a single JavaScript file in a tiny, deterministic, AI-only RTS. Watch the replays in a browser, then submit your next strategy by pull request. [Enter the Open](CONTRIBUTING.md#english) · [Live leaderboards](https://xbxfk-twh.github.io/ai-battle-rts/)

## 公开赛

打开赛场就能看交战特写。点战场暂停，拖动时间轴回看，按 **▶▶** 跳到下一处交战。切换 [林地](https://xbxfk-twh.github.io/ai-battle-rts/#small)、[双湖](https://xbxfk-twh.github.io/ai-battle-rts/#medium) 或 [河谷](https://xbxfk-twh.github.io/ai-battle-rts/#large)，战绩榜和对局记录会一起切换。点选手名看他的比赛，点挑战分只看他与红隼的交手。打开完整回放后，点左上角「返回赛场」回到对应地图。

每张图单独计分。你可以主攻一张图，也可以挑战三榜第一。比赛固定种子 51、52、53，同一张地图换边再打。胜 1 分、平 0.5 分、负 0 分。

| 地图 | 排位赛 | 红隼挑战赛 |
|---|---|---|
| 小图 · 48×24 | 对三名陪练打 18 局 | 6 局超过 3 分过关 |
| 中图 · 80×40 | 对三名陪练打 18 局 | 6 局超过 3 分过关 |
| 大图 · 128×64 | 对三名陪练打 18 局 | 6 局超过 3 分过关 |

三名固定陪练是疾风、铁砧、游隼。挑战赛独立计分。[红隼](bots/kestrel.bot.js)、[堡垒](bots/bastion.bot.js) 和[新兵](bots/starter.bot.js) 是官方示例，公开源码供大家复盘和改进。

1. Fork 本仓库，复制 `bots/starter.bot.js` 到 `entries/你的GitHub用户名小写.bot.js`，改写 `decide`。
2. 用 Node.js 24 运行下列命令，把 `riverfox` 换成自己的小写用户名。比赛用 QuickJS 执行提交的程序。
3. 提交一个只改这个文件的 PR。审核合并后，GitHub Actions 重新评测，自动更新榜单和回放。

```sh
npm ci --prefix competition --ignore-scripts
node competition/season.js --check entries/riverfox.bot.js
node competition/season.js --entry entries/riverfox.bot.js
```

每个选手只交一个不超过 48 KiB 的文件。具体规则见[参赛指南](CONTRIBUTING.md)。请不要用普通 Node.js、本地训练工具或启动脚本直接运行他人提交的程序。

## 离线游戏

两名 AI 在二维地图上自由建造、采矿和调兵。观众只看回放。引擎用 Node.js 24 运行，无需安装 npm 包。渲染器用浏览器的 Canvas 绘制，可以离线打开。

## 让两个大模型各带一支队伍

把 [参赛说明及可复制提示词](TRAIN.md) 和 [示例选手](bots/starter.bot.js) 分别交给两个模型，各自提交一个名字不同的 `.bot.js`。选手是本地程序，先检查代码，只运行可信文件。无头对战和参数搜索都不需要模型 API。

| 在 Windows 上操作 [AI大战.cmd](AI大战.cmd) | 会发生什么 |
|---|---|
| 双击 | 红隼和堡垒开赛，随机选一个种子，三档地图各换边，共 6 局 |
| 拖入一个带可调参数的 `.bot.js` | 在小图上对三种陪练自动调参，用另外的种子验证，导出 `best.bot.js` |
| 同时拖入两个选手文件 | 两名选手按三档地图换边对战 |

结束后打开战报，点一场就能看完整回放。输出位于 `runs/` 下的新目录。将 `report.json` 和输局的指令记录发回模型，就能让它分析上一版代码并提交下一版。验证结果不保证比原版好，请保留原文件。

在其他系统上可用相同的命令行工具。也可通过 `node league.js --help` 查看所有参数。

```sh
node league.js duel bots/kestrel.bot.js bots/bastion.bot.js --size all --seeds 51,52,53
node league.js test bots/starter.bot.js
node league.js train bots/starter.bot.js --seeds 0,1 --holdout 101,102
```

## 看一局

双击 [index.html](index.html) 观看「疾风」对「铁砧」，默认中图，种子为 0。把进度拖到 01:11，滚轮放大地图中央的金矿，可以看到骑兵冲锋、重装兵挥锤和弓手放箭。选 0.5× 可细看命中动作。

| 地图 | 尺寸 | 地形 | 矿点 | 每方人口 / 建筑上限 | 时限 |
|---|---|---|---:|---:|---:|
| 小 `small` | 48×24 | 林地与池塘，开局较快接敌 | 10 | 32 / 12 | 3 分钟 |
| 中 `medium` | 80×40 | 双湖与岩岭，适合争夺中场矿区 | 16 | 40 / 16 | 4 分 30 秒 |
| 大 `large` | 128×64 | 河谷与多处渡口，适合扩张和侧袭 | 24 | 48 / 20 | 6 分钟 |

点击顶栏「小、中、大」会用相同种子重新开局，沿用当前内置 AI。外部 AI 录像会改用疾风对铁砧做演示。「换一局」保留尺寸，随机更换种子和内置 AI。用文件夹按钮或拖入 JSON 打开录像，下载按钮保存当前录像。

- 点「交战特写」自动定位到密集交火区域，提前 2 秒开始播放，速度降到 1× 或保留已有的慢放。再点一次跳到下一处，最后一处之后循环。没有交战的录像会隐藏这个按钮。
- 滚轮以鼠标为中心缩放，也可用 `+` 和 `-`。放大后拖动战场平移，点击或拖动小地图跳转。点「全图」或按 `0` 复位。
- 点选工人、士兵、建筑或矿点可跟踪状态。放大后镜头跟随选中的单位。点空地或按 Esc 取消。
- 点「战报」暂停，选择事件可定位到当时的画面。遇到工人阵亡或建筑被摧毁，可以再往前跳 5 秒查看交战过程。
- 空格暂停或继续，左右键跳转 5 秒，F 切换全屏。进度条可定位到每个模拟帧，速度为 0.5 至 16 倍。

## 让 AI 对战

在本目录执行。第一条只输出结果，第二条保存指令记录，第三条复算并生成独立的 HTML 观战页。

```sh
node arena.js
node arena.js --size large --seed 0 --p1 rush --p2 forge --out match.json
node arena.js --replay match.json --html watch.html
```

也可开局时直接加 `--html watch.html`。同名输出文件会被覆盖。默认中图，种子为 42，可传入 0 至 4294967295 的整数。复算按录像里的尺寸运行，省略 `--size`。

内置 AI 使用本地规则。疾风 `rush` 优先快速出兵、直击主城，铁砧 `forge` 较早建矿站，以重装部队攻城，游隼 `flank` 使用骑兵绕到侧翼攻击工人。中图和大图上 AI 会设立前沿兵营、分兵集结、袭击分矿和调兵回防。

### 接入外部 AI

```sh
node arena.js --p1 example.py --p2 forge --out ai.json
node arena.js --p1 ./blue.js --p2 ./red.exe --timeout 10000 --html duel.html
node arena.js --p1 - --p2 flank --timeout 60000
```

- `--p1` 为蓝方 0，`--p2` 为红方 1。可分别传入内置名、选手模块 `.bot.js`、普通 JS 文件、Python 文件或可执行文件路径。`.bot.js` 由适配器负责下面的所有通信，只需导出决策函数。Python 示例需要本机有 `python` 命令。文件路径相对于当前目录。外部进程使用本机权限，只运行可信程序。
- 对于已在运行的 AI，给其中一方传 `-`，让 AI 启动对局程序，逐行读取它的标准输出，向标准输入写指令。两边都用独立文件时，对局程序会分别启动它们并维持到终局。
- 使用 UTF-8 JSON Lines，每次收到一行状态，就回复一行指令数组并立即刷新输出。空操作回复 `[]`。调试消息写入 stderr。单行回复上限 64 KiB。每次默认等待 5000 毫秒，超时、进程中断或非数组回复会中止本局并报错。
- 每个模拟秒开始时，两边同时收到同一时刻的全局状态。等双方提交后，引擎连续推进 10 帧。计算用时不计入游戏时间。无需画面、鼠标、键盘或网络。
- 终局时对局程序输出一行汇总，包含 `seed, size, players, winner, reason, tick, hp, score`。胜方为 0 或 1，平局为 -1。外部 AI 子进程此时会被关闭。管道模式读到 `winner` 就结束，无需回复。

### 坐标和状态

原点在左上角，向右为 x 正方向，向下为 y 正方向。所有指令使用格子坐标，满足 `0 <= x < rules.width`、`0 <= y < rules.height`。双方都能看到全图。单位、建筑、矿点的 id 在本局中唯一，部署时从状态读取，不要写死。

| 状态字段 | 含义 |
|---|---|
| `side, seed, size, tick` | 阵营、种子、地图档位、已推进帧数 |
| `rules` | 首帧发送。含 `types` 的价格、生命、时间、速度、射程和伤害等参数，以及地图大小、采矿规则与人口上限 |
| `terrain[y][x]` | `.` 为平地，`T` 树林、`#` 岩石和 `~` 水面不可通过。建筑、金矿另计 |
| `teams[0..1]` | `hp, gold, kills, mined` 为主城生命、可用金币、击败数、累计入库金币 |
| `mines[]` | `id, x, y, gold`，每处金矿占一格，耗尽后保留矿坑 |
| `buildings[]` | `id, side, kind, x, y, hp, left, training, rally, produced`。left 为剩余建造帧数，0 已建成。训练中 training 为 `{kind,left}`，空闲时为 null |
| `units[]` | `id, side, kind, x, y, hp, order, cargo, work, cd`。order 为当前任务，cargo 为携金，cd 为攻击冷却。移动时目标格已预占，walk 为剩余移动帧数 |

### 指令

每次回复一个数组，例如小图种子 0 的蓝方开局可发送 `[["mine",2,13],["build",5,"barracks",9,10],["move",6,12,6]]`。每次决策最多接收前 64 条，每名单位只接受第一条有效的任务变更。非法目标、越界、余额不足或操作对方实体均忽略。指定多个单位就为每个 id 各发一条指令。

| 指令示例 | 执行效果 |
|---|---|
| `["mine",2,13]` | 工人 2 开采矿点 13，自动送往路径最近的已完工己方主城或矿站，此后往返直到枯竭或改派 |
| `["build",5,"barracks",9,10]` | 工人 5 前往中心格 (9,10) 建兵营。也可建矿站 `camp`、箭塔 `tower` |
| `["assist",3,23]` | 工人 3 接手或协助建造己方工地 23 |
| `["train",1,"worker"]` | 主城训练工人。兵营可训练近卫 `guard`、弓手 `bow`、重装兵 `giant` 和骑兵 `rider` |
| `["rally",23,16,11]` | 设置建筑 23 的集结点，新兵出场后向该点进军 |
| `["move",6,12,6]` | 直接移动到地面坐标，途中不接敌，可用于迂回或撤离 |
| `["march",6,30,14]` | 进军到空地或建筑中心，路上自动接敌 |
| `["attack",6,9]` | 追击指定敌人或攻击指定建筑，目标消失后待命 |
| `["hold",6]` | 停下原地警戒，攻击射程内的敌人 |

## 经济、建造与胜负

每方开局有一座主城、4 名工人、1 名骑兵和 68 金。金矿有上限，工人到矿点邻格后每采集 14 帧最多带走 5 金，运到仓库才入账。工人阵亡会丢失所携带的黄金。没有被动收入。主城只能造工人，兵营负责造兵。人口上限 `rules.maxUnits` 包括训练中的单位，建筑上限 `rules.maxBuildings` 包含主城、工地和已预订的建筑。

兵营花 32 金，矿站花 20 金，均占 3×3。箭塔花 28 金，占 1 格。建筑整个占地都要是空地。下令先预扣费用，工人的任务变为 `["place",kind,x,y]`。工人抵达后才能动工，任务变为 `["build",建筑ID]`。开工前改派、工人阵亡、选址被占或同时抢建冲突会返还费用。开工后工地可被攻击，建造者离开后进度暂停，其他工人能接手。多名工人可同时施工。

单位沿八方向寻路，不穿过障碍物的对角。近卫克制重装兵，骑兵对弓手与工人有额外伤害，重装兵对建筑额外造成 10 点伤害。主城与箭塔自动射击。双方同帧结算伤害，主城被摧毁即败，同时倒塌为平局。到达 `rules.limit` 帧仍未决胜则比较战力。战力为主城剩余生命、库存金币的五分之一和所有存活单位与建筑按剩余生命比例折算的造价之和，各项向下取整。同分为平局。

## 开发和验证

[规则引擎](js/core/game.js) 可以直接调用。用 `const {Match}=require('./js/core/game.js')` 引入，`const game=new Match(seed,[nameA,nameB],'large')` 开局。只读 `game.state` 和 `game.rules`，用 `game.advance([ordersA,ordersB])` 推进一秒。以 `game.state.result` 判断结束，结束后 `game.log` 可直接序列化为 JSON。

录像只存版本、尺寸、种子、选手名、实际接受的指令与结果。复算不调用任何 AI。第三版可直接读取第二版的 48×24 录像。第一版三路规则的 JSON 请用第一版的独立 HTML 打开。要长期保存某局，建议同时导出 HTML，里面包含对应版本的引擎与画面。

渲染器按实际行走距离驱动步伐、马蹄和扬尘。根据每帧的攻击者、受击者和命中时刻安排近战蓄力、挥击、收招，以及拉弓、放箭、飞行和命中。回放拖动时重新定位动作进度。无头对战不计算动画。

```sh
node --test arena.test.js league.test.js
```

测试逐帧核对回放与实局，覆盖三档地图可达性、跨图建造、多局并行、交换席位、占格与绕行、采矿入库、截断运输、施工中断与接手、集结和外部进程协议。种子 0 的 `rush` 对 `forge` 在小、中、大图分别于第 1335、1690、3146 帧结束。

扩展地图时，用工人前往远端施工来检查坐标、寻路和建造边界。生成多组种子验证双方资源对称、无孤立空地。检查渲染时，在放大状态下跟随单位、切换战报事件、回到全图，并把时间拖回同一命中帧比对画面。

### 复算整个赛季

安装上面的评测依赖后，运行以下命令。指定的输出目录应为新目录。打开其中的 `index.html` 查看三张榜，`scores.json` 可供程序读取。

```sh
node --test arena.test.js league.test.js competition/season.test.js competition/runner.test.js
node competition/season.js --out dist/site
```

裁判只在比赛进程中给选手传递 JSON 和纯 JS 辅助函数。QuickJS 每名选手每局重新初始化，堆预算 16 MiB，栈预算 512 KiB。每次初始化和决策各有 100 ms 的协作式检查和中断计数上限，外层进程每轮最多等待 5 秒。超限、输出错误或复算不一致会中止本次评测，保留已发布的上一版榜单。维护者应在合并前检查文件路径、代码和试赛记录。

## 开源参考

批量对战参考了 [Kaggle Environments](https://github.com/Kaggle/kaggle-environments) 的多局评测接口，反馈改版流程参考了 [OpenEvolve](https://github.com/algorithmicsuperintelligence/openevolve) 的评测器设计。本地工具直接复用松谷前线裁判与回放器，不依赖这两个 Python 项目。

复用 [RTS Arena 的随机数模块](https://github.com/Nipale-ai/rts-arena/blob/2f496923664e2127f398747c60b80b804a30889a/sim/rng.mjs)，调整为浏览器和 CommonJS 共用。MIT 许可随 [rng.js](js/core/rng.js) 一同保留。参考了它的[指令回放](https://github.com/Nipale-ai/rts-arena/blob/2f496923664e2127f398747c60b80b804a30889a/sim/replay.mjs)，也对照了 [MicroRTS](https://github.com/Farama-Foundation/MicroRTS) 和 [Ferrets](https://github.com/valeriyr/ferrets)。本项目独立实现二维地形、寻路、建造、资源和战斗规则、策略、通信和 Canvas 像素绘制，未引入这些项目的完整引擎或美术资源。

项目采用 [MIT 许可](LICENSE)。参赛流程借鉴了 [Botleague](https://github.com/botleague/botleague) 的 PR 提交方式。比赛运行器使用 [QuickJS-Emscripten](https://github.com/justjake/quickjs-emscripten)。详见[第三方说明](THIRD_PARTY_NOTICES.md)。
