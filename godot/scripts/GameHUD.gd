extends CanvasLayer

signal focus_world_pos(pos: Vector3)

var _top_stats_label: Label
var _mode_btn: Button
var _toast_panel: PanelContainer
var _toast_label: Label
var _toast_timer: float = 0.0

var _target_card: PanelContainer
var _target_title: Label
var _target_sub: Label
var _target_actions_box: HBoxContainer

var _build_drawer: PanelContainer
var _build_queue_label: Label
var _search_drawer: PanelContainer
var _search_list: VBoxContainer
var _search_filter: String = "all"

func _ready() -> void:
	_build_ui()
	GameState.state_changed.connect(_refresh_hud)
	GameState.selection_changed.connect(_on_selection_changed)
	GameState.kingdom_updated.connect(_refresh_hud)
	GameState.scene_mode_changed.connect(_on_scene_mode_changed)
	GameState.toast_emitted.connect(_show_toast)
	_refresh_hud()

func _process(delta: float) -> void:
	if _toast_timer > 0.0:
		_toast_timer -= delta
		if _toast_timer <= 0.0 and _toast_panel != null:
			_toast_panel.visible = false
	if _build_drawer != null and _build_drawer.visible:
		_update_queue_label()

func _build_ui() -> void:
	var root_ctrl := Control.new()
	root_ctrl.set_anchors_preset(Control.PRESET_FULL_RECT)
	root_ctrl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root_ctrl)

	# 1. Top Dark-Slate & Gold Resource Bar
	var top_bar := _make_panel(Color(0.05, 0.08, 0.13, 0.94), Color(0.85, 0.68, 0.28, 0.85))
	top_bar.set_anchors_preset(Control.PRESET_TOP_WIDE)
	top_bar.offset_left = 10
	top_bar.offset_top = 8
	top_bar.offset_right = -10
	top_bar.offset_bottom = 56
	root_ctrl.add_child(top_bar)

	var top_hbox := HBoxContainer.new()
	top_hbox.add_theme_constant_override("separation", 12)
	top_bar.add_child(top_hbox)

	var title_lbl := Label.new()
	title_lbl.text = "EMPIRE OF THE RISING TOWERS"
	title_lbl.add_theme_color_override("font_color", Color(0.99, 0.88, 0.45))
	title_lbl.add_theme_font_size_override("font_size", 16)
	top_hbox.add_child(title_lbl)

	_top_stats_label = Label.new()
	_top_stats_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_top_stats_label.add_theme_color_override("font_color", Color(0.92, 0.95, 0.98))
	_top_stats_label.add_theme_font_size_override("font_size", 14)
	top_hbox.add_child(_top_stats_label)

	_mode_btn = _make_button("Inside Kingdom", Color(0.72, 0.45, 0.08))
	_mode_btn.pressed.connect(func(): GameState.toggle_scene_mode())
	top_hbox.add_child(_mode_btn)

	# 2. Toast Banner
	_toast_panel = _make_panel(Color(0.06, 0.1, 0.16, 0.95), Color(0.98, 0.82, 0.2))
	_toast_panel.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_toast_panel.offset_left = -220
	_toast_panel.offset_right = 220
	_toast_panel.offset_top = 66
	_toast_panel.offset_bottom = 102
	_toast_panel.visible = false
	root_ctrl.add_child(_toast_panel)
	_toast_label = Label.new()
	_toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast_label.add_theme_color_override("font_color", Color(0.99, 0.94, 0.65))
	_toast_panel.add_child(_toast_label)

	# 3. Bottom Action Bar
	var bot_bar := _make_panel(Color(0.05, 0.08, 0.13, 0.94), Color(0.85, 0.68, 0.28, 0.85))
	bot_bar.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	bot_bar.offset_left = 12
	bot_bar.offset_top = -62
	bot_bar.offset_right = 560
	bot_bar.offset_bottom = -10
	root_ctrl.add_child(bot_bar)

	var bot_hbox := HBoxContainer.new()
	bot_hbox.add_theme_constant_override("separation", 8)
	bot_bar.add_child(bot_hbox)

	var search_btn := _make_button("Search Map", Color(0.14, 0.34, 0.52))
	search_btn.pressed.connect(func(): _toggle_search_drawer())
	bot_hbox.add_child(search_btn)

	var build_btn := _make_button("Build Drawer", Color(0.62, 0.38, 0.08))
	build_btn.pressed.connect(func(): _toggle_build_drawer())
	bot_hbox.add_child(build_btn)

	var train_inf_btn := _make_button("+100 Infantry", Color(0.16, 0.42, 0.24))
	train_inf_btn.pressed.connect(func(): GameState.train_troops("infantry", 100))
	bot_hbox.add_child(train_inf_btn)

	var train_cav_btn := _make_button("+100 Cavalry", Color(0.28, 0.32, 0.58))
	train_cav_btn.pressed.connect(func(): GameState.train_troops("cavalry", 100))
	bot_hbox.add_child(train_cav_btn)

	# 4. Target Selection Card (Bottom Right)
	_target_card = _make_panel(Color(0.05, 0.08, 0.13, 0.96), Color(0.88, 0.72, 0.35))
	_target_card.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	_target_card.offset_left = -350
	_target_card.offset_top = -170
	_target_card.offset_right = -12
	_target_card.offset_bottom = -12
	_target_card.visible = false
	root_ctrl.add_child(_target_card)

	var tc_vbox := VBoxContainer.new()
	tc_vbox.add_theme_constant_override("separation", 6)
	_target_card.add_child(tc_vbox)

	_target_title = Label.new()
	_target_title.add_theme_color_override("font_color", Color(0.99, 0.92, 0.55))
	_target_title.add_theme_font_size_override("font_size", 16)
	tc_vbox.add_child(_target_title)

	_target_sub = Label.new()
	_target_sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_target_sub.add_theme_color_override("font_color", Color(0.82, 0.87, 0.94))
	_target_sub.add_theme_font_size_override("font_size", 13)
	tc_vbox.add_child(_target_sub)

	_target_actions_box = HBoxContainer.new()
	_target_actions_box.add_theme_constant_override("separation", 6)
	tc_vbox.add_child(_target_actions_box)

	# 5. Slide-Out Build Drawer (Left)
	_build_drawer = _make_panel(Color(0.06, 0.09, 0.15, 0.97), Color(0.9, 0.72, 0.3))
	_build_drawer.set_anchors_preset(Control.PRESET_CENTER_LEFT)
	_build_drawer.offset_left = 12
	_build_drawer.offset_top = -180
	_build_drawer.offset_right = 290
	_build_drawer.offset_bottom = 170
	_build_drawer.visible = false
	root_ctrl.add_child(_build_drawer)

	var bd_vbox := VBoxContainer.new()
	bd_vbox.add_theme_constant_override("separation", 8)
	_build_drawer.add_child(bd_vbox)

	var bd_title := Label.new()
	bd_title.text = "KINGDOM BUILD DRAWER"
	bd_title.add_theme_color_override("font_color", Color(0.99, 0.88, 0.45))
	bd_vbox.add_child(bd_title)

	_build_queue_label = Label.new()
	_build_queue_label.add_theme_color_override("font_color", Color(0.55, 0.92, 0.65))
	_build_queue_label.add_theme_font_size_override("font_size", 12)
	bd_vbox.add_child(_build_queue_label)

	for cat_def in [
		{"cat": "food_farm", "label": "Build Farm Food (12s)"},
		{"cat": "lumber_mill", "label": "Build Lumber Mill (14s)"},
		{"cat": "stone_quarry", "label": "Build Stone Quarry (16s)"},
		{"cat": "gold_mine", "label": "Build Gold Mine (18s)"},
		{"cat": "barracks", "label": "Build Barracks (20s)"},
	]:
		var btn := _make_button(cat_def["label"], Color(0.18, 0.25, 0.36))
		var c_key: String = cat_def["cat"]
		btn.pressed.connect(func():
			if GameState.scene_mode != "kingdom":
				GameState.set_scene_mode("kingdom")
			GameState.queue_building(c_key, GameState.selected_plot_id)
		)
		bd_vbox.add_child(btn)

	var merge_btn := _make_button("Auto-Merge Twins", Color(0.14, 0.48, 0.26))
	merge_btn.pressed.connect(func(): GameState.auto_merge_all())
	bd_vbox.add_child(merge_btn)

	var keep_btn := _make_button("Upgrade Royal Keep", Color(0.68, 0.44, 0.08))
	keep_btn.pressed.connect(func(): GameState.upgrade_keep())
	bd_vbox.add_child(keep_btn)

	# 6. Search Radar Drawer
	_search_drawer = _make_panel(Color(0.06, 0.09, 0.15, 0.97), Color(0.35, 0.72, 0.95))
	_search_drawer.set_anchors_preset(Control.PRESET_CENTER_LEFT)
	_search_drawer.offset_left = 12
	_search_drawer.offset_top = -180
	_search_drawer.offset_right = 330
	_search_drawer.offset_bottom = 175
	_search_drawer.visible = false
	root_ctrl.add_child(_search_drawer)

	var sd_vbox := VBoxContainer.new()
	sd_vbox.add_theme_constant_override("separation", 6)
	_search_drawer.add_child(sd_vbox)

	var filter_row := HBoxContainer.new()
	filter_row.add_theme_constant_override("separation", 4)
	sd_vbox.add_child(filter_row)
	for f_key in ["all", "monster", "resource"]:
		var fb := _make_button(f_key.to_upper(), Color(0.18, 0.28, 0.42))
		var fk: String = f_key
		fb.pressed.connect(func():
			_search_filter = fk
			_populate_search_list()
		)
		filter_row.add_child(fb)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	sd_vbox.add_child(scroll)

	_search_list = VBoxContainer.new()
	_search_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_search_list.add_theme_constant_override("separation", 4)
	scroll.add_child(_search_list)

func _refresh_hud() -> void:
	if _top_stats_label == null:
		return
	var r := GameState.resources
	var t := GameState.troops
	_top_stats_label.text = "PWR %d | Food %d | Wood %d | Stone %d | Gold %d | Gems %d | Shards %d | Speedups %d | Troops %d" % [
		GameState.power, r["food"], r["wood"], r["stone"], r["gold"],
		GameState.gems, GameState.hero_shards, GameState.training_speedups,
		t["infantry"] + t["archer"] + t["cavalry"]
	]
	_mode_btn.text = "World Map" if GameState.scene_mode == "kingdom" else "Inside Kingdom"
	if _search_drawer != null and _search_drawer.visible:
		_populate_search_list()

func _update_queue_label() -> void:
	if GameState.build_queue.is_empty():
		_build_queue_label.text = "Queue: Idle (Click any outer plot or button)"
	else:
		var q: Dictionary = GameState.build_queue[0]
		_build_queue_label.text = "Building %s on %s: %.1fs left (%d queued)" % [
			q["name"], q["plot_id"], float(q["remaining"]), GameState.build_queue.size()
		]

func _on_selection_changed(ent: Dictionary) -> void:
	if ent.is_empty():
		_target_card.visible = false
		return
	_target_card.visible = true
	_target_title.text = "%s (Lv.%d)" % [ent["name"], ent["level"]]
	_target_sub.text = ent.get("description", "")
	for ch in _target_actions_box.get_children():
		ch.queue_free()

	for act in ent.get("actions", []):
		var act_str: String = str(act)
		var label_txt := "Enter Kingdom" if act_str == "enter" else act_str.capitalize()
		var btn := _make_button(label_txt, Color(0.68, 0.36, 0.1))
		btn.pressed.connect(func():
			if act_str == "enter":
				GameState.set_scene_mode("kingdom")
			else:
				GameState.dispatch_march(ent["id"], act_str)
		)
		_target_actions_box.add_child(btn)

func _on_scene_mode_changed(mode: String) -> void:
	if mode == "kingdom":
		_target_card.visible = false
		_search_drawer.visible = false
	else:
		_build_drawer.visible = false
	_refresh_hud()

func _toggle_build_drawer() -> void:
	_search_drawer.visible = false
	_build_drawer.visible = not _build_drawer.visible
	if _build_drawer.visible and GameState.scene_mode != "kingdom":
		GameState.set_scene_mode("kingdom")

func _toggle_search_drawer() -> void:
	_build_drawer.visible = false
	_search_drawer.visible = not _search_drawer.visible
	if _search_drawer.visible:
		if GameState.scene_mode != "world":
			GameState.set_scene_mode("world")
		_populate_search_list()

func _populate_search_list() -> void:
	for ch in _search_list.get_children():
		ch.queue_free()
	for ent in GameState.world_entities:
		if ent.get("defeated", false):
			continue
		if _search_filter != "all" and ent["category"] != _search_filter:
			continue
		var btn := _make_button("%s (Lv.%d · %s)" % [ent["name"], ent["level"], ent["subtype"].to_upper()], Color(0.14, 0.2, 0.3))
		btn.alignment = HORIZONTAL_ALIGNMENT_LEFT
		btn.pressed.connect(func():
			GameState.select_entity(ent["id"])
			focus_world_pos.emit(ent["position"])
			_search_drawer.visible = false
		)
		_search_list.add_child(btn)

func _show_toast(msg: String) -> void:
	_toast_label.text = msg
	_toast_panel.visible = true
	_toast_timer = 3.2

func _make_panel(bg: Color, border: Color) -> PanelContainer:
	var pc := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(8)
	sb.set_content_margin_all(8)
	pc.add_theme_stylebox_override("panel", sb)
	return pc

func _make_button(txt: String, bg: Color) -> Button:
	var btn := Button.new()
	btn.text = txt
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = Color(0.92, 0.78, 0.38, 0.75)
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(6)
	sb.set_content_margin_all(6)
	btn.add_theme_stylebox_override("normal", sb)
	btn.add_theme_color_override("font_color", Color(0.98, 0.96, 0.9))
	btn.add_theme_font_size_override("font_size", 13)
	return btn
