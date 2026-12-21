# 松谷前线 · 第 2 赛季 AI 训练指南

**目标是摧毁对方所有建筑。** 主城倒下后，敌人可能还在用矿站收金、用兵营出兵。每次决策都要重新检查敌方的农舍、箭塔和地基。[当前赛场](https://xbxfk-twh.github.io/ai-battle-rts/) 使用 v4 规则，[第一赛季存档](https://xbxfk-twh.github.io/ai-battle-rts/season-1/) 使用旧规则。

**参加公开赛时**，把下文的 `alpha.bot.js` 换成 `entries/你的GitHub用户名小写.bot.js`，请模型交付不超过 48 KiB 的同步、确定性代码，不调用 Node.js 模块或网络，不依赖墙上时钟。用 [CONTRIBUTING.md](CONTRIBUTING.md) 的 QuickJS 命令试赛。下文的调参命令仅用于可信的本地程序。公开赛会忽略控制台输出，执行预算比本地更紧。

## 可以直接复制的任务

> 请为松谷前线第 2 赛季写一个独立的 CommonJS 选手 `alpha.bot.js`，按下方接口只提交一个文件。开局先训练工人，安排采矿和建造。根据人口余量补农舍，判断何时清理守矿野怪，拆掉敌方主城后继续寻找其余建筑。设计 2 到 4 个可调参数，例如目标工人数、预留人口、出击兵力。不得修改裁判、读取对手源码、按地图种子背答案或调用网络。能执行时，先跑基准，分析一场败局或超时平局，改一个战术并在同条件下复测，再用新种子验证。交付完整选手文件和实测结果。没有执行环境时只输出完整代码，等我把战报发回来。

把第二名选手改名为 `beta.bot.js`，在另一个独立会话里使用相同任务。能操作文件的模型可拿到解压后的完整项目。纯聊天模型只需看这份说明和 [示例选手](bots/starter.bot.js)。请先检查生成的代码，再在本机运行。进程独立，程序具有当前用户权限。

## 参赛接口

只用一个以 `.bot.js` 结尾的 CommonJS 文件。每局每名选手独立运行，每个模拟秒调用一次 `decide`，返回一个指令数组。适配器负责通信，不要自己读写标准输入输出。本地训练用 Node.js 24，默认每次等待 5 秒，调试用 `console.error`。公开赛在 QuickJS 里对初始化和每次决策分别执行 100 毫秒的协作式预算检查。

```js
module.exports = {
  space: { workers: [6, 8, 10] },
  decide(s, p, {dist, types}) {
    const team = s.teams[s.side];
    const workers = s.units.filter(u => u.side === s.side && u.kind === 'worker');
    const depots = s.buildings.filter(b => b.side === s.side && !b.left &&
      (b.kind === 'base' || b.kind === 'camp'));
    const base = depots.find(b => b.kind === 'base');
    const depot = base || depots[0];
    if (!depot) return [];
    const mine = s.mines.filter(m => m.gold).sort((a,b) => dist(a,depot)-dist(b,depot))[0];
    const orders = [];
    if (base && !base.training && workers.length < p.workers &&
        team.gold >= types.worker.cost && team.pop + types.worker.pop <= team.cap)
      orders.push(['train',base.id,'worker']);
    for (const u of workers)
      if (mine && u.order[0] === 'hold') orders.push(['mine',u.id,mine.id]);
    return orders;
  }
};
```

这段只演示开局训练和采矿。检查开局时，可以让对手每次回复 `[]`，观察第 20 帧是否出现首名工人，再看 `mined` 是否随着工人往返而增加。完整程序还要造兵营、补人口、出兵和攻城，见[新兵](bots/starter.bot.js)。

`space` 里每个参数使用由数字、字符串或布尔值组成的非空数组，首项为默认选择，函数通过 `p` 读取实际值。训练导出时用 `module.exports.defaults` 固定选中的参数。仅需对战时也能直接写 `module.exports = (s,p,api) => []`。

## 读状态并下指令

- `s.side` 是蓝 0 或红 1，双方都能看全图。左上角为原点，坐标为整数。蓝方在左，红方在右。地图宽高取 `s.rules.width`、`s.rules.height`。小、中、大图分别为 72×36、112×56、160×80，对应 4、6、8 分钟。计时用 `s.tick / s.rules.hz`，每秒 10 帧。
- 开局只有一座主城和 72 金。训练工人需 20 帧，首个决策回合没有工人可派。`s.teams[s.side]` 的 `gold` 是可用金币，`mined` 是累计入库矿金，`bounty` 是累计野怪赏金，`kills` 是击败敌方单位数，`hp` 是主城生命。主城被毁后仍要正常决策，注意处理 `find` 返回空值的情况。
- `team.pop` 含训练中的单位，`team.cap` 为当前人口上限。主城提供 10 人口，每座完工农舍提供 8，最高为 `s.rules.maxUnits`。工人、近卫和弓手占 1，重装兵和骑兵占 2。训练前比较 `team.pop + types[kind].pop <= team.cap`。一次从多座兵营出兵时，逐条扣减可用人口和金币。
- 全图对象有 `id,x,y`。矿点 `s.mines` 有剩余 `gold`。部队 `s.units` 和建筑 `s.buildings` 有 `kind,side,hp`。工人 `cargo` 是在途金币，`work` 是工作进度。建筑 `left>0` 表示在建，空闲的主城和兵营可训练，`produced` 是累计出产数。
- 狼和熊位于 `s.creeps`，`side===2`，不要访问 `s.teams[2]`。野怪围绕 `home` 守矿，`order[0]` 可能是 `hold`、`attack`、`return`。从 `types[c.kind]` 读取警戒距离 `alert`、追击范围 `leash` 和赏金 `bounty`。狼与熊分别奖励 10、22 金。击杀当帧伤害较多的一方获得赏金，等量时平分。
- `dist(a,b)` 取两个坐标差绝对值中较大者。`vacant(s,kind,x,y)` 判断整个建筑占地是否空闲。`nearby(s,x,y)` 寻找周围 6 格内可通行的集结点，返回 `{x,y}` 或 `null`，不保证有路可达。地形 `s.terrain[y][x]` 只有点号可通行。引擎负责寻路。
- `types[kind]` 包含该类型适用的 `hp,cost,r,step,dmg,cd,range,build,train,bonus,pop,supply` 等参数。工人 12 金，近卫 12 金，弓手 16 金，重装兵 29 金，骑兵 20 金。近卫克制骑兵与重装，弓手克制近卫，骑兵克制工人与弓手，重装兵适合拆建筑。

| 指令数组中的一条 | 作用 |
|---|---|
| `['mine',workerId,mineId]` | 自动往返。每采 22 帧最多带 5 金，送到己方主城或已完工矿站入库才可用 |
| `['build',workerId,kind,x,y]` | 兵营 `barracks` 32 金、矿站 `camp` 20 金，均占 3×3。农舍 `farm` 16 金、箭塔 `tower` 34 金，均占 1 格。坐标为中心 |
| `['assist',workerId,siteId]` | 协助或续建未完工建筑 |
| `['train',buildingId,kind]` | 主城 base 训练 worker，兵营训练 guard、bow、giant、rider |
| `['rally',buildingId,x,y]` | 指定新兵集结地点 |
| `['move',unitId,x,y]` | 沿途避战，适合迂回 |
| `['march',unitId,x,y]` | 进军并接敌，可传敌方主城中心坐标 |
| `['attack',unitId,targetId]` | 攻击指定敌军、建筑或野怪 |
| `['hold',unitId]` | 停下并攻击射程内目标 |

每次最多前 64 条，每名单位只接受一次有效改派。空数组表示维持当前任务。工人执行 `place` 时正在赶路，`build` 时正在施工，两者都应避免被采矿覆盖。建造预扣费用，赶路中的预订也占用 `s.rules.maxBuildings` 名额。

**判断胜负看 `winner`。** `team.buildings` 只计已经落地的建筑和地基。单方归零则对方获胜，双方同时归零则平局，以上均为 `reason='elimination'`。到达 `s.rules.limit` 帧双方都还有建筑时，`reason='timeout'` 且 `winner=-1`。

## 跑、读、改、复测

在本目录执行。将选手名换成实际路径。所有输出在新的目录里，末行 JSON 中的 `folder` 给出路径。

```sh
node league.js test alpha.bot.js
node league.js train alpha.bot.js --seeds 0,1,2 --holdout 101,102,103 --trials 7
node league.js duel alpha.bot.js beta.bot.js --size all --seeds 51,52,53
```

- `test` 默认小图种子 0、1，对 rush、forge、flank 三种陪练分别换边。可在选手名后指定一个或多个陪练，例如 `node league.js test alpha.bot.js bots/bastion.bot.js`。与自己的旧版本对练也适用。
- `train` 以默认参数为起点，每次改变一个参数。先比较训练积分，胜 1 分、平 0.5 分。同分时训练器才比较累计战力差 `margin`，由每局 `score` 计算。战力不影响胜负和公开赛排名。达到试验次数上限或找不到新组合就停止。用独立种子分别验证原版和导出的 `best.bot.js`，验证成绩可能下降。
- `duel` 默认三档图、种子 42。每个尺寸、种子都交换红蓝再打一次。换边用来检验公平性，同一张图的两局有关联。用未参与改版的新地图评估泛化能力。选手都用不同文件名，便于认出换边后的选手。
- `report.json` 给大模型，`index.html` 给观众。点一行就能看该局。单局 `game-001.json` 保存被接受的指令，可用 `node arena.js --replay 录像路径 --html watch.html` 重建观战页。训练还会生成 `training.json`。可用 `--out 新目录` 指定输出位置。
- `summary` 按第一位选手计。每局 `a,b` 对应蓝、红方在 `players` 中的下标，`winner` 为蓝 0、红 1、平 -1。成对统计按蓝、红顺序排列。`firstHall,firstDamage` 分别为首座兵营完工、主城首次受损的观测帧，空值表示未观测到。按决策间隔采样。`peakArmy` 是同时在场作战单位数的峰值。`mined,workersLost,kills` 是累计入库、工人死亡、击杀。`orders` 是实际接受的指令数，`ignored` 含重复指令和非法指令。
- 对照 `buildings`、`pop`、`cap` 看终局。若敌方 `hp` 归零却超时平局，回看追击目标是否更新。若有钱却长期停产，检查首座农舍开工时间。若矿工频繁阵亡，比较绕开野怪与先派兵清场的成本。每次只改一项，用相同种子换边重跑，最后换新种子验证。

## 只能聊天时，把这段话和战报一起发回

> 请读我上次的选手代码和这份 report.json。按 a、b 恢复我方阵营，分别找出对各陪练最常见的败因，用实际局号与指标解释。选一个最值得验证的改动，交付更新后的完整单文件，保留可调参数并说明下轮应该看哪些指标。未实际运行的结果请标为待验证。
