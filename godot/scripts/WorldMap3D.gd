extends Node3D

var entity_nodes: Dictionary = {}
var monster_bodies: Dictionary = {}
var crystal_spinners: Array[Node3D] = []
var march_nodes: Dictionary = {}
var selection_ring: MeshInstance3D

var _elapsed: float = 0.0

func _ready() -> void:
	_build_terrain()
	_build_selection_ring()
	_rebuild_entities()
	GameState.selection_changed.connect(_on_selection_changed)
	GameState.state_changed.connect(_sync_entity_labels)

func _process(delta: float) -> void:
	_elapsed += delta
	for sp in crystal_spinners:
		if is_instance_valid(sp):
			sp.rotation.y += delta * 1.1
			sp.position.y = float(sp.get_meta("base_y", 5.5)) + sin(_elapsed * 2.2) * 0.35

	# Subtle idle hop/breath for Bear, Wolf, Rabbit and Monsters
	for eid in monster_bodies.keys():
		var node: Node3D = monster_bodies[eid]
		if not is_instance_valid(node):
			continue
		var sub: String = str(node.get_meta("subtype", ""))
		var phase := float(eid.hash() % 100) * 0.1
		if sub == "rabbit":
			var hop := maxf(0.0, sin(_elapsed * 4.5 + phase))
			node.position.y = hop * 0.45
		else:
			var breath := 1.0 + sin(_elapsed * 2.4 + phase) * 0.035
			node.scale = Vector3(1.0, breath, 1.0)

	_sync_marches()

func _build_terrain() -> void:
	# Lush Himalayan continent ground plane
	var ground := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(220.0, 220.0)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.18, 0.38, 0.19)
	mat.roughness = 0.92
	plane.material = mat
	ground.mesh = plane
	add_child(ground)

	# Nile River winding strip on east flank
	var river := MeshInstance3D.new()
	var river_mesh := BoxMesh.new()
	river_mesh.size = Vector3(6.5, 0.12, 220.0)
	var river_mat := StandardMaterial3D.new()
	river_mat.albedo_color = Color(0.11, 0.44, 0.68)
	river_mat.roughness = 0.18
	river_mat.metallic = 0.15
	river_mesh.material = river_mat
	river.mesh = river_mesh
	river.position = Vector3(26.0, 0.04, 0.0)
	add_child(river)

	# Stone highway bridge over river
	var bridge := MeshInstance3D.new()
	var br_mesh := BoxMesh.new()
	br_mesh.size = Vector3(9.0, 0.35, 3.6)
	var br_mat := StandardMaterial3D.new()
	br_mat.albedo_color = Color(0.65, 0.62, 0.56)
	br_mesh.material = br_mat
	bridge.mesh = br_mesh
	bridge.position = Vector3(26.0, 0.2, 0.0)
	add_child(bridge)

	# Crossroad dirt paths around My Castle
	var road_mat := StandardMaterial3D.new()
	road_mat.albedo_color = Color(0.45, 0.38, 0.27)
	road_mat.roughness = 0.96
	for rot_y in [0.0, PI * 0.5]:
		var road := MeshInstance3D.new()
		var r_mesh := BoxMesh.new()
		r_mesh.size = Vector3(2.8, 0.05, 160.0)
		r_mesh.material = road_mat
		road.mesh = r_mesh
		road.position = Vector3(0.0, 0.03, 0.0)
		road.rotation.y = rot_y
		add_child(road)

	# Scenic Himalayan cedar trees around outer valley
	var rng := RandomNumberGenerator.new()
	rng.seed = 2026
	var trunk_mat := StandardMaterial3D.new()
	trunk_mat.albedo_color = Color(0.32, 0.21, 0.12)
	var leaf_mat := StandardMaterial3D.new()
	leaf_mat.albedo_color = Color(0.11, 0.28, 0.14)
	for _i in range(42):
		var tx := rng.randf_range(-85.0, 85.0)
		var tz := rng.randf_range(-85.0, 85.0)
		if absf(tx) < 12.0 or absf(tz) < 12.0 or absf(tx - 26.0) < 6.0:
			continue
		var tree := Node3D.new()
		tree.position = Vector3(tx, 0.0, tz)
		_add_box(tree, Vector3(0.45, 1.4, 0.45), Vector3(0.0, 0.7, 0.0), trunk_mat)
		_add_cone(tree, 1.35, 2.8, Vector3(0.0, 2.4, 0.0), leaf_mat)
		add_child(tree)

func _build_selection_ring() -> void:
	var torus := TorusMesh.new()
	torus.inner_radius = 0.92
	torus.outer_radius = 1.06
	torus.rings = 32
	torus.ring_segments = 8
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(1.0, 0.84, 0.15, 0.9)
	mat.emission_enabled = true
	mat.emission = Color(1.0, 0.8, 0.1)
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	torus.material = mat
	selection_ring = MeshInstance3D.new()
	selection_ring.mesh = torus
	selection_ring.position.y = 0.15
	selection_ring.visible = false
	add_child(selection_ring)

func _rebuild_entities() -> void:
	for ent in GameState.world_entities:
		var node := _create_entity_node(ent)
		entity_nodes[ent["id"]] = node
		add_child(node)

func _create_entity_node(ent: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.position = ent["position"]

	var cat: String = ent["category"]
	var sub: String = ent["subtype"]

	if cat == "building":
		if sub == "my_castle":
			_build_castle_mesh(root, Color(0.76, 0.46, 0.25), Color(0.95, 0.75, 0.18), 1.25)
		elif sub == "congress":
			_build_castle_mesh(root, Color(0.78, 0.78, 0.84), Color(0.25, 0.75, 0.98), 1.45)
			var crystal := _add_prism(root, Vector3(1.2, 2.4, 1.2), Vector3(0.0, 7.6, 0.0), _make_mat(Color(0.22, 0.82, 0.98), true))
			crystal.set_meta("base_y", 7.6)
			crystal_spinners.append(crystal)
		elif sub == "shrine":
			_build_shrine_mesh(root)
		else:
			_build_castle_mesh(root, Color(0.32, 0.22, 0.25), Color(0.86, 0.18, 0.18), 1.1)
	elif cat == "resource":
		_build_resource_mesh(root, sub)
	elif cat == "monster":
		var body := _build_monster_mesh(sub, ent["name"])
		body.set_meta("subtype", sub)
		monster_bodies[ent["id"]] = body
		root.add_child(body)

	# Clickable Physics Collider
	var static_body := StaticBody3D.new()
	static_body.set_meta("entity_id", ent["id"])
	var col_shape := CollisionShape3D.new()
	var cyl := CylinderShape3D.new()
	cyl.radius = float(ent.get("radius", 3.2))
	cyl.height = 7.5
	col_shape.shape = cyl
	col_shape.position.y = 3.5
	static_body.add_child(col_shape)
	root.add_child(static_body)

	# Floating 3D Badge Label
	var badge := Label3D.new()
	badge.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	badge.no_depth_test = true
	badge.font_size = 38
	badge.outline_size = 10
	badge.outline_modulate = Color(0.04, 0.06, 0.1, 0.95)
	badge.modulate = Color(0.99, 0.92, 0.65)
	badge.position = Vector3(0.0, 0.5, float(ent.get("radius", 3.0)) + 1.4)
	badge.text = _format_entity_label(ent)
	root.add_child(badge)
	root.set_meta("badge_label", badge)

	return root

func _format_entity_label(ent: Dictionary) -> String:
	var cat: String = ent["category"]
	if cat == "monster":
		if ent.get("defeated", false):
			return "%s (DEFEATED)" % ent["name"]
		return "%s\nLV.%d · %d HP" % [ent["name"].to_upper(), ent["level"], ent["hp"]]
	if cat == "resource":
		return "%s\nLV.%d · %d" % [ent["name"].to_upper(), ent["level"], ent.get("yield_amount", 0)]
	return "%s\nLV.%d" % [ent["name"].to_upper(), ent["level"]]

func _sync_entity_labels() -> void:
	for ent in GameState.world_entities:
		var eid: String = ent["id"]
		if not entity_nodes.has(eid):
			continue
		var node: Node3D = entity_nodes[eid]
		if ent.get("defeated", false):
			node.visible = false
		var badge: Label3D = node.get_meta("badge_label", null)
		if badge != null:
			badge.text = _format_entity_label(ent)

func _on_selection_changed(ent: Dictionary) -> void:
	if ent.is_empty():
		selection_ring.visible = false
		return
	# Rule: Do NOT show round selection circle when selecting farm food, lumber, stone quarry, gold mine, or monster!
	if GameState.should_hide_selection_circle(ent):
		selection_ring.visible = false
	else:
		selection_ring.visible = true
		selection_ring.position = Vector3(ent["position"].x, 0.16, ent["position"].z)
		var r := float(ent.get("radius", 4.0)) * 0.95
		selection_ring.scale = Vector3(r, 1.0, r)

func _sync_marches() -> void:
	var active_ids: Dictionary = {}
	for m in GameState.active_marches:
		var mid: String = m["id"]
		active_ids[mid] = true
		if not march_nodes.has(mid):
			var col_node := Node3D.new()
			var body_mat := _make_mat(Color(0.95, 0.78, 0.18))
			_add_box(col_node, Vector3(1.1, 1.3, 1.1), Vector3(0.0, 0.65, 0.0), body_mat)
			_add_box(col_node, Vector3(0.15, 2.2, 0.15), Vector3(0.4, 1.2, 0.0), _make_mat(Color(0.9, 0.2, 0.2), true))
			add_child(col_node)
			march_nodes[mid] = col_node
		var m_node: Node3D = march_nodes[mid]
		var a: Vector3 = m["to_pos"] if m["returning"] else m["from_pos"]
		var b: Vector3 = m["from_pos"] if m["returning"] else m["to_pos"]
		var target_pt := b + Vector3(0.0, 0.15, 0.0)
		m_node.position = a.lerp(b, float(m["progress"])) + Vector3(0.0, 0.15, 0.0)
		if m_node.position.distance_to(target_pt) > 0.05:
			m_node.look_at(target_pt, Vector3.UP)

	for mid in march_nodes.keys():
		if not active_ids.has(mid):
			var dead: Node3D = march_nodes[mid]
			dead.queue_free()
			march_nodes.erase(mid)

func _build_castle_mesh(parent: Node3D, wall_col: Color, roof_col: Color, s: float) -> void:
	var w_mat := _make_mat(wall_col)
	var r_mat := _make_mat(roof_col)
	_add_box(parent, Vector3(5.6 * s, 2.6 * s, 5.6 * s), Vector3(0.0, 1.3 * s, 0.0), w_mat)
	_add_box(parent, Vector3(3.2 * s, 4.2 * s, 3.2 * s), Vector3(0.0, 2.1 * s, 0.0), w_mat)
	_add_cone(parent, 2.5 * s, 2.4 * s, Vector3(0.0, 5.4 * s, 0.0), r_mat)
	for cx in [-2.6 * s, 2.6 * s]:
		for cz in [-2.6 * s, 2.6 * s]:
			_add_cylinder(parent, 0.75 * s, 3.4 * s, Vector3(cx, 1.7 * s, cz), w_mat)
			_add_cone(parent, 0.95 * s, 1.4 * s, Vector3(cx, 4.1 * s, cz), r_mat)

func _build_shrine_mesh(parent: Node3D) -> void:
	var stone := _make_mat(Color(0.55, 0.58, 0.65))
	var glow := _make_mat(Color(0.2, 0.78, 0.98), true)
	_add_cylinder(parent, 3.4, 0.7, Vector3(0.0, 0.35, 0.0), stone)
	_add_cylinder(parent, 2.3, 1.1, Vector3(0.0, 1.2, 0.0), stone)
	var crystal := _add_prism(parent, Vector3(1.1, 2.6, 1.1), Vector3(0.0, 4.0, 0.0), glow)
	crystal.set_meta("base_y", 4.0)
	crystal_spinners.append(crystal)

func _build_resource_mesh(parent: Node3D, sub: String) -> void:
	if sub == "farm":
		_add_box(parent, Vector3(4.6, 0.35, 4.6), Vector3(0.0, 0.18, 0.0), _make_mat(Color(0.45, 0.36, 0.18)))
		_add_box(parent, Vector3(3.9, 0.35, 1.6), Vector3(0.0, 0.45, -1.0), _make_mat(Color(0.88, 0.76, 0.22)))
		_add_box(parent, Vector3(3.9, 0.35, 1.6), Vector3(0.0, 0.45, 1.0), _make_mat(Color(0.42, 0.76, 0.24)))
		_add_box(parent, Vector3(1.6, 1.5, 1.6), Vector3(-1.4, 1.0, 0.0), _make_mat(Color(0.68, 0.24, 0.18)))
	elif sub == "wood":
		_add_box(parent, Vector3(4.2, 0.25, 4.2), Vector3(0.0, 0.12, 0.0), _make_mat(Color(0.28, 0.36, 0.18)))
		var bark := _make_mat(Color(0.42, 0.26, 0.14))
		for lz in [-0.7, 0.0, 0.7]:
			var log_m := _add_cylinder(parent, 0.35, 2.6, Vector3(0.5, 0.45, lz), bark)
			log_m.rotation.z = PI * 0.5
		_add_cone(parent, 1.1, 2.6, Vector3(-1.3, 1.4, -0.8), _make_mat(Color(0.14, 0.42, 0.19)))
	elif sub == "stone":
		var rock := _make_mat(Color(0.56, 0.58, 0.62))
		_add_box(parent, Vector3(4.4, 0.9, 3.8), Vector3(0.0, 0.45, 0.0), rock)
		_add_box(parent, Vector3(2.8, 1.3, 2.2), Vector3(-0.6, 1.3, -0.4), _make_mat(Color(0.66, 0.68, 0.72)))
		_add_box(parent, Vector3(1.2, 1.1, 1.2), Vector3(1.1, 1.1, 0.7), _make_mat(Color(0.48, 0.5, 0.54)))
	elif sub == "gold":
		var rock := _make_mat(Color(0.36, 0.34, 0.32))
		var gold := _make_mat(Color(0.98, 0.82, 0.16), true)
		_add_box(parent, Vector3(4.2, 1.8, 3.2), Vector3(0.0, 0.9, -0.4), rock)
		_add_box(parent, Vector3(1.4, 1.4, 1.2), Vector3(0.0, 0.7, 1.0), _make_mat(Color(0.12, 0.1, 0.08)))
		_add_box(parent, Vector3(0.8, 0.6, 0.8), Vector3(-1.2, 1.9, 0.3), gold)
		_add_box(parent, Vector3(0.7, 0.5, 0.7), Vector3(1.3, 1.4, 0.8), gold)
	else:
		var cry := _make_mat(Color(0.24, 0.82, 0.98), true)
		_add_cylinder(parent, 2.2, 0.5, Vector3(0.0, 0.25, 0.0), _make_mat(Color(0.25, 0.3, 0.38)))
		_add_prism(parent, Vector3(1.0, 2.8, 1.0), Vector3(0.0, 1.7, 0.0), cry)
		_add_prism(parent, Vector3(0.6, 1.8, 0.6), Vector3(-0.9, 1.2, 0.5), cry)

func _build_monster_mesh(sub: String, mon_name: String) -> Node3D:
	var root := Node3D.new()
	if sub == "rabbit":
		# Sculpted 3D Wild Rabbit
		var fur := _make_mat(Color(0.88, 0.8, 0.72))
		var belly := _make_mat(Color(0.98, 0.95, 0.9))
		var pink := _make_mat(Color(0.94, 0.62, 0.68))
		_add_box(root, Vector3(1.0, 0.9, 1.35), Vector3(0.0, 0.55, 0.1), fur)
		_add_box(root, Vector3(0.75, 0.75, 0.8), Vector3(0.0, 1.15, -0.55), fur)
		_add_box(root, Vector3(0.18, 0.95, 0.22), Vector3(-0.22, 1.85, -0.45), fur)
		_add_box(root, Vector3(0.18, 0.95, 0.22), Vector3(0.22, 1.85, -0.45), fur)
		_add_box(root, Vector3(0.45, 0.45, 0.45), Vector3(0.0, 0.65, 0.9), belly)
		_add_box(root, Vector3(0.16, 0.14, 0.12), Vector3(0.0, 1.15, -0.98), pink)
		return root
	elif sub == "wolf":
		# Sculpted 3D Timber Wolf
		var coat := _make_mat(Color(0.42, 0.47, 0.56))
		var mane := _make_mat(Color(0.68, 0.74, 0.82))
		var eye := _make_mat(Color(0.98, 0.86, 0.22), true)
		_add_box(root, Vector3(1.1, 1.0, 2.2), Vector3(0.0, 1.15, 0.0), coat)
		_add_box(root, Vector3(1.25, 1.15, 0.85), Vector3(0.0, 1.35, -0.95), mane)
		_add_box(root, Vector3(0.75, 0.72, 1.05), Vector3(0.0, 1.45, -1.65), coat)
		_add_cone(root, 0.18, 0.48, Vector3(-0.26, 2.0, -1.45), coat)
		_add_cone(root, 0.18, 0.48, Vector3(0.26, 2.0, -1.45), coat)
		_add_box(root, Vector3(0.14, 0.12, 0.14), Vector3(-0.22, 1.55, -2.18), eye)
		_add_box(root, Vector3(0.14, 0.12, 0.14), Vector3(0.22, 1.55, -2.18), eye)
		for lx in [-0.36, 0.36]:
			for lz in [-0.75, 0.75]:
				_add_box(root, Vector3(0.26, 0.85, 0.26), Vector3(lx, 0.42, lz), coat)
		_add_box(root, Vector3(0.32, 0.32, 1.0), Vector3(0.0, 1.25, 1.45), mane)
		return root
	elif sub == "bear":
		# Sculpted 3D Grizzly / Himalayan Bear
		var fur := _make_mat(Color(0.42, 0.24, 0.13))
		var chest := _make_mat(Color(0.84, 0.64, 0.36))
		var snout := _make_mat(Color(0.68, 0.48, 0.3))
		_add_box(root, Vector3(1.9, 1.7, 2.7), Vector3(0.0, 1.5, 0.0), fur)
		_add_box(root, Vector3(1.4, 1.0, 0.4), Vector3(0.0, 1.45, -1.35), chest)
		_add_box(root, Vector3(1.35, 1.25, 1.25), Vector3(0.0, 1.95, -1.65), fur)
		_add_box(root, Vector3(0.7, 0.58, 0.65), Vector3(0.0, 1.82, -2.4), snout)
		_add_cylinder(root, 0.24, 0.22, Vector3(-0.5, 2.62, -1.5), fur)
		_add_cylinder(root, 0.24, 0.22, Vector3(0.5, 2.62, -1.5), fur)
		for lx in [-0.62, 0.62]:
			for lz in [-0.85, 0.85]:
				_add_box(root, Vector3(0.48, 0.95, 0.48), Vector3(lx, 0.48, lz), fur)
		return root

	# Existing monsters: use uploaded PNG cutout Sprite3D when available, else fallback 3D figure
	var tex_path := _get_monster_texture_path(sub, mon_name)
	if tex_path != "" and ResourceLoader.exists(tex_path):
		var tex: Texture2D = load(tex_path)
		if tex != null:
			var spr := Sprite3D.new()
			spr.texture = tex
			spr.billboard = BaseMaterial3D.BILLBOARD_FIXED_Y
			spr.pixel_size = 0.0095 if sub == "boss" else 0.0072
			spr.offset = Vector2(0.0, tex.get_height() * 0.5)
			spr.alpha_cut = SpriteBase3D.ALPHA_CUT_DISCARD
			root.add_child(spr)
			return root

	var col := Color(0.85, 0.45, 0.15) if sub == "orc" else Color(0.95, 0.8, 0.2) if sub == "goblin" else Color(0.25, 0.72, 0.98)
	_add_box(root, Vector3(1.5, 2.6, 1.2), Vector3(0.0, 1.3, 0.0), _make_mat(col))
	_add_box(root, Vector3(1.0, 1.0, 1.0), Vector3(0.0, 3.1, 0.0), _make_mat(col))
	return root

func _get_monster_texture_path(sub: String, mon_name: String) -> String:
	var norm := (sub + " " + mon_name).to_lower()
	if "boss" in norm or "drago" in norm:
		return "res://public/assets/aistudio/Spectral_Bone_Dragon_Unleashed_b4e1a44d.png"
	if "death_knight" in norm or "death knight" in norm:
		return "res://public/assets/aistudio/Icy_Lich_King_with_Runeblade_ff11a57c.png"
	if "goblin" in norm:
		return "res://public/assets/aistudio/Golden_Goblin_with_Treasure_Sack_3d6e0643.png"
	if "skeleton" in norm:
		return "res://public/assets/aistudio/Armored_Skeleton_Knight_with_Glowing_Eyes_8d07613d.png"
	if "orc" in norm:
		return "res://public/assets/aistudio/Fierce_Orc_Warrior_with_Branch_Club_2d06f5eb.png"
	return ""

func _make_mat(col: Color, emissive: bool = false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = 0.65
	if emissive:
		m.emission_enabled = true
		m.emission = col * 0.75
	return m

func _add_box(parent: Node3D, sz: Vector3, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = sz
	bm.material = mat
	mi.mesh = bm
	mi.position = pos
	parent.add_child(mi)
	return mi

func _add_cylinder(parent: Node3D, rad: float, h: float, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = rad
	cm.bottom_radius = rad
	cm.height = h
	cm.material = mat
	mi.mesh = cm
	mi.position = pos
	parent.add_child(mi)
	return mi

func _add_cone(parent: Node3D, rad: float, h: float, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 0.04
	cm.bottom_radius = rad
	cm.height = h
	cm.material = mat
	mi.mesh = cm
	mi.position = pos
	parent.add_child(mi)
	return mi

func _add_prism(parent: Node3D, sz: Vector3, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var pm := PrismMesh.new()
	pm.size = sz
	pm.material = mat
	mi.mesh = pm
	mi.position = pos
	parent.add_child(mi)
	return mi
