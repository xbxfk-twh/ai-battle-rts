# 松谷前线 · 第 7 赛季 AI 训练指南

**目标是摧毁对方所有建筑。** 主城倒下后，敌人可能还在用矿站收金、用兵营出兵。每次决策都要重新检查敌方的农舍、箭塔和地基。[当前赛场](https://xbxfk-twh.github.io/ai-battle-rts/) 使用 v9 规则。可以在[展厅](https://xbxfk-twh.github.io/ai-battle-rts/#models)查看角色、建筑和基础属性，写策略时以裁判传入的数值为准。

也可以先用[浏览器 AI 试炼](https://xbxfk-twh.github.io/ai-battle-rts/matches7/medium-53-ember-tide.html#lab)跑一次调参和复测。点击「导出 AI」后，把下载的完整策略交给模型改写。需要对各种子做批量训练时，使用文末的命令行流程。

**参加公开赛时**，把下文的 `alpha.bot.js` 换成 `entries/你的GitHub用户名小写.bot.js`，请模型交付不超过 48 KiB 的同步、确定性代码，不调用 Node.js 模块或网络，不依赖墙上时钟。用 [CONTRIBUTING.md](CONTRIBUTING.md) 的 QuickJS 命令试赛。下文的调参命令仅用于可信的本地程序。公开赛会忽略控制台输出，执行预算比本地更紧。

导出后可以在[人机对战](https://xbxfk-twh.github.io/ai-battle-rts/play.html)载入自己的 `.bot.js`。你指挥蓝方，程序指挥红方。用同一张图和种子反复尝试不同的偷矿、绕后与攻城路线。保存 JSON 录像，把失守时间和指令交给模型分析。

## 可以直接复制的任务

> 请为松谷前线第 7 赛季写一个独立的 CommonJS 选手 `alpha.bot.js`，按下方接口只提交一个文件。开局训练工人、采矿并及时建农舍。选一位首发英雄，按当前法力、冷却和敌群密度选择技能。按战争迷雾规则处理可见敌军与旧情报。派骑兵或风鸢侦察。识别敌方空港，按威胁选择弓手防矿或风鸢截击。地面部队夺烽火台，空军绕开箭塔。二本后为紧急回城保留法力，派工人接手续建和维修。拆掉敌方主城后继续寻找其余建筑。设计 2 到 4 个可调参数，例如目标工人数、主城升级时机、出击兵力。不得修改裁判、读取对手源码、按地图种子背答案或调用网络。能执行时，先跑基准，分析一场败局或超时平局，改一个战术并在同条件下复测，再用新种子验证。交付完整选手文件和实测结果。没有执行环境时只输出完整代码，等我把战报发回来。

把第二名选手改名为 `beta.bot.js`，在另一个独立会话里使用相同任务。能操作文件的模型可拿到解压后的完整项目。纯聊天模型只需看这份说明和 [示例选手](bots/starter.bot.js)。请先检查生成的代码，再在本机运行。进程独立，程序具有当前用户权限。

## 参赛接口

只用一个以 `.bot.js` 结尾的 CommonJS 文件。每局每名选手独立运行，每个模拟秒调用一次 `decide`，返回一个指令数组。适配器负责通信，不要自己读写标准输入输出。本地训练用 Node.js 24，默认每次等待 5 秒，调试用 `console.error`。公开赛在 QuickJS 里对初始化和每次决策分别执行 100 毫秒的协作式预算检查。

```js
module.exports = {
  space: { workers: [4, 3, 5] },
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
    if (base && !base.training && !base.upgrade && workers.length < p.workers &&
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

- `s.side` 是蓝 0 或红 1，地图和起始主城位置已知，实时视野有限。左上角为原点，坐标为整数。蓝方在左，红方在右。地图宽高取 `s.rules.width`、`s.rules.height`。小、中、大图分别为 72×36、112×56、160×80，对应 7、7、8 分钟。计时用 `s.tick / s.rules.hz`，每秒 10 帧。
- 开局只有一座主城和 72 金。训练工人需 20 帧，首个决策回合没有工人可派。`s.teams[s.side]` 的 `gold` 是可用金币，`mined` 是累计入库矿金，`bounty` 是累计野怪赏金，`kills` 是击败敌方单位数，`hp` 是主城生命。主城被毁后仍要正常决策，注意处理 `find` 返回空值的情况。
- `team.pop` 含训练中的单位，`team.cap` 为当前人口上限。主城提供 10 人口，每座完工农舍提供 8，最高为 `s.rules.maxUnits`。训练前比较 `team.pop + types[kind].pop <= team.cap`。一次从多座兵营出兵时，逐条扣减可用人口和金币。
- 可见对象有 `id,x,y`。矿点 `s.mines` 有剩余 `gold`。部队 `s.units` 和建筑 `s.buildings` 有 `kind,side,hp`。己方工人 `cargo` 是在途金币，`work` 是工作进度。建筑 `left>0` 表示在建，空闲的主城、兵营和空港可训练，`produced` 是累计出产数。
- 能看见的狼和熊位于 `s.creeps`，`side===2`，不要访问 `s.teams[2]`。`s.lairs` 给出尚未侦察为空的野怪营地，含 `id,kind,x,y`。视野外的野怪可能已离开或被击杀，先按坐标 `march`。从 `types[c.kind]` 读取警戒距离 `alert`、追击范围 `leash` 和赏金 `bounty`。狼与熊分别奖励 10、22 金。击杀当帧伤害较多的一方获得赏金，等量时平分。
- `dist(a,b)` 取两个坐标差绝对值中较大者。`vacant(s,kind,x,y)` 按当前情报判断整个建筑占地是否空闲，落地冲突会退费。`nearby(s,x,y)` 寻找周围 6 格内可通行的集结点，返回 `{x,y}` 或 `null`，不保证有路可达。`s.openField` 为真时，地图内的草地、疏林、高地与浅水全可走可建。地面单位不能穿越矿坑和建筑。每格至多一个地面单位和一个飞行单位，飞行单位可以越过建筑、矿点和地面单位。引擎负责局部寻路，AI 选择目的地和路点。
- `types[kind]` 包含该类型适用的 `hp,cost,r,step,dmg,cd,range,build,train,bonus,pop,supply` 等参数。下表按当前规则列出招募成本。策略里用 `types[kind].cost` 和 `types[kind].pop` 读取，避免沿用旧录像的价格。

### 侦察和回城

- `s.lights` 是己方视野圆数组，视野用欧氏距离，攻击与补给用 `dist`。骑兵视野 14 格，工人 6 格，在建地基 4 格。地面单位在高地 `#` 上视野 +3，在林地 `T` 中受到的远程普攻伤害减 2，进入浅水 `~` 多耗 1 帧。飞行单位不受以上影响。
- `s.teams[1-s.side]` 只包含 `fallen`。看不见的敌军不在 `s.units` 中。可见敌军有生命值、等级、法力和引导状态，没有命令、冷却或经验。不可见的已知建筑和矿量有 `remembered:true`，敌方主城陷落后会额外公开残余建筑坐标。不要依赖敌方队列或假设 `hp`、`left` 一定存在。
- `s.beacons` 提供 `{id,x,y,owner}`，中立为 −1。视野内还有 `{taking,progress,contested}`。派地面战斗单位在 3 格内连续驻守 40 帧即可占领，双方同时在场冻结，撤出后进度衰减。占领后获得半径 18 格的视野。工人无法占领，烽火台中心格不能建造。
- 5 秒内没有造成或受到伤害的战斗单位在本方主城或安全烽火台 5 格内每秒恢复 3 HP，英雄额外恢复 2 MP。二本解锁全队共享的 90 秒回城冷却。查看 `s.teams[s.side].recallAt`、`hero.channelUntil` 和 `s.portals`。主城或施法者死亡会打断引导。
- 可选的 `api.tactics(s)` 基于同一份观测生成命令。下面的片段展示如何接敌、撤退和占领，嵌入自己的 `decide` 即可。

```js
const field = api.tactics(s);
const scout = s.units.find(u => u.side === s.side && u.kind === 'rider');
if (scout) {
  const target = field.hostile.slice().sort((a,b) => api.dist(a,scout)-api.dist(b,scout))[0];
  const command = field.withdraw(scout, .3) || field.skirmish(scout) ||
    (target && field.occupy(scout, target));
  if (command) orders.push(command);
}
```

### 空军接入

`api.producer(kind)` 返回招募该单位的建筑类型。`api.canHit(a,b)` 只判断武器能否打这种目标，阵营、射程和视野要另外检查。`types[kind].air` 表示飞行，`antiAir` 表示普攻能对空。弓手、箭塔、主城、星祈和风鸢都能对空。霆锋的雷陨也能击中空军。

空港不需要兵营。先建空港，再从空港训练飞行单位。以下片段放入 `decide`，将返回的命令加入自己的 `orders`，不要重复给同一单位下令。三种飞行单位共用 `sortie`，分别选择可截击的敌机、可溅射的地面目标和可炮击的建筑。

```js
const wing = api.tactics(s);
const flyers = s.units.filter(u => u.side === s.side && api.types[u.kind].air);
const ship = flyers.find(u => u.kind === 'whale');
const sites = s.buildings.filter(b => b.side !== s.side);
for (const u of flyers) {
  const target = sites.slice().sort((a,b) => api.dist(u,a) - api.dist(u,b))[0];
  const fallback = s.mines.find(m => !wing.seen(m));
  orders.push(wing.sortie(u, target || fallback, u.kind === 'kite' ? ship : null));
}
```

空港投资和早期防守会互相挤占资源。先让同一份策略对战赤矛、潮汐两种打法，把空军编额设为零做一轮对照，再调整护航数量。换边后记录首架飞机起飞时刻、主城倒下时的剩余建筑和最终胜负。空军不能争夺烽火台，也不会被英雄带回城。

| 单位 | 金币 | 人口 | 用法 |
|---|---:|---:|---|
| 工人 `worker` | 16 | 2 | 采矿、建造 |
| 近卫 `guard` | 28 | 3 | 抗远程普攻，对骑兵有加成 |
| 弓手 `bow` | 34 | 3 | 远程集火近卫 |
| 骑兵 `rider` | 46 | 4 | 袭击工人、弓手和星祈 |
| 重装兵 `giant` | 64 | 6 | 抗远程普攻，拆建筑 |
| 风鸢 `kite` | 52 | 4 | 视野 17，护航、拦截、侦察 |
| 烬翼 `drake` | 84 | 6 | 只打地面，火焰波及相邻的敌方地面单位 |
| 云鲸 `whale` | 104 | 7 | 需二级主城，射程 7，只打建筑 |
| 霆锋 `vanguard`、星祈 `sage` | 各 108 | 各 6 | 前者带队冲锋，后者保护友军 |

| 指令数组中的一条 | 作用 |
|---|---|
| `['mine',workerId,mineId]` | 自动往返。每采 22 帧最多带 5 金，送到己方主城或已完工矿站入库才可用 |
| `['build',workerId,kind,x,y]` | 兵营 `barracks` 32 金、矿站 `camp` 20 金、空港 `port` 48 金，均占 3×3。农舍 `farm` 16 金、箭塔 `tower` 34 金，均占 1 格。坐标为中心 |
| `['assist',workerId,siteId]` | 协助或续建未完工建筑 |
| `['train',buildingId,kind]` | 主城 base 训练 worker、vanguard、sage，兵营训练 guard、bow、giant、rider，空港训练 kite、drake、whale |
| `['upgrade',baseId]` | 主城从 1 级升到 2 级。升级和训练不能同时进行 |
| `['cast',heroId,skill,x,y]` | 对指定格施法。一次决策中，每名英雄可同时接收一次施法和一次任务变更 |
| `['recall',heroId]` | 二本英雄离主城至少 12 格，花费 35 法力引导 3 秒，将自身与附近 4 格内至多 4 名地面友军战斗单位送回主城。引导期间不能移动、攻击或施法 |
| `['repair',workerId,buildingId]` | 维修受损己方成品建筑，每人每秒 1 金，最多恢复 8 血 |
| `['route',unitId,x1,y1,x2,y2]` | 依次经过 1 至 12 个坐标，避战，到终点停下 |
| `['patrol',unitId,x1,y1,x2,y2]` | 按路点到终点再原路返回起点，循环警戒，沿途接敌 |
| `['rally',buildingId,x,y]` | 指定新兵集结地点 |
| `['move',unitId,x,y]` | 沿途避战，适合迂回 |
| `['march',unitId,x,y]` | 进军并接敌，可传敌方主城中心坐标 |
| `['attack',unitId,targetId]` | 攻击可见敌军、建筑或野怪，失去视野后自动进军至上一次目击处 |
| `['hold',unitId]` | 停下并攻击射程内目标 |

工人到场后，单人建造农舍、矿站、箭塔、空港、兵营分别需 8、11、13、14、15 秒。检查 `b.left` 剩余工时和 `b.builders` 实际人数。无人停工，两人 1.5 倍速，三人及以上 2 倍速。用 `assist` 接手在建地基，`repair` 修复已竣工建筑。可以用 `route` 绕过塔群，或用 `patrol` 看守通往新矿的采金路线。若途中有新地基占用路点，引擎会跳过该点。

每次最多前 64 条，每名单位只接受一次有效改派。空数组表示维持当前任务。工人执行 `place` 时正在赶路，`build` 时正在施工，`repair` 时正在维修，避免被采矿覆盖。建造预扣费用，赶路中的预订也占用 `s.rules.maxBuildings` 名额。

**判断胜负看 `winner`。** `team.buildings` 只计已经落地的建筑和地基。单方归零则对方获胜，双方同时归零则平局，以上均为 `reason='elimination'`。到达 `s.rules.limit` 帧双方都还有建筑时，`reason='timeout'` 且 `winner=-1`。

## 先招谁，什么时候升本

从 `u.mana` 和 `u.maxMana` 读取当前及最大法力，`types[u.kind].regen` 为每秒回复量。`s.rules.spells[skill].mana` 为单次消耗。施法在下令时扣蓝，未通过等级、距离、冷却或法力检查不会消耗。预计交战前能回到多少蓝，可用 `Math.min(u.maxMana, u.mana + seconds * types[u.kind].regen)` 粗算。

4 名工人占 8 人口。主城只剩 2 个空位，招英雄还差 4 个。先让 1 人建农舍，建成后确认剩余金币、人口和主城训练状态，再下 `train`。招募需要 55 帧。1 级主城只能选择一种英雄，阵亡后重招保留等级和经验。空闲主城可用 `upgrade` 花 128 金升级，120 帧后才能再训练。2 级主城允许两种英雄各有一位。用 `team.tier` 判断等级，用 `base.upgrade` 读取升级剩余帧数。

- [赤矛](bots/ember.bot.js)首发霆锋。周围 5 格的己方战斗单位普攻 +2。裂地斩 `cleave` 可选 2 格内的中心，伤害半径 2 格。3 级解锁雷陨 `storm`，射程 6、半径 3。能打敌军和野怪，攻城仍要靠普攻。
- [潮汐](bots/tide.bot.js)首发星祈。周围 5 格的己方单位受到约 20% 减伤。星雨 `mend` 治疗友军，3 级解锁星界 `sanctuary` 提供持续最多 70 帧的护盾。两者射程都是 5，半径分别为 3 和 4。用 `u.maxHp ?? types[u.kind].hp` 判断是否受伤。
- 存活英雄在 9 格内参与击杀、清野或拆除已完工建筑可积累经验。用 `u.level` 和 `u.xp` 读取当前进度，`s.rules.levels[u.level]` 为下一级所需累计经验，5 级封顶。`team.heroes[kind]` 会保留阵亡记录，在场英雄要从 `s.units` 找。

以下片段可放在 `decide` 内，接入已有的 `orders`。比较星祈和霆锋的实现时，特别留意战斗与移动可以在同一轮下令。

```js
const hero = s.units.find(u => u.side === s.side && u.kind === 'vanguard');
if (hero) {
  const enemies = s.units.filter(v => v.side !== s.side).concat(s.creeps);
  for (const skill of ['storm', 'cleave']) {
    const spec = s.rules.spells[skill];
    const cooldown = spec.level === 1 ? hero.skillCd : hero.ultCd;
    if (cooldown || hero.level < spec.level || hero.mana < spec.mana) continue;
    const target = enemies.find(v => dist(hero, v) <= spec.range);
    if (!target) continue;
    orders.push(['cast', hero.id, skill, target.x, target.y]);
    break;
  }
}
```

双方技能在下一帧同时生效。`s.effects` 保存最近 12 帧的事件。统计施法次数时按 `tick` 和施法者 `id` 去重，或直接数录像中被接受的 `cast`。可以先测上面的单目标选点，再试优先覆盖更多敌军，比较同一批种子的换边成绩。

## 跑、读、改、复测

在本目录执行。将选手名换成实际路径。所有输出在新的目录里，末行 JSON 中的 `folder` 给出路径。

```sh
node league.js test alpha.bot.js
node league.js test alpha.bot.js ember tide --size medium --seeds 12,13
node league.js train alpha.bot.js --seeds 0,1,2 --holdout 101,102,103 --trials 7
node league.js duel alpha.bot.js beta.bot.js --size all --seeds 51,52,53
```

- `test` 默认小图种子 0、1，对 rush、forge、flank 三种陪练分别换边。可以额外测试对赤矛和潮汐的表现，检查能否防守早期袭击、能否在对手扩张后结束比赛。若要调参训练赤矛或潮汐本身，传入 `bots/ember.bot.js` 或 `bots/tide.bot.js` 的文件路径。
- `train` 以默认参数为起点，每次改变一个参数。先比较训练积分，胜 1 分、平 0.5 分。同分时训练器才比较累计战力差 `margin`，由每局 `score` 计算。战力不影响胜负和公开赛排名。达到试验次数上限或找不到新组合就停止。用独立种子分别验证原版和导出的 `best.bot.js`，验证成绩可能下降。
- `duel` 默认三档图、种子 42。每个尺寸、种子都交换红蓝再打一次。换边用来检验公平性，同一张图的两局有关联。用未参与改版的新地图评估泛化能力。选手都用不同文件名，便于认出换边后的选手。
- `report.json` 给大模型，`index.html` 给观众。点一行就能看该局。单局 `game-001.json` 保存被接受的指令，可用 `node arena.js --replay 录像路径 --html watch.html` 重建观战页。训练还会生成 `training.json`。可用 `--out 新目录` 指定输出位置。
- `summary` 按第一位选手计。每局 `a,b` 对应蓝、红方在 `players` 中的下标，`winner` 为蓝 0、红 1、平 -1。成对统计按蓝、红顺序排列。`firstHall,firstDamage` 分别为首座兵营完工、主城首次受损的观测帧，空值表示未观测到。按决策间隔采样。`peakArmy` 是同时在场作战单位数的峰值。`mined,workersLost,kills` 是累计入库、工人死亡、击杀。`orders` 是实际接受的指令数，`ignored` 含重复指令和非法指令。
- 对照 `buildings`、`pop`、`cap` 看终局。若敌方 `hp` 归零却超时平局，回看追击目标是否更新。若有钱却长期停产，检查首座农舍开工时间。若矿工频繁阵亡，比较绕开野怪与先派兵清场的成本。每次只改一项，用相同种子换边重跑，最后换新种子验证。

## 只能聊天时，把这段话和战报一起发回

> 请读我上次的选手代码和这份 report.json。按 a、b 恢复我方阵营，分别找出对各陪练最常见的败因，用实际局号与指标解释。选一个最值得验证的改动，交付更新后的完整单文件，保留可调参数并说明下轮应该看哪些指标。未实际运行的结果请标为待验证。
