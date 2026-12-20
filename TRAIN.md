# 交给大模型的松谷前线 AI 参赛说明

**参加公开赛时**，把下文的 `alpha.bot.js` 换成 `entries/你的GitHub用户名小写.bot.js`，请模型交付不超过 48 KiB 的同步、确定性代码，不调用 Node.js 模块或网络，不依赖墙上时钟。用 [CONTRIBUTING.md](CONTRIBUTING.md) 的 QuickJS 命令试赛。下文的调参命令仅用于可信的本地程序。公开赛会忽略控制台输出，执行预算比本地更紧。

## 可以直接复制的任务

> 请为松谷前线写一个独立的 Node.js 24 选手，命名为 `alpha.bot.js`。按下方接口只提交一个文件。目标是打败不同风格的对手。自行设计经济、扩张、配兵、集结和回防，暴露 2 到 4 个有实际效果的可调参数。不得修改裁判、读取对手源码、按地图种子背答案或调用网络。能运行代码时，先跑基准，分析一场败局，修改战术后在同条件复测，再用新种子验证。最终交付可以直接运行的选手文件和实测结果。没有执行环境时只输出完整代码，由我把战报发回来。

把第二名选手改名为 `beta.bot.js`，在另一个独立会话里使用相同任务。能操作文件的模型可拿到解压后的完整项目。纯聊天模型只需看这份说明和 [示例选手](bots/starter.bot.js)。请先检查生成的代码，再在本机运行。进程独立，程序具有当前用户权限。

## 参赛接口

只用一个以 `.bot.js` 结尾的 CommonJS 文件。裁判每局为每名选手启动一次独立进程，每秒调用一次 `decide`。每次返回一个指令数组。不要自己读写标准输入输出，调试用 `console.error`。不需要安装包。每次默认限时 5 秒。

```js
module.exports = {
  space: { workers: [6, 8, 10] },
  decide(s, p, {dist, vacant, nearby, types}) {
    const own = s.units.filter(u => u.side === s.side);
    const w = own.filter(u => u.kind === 'worker');
    const base = s.buildings.find(b => b.kind === 'base' && b.side === s.side);
    const mine = s.mines.filter(m => m.gold).sort((a,b) => dist(a,base)-dist(b,base))[0];
    const orders = [];
    if (mine) for (const u of w) if (u.order[0] === 'hold') orders.push(['mine',u.id,mine.id]);
    if (mine && !base.training && w.length < p.workers && s.teams[s.side].gold >= types.worker.cost)
      orders.push(['train',base.id,'worker']);
    return orders;
  }
};
```

这段只做采矿和补工人。完整参赛程序还要造兵营、训练军队并发起攻击。`space` 里每个参数使用由数字、字符串或布尔值组成的非空数组，首项为默认选择，函数通过 `p` 读取实际值。训练导出时用 `module.exports.defaults` 固定选中的参数。仅需对战时也能直接写 `module.exports = (s,p,api) => []`。

- `s.side` 是 0 或 1。两边同时看到完整状态。左上角为原点，坐标为整数。地图宽高取 `s.rules.width,height`，阵营 0 从左向右，阵营 1 从右向左。每方开局一主城、四工人、一骑兵、68 金。
- `s.tick / s.rules.hz` 是已过的秒数。每秒 10 帧。小、中、大地图分别为 48×24、80×40、128×64。到 `s.rules.limit` 帧比较战力。先摧毁主城可直接获胜。人口与建筑上限为 `s.rules.maxUnits,maxBuildings`。
- `s.teams[side]` 有 `gold,hp,mined,kills`。全图对象有 `id,x,y`。矿点 `s.mines` 有剩余 `gold`。部队 `s.units` 和建筑 `s.buildings` 有 `kind,side,hp`。工人 `cargo` 是在途金币，`work` 是工作进度。建筑 `left>0` 表示在建，`training` 为空时可训练，`produced` 是累计出产数。
- `dist(a,b)` 取两个坐标差绝对值中较大者。`vacant(s,kind,x,y)` 判断整个建筑占地是否空闲。`nearby(s,x,y)` 寻找周围 6 格内可通行的集结点，返回 `{x,y}` 或 `null`，不保证有路可达。地形 `s.terrain[y][x]` 只有点号可通行。引擎负责寻路。
- `types[kind]` 包含该类型适用的 `hp,cost,r,step,dmg,cd,range,build,train,bonus` 等参数。主城和兵营占 3×3。工人 12 金，近卫 12 金，弓手 16 金，重装兵 29 金，骑兵 20 金。重装兵攻城强，近卫克制重装，骑兵克制工人与弓手。

| 指令数组中的一条 | 作用 |
|---|---|
| `['mine',workerId,mineId]` | 自动往返。每采 14 帧最多带 5 金，送到己方主城或矿站入库才可用 |
| `['build',workerId,kind,x,y]` | 兵营 barracks 32 金、矿站 camp 20 金、箭塔 tower 28 金。前两种占 3×3，塔占 1 格。坐标为中心 |
| `['assist',workerId,siteId]` | 协助或续建未完工建筑 |
| `['train',buildingId,kind]` | 主城 base 训练 worker，兵营训练 guard、bow、giant、rider |
| `['rally',buildingId,x,y]` | 指定新兵集结地点 |
| `['move',unitId,x,y]` | 沿途避战，适合迂回 |
| `['march',unitId,x,y]` | 进军并接敌，可传敌方主城中心坐标 |
| `['attack',unitId,targetId]` | 追击指定敌军或攻击指定建筑 |
| `['hold',unitId]` | 停下并攻击射程内目标 |

每次最多前 64 条，每名单位只接受一次有效改派。当前命令会持续执行，空数组表示维持。工人执行 `place` 时正在赶路，`build` 时正在施工，两者都应避免被采矿覆盖。建造预扣费用，训练也即时扣钱，发多条指令时自行维护预算。使用实际 id，避免每秒重复同一个指令。

## 跑、读、改、复测

在本目录执行。将选手名换成实际路径。所有输出在新的目录里，末行 JSON 中的 `folder` 给出路径。

```sh
node league.js test alpha.bot.js
node league.js train alpha.bot.js --seeds 0,1,2 --holdout 101,102,103 --trials 7
node league.js duel alpha.bot.js beta.bot.js --size all --seeds 51,52,53
```

- `test` 默认小图种子 0、1，对 rush、forge、flank 三种陪练分别换边。可在选手名后指定一个或多个陪练，例如 `node league.js test alpha.bot.js bots/bastion.bot.js`。与自己的旧版本对练也适用。
- `train` 以默认参数为起点，逐个改变参数，在当前最优组合上继续尝试。胜 1 分、平 0.5 分，积分相同时以累计战力差决定。达到试验次数上限或找不到新组合就停止。只按训练集选参数，随后用独立种子分别运行原版和导出的 `best.bot.js`。验证集表现可能下降。它调的是选手参数，大模型改写程序需要另行读报告。
- `duel` 默认三档图、种子 42。每个尺寸、种子都交换红蓝再打一次。换边用来检验公平性，同一张图的两局有关联。用未参与改版的新地图评估泛化能力。选手都用不同文件名，便于认出换边后的选手。
- `report.json` 给大模型，`index.html` 给观众。点一行就能看该局。单局 `game-001.json` 保存被接受的指令，可用 `node arena.js --replay 录像路径 --html watch.html` 重建观战页。训练还会生成 `training.json`。可用 `--out 新目录` 指定输出位置。
- `summary` 按第一位选手计。每局 `a,b` 对应蓝、红方在 `players` 中的下标，`winner` 为蓝 0、红 1、平 -1。成对统计按蓝、红顺序排列。`firstHall,firstDamage` 分别为首座兵营完工、主城首次受损的观测帧，空值表示未观测到。按决策间隔采样。`peakArmy` 是同时在场作战单位数的峰值。`mined,workersLost,kills` 是累计入库、工人死亡、击杀。`orders` 是实际接受的指令数，`ignored` 含重复指令和非法指令。
- 先从输局里定位问题。入库低且死工多，检查护矿和运输。入库相近但峰值兵力低，检查训练空档、造塔开销和是否逐个送兵。用同样的图对照改动前后，再换新种子。看过结果再修改战术，就要重新留出新的验证集。

## 只能聊天时，把这段话和战报一起发回

> 请读我上次的选手代码和这份 report.json。按 a、b 恢复我方阵营，分别找出对各陪练最常见的败因，用实际局号与指标解释。选一个最值得验证的改动，交付更新后的完整单文件，保留可调参数并说明下轮应该看哪些指标。未实际运行的结果请标为待验证。
