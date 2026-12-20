"""采矿、建兵营，集结四名士兵后向敌方主城进军。"""
import json
import sys


def barracks_site(state, base):
    """在主城前方找一块空地，留出采矿通道。"""
    terrain = state["terrain"]
    front = base["x"] + (5 if base["side"] == 0 else -5)
    occupied = state["buildings"] + state["mines"]
    sites = []
    for y in range(1, len(terrain) - 1):
        for x in range(max(1, front - 4), min(len(terrain[y]) - 1, front + 5)):
            if any(row[x-1:x+2] != "..." for row in terrain[y-1:y+2]):
                continue
            if any(max(abs(x-b["x"]), abs(y-b["y"])) <= 3 for b in occupied):
                continue
            if any(max(abs(x-u["x"]), abs(y-u["y"])) <= 1 for u in state["units"]):
                continue
            sites.append((abs(x-front) + abs(y-base["y"]), x, y))
    return min(sites)[1:] if sites else None


def decide(state, types):
    side = state["side"]
    gold = state["teams"][side]["gold"]
    bases = {b["side"]: b for b in state["buildings"] if b["kind"] == "base"}
    base, enemy = bases[side], bases[1-side]
    halls = [b for b in state["buildings"] if b["side"] == side and b["kind"] == "barracks"]
    units = [u for u in state["units"] if u["side"] == side]
    workers = [u for u in units if u["kind"] == "worker"]
    army = [u for u in units if u["kind"] != "worker"]
    orders = []

    # 正在赶往工地或施工的工人不接受采矿任务。
    free = [u for u in workers if u["order"][0] not in ("place", "build")]
    if not halls and free and len(free) == len(workers):
        site = barracks_site(state, base)
        if site:
            orders.append(["build", free.pop()["id"], "barracks", *site])

    mines = [m for m in state["mines"] if m["gold"] > 0]
    if mines:
        mine = min(mines, key=lambda m: abs(base["x"]-m["x"]) + abs(base["y"]-m["y"]))
        for worker in free:
            if worker["order"] != ["mine", mine["id"]]:
                orders.append(["mine", worker["id"], mine["id"]])

    # 留出建兵营的钱，随后补到五名工人，步兵和弓手混编。
    if halls and len(workers) < 5 and base["training"] is None and gold >= types["worker"]["cost"]:
        orders.append(["train", base["id"], "worker"])
        gold -= types["worker"]["cost"]
    for hall in halls:
        kind = "bow" if 3 * sum(u["kind"] == "bow" for u in army) < len(army) else "guard"
        if not hall["left"] and hall["training"] is None and gold >= types[kind]["cost"]:
            orders.append(["train", hall["id"], kind])
            gold -= types[kind]["cost"]

    ready = [u for u in army if u["order"][0] == "hold"]
    if len(ready) >= 4:
        for unit in ready:
            orders.append(["march", unit["id"], enemy["x"], enemy["y"]])
    return orders


for line in sys.stdin.buffer:
    state = json.loads(line)
    if "rules" in state:
        types = state["rules"]["types"]
    print(json.dumps(decide(state, types)), flush=True)
