---
name: Godot runtime
description: Scale per-frame change by delta; save under user://; pause menus keep processing
type: user
kind: architectural-rule
scope: [godot, runtime]
relevance: when-engine-godot
origin: shipped
---

<!-- id: scale-by-delta --> Scale anything that changes per frame by `delta` in `_process(delta)` / `_physics_process(delta)`: `position.x += speed * delta`, not `position.x += 2`. A fixed step per frame runs faster on a faster monitor (2 px/frame is 60 px/s at 30 FPS and 288 px/s at 144 FPS). (Godot docs — Idle and physics processing)
<!-- id: save-under-user --> Write saves, settings and logs under `user://`, never `res://`. `res://` is read-only in an exported game, so a save that works in the editor fails after export. (Godot docs — File paths in Godot projects)
<!-- id: pause-menu-process-mode --> A pause menu, or anything that must run while `get_tree().paused` is true, sets `process_mode = Node.PROCESS_MODE_WHEN_PAUSED` (or `PROCESS_MODE_ALWAYS`). The default `INHERIT` from a pausable root freezes the menu with the game, so it takes no input and cannot unpause. (Godot docs — Pausing games and process mode)

**Why:** all three pass every test in the editor at 60 FPS and break only for players: on another monitor, in an exported build, or on the first pause. Source: Godot docs; the demo bugs in DeadInternetStudios/unslop-godot (MIT).
