extends Node3D

signal object_picked(collider: Node3D)

@export var move_speed: float = 42.0
@export var min_zoom: float = 22.0
@export var max_zoom: float = 95.0

@onready var yaw_pivot: Node3D = $YawPivot
@onready var pitch_pivot: Node3D = $YawPivot/PitchPivot
@onready var camera: Camera3D = $YawPivot/PitchPivot/Camera3D

var target_position: Vector3 = Vector3.ZERO
var target_yaw: float = 0.0
var target_zoom: float = 48.0

var _is_dragging: bool = false
var _is_rotating: bool = false
var _drag_distance: float = 0.0
var _press_pos: Vector2 = Vector2.ZERO
var _last_mouse_pos: Vector2 = Vector2.ZERO
var _is_kingdom_mode: bool = false

func _ready() -> void:
	yaw_pivot.rotation.y = target_yaw
	pitch_pivot.rotation.x = deg_to_rad(-48.0)
	camera.position = Vector3(0.0, 0.0, target_zoom)

func set_kingdom_mode(enabled: bool) -> void:
	_is_kingdom_mode = enabled
	if enabled:
		target_position = Vector3(0.0, 0.0, 12.0)
		target_zoom = 52.0
		target_yaw = 0.0
	else:
		target_position = Vector3.ZERO
		target_zoom = 48.0

func focus_on(world_pos: Vector3) -> void:
	target_position = Vector3(world_pos.x, 0.0, world_pos.z)

func adjust_zoom(delta_zoom: float) -> void:
	target_zoom = clampf(target_zoom + delta_zoom, min_zoom, max_zoom)

func reset_north() -> void:
	target_yaw = 0.0

func _process(delta: float) -> void:
	var pan_vec := Vector2.ZERO
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT):
		pan_vec.x -= 1.0
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT):
		pan_vec.x += 1.0
	if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP):
		pan_vec.y -= 1.0
	if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN):
		pan_vec.y += 1.0

	if pan_vec.length_squared() > 0.0:
		pan_vec = pan_vec.normalized()
		var rotated := pan_vec.rotated(-yaw_pivot.rotation.y)
		target_position.x += rotated.x * move_speed * delta
		target_position.z += rotated.y * move_speed * delta
		_clamp_target()

	if Input.is_key_pressed(KEY_Q):
		target_yaw += 1.3 * delta
	if Input.is_key_pressed(KEY_E):
		target_yaw -= 1.3 * delta

	position = position.lerp(target_position, minf(1.0, delta * 9.0))
	yaw_pivot.rotation.y = lerp_angle(yaw_pivot.rotation.y, target_yaw, minf(1.0, delta * 10.0))
	camera.position.z = lerpf(camera.position.z, target_zoom, minf(1.0, delta * 10.0))

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_WHEEL_UP and mb.pressed:
			adjust_zoom(-4.5)
		elif mb.button_index == MOUSE_BUTTON_WHEEL_DOWN and mb.pressed:
			adjust_zoom(4.5)
		elif mb.button_index == MOUSE_BUTTON_LEFT:
			if mb.pressed:
				_is_dragging = true
				_drag_distance = 0.0
				_press_pos = mb.position
				_last_mouse_pos = mb.position
			else:
				if _is_dragging and _drag_distance < 8.0:
					_pick_at_screen_pos(mb.position)
				_is_dragging = false
		elif mb.button_index == MOUSE_BUTTON_RIGHT:
			_is_rotating = mb.pressed
			_last_mouse_pos = mb.position

	elif event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		if _is_dragging:
			var delta_px := mm.position - _last_mouse_pos
			_drag_distance += delta_px.length()
			_last_mouse_pos = mm.position
			var pan_scale := target_zoom * 0.0022
			var move_local := Vector2(-delta_px.x, -delta_px.y) * pan_scale
			var move_world := move_local.rotated(-yaw_pivot.rotation.y)
			target_position.x += move_world.x
			target_position.z += move_world.y
			_clamp_target()
		elif _is_rotating:
			var delta_x := mm.position.x - _last_mouse_pos.x
			_last_mouse_pos = mm.position
			target_yaw -= delta_x * 0.006

func _clamp_target() -> void:
	var lim := 45.0 if _is_kingdom_mode else 90.0
	target_position.x = clampf(target_position.x, -lim, lim)
	target_position.z = clampf(target_position.z, -lim, lim)

func _pick_at_screen_pos(screen_pos: Vector2) -> void:
	if camera == null:
		return
	var origin := camera.project_ray_origin(screen_pos)
	var dir := camera.project_ray_normal(screen_pos)
	var space_state := get_world_3d().direct_space_state
	var query := PhysicsRayQueryParameters3D.create(origin, origin + dir * 320.0)
	query.collide_with_areas = true
	query.collide_with_bodies = true
	var hit := space_state.intersect_ray(query)
	if not hit.is_empty() and hit.has("collider"):
		var col := hit.get("collider") as Node3D
		object_picked.emit(col)
	else:
		object_picked.emit(null)
