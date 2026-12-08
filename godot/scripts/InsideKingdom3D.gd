extends Node3D

var plot_nodes: Dictionary = {}
var plot_rings: Dictionary = {}

func _ready() -> void:
	_build_courtyard_and_walls()
	_rebuild_plots()
	GameState.kingdom_updated.connect(_rebuild_plots)

func _build_courtyard_and_walls() -> void:
	# Green valley ground surrounding castle
	var ground_mat := _make_mat(Color(0.16, 0.36, 0.18))
	_add_box(self, Vector3(140.0, 0.4, 140.0), Vector3(0.0, -0.25, 10.0), ground_mat)

	# Paved royal courtyard inside castle walls
	var floor_mat := _make_mat(Color(0.58, 0.56, 0.52))
	_add_box(self, Vector3(46.0, 0.3, 40.0), Vector3(0.0, 0.02, -2.0), floor_mat)

	# South Gate Moat & Stone Bridge
	var moat_mat := _make_mat(Color(0.12, 0.46, 0.72))
	_add_box(self, Vector3(54.0, 0.18, 4.4), Vector3(0.0, -0.02, 20.5), moat_mat)
	_add_box(self, Vector3(7.0, 0.38, 6.2), Vector3(0.0, 0.1, 20.5), _make_mat(Color(0.68, 0.64, 0.56)))

	# Main Road leading South through the 20 outer building grid rows
	_add_box(self, Vector3(6.2, 0.1, 30.0), Vector3(0.0, 0.03, 33.0), _make_mat(Color(0.46, 0.38, 0.28)))

	# Castle Curtain Walls & Corner Bastions
	var wall_mat := _make_mat(Color(0.48, 0.46, 0.43))
	var gold_mat := _make_mat(Color(0.92, 0.72, 0.18))
	# North Wall
	_add_box(self, Vector3(48.0, 4.8, 2.2), Vector3(0.0, 2.4, -22.5), wall_mat)
	# West & East Walls
	_add_box(self, Vector3(2.2, 4.8, 41.0), Vector3(-23.5, 2.4, -2.0), wall_mat)
	_add_box(self, Vector3(2.2, 4.8, 41.0), Vector3(23.5, 2.4, -2.0), wall_mat)
	# South Wall left/right of Gate
	_add_box(self, Vector3(19.0, 4.8, 2.2), Vector3(-14.5, 2.4, 18.0), wall_mat)
	_add_box(self, Vector3(19.0, 4.8, 2.2), Vector3(14.5, 2.4, 18.0), wall_mat)
	# Corner Towers
	for cx in [-23.5, 23.5]:
		for cz in [-22.5, 18.0]:
			_add_cylinder(self, 2.1, 7.2, Vector3(cx, 3.6, cz), wall_mat)
			_add_cone(self, 2.4, 2.2, Vector3(cx, 8.3, cz), gold_mat)

func _rebuild_plots() -> void:
	for pid in plot_nodes.keys():
		var old_n: Node3D = plot_nodes[pid]
		if is_instance_valid(old_n):
			old_n.queue_free()
	plot_nodes.clear()
	plot_rings.clear()

	for plot in GameState.kingdom_plots:
		var p_node := _create_plot_node(plot)
		plot_nodes[plot["plot_id"]] = p_node
		add_child(p_node)

func _create_plot_node(plot: Dictionary) -> Node3D:
	var pid: String = plot["plot_id"]
	var root := Node3D.new()
	root.position = plot["position"]

	var is_inner: bool = plot["locked"]
	var pad_col := Color(0.68, 0.64, 0.56) if is_inner else Color(0.45, 0.48, 0.36)
	_add_box(root, Vector3(4.8, 0.25, 4.8), Vector3(0.0, 0.12, 0.0), _make_mat(pad_col))

	var bldg = plot["building"]
	if bldg != null and typeof(bldg) == TYPE_DICTIONARY:
		_build_kingdom_building_mesh(root, str(bldg["category"]), int(bldg.get("level", 1)))

	# Selection Ring (hidden when selecting food_farm, lumber_mill, stone_quarry, gold_mine!)
	var torus := TorusMesh.new()
	torus.inner_radius = 2.55
	torus.outer_radius = 2.85
	torus.rings = 28
	var r_mat := StandardMaterial3D.new()
	r_mat.albedo_color = Color(0.98, 0.82, 0.15)
	r_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	torus.material = r_mat
	var ring := MeshInstance3D.new()
	ring.mesh = torus
	ring.position.y = 0.26
	ring.visible = (pid == GameState.selected_plot_id) and not GameState.should_hide_plot_circle(plot)
	root.add_child(ring)
	plot_rings[pid] = ring

	# Floating Label3D (always visible for the 8 inner buildings, compact badge for outer plots)
	var lbl := Label3D.new()
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.no_depth_test = true
	lbl.font_size = 34 if is_inner else 28
	lbl.outline_size = 8
	lbl.outline_modulate = Color(0.05, 0.08, 0.12, 0.95)
	if bldg != null and typeof(bldg) == TYPE_DICTIONARY:
		lbl.text = "%s\nLv.%d" % [str(bldg["name"]).to_upper(), int(bldg["level"])]
		lbl.modulate = Color(0.99, 0.93, 0.65)
		lbl.position = Vector3(0.0, 6.2 if is_inner else 4.2, 0.0)
	else:
		lbl.text = "OPEN SLOT"
		lbl.modulate = Color(0.75, 0.85, 0.95, 0.78)
		lbl.position = Vector3(0.0, 1.4, 0.0)
	root.add_child(lbl)

	# Click Collider
	var body := StaticBody3D.new()
	body.set_meta("plot_id", pid)
	var col := CollisionShape3D.new()
	var box_sh := BoxShape3D.new()
	box_sh.size = Vector3(4.8, 6.5, 4.8)
	col.shape = box_sh
	col.position.y = 3.0
	body.add_child(col)
	root.add_child(body)

	return root

func _build_kingdom_building_mesh(parent: Node3D, cat: String, lvl: int) -> void:
	var h_scale := 1.0 + minf(float(lvl - 1) * 0.08, 0.5)
	var brick := _make_mat(Color(0.68, 0.34, 0.24))
	var gold := _make_mat(Color(0.96, 0.78, 0.18))
	var stone := _make_mat(Color(0.56, 0.58, 0.62))
	if cat == "keep":
		_add_box(parent, Vector3(4.8, 3.8, 4.8), Vector3(0.0, 1.9, 0.0), brick)
		_add_box(parent, Vector3(2.8, 5.4, 2.8), Vector3(0.0, 2.7, 0.0), brick)
		_add_cone(parent, 2.3, 2.2, Vector3(0.0, 6.5, 0.0), gold)
	elif cat == "dragon_altar":
		_add_cylinder(parent, 2.2, 1.2, Vector3(0.0, 0.6, 0.0), stone)
		_add_cone(parent, 1.2, 2.8, Vector3(0.0, 2.6, 0.0), _make_mat(Color(0.65, 0.28, 0.95), true))
	elif cat == "food_farm":
		_add_box(parent, Vector3(3.8, 0.45, 3.8), Vector3(0.0, 0.3, 0.0), _make_mat(Color(0.42, 0.72, 0.22)))
		_add_box(parent, Vector3(1.6, 1.6 * h_scale, 1.6), Vector3(-0.9, 0.8 * h_scale, -0.6), brick)
		_add_cone(parent, 1.3, 1.1, Vector3(-0.9, 2.0 * h_scale, -0.6), gold)
	elif cat == "lumber_mill":
		_add_box(parent, Vector3(3.0, 1.6 * h_scale, 2.8), Vector3(0.0, 0.8 * h_scale, 0.0), _make_mat(Color(0.46, 0.29, 0.16)))
		_add_cone(parent, 1.8, 1.2, Vector3(0.0, 2.2 * h_scale, 0.0), _make_mat(Color(0.18, 0.45, 0.22)))
	elif cat == "stone_quarry":
		_add_box(parent, Vector3(3.4, 1.4 * h_scale, 3.0), Vector3(0.0, 0.7 * h_scale, 0.0), stone)
		_add_box(parent, Vector3(1.6, 2.2 * h_scale, 1.6), Vector3(0.5, 1.1 * h_scale, -0.4), _make_mat(Color(0.68, 0.7, 0.74)))
	elif cat == "gold_mine":
		_add_box(parent, Vector3(3.2, 1.8 * h_scale, 2.8), Vector3(0.0, 0.9 * h_scale, 0.0), _make_mat(Color(0.36, 0.34, 0.3)))
		_add_box(parent, Vector3(1.1, 0.8, 1.1), Vector3(-0.9, 1.8 * h_scale, 0.6), gold)
	else:
		_add_box(parent, Vector3(3.4, 2.2 * h_scale, 3.4), Vector3(0.0, 1.1 * h_scale, 0.0), brick)
		_add_cone(parent, 2.1, 1.5, Vector3(0.0, 2.95 * h_scale, 0.0), gold)

func _make_mat(col: Color, emissive: bool = false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = 0.68
	if emissive:
		m.emission_enabled = true
		m.emission = col * 0.7
	return m

func _add_box(parent: Node3D, sz: Vector3, pos: Vector3, mat: Material) -> void:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = sz
	bm.material = mat
	mi.mesh = bm
	mi.position = pos
	parent.add_child(mi)

func _add_cylinder(parent: Node3D, rad: float, h: float, pos: Vector3, mat: Material) -> void:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = rad
	cm.bottom_radius = rad
	cm.height = h
	cm.material = mat
	mi.mesh = cm
	mi.position = pos
	parent.add_child(mi)

func _add_cone(parent: Node3D, rad: float, h: float, pos: Vector3, mat: Material) -> void:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 0.04
	cm.bottom_radius = rad
	cm.height = h
	cm.material = mat
	mi.mesh = cm
	mi.position = pos
	parent.add_child(mi)
