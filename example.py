"""训练工人、建设农舍与兵营，集结四名士兵后逐个摧毁敌方建筑。"""
import json
import sys


def barracks_site(state, base):
    """在主城前方找一块空地，留出采矿通道。"""
    terrain = state["terrain"]
    front = base["x"] + (5 if base["side"] == 0 else -5)
    occupied = state["buildings"] + state["mines"] + state.get("beacons", [])
    sites = []
    for y in range(1, len(terrain) - 1):
        for x in range(max(1, front - 4), min(len(terrain[y]) - 1, front + 5)):
            if not state.get("openField") and any(row[x-1:x+2] != "..." for row in terrain[y-1:y+2]):
                continue
            if any(max(abs(x-b["x"]), abs(y-b["y"])) <= 3 for b in occupied):
                continue
            if any(max(abs(x-u["x"]), abs(y-u["y"])) <= 1 for u in state["units"] + state["creeps"]):
                continue
            sites.append((abs(x-front) + abs(y-base["y"]), x, y))
    return min(sites)[1:] if sites else None


def decide(state, rules):
    types = rules["types"]
    side = state["side"]
    team = state["teams"][side]
    gold, slots = team["gold"], team["cap"] - team["pop"]
    own = [b for b in state["buildings"] if b["side"] == side]
    base = own[0]
    enemy = next(b for b in state["buildings"] if b["side"] != side)
    halls = [b for b in state["buildings"] if b["side"] == side and b["kind"] == "barracks"]
    units = [u for u in state["units"] if u["side"] == side]
    workers = [u for u in units if u["kind"] == "worker"]
    army = [u for u in units if u["kind"] != "worker"]
    orders = []
    if (base["kind"] == "base" and len(workers) < 5 and not base["training"]
            and slots >= types["worker"]["pop"] and gold >= types["worker"]["cost"]):
        orders.append(["train", base["id"], "worker"])
        gold -= types["worker"]["cost"]
        slots -= types["worker"]["pop"]

    # 正在赶往工地或施工的工人不接受采矿任务。
    free = [u for u in workers if u["order"][0] not in ("place", "build")]
    if free and len(free) == len(workers) and (not halls or (slots <= 4 and team["cap"] < rules["maxUnits"])):
        kind = "farm" if halls else "barracks"
        site = barracks_site(state, base)
        if site and gold >= types[kind]["cost"]:
            orders.append(["build", free.pop()["id"], kind, *site])
            gold -= types[kind]["cost"]

    mines = [m for m in state["mines"] if m["gold"] > 0]
    if mines:
        mine = min(mines, key=lambda m: abs(base["x"]-m["x"]) + abs(base["y"]-m["y"]))
        for worker in free:
            if worker["order"] != ["mine", mine["id"]]:
                orders.append(["mine", worker["id"], mine["id"]])

    for hall in halls:
        kind = "bow" if 3 * sum(u["kind"] == "bow" for u in army) < len(army) else "guard"
        if not hall["left"] and hall["training"] is None and slots >= types[kind]["pop"] and gold >= types[kind]["cost"]:
            orders.append(["train", hall["id"], kind])
            gold -= types[kind]["cost"]
            slots -= types[kind]["pop"]

    ready = [u for u in army if u["order"][0] == "hold"]
    if len(ready) >= 4 or enemy["kind"] != "base":
        for unit in (ready if enemy["kind"] == "base" else army):
            orders.append(["march", unit["id"], enemy["x"], enemy["y"]])
    return orders


for line in sys.stdin.buffer:
    state = json.loads(line)
    if "rules" in state:
        rules = state["rules"]
    print(json.dumps(decide(state, rules)), flush=True)
