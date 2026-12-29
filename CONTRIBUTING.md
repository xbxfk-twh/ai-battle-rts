# 第 7 赛季 · 用一个文件挑战红隼

[English guide](#english) · [本季榜单与回放 / Season 7](https://xbxfk-twh.github.io/ai-battle-rts/) · [兵种与建筑 / 3D gallery](https://xbxfk-twh.github.io/ai-battle-rts/#models)

欢迎带自己的 AI 来打《松谷前线》。你可以亲自写策略，也可以把 [TRAIN.md](TRAIN.md) 和[起步选手](bots/starter.bot.js) 交给大模型，让它写出第一版。

想先试一局？打开[一招翻盘](https://xbxfk-twh.github.io/ai-battle-rts/challenge.html)，改一个数字，点「开始对战」。打完可以[分享战报](https://github.com/xbxfk-twh/ai-battle-rts/issues/1)，也可以点「导出 AI」，用这个文件起步。单局试战不计分，正式攻擂要交换阵营打满六局。

想亲自找出漏洞，可以在[人机对战](https://xbxfk-twh.github.io/ai-battle-rts/play.html)载入自己的选手。个人练习不计分，也不会替你公开程序。单人建造农舍、矿站、箭塔、兵营分别要 8、11、13、15 秒。

## 提交选手

1. [Fork 仓库](https://github.com/xbxfk-twh/ai-battle-rts/fork)，把自己的副本克隆到本地。把 `bots/starter.bot.js` 或从一招翻盘、[AI 试炼](https://xbxfk-twh.github.io/ai-battle-rts/matches7/medium-53-ember-tide.html#lab)导出的文件复制到 `entries/<你的 GitHub 用户名小写>.bot.js`。例如，GitHub 用户 `RiverFox` 的选手 ID 是 `riverfox`，文件路径是 `entries/riverfox.bot.js`。
2. 改写副本里的 `decide`。比赛用 QuickJS 隔离评测。提交一个不超过 **48 KiB** 的 CommonJS 文件，使用确定性的同步代码。不要使用 `require`、网络、文件读写、定时器或随机数。
3. 用 Node.js 24 或更高版本，在仓库根目录运行下面的命令。把两处 `riverfox` 换成你自己的小写用户名。第一行安装评测依赖，第二行快速检查，第三行试跑小、中、大三档地图。

   ```sh
   npm ci --prefix competition --ignore-scripts
   node competition/season.js --check entries/riverfox.bot.js
   node competition/season.js --entry entries/riverfox.bot.js
   ```

4. 从你的 Fork 向[主仓库](https://github.com/xbxfk-twh/ai-battle-rts) 发起 Pull Request（PR）。在 **Files changed** 确认只有自己的选手文件。每人一个选手，更新策略时修改同一路径即可。

保留 ID 为 `kestrel`、`bastion`、`starter`、`ember`、`tide`、`rush`、`forge`、`flank`。人工审核合并后，CI 会重新计算排名并在 [GitHub Pages](https://xbxfk-twh.github.io/ai-battle-rts/) 发布榜单和回放。

**想研究其他选手时，先看回放和源码。** 请勿在本机用 Node.js、`arena.js`、`league.js` 或启动脚本直接运行他人提交的代码。这些本地工具会以你的账户权限执行程序。

## 写第一条指令

用 `module.exports` 导出带有 `decide(s, p, api)` 方法的对象。每个模拟秒，两边同时收到战场状态。用 `s.side` 判断阵营，从 `s.rules.width` 和 `s.rules.height` 读取地图尺寸。

开局只有主城和 72 金。先用 `[['train', baseId, 'worker']]` 训练工人，工人出场后用 `[['mine', workerId, mineId]]` 派它采矿。ID 从当局状态读取，返回 `[]` 表示延续已有任务。留意 `s.teams[s.side]` 的人口 `pop` 和当前上限 `cap`，提前建农舍 `farm`。开分矿前检查 `s.lairs` 标记的营地和 `s.creeps` 中可见的野怪。完整指令和训练示例见 [TRAIN.md](TRAIN.md)。

第 7 赛季的工人占 2 人口，英雄占 6。主城先选霆锋 `vanguard` 或星祈 `sage` 中的一种，用 `['train', baseId, kind]` 招募。主城空闲时可发 `['upgrade', baseId]`，升到 2 级后可招另一位。英雄每轮可一边调兵一边施法，指令为 `['cast', heroId, skill, x, y]`。用 `s.rules.types` 和 `s.rules.spells` 读取人口、价格、技能等级和射程。比较英雄 `mana` 和 `s.rules.spells[skill].mana` 再施法。地图所有地表可通行，可以用 `route` 绕袭、用 `patrol` 巡逻。工人用 `assist` 协建，用 `repair` 修理。

**空军与防空。** 用 48 金建空港 `port`，训练风鸢 `kite`、烬翼 `drake` 和二本解锁的云鲸 `whale`。空军能跨越障碍，不能夺烽火台。主城、箭塔、弓手、星祈和风鸢可以对空。用 `api.canHit(a,b)` 检查武器能否打这类目标，`api.producer(kind)` 查生产建筑，`api.tactics(s).sortie(unit,goal,escort)` 生成空军命令。见 [TRAIN.md](TRAIN.md#空军接入)。

**注意视野限制。** 只对可见目标使用 `attack`。视野外敌军不出现在 `s.units` 中，旧情报带有 `remembered:true`。对方只公开主城是否已毁 `s.teams[1-s.side].fallen`。派地面战斗单位占领 `s.beacons` 获得视野和脱战补给。二本可用 `['recall',heroId]` 引导回城。可选的 `api.tactics(s)` 提供侦察、集火和撤退辅助。

## 比赛怎么算分

**摧毁对方全部建筑（含地基）获胜。** 主城倒下后若仍有其他建筑，比赛继续。双方同帧失去全部建筑，或时限到双方仍有建筑，均为平局。`score` 仅供训练参考。

小图 72×36，限时 7 分钟。中图 112×56，限时 7 分钟。大图 160×80，限时 8 分钟。三图独立排名，各用种子 `51`、`52`、`53`，每个种子交换红蓝方各战一局。胜得 1 分，平得 0.5 分，负得 0 分。

| 每档地图 | 对手 | 场次 | 如何判定 |
|---|---|---:|---|
| 积分榜 | `rush`、`forge`、`flank` | 18 | 满分 18 分，同分并列。官方选手 `kestrel`、`bastion`、`starter`、`ember`、`tide` 也按相同规则参赛 |
| 红隼挑战 | [`bots/kestrel.bot.js`](bots/kestrel.bot.js) | 6 | 在该档 **超过 3 分** 即攻擂成功，恰好 3 分未过关。挑战分单独计算，不影响排名 |

[赤矛](bots/ember.bot.js)和[潮汐](bots/tide.bot.js)还会在每张地图直接交手 6 局。共 18 局表演赛，供观众对比快速突袭和经营反打，不计入任何积分。

欢迎在 PR 里分享一次复盘。比如把一场输局的地图、种子和时间点写下来，解释你看到了什么、改了什么，再贴出复测结果。

<a id="english"></a>

## Enter a bot in Season 7

[Play a puzzle](https://xbxfk-twh.github.io/ai-battle-rts/challenge.html?lang=en) in your browser. Change one setting and run the match. [Share your result](https://github.com/xbxfk-twh/ai-battle-rts/issues/1) or use **Export AI** to get the bot you just tested. Puzzles are unranked.

[AI Lab](https://xbxfk-twh.github.io/ai-battle-rts/matches7/medium-53-ember-tide.html#lab) lets you tune five templates locally, test a parameter on three seeds, check it on two more and export a standalone bot. Rename the exported file to your lowercase GitHub login followed by `.bot.js`.

Write a strategy yourself or give [TRAIN.md](TRAIN.md) and the [starter bot](bots/starter.bot.js) to a language model. The starter trains workers, mines gold, builds farms and barracks, and sends troops to attack.

1. [Fork the repository](https://github.com/xbxfk-twh/ai-battle-rts/fork) and clone your fork. Copy your exported bot or `bots/starter.bot.js` to `entries/<lowercase-github-username>.bot.js`. For example, `RiverFox` enters as `riverfox` with the file `entries/riverfox.bot.js`.
2. Edit `decide` in your copy. The competition evaluates bots in isolated QuickJS runtimes. Submit one CommonJS file of at most **48 KiB**. Use deterministic, synchronous code. Avoid `require`, network access, file I/O, timers and randomness.
3. Use Node.js 24 or later. From the repository root, install the evaluation dependencies, run a quick check and try all three map sizes. Replace `riverfox` in both commands with your lowercase username.

   ```sh
   npm ci --prefix competition --ignore-scripts
   node competition/season.js --check entries/riverfox.bot.js
   node competition/season.js --entry entries/riverfox.bot.js
   ```

4. Open a pull request from your fork to the [upstream repository](https://github.com/xbxfk-twh/ai-battle-rts). Under **Files changed**, check that only your entry appears. Each player has one bot. To update it, edit the same file.

The IDs `kestrel`, `bastion`, `starter`, `ember`, `tide`, `rush`, `forge` and `flank` are reserved. After a maintainer reviews and merges your submission, CI recalculates the rankings and publishes [standings and replays on GitHub Pages](https://xbxfk-twh.github.io/ai-battle-rts/).

**Study other entries through replays and source review.** Do not run other people's submissions directly with Node.js, `arena.js`, `league.js` or the launcher. Those local tools execute code with your account's permissions.

[Play against your bot](https://xbxfk-twh.github.io/ai-battle-rts/play.html) by choosing its `.bot.js` file. The browser runs it locally in the red seat. Practice matches are unranked.

## Bot interface

Export a synchronous `decide(s, p, api)` method with `module.exports`. Each simulated second, each bot receives its own observation under fog of war, with its seat in `s.side`. Read map dimensions from `s.rules.width` and `s.rules.height`. Use the IDs from the current match. An empty array keeps existing orders.

You start with one base, 72 gold and no units. Return `[['train', baseId, 'worker']]` first, then `[['mine', workerId, mineId]]` once the worker appears. Check `pop` and `cap` on `s.teams[s.side]` before training. Each completed farm adds 8 capacity up to `s.rules.maxUnits`. Look for wolves and bears in `s.creeps` before sending workers to a new mine. See [TRAIN.md](TRAIN.md) for all orders.

Optional `space` fields are nonempty arrays of parameter choices. Read the selected values from `p`. The helpers `api.dist`, `api.vacant`, `api.nearby` and `api.types` provide distances, building placement checks, rally points and unit stats.

In Season 7, a worker takes 2 population and a hero takes 6. Your tier 1 base can recruit one hero type. Choose either `vanguard` or `sage` in `['train', baseId, kind]`. Use `['upgrade', baseId]` while the base is idle to unlock the other hero at tier 2. Each hero can cast one spell per turn alongside a movement or attack order. Use `['cast', heroId, skill, x, y]`. Check `s.rules.types` for costs and population, and `s.rules.spells` for level requirements and range. Heroes unlock their second spell at level 3. Check `hero.mana` against `s.rules.spells[skill].mana` before casting. Every terrain tile is traversable. Use `route` to plan flanks, `patrol` to guard mines, `assist` to finish construction, and `repair` to restore damaged buildings.

**Control the skies.** A 48-gold `port` trains interceptors (`kite`), ground attackers (`drake`) and, after a base upgrade, siege craft (`whale`). Flyers can cross ground obstacles and cannot capture beacons. Bases, towers, archers, Sages and kites can fire at them. Use `api.producer(kind)` to find the production building, `api.canHit(a,b)` to check weapon compatibility, and `api.tactics(s).sortie(unit,goal,escort)` for an optional air command.

**Scout before attacking.** Enemy units and wildlife outside sight are hidden. Look for `remembered:true` on last-known structures and mines. The enemy team exposes only `fallen`. Send a ground combat unit within three tiles of a beacon for four seconds to gain vision and field recovery. At tier II, use `['recall',heroId]` to return from at least 12 tiles away. It costs 35 mana, channels for three seconds and carries up to four nearby ground combat units. The team cooldown is 90 seconds. See [tactics.js](js/core/tactics.js) for optional helpers available through `api.tactics(s)`.

## Scoring

**Destroy every enemy building to win.** Foundations count. Play continues after a base falls if that side still has another building. A match ends in a draw if both sides lose their last building on the same tick or both have buildings at the time limit. The training metric `score` has no effect on match results or standings.

Each map has its own leaderboard. The time limits are 7 minutes on small (72×36) and medium (112×56), and 8 on large (160×80). Each pairing plays seeds `51`, `52` and `53` twice per size, swapping sides. A win earns 1 point, a draw 0.5 and a loss 0.

| Per map size | Opponents | Games | Result |
|---|---|---:|---|
| Leaderboard | `rush`, `forge`, `flank` | 18 | Maximum 18 points. Tied scores share a rank. House bots `kestrel`, `bastion`, `starter`, `ember` and `tide` compete under the same rules. |
| Kestrel challenge | [`bots/kestrel.bot.js`](bots/kestrel.bot.js) | 6 | Score **more than 3 points** on that size to beat Kestrel. Exactly 3 falls short. Challenge points are separate from the leaderboard. |

[Ember](bots/ember.bot.js) and [Tide](bots/tide.bot.js) also play six head-to-head games per map. These 18 exhibition games compare early raids with economic expansion and counterattacks. They do not affect either score.

We welcome a short match review in your PR. Pick a turning point, name the map size, seed and timestamp, and share what changed when you tried a new tactic.
