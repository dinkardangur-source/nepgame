extends Node3D

@onready var camera_rig: Node3D = $CameraRig
@onready var world_map_3d: Node3D = $WorldMap3D
@onready var inside_kingdom_3d: Node3D = $InsideKingdom3D
@onready var game_hud: CanvasLayer = $GameHUD

func _ready() -> void:
	camera_rig.object_picked.connect(_on_object_picked)
	game_hud.focus_world_pos.connect(_on_focus_world_pos)
	GameState.scene_mode_changed.connect(_on_scene_mode_changed)
	_on_scene_mode_changed(GameState.scene_mode)

func _on_object_picked(collider: Node3D) -> void:
	if collider == null:
		if GameState.scene_mode == "world":
			GameState.clear_selection()
		else:
			GameState.select_kingdom_plot("")
		return

	if GameState.scene_mode == "world":
		if collider.has_meta("entity_id"):
			var eid: String = str(collider.get_meta("entity_id"))
			GameState.select_entity(eid)
			var ent := GameState.get_entity_by_id(eid)
			if not ent.is_empty():
				camera_rig.focus_on(ent["position"])
				if eid == "my-castle":
					GameState.set_scene_mode("kingdom")
	else:
		if collider.has_meta("plot_id"):
			var pid: String = str(collider.get_meta("plot_id"))
			GameState.select_kingdom_plot(pid)

func _on_focus_world_pos(pos: Vector3) -> void:
	camera_rig.focus_on(pos)

func _on_scene_mode_changed(mode: String) -> void:
	var is_kingdom := mode == "kingdom"
	world_map_3d.visible = not is_kingdom
	inside_kingdom_3d.visible = is_kingdom
	camera_rig.set_kingdom_mode(is_kingdom)
