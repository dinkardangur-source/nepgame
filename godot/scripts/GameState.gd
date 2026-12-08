extends Node

signal state_changed
signal selection_changed(entity_data: Dictionary)
signal kingdom_updated
signal march_started(march_data: Dictionary)
signal march_completed(march_data: Dictionary)
signal toast_emitted(message: String)
signal scene_mode_changed(mode: String)

var scene_mode: String = "world" # "world" or "kingdom"
var keep_level: int = 20
var player_name: String = "Lord Dangol"
var alliance_tag: String = "[GORK]"
var alliance_alias: String = "Royal Himalayan Mountain Guard"

var power: int = 245000
var gems: int = 1250
var hero_shards: int = 18
var training_speedups: int = 6

var resources: Dictionary = {
	"food": 48000,
	"wood": 42000,
	"stone": 31000,
	"iron": 18500,
	"gold": 24000,
	"crystal": 3200,
}

var troops: Dictionary = {
	"infantry": 1800,
	"archer": 1450,
	"cavalry": 1150,
}

var world_entities: Array[Dictionary] = []
var selected_entity_id: String = ""

# Inside Kingdom: 8 locked inner buildings + 20 buildable outer plots
var kingdom_plots: Array[Dictionary] = []
var selected_plot_id: String = ""
var build_queue: Array[Dictionary] = [] # {id, category, plot_id, duration, remaining}

# Active world marches: {id, target_id, target_name, action, from_pos, to_pos, progress, duration, returning}
var active_marches: Array[Dictionary] = []
var _next_uid: int = 1

const BUILDING_TEMPLATES: Dictionary = {
	"keep": {"name": "Royal Keep", "icon": "Keep", "power": 28000, "build_time": 0, "cost": {}},
	"dragon_altar": {"name": "Dragon Altar", "icon": "Altar", "power": 12000, "build_time": 0, "cost": {}},
	"barracks": {"name": "Barracks", "icon": "Barracks", "power": 4200, "build_time": 20.0, "cost": {"food": 800, "wood": 900, "stone": 700, "gold": 400}},
	"academy": {"name": "Royal Academy", "icon": "Academy", "power": 9800, "build_time": 0, "cost": {}},
	"treasury": {"name": "Treasury Vault", "icon": "Treasury", "power": 8400, "build_time": 0, "cost": {}},
	"war_forge": {"name": "War Forge", "icon": "Forge", "power": 9100, "build_time": 0, "cost": {}},
	"alliance_hall": {"name": "Alliance Hall", "icon": "Alliance", "power": 10500, "build_time": 0, "cost": {}},
	"watch_tower": {"name": "Watch Tower", "icon": "Tower", "power": 7800, "build_time": 0, "cost": {}},
	"food_farm": {"name": "Farm Food", "icon": "Farm", "power": 1800, "build_time": 12.0, "cost": {"wood": 500, "stone": 300}},
	"lumber_mill": {"name": "Lumber Mill", "icon": "Lumber", "power": 2100, "build_time": 14.0, "cost": {"food": 500, "stone": 350}},
	"stone_quarry": {"name": "Stone Quarry", "icon": "Quarry", "power": 2400, "build_time": 16.0, "cost": {"food": 550, "wood": 650}},
	"gold_mine": {"name": "Gold Mine", "icon": "Gold", "power": 3000, "build_time": 18.0, "cost": {"food": 600, "wood": 700, "stone": 600}},
}

func _ready() -> void:
	_init_world_entities()
	_init_kingdom_plots()
	recalculate_power()

func _process(delta: float) -> void:
	_tick_construction_queue(delta)
	_tick_marches(delta)

func set_scene_mode(mode: String) -> void:
	if mode != "world" and mode != "kingdom":
		return
	if scene_mode == mode:
		return
	scene_mode = mode
	scene_mode_changed.emit(scene_mode)
	state_changed.emit()

func toggle_scene_mode() -> void:
	set_scene_mode("kingdom" if scene_mode == "world" else "world")

func should_hide_selection_circle(entity: Dictionary) -> bool:
	var cat: String = str(entity.get("category", ""))
	if cat == "monster":
		return true
	if cat == "resource":
		var sub: String = str(entity.get("subtype", "")).to_lower()
		if sub in ["farm", "food", "wood", "stone", "gold"]:
			return true
	return false

func should_hide_plot_circle(plot: Dictionary) -> bool:
	var bldg = plot.get("building", null)
	if bldg == null or typeof(bldg) != TYPE_DICTIONARY:
		return false
	var cat: String = str(bldg.get("category", ""))
	return cat in ["food_farm", "lumber_mill", "stone_quarry", "gold_mine"]

func select_entity(entity_id: String) -> void:
	selected_entity_id = entity_id
	var ent := get_entity_by_id(entity_id)
	selection_changed.emit(ent)

func clear_selection() -> void:
	selected_entity_id = ""
	selection_changed.emit({})

func get_entity_by_id(entity_id: String) -> Dictionary:
	for ent in world_entities:
		if ent["id"] == entity_id:
			return ent
	return {}

func get_my_castle() -> Dictionary:
	return get_entity_by_id("my-castle")

func dispatch_march(entity_id: String, action: String) -> void:
	var target := get_entity_by_id(entity_id)
	if target.is_empty():
		return
	var castle := get_my_castle()
	var from_pos: Vector3 = castle.get("position", Vector3.ZERO)
	var to_pos: Vector3 = target.get("position", Vector3.ZERO)
	var dist := from_pos.distance_to(to_pos)
	var duration := clampf(dist / 22.0, 2.5, 9.0)

	_next_uid += 1
	var march := {
		"id": "march_%d" % _next_uid,
		"target_id": entity_id,
		"target_name": target["name"],
		"action": action,
		"from_pos": from_pos,
		"to_pos": to_pos,
		"progress": 0.0,
		"duration": duration,
		"returning": false,
	}
	active_marches.append(march)
	march_started.emit(march)
	toast_emitted.emit("March dispatched to %s (%s)!" % [target["name"], action.to_upper()])
	state_changed.emit()

func train_troops(unit_type: String, count: int) -> void:
	if not troops.has(unit_type) or count <= 0:
		return
	var food_cost := count * 2
	var wood_cost := count * 1
	if resources["food"] < food_cost or resources["wood"] < wood_cost:
		toast_emitted.emit("Not enough Food or Wood to train %d %s." % [count, unit_type.capitalize()])
		return
	resources["food"] -= food_cost
	resources["wood"] -= wood_cost
	troops[unit_type] += count
	recalculate_power()
	toast_emitted.emit("Trained +%d %s!" % [count, unit_type.capitalize()])
	state_changed.emit()

func queue_building(category: String, preferred_plot_id: String = "") -> bool:
	if not BUILDING_TEMPLATES.has(category):
		return false
	var tpl: Dictionary = BUILDING_TEMPLATES[category]
	var cost: Dictionary = tpl.get("cost", {})
	for k in cost.keys():
		if resources.get(k, 0) < cost[k]:
			toast_emitted.emit("Insufficient %s to build %s." % [k.capitalize(), tpl["name"]])
			return false

	var target_plot: Dictionary = {}
	if preferred_plot_id != "":
		for p in kingdom_plots:
			if p["plot_id"] == preferred_plot_id and not p["locked"] and p["building"] == null and not _is_plot_queued(p["plot_id"]):
				target_plot = p
				break

	if target_plot.is_empty():
		for p in kingdom_plots:
			if not p["locked"] and p["building"] == null and not _is_plot_queued(p["plot_id"]):
				target_plot = p
				break

	if target_plot.is_empty():
		toast_emitted.emit("All 20 outer gate slots are occupied or queued!")
		return false

	for k in cost.keys():
		resources[k] -= cost[k]

	_next_uid += 1
	var item := {
		"id": "bld_q_%d" % _next_uid,
		"category": category,
		"name": tpl["name"],
		"plot_id": target_plot["plot_id"],
		"duration": float(tpl["build_time"]),
		"remaining": float(tpl["build_time"]),
	}
	build_queue.append(item)
	toast_emitted.emit("Queued %s on %s (%ds)" % [tpl["name"], target_plot["plot_id"], int(tpl["build_time"])])
	kingdom_updated.emit()
	state_changed.emit()
	return true

func auto_merge_all() -> int:
	var merged_total: int = 0
	var found := true
	while found:
		found = false
		for i in range(kingdom_plots.size()):
			var pa: Dictionary = kingdom_plots[i]
			if pa["locked"] or pa["building"] == null:
				continue
			var ba: Dictionary = pa["building"]
			if ba["level"] >= 10:
				continue
			for j in range(i + 1, kingdom_plots.size()):
				var pb: Dictionary = kingdom_plots[j]
				if pb["locked"] or pb["building"] == null:
					continue
				var bb: Dictionary = pb["building"]
				if bb["category"] == ba["category"] and bb["level"] == ba["level"]:
					ba["level"] += 1
					ba["power"] = int(BUILDING_TEMPLATES[ba["category"]]["power"] * ba["level"] * 1.45)
					pb["building"] = null
					merged_total += 1
					found = true
					break
			if found:
				break
	if merged_total > 0:
		recalculate_power()
		toast_emitted.emit("Auto-Merged %d building pairs!" % merged_total)
		kingdom_updated.emit()
		state_changed.emit()
	else:
		toast_emitted.emit("No matching outer building pairs to merge.")
	return merged_total

func upgrade_keep() -> void:
	var wood_cost := keep_level * 450
	var stone_cost := keep_level * 400
	if resources["wood"] < wood_cost or resources["stone"] < stone_cost:
		toast_emitted.emit("Need %d Wood & %d Stone to upgrade Royal Keep." % [wood_cost, stone_cost])
		return
	resources["wood"] -= wood_cost
	resources["stone"] -= stone_cost
	keep_level += 1
	for p in kingdom_plots:
		if p["plot_id"] == "keep" and p["building"] != null:
			p["building"]["level"] = keep_level
			p["building"]["power"] = 28000 + keep_level * 3500
	recalculate_power()
	toast_emitted.emit("Royal Keep upgraded to Lv.%d!" % keep_level)
	kingdom_updated.emit()
	state_changed.emit()

func select_kingdom_plot(plot_id: String) -> void:
	selected_plot_id = plot_id
	kingdom_updated.emit()

func get_selected_plot() -> Dictionary:
	for p in kingdom_plots:
		if p["plot_id"] == selected_plot_id:
			return p
	return {}

func recalculate_power() -> void:
	var bldg_power := 0
	for p in kingdom_plots:
		if p["building"] != null:
			bldg_power += int(p["building"].get("power", 0))
	var troop_power := troops["infantry"] * 25 + troops["archer"] * 28 + troops["cavalry"] * 35
	power = 65000 + bldg_power + troop_power

func _is_plot_queued(plot_id: String) -> bool:
	for item in build_queue:
		if item["plot_id"] == plot_id:
			return true
	return false

func _tick_construction_queue(delta: float) -> void:
	if build_queue.is_empty():
		return
	var active: Dictionary = build_queue[0]
	active["remaining"] = maxf(0.0, float(active["remaining"]) - delta)
	if active["remaining"] <= 0.0:
		var completed: Dictionary = build_queue.pop_front()
		var cat: String = completed["category"]
		var tpl: Dictionary = BUILDING_TEMPLATES[cat]
		for p in kingdom_plots:
			if p["plot_id"] == completed["plot_id"]:
				p["building"] = {
					"category": cat,
					"name": tpl["name"],
					"level": 1,
					"power": tpl["power"],
				}
				break
		recalculate_power()
		toast_emitted.emit("%s completed on %s!" % [tpl["name"], completed["plot_id"]])
		kingdom_updated.emit()
		state_changed.emit()

func _tick_marches(delta: float) -> void:
	if active_marches.is_empty():
		return
	var finished_indices: Array[int] = []
	for i in range(active_marches.size()):
		var m: Dictionary = active_marches[i]
		m["progress"] += delta / float(m["duration"])
		if m["progress"] >= 1.0:
			if not m["returning"]:
				m["returning"] = true
				m["progress"] = 0.0
				_resolve_march_arrival(m)
			else:
				finished_indices.append(i)
	for i in range(finished_indices.size() - 1, -1, -1):
		var idx := finished_indices[i]
		var done_m: Dictionary = active_marches[idx]
		active_marches.remove_at(idx)
		march_completed.emit(done_m)
		state_changed.emit()

func _resolve_march_arrival(march: Dictionary) -> void:
	var ent := get_entity_by_id(march["target_id"])
	if ent.is_empty():
		return
	var cat: String = ent["category"]
	if cat == "resource":
		var sub: String = ent["subtype"]
		var gain := 1200 + int(ent["level"]) * 350
		var res_key := "food" if sub == "farm" else sub
		if resources.has(res_key):
			resources[res_key] += gain
		ent["yield_amount"] = maxi(0, int(ent.get("yield_amount", 5000)) - gain)
		toast_emitted.emit("Gathered +%d %s from %s!" % [gain, res_key.capitalize(), ent["name"]])
	elif cat == "monster":
		var dmg := troops["infantry"] * 2 + troops["archer"] * 3 + troops["cavalry"] * 3
		ent["hp"] = maxi(0, int(ent.get("hp", 2000)) - dmg)
		var gem_reward := 35 + int(ent["level"]) * 18
		var shard_reward := 1 if int(ent["level"]) >= 3 else 0
		var speedup_reward := 1
		gems += gem_reward
		hero_shards += shard_reward
		training_speedups += speedup_reward
		if ent["hp"] <= 0:
			ent["defeated"] = true
			toast_emitted.emit("Victory vs %s! +%d Gems, +%d Speedup%s" % [
				ent["name"], gem_reward, speedup_reward,
				(", +%d Hero Shards" % shard_reward if shard_reward > 0 else "")
			])
		else:
			toast_emitted.emit("Struck %s for %d DMG! +%d Gems" % [ent["name"], dmg, gem_reward])
	elif cat == "building":
		gems += 40
		resources["gold"] += 900
		toast_emitted.emit("Expedition returned from %s (+900 Gold, +40 Gems)!" % ent["name"])
	state_changed.emit()

func _init_world_entities() -> void:
	world_entities.clear()
	# Scale: 1 Godot unit = ~10 world units so the 320x320 arena feels crisp and expansive
	world_entities.append({
		"id": "my-castle",
		"name": "My Castle (Lord Dangol)",
		"category": "building",
		"subtype": "my_castle",
		"level": keep_level,
		"position": Vector3(0.0, 0.0, 0.0),
		"radius": 6.5,
		"hp": 100000,
		"max_hp": 100000,
		"description": "Royal Command Citadel of [GORK]. Click to enter Inside Kingdom.",
		"actions": ["enter", "scout"],
	})
	world_entities.append({
		"id": "the-congress",
		"name": "The Congress",
		"category": "building",
		"subtype": "congress",
		"level": 30,
		"position": Vector3(18.0, 0.0, -28.0),
		"radius": 7.5,
		"hp": 250000,
		"max_hp": 250000,
		"description": "Supreme Continental Citadel towering above the Himalayan heartland.",
		"actions": ["rally", "scout"],
	})
	world_entities.append({
		"id": "shrine_a_1",
		"name": "Crystal Shrine Alpha",
		"category": "building",
		"subtype": "shrine",
		"level": 12,
		"position": Vector3(-34.0, 0.0, -32.0),
		"radius": 5.0,
		"hp": 90000,
		"max_hp": 90000,
		"description": "Class-A Crystal Shrine granting +15% Legion Attack.",
		"actions": ["attack", "rally", "scout"],
	})
	world_entities.append({
		"id": "enemy-castle-1",
		"name": "Crimson Khan Citadel",
		"category": "building",
		"subtype": "enemy_castle",
		"level": 18,
		"position": Vector3(52.0, 0.0, 34.0),
		"radius": 6.0,
		"hp": 172000,
		"max_hp": 172000,
		"description": "Rival [CRIM] Crimson Iron Peak Horde stronghold.",
		"actions": ["attack", "rally", "scout"],
	})

	# Resource Nodes (Farm Food, Lumber, Stone Quarry, Gold Mine, Crystal)
	var res_defs := [
		{"id": "res_farm_1", "name": "Imperial Terraced Farmstead", "subtype": "farm", "level": 3, "pos": Vector3(20.0, 0.0, 14.0), "yield": 12000},
		{"id": "res_wood_1", "name": "Cedar Sawmill & Lumber Camp", "subtype": "wood", "level": 3, "pos": Vector3(-22.0, 0.0, 14.0), "yield": 12000},
		{"id": "res_stone_1", "name": "Royal Granite Stone Quarry", "subtype": "stone", "level": 3, "pos": Vector3(-22.0, 0.0, -16.0), "yield": 8000},
		{"id": "res_gold_1", "name": "Crown Aurum Gold Mine", "subtype": "gold", "level": 4, "pos": Vector3(22.0, 0.0, -14.0), "yield": 15000},
		{"id": "res_crystal_1", "name": "Skyshard Crystal Vein", "subtype": "crystal", "level": 5, "pos": Vector3(-42.0, 0.0, 6.0), "yield": 3200},
		{"id": "res_farm_2", "name": "Highland Millet Terraces", "subtype": "farm", "level": 4, "pos": Vector3(38.0, 0.0, -24.0), "yield": 18000},
		{"id": "res_wood_2", "name": "Deep Pine Timber Grove", "subtype": "wood", "level": 4, "pos": Vector3(-36.0, 0.0, 36.0), "yield": 18000},
	]
	for r in res_defs:
		world_entities.append({
			"id": r["id"],
			"name": r["name"],
			"category": "resource",
			"subtype": r["subtype"],
			"level": r["level"],
			"position": r["pos"],
			"radius": 3.5,
			"yield_amount": r["yield"],
			"max_yield": r["yield"],
			"description": "Lv.%d %s deposit ready for legion gathering." % [r["level"], r["name"]],
			"actions": ["mine", "scout"],
		})

	# Monsters (including Wild Rabbit, Timber Wolf, Grizzly Bear, Goblin, Skeleton, Orc, Death Knight, Drago)
	var mon_defs := [
		{"id": "m_rabbit_1", "name": "Wild Rabbit", "subtype": "rabbit", "level": 1, "pos": Vector3(-12.0, 0.0, 22.0), "hp": 2000, "radius": 2.4},
		{"id": "m_rabbit_2", "name": "Meadow Hare", "subtype": "rabbit", "level": 1, "pos": Vector3(14.0, 0.0, 26.0), "hp": 2000, "radius": 2.4},
		{"id": "m_wolf_1", "name": "Timber Wolf", "subtype": "wolf", "level": 2, "pos": Vector3(-16.0, 0.0, -30.0), "hp": 4000, "radius": 2.8},
		{"id": "m_wolf_2", "name": "Dire Wolf", "subtype": "wolf", "level": 3, "pos": Vector3(30.0, 0.0, 24.0), "hp": 7000, "radius": 3.0},
		{"id": "m_bear_1", "name": "Himalayan Black Bear", "subtype": "bear", "level": 4, "pos": Vector3(-32.0, 0.0, -6.0), "hp": 12000, "radius": 3.4},
		{"id": "m_bear_2", "name": "Alpha Grizzly Bear", "subtype": "bear", "level": 5, "pos": Vector3(36.0, 0.0, 2.0), "hp": 20000, "radius": 3.6},
		{"id": "m_goblin_1", "name": "Golden Goblin", "subtype": "goblin", "level": 4, "pos": Vector3(16.0, 0.0, -34.0), "hp": 12000, "radius": 3.2},
		{"id": "m_skeleton_1", "name": "Skeleton Knight", "subtype": "skeleton", "level": 2, "pos": Vector3(-10.0, 0.0, -18.0), "hp": 4000, "radius": 3.0},
		{"id": "m_orc_1", "name": "Orc Marauder", "subtype": "orc", "level": 3, "pos": Vector3(12.0, 0.0, 38.0), "hp": 7000, "radius": 3.3},
		{"id": "m_dk_1", "name": "Death Knight", "subtype": "death_knight", "level": 6, "pos": Vector3(-48.0, 0.0, -24.0), "hp": 32000, "radius": 3.8},
		{"id": "m_drago_1", "name": "Drago World Boss", "subtype": "boss", "level": 10, "pos": Vector3(48.0, 0.0, -44.0), "hp": 160000, "radius": 4.8},
	]
	for m in mon_defs:
		world_entities.append({
			"id": m["id"],
			"name": m["name"],
			"category": "monster",
			"subtype": m["subtype"],
			"level": m["level"],
			"position": m["pos"],
			"radius": m["radius"],
			"hp": m["hp"],
			"max_hp": m["hp"],
			"defeated": false,
			"description": "Lv.%d %s roaming the realm. Rewards Gems, Hero Shards & Speedups!" % [m["level"], m["name"]],
			"actions": ["attack", "rally", "scout"],
		})

func _init_kingdom_plots() -> void:
	kingdom_plots.clear()
	# 8 Locked Inner Courtyard Fortifications matching reference image layout
	var inner_specs := [
		{"plot_id": "keep", "cat": "keep", "pos": Vector3(0.0, 0.0, -14.0), "level": keep_level},
		{"plot_id": "dragon_altar", "cat": "dragon_altar", "pos": Vector3(-16.0, 0.0, -12.0), "level": 12},
		{"plot_id": "barracks", "cat": "barracks", "pos": Vector3(16.0, 0.0, -12.0), "level": 14},
		{"plot_id": "academy", "cat": "academy", "pos": Vector3(-17.0, 0.0, -1.0), "level": 13},
		{"plot_id": "treasury", "cat": "treasury", "pos": Vector3(17.0, 0.0, -1.0), "level": 11},
		{"plot_id": "war_forge", "cat": "war_forge", "pos": Vector3(-14.0, 0.0, 9.0), "level": 12},
		{"plot_id": "alliance_hall", "cat": "alliance_hall", "pos": Vector3(14.0, 0.0, 9.0), "level": 15},
		{"plot_id": "watch_tower", "cat": "watch_tower", "pos": Vector3(0.0, 0.0, 14.0), "level": 14},
	]
	for s in inner_specs:
		var tpl: Dictionary = BUILDING_TEMPLATES[s["cat"]]
		kingdom_plots.append({
			"plot_id": s["plot_id"],
			"zone": "inner",
			"locked": true,
			"position": s["pos"],
			"building": {
				"category": s["cat"],
				"name": tpl["name"],
				"level": s["level"],
				"power": tpl["power"],
			},
		})

	# 20 Buildable Outer Plots arranged in two organized rows outside the South Gate moat bridge
	var starter_cats := ["food_farm", "lumber_mill", "stone_quarry", "gold_mine", "barracks", "food_farm"]
	for i in range(20):
		var row := 0 if i < 10 else 1
		var col := i % 10
		var x := -27.0 + col * 6.0
		var z := 28.0 + row * 7.5
		var bldg = null
		if i < starter_cats.size():
			var cat: String = starter_cats[i]
			bldg = {
				"category": cat,
				"name": BUILDING_TEMPLATES[cat]["name"],
				"level": 1,
				"power": BUILDING_TEMPLATES[cat]["power"],
			}
		kingdom_plots.append({
			"plot_id": "outer_%d" % (i + 1),
			"zone": "outer_south",
			"locked": false,
			"position": Vector3(x, 0.0, z),
			"building": bldg,
		})
