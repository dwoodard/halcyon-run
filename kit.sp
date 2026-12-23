# Halcyon Night Run: the city kit (traffic, energy cell, road furniture, towers). Meters, Z-up, +X is the driving direction.
# Assets are laid out side by side so the file previews well. The game re-centres each one on its `<asset>_base` part.
def side(pts, w) = extrude2d(pts, -w / 2, w / 2) | rot(90, 0, 0)

# ---- sedan (y = 0): 4.5 x 1.86 m
sedan_base = side([(-2.25, 0.32), (2.25, 0.32), (2.25, 0.62), (1.05, 0.84), (-2.0, 0.90), (-2.25, 0.80)], 1.86)
  | cut(cyl(0.38, 0.5, axis=y), at=[(x, s * 0.9, 0.33) for (x, s) in [(-1.4, -1), (-1.4, 1), (1.4, -1), (1.4, 1)]])
  | mat("car_paint", color=(0.35, 0.38, 0.45), metallic=0.5, roughness=0.3)
sedan_cabin = side([(-1.75, 0.86), (1.05, 0.80), (0.25, 1.34), (-1.05, 1.36)], 1.56) | mat("car_glass", color=(0.03, 0.04, 0.06), metallic=0.4, roughness=0.1)
sedan_wheels = [cyl(0.33, 0.22, axis=y, at=(x, s * 0.80, 0.33)) for (x, s) in [(-1.4, -1), (-1.4, 1), (1.4, -1), (1.4, 1)]] | mat("car_rubber", color=(0.03, 0.03, 0.035), roughness=0.9)
sedan_tail = box(0.05, 1.66, 0.07, at=(-2.27, 0, 0.72)) | mat("tail_glow", color=(1, 0.08, 0.05), emissive=(1, 0.06, 0.03))
sedan_head = [box(0.05, 0.42, 0.08, at=(2.27, s * 0.62, 0.54)) for s in [-1, 1]] | mat("head_glow", color=(1, 0.95, 0.85), emissive=(1, 0.93, 0.8))
sedan_blinkl = box(0.07, 0.20, 0.12, at=(-2.28, 0.80, 0.56)) | mat("blink_glow", color=(1, 0.6, 0.1), emissive=(1, 0.5, 0.05))
sedan_blinkr = box(0.07, 0.20, 0.12, at=(-2.28, -0.80, 0.56)) | mat("blink_glow", color=(1, 0.6, 0.1), emissive=(1, 0.5, 0.05))

# ---- van (y = 5): 5.2 x 2.0 m
van_base = side([(-2.6, 0.36), (2.6, 0.36), (2.6, 0.95), (1.75, 1.18), (1.05, 2.10), (-2.6, 2.14)], 2.0)
  | cut(cyl(0.42, 0.5, axis=y), at=[(x, s * 0.98, 0.36) for (x, s) in [(-1.6, -1), (-1.6, 1), (1.65, -1), (1.65, 1)]])
  | move(0, 5, 0) | mat("car_paint", color=(0.35, 0.38, 0.45), metallic=0.5, roughness=0.3)
van_cabin = side([(1.02, 1.30), (1.74, 1.26), (1.14, 2.02), (0.72, 2.02)], 2.04) | move(0.02, 5, 0) | mat("car_glass", color=(0.03, 0.04, 0.06), metallic=0.4, roughness=0.1)
van_wheels = [cyl(0.36, 0.24, axis=y, at=(x, 5 + s * 0.86, 0.36)) for (x, s) in [(-1.6, -1), (-1.6, 1), (1.65, -1), (1.65, 1)]] | mat("car_rubber", color=(0.03, 0.03, 0.035), roughness=0.9)
van_tail = [box(0.05, 0.12, 0.70, at=(-2.62, 5 + s * 0.90, 1.35)) for s in [-1, 1]] | mat("tail_glow", color=(1, 0.08, 0.05), emissive=(1, 0.06, 0.03))
van_head = [box(0.05, 0.36, 0.14, at=(2.62, 5 + s * 0.72, 0.78)) for s in [-1, 1]] | mat("head_glow", color=(1, 0.95, 0.85), emissive=(1, 0.93, 0.8))
van_blinkl = box(0.07, 0.16, 0.18, at=(-2.63, 5.88, 0.82)) | mat("blink_glow", color=(1, 0.6, 0.1), emissive=(1, 0.5, 0.05))
van_blinkr = box(0.07, 0.16, 0.18, at=(-2.63, 4.12, 0.82)) | mat("blink_glow", color=(1, 0.6, 0.1), emissive=(1, 0.5, 0.05))

# ---- truck (y = 11): 11 x 2.5 m
truck_base = box(8.0, 2.5, 2.7, at=(-1.5, 11, 2.15)) | cut(box(7.2, 0.08, 0.10), at=[(-1.5, 11 + s * 1.25, z) for (z, s) in [(1.4, -1), (1.4, 1), (2.0, -1), (2.0, 1), (2.6, -1), (2.6, 1)]])
  | mat("truck_box", color=(0.42, 0.44, 0.50), metallic=0.3, roughness=0.5)
truck_cab = side([(2.85, 0.50), (5.5, 0.50), (5.5, 1.50), (5.05, 2.95), (2.85, 3.10)], 2.4) | move(0, 11, 0) | mat("car_paint", color=(0.35, 0.38, 0.45), metallic=0.5, roughness=0.3)
truck_glass = side([(5.36, 1.72), (5.46, 1.72), (5.13, 2.78), (5.03, 2.78)], 2.1) | move(0.06, 11, 0) | mat("car_glass", color=(0.03, 0.04, 0.06), metallic=0.4, roughness=0.1)
truck_chassis = box(8.6, 1.1, 0.34, at=(-1.1, 11, 0.62)) | mat("car_rubber", color=(0.03, 0.03, 0.035), roughness=0.9)
truck_wheels = [cyl(0.48, 0.42, axis=y, at=(x, 11 + s * 0.98, 0.48)) for (x, s) in [(-4.5, -1), (-4.5, 1), (-3.3, -1), (-3.3, 1), (4.3, -1), (4.3, 1)]] | mat("car_rubber", color=(0.03, 0.03, 0.035), roughness=0.9)
truck_tail = [box(0.06, 0.5, 0.14, at=(-5.53, 11 + s * 0.90, 0.95)) for s in [-1, 1]] + [box(0.06, 2.3, 0.06, at=(-5.53, 11, 3.40))]
  | mat("tail_glow", color=(1, 0.08, 0.05), emissive=(1, 0.06, 0.03))
truck_head = [box(0.05, 0.4, 0.18, at=(5.52, 11 + s * 0.85, 0.85)) for s in [-1, 1]] | mat("head_glow", color=(1, 0.95, 0.85), emissive=(1, 0.93, 0.8))
truck_blinkl = box(0.08, 0.22, 0.30, at=(-5.54, 12.10, 1.30)) | mat("blink_glow", color=(1, 0.6, 0.1), emissive=(1, 0.5, 0.05))
truck_blinkr = box(0.08, 0.22, 0.30, at=(-5.54, 9.90, 1.30)) | mat("blink_glow", color=(1, 0.6, 0.1), emissive=(1, 0.5, 0.05))

# ---- ramp truck (y = 18): 11 x 2.5 m. The deck rises from z = 0.15 at x = -5.5 to z = 2.4 at x = 2.6 (RAMP in sim.js)
def deck(x) = 0.15 + (x + 5.5) * 2.25 / 8.1
ramp_base = side([(-5.5, 0.12), (-5.5, 0.15), (2.6, 2.4), (2.6, 0.55), (-3.6, 0.40)], 2.5) | move(0, 18, 0) | mat("dark_steel", color=(0.10, 0.11, 0.14), metallic=0.7, roughness=0.45)
ramp_cab = side([(2.8, 0.50), (5.5, 0.50), (5.5, 1.30), (5.0, 2.30), (2.8, 2.35)], 2.4) | move(0, 18, 0) | mat("car_paint", color=(0.35, 0.38, 0.45), metallic=0.5, roughness=0.3)
ramp_wheels = [cyl(0.42, 0.40, axis=y, at=(x, 18 + s * 1.0, 0.42)) for (x, s) in [(-1.6, -1), (-1.6, 1), (-0.6, -1), (-0.6, 1), (4.2, -1), (4.2, 1)]] | mat("car_rubber", color=(0.03, 0.03, 0.035), roughness=0.9)
ramp_glow = [side([(x, deck(x) + 0.01), (x + 0.42, deck(x + 0.42) + 0.01), (x + 0.42, deck(x + 0.42) + 0.05), (x, deck(x) + 0.05)], 2.0) | move(0, 18, 0) for x in [-5.0, -3.8, -2.6, -1.4, -0.2, 1.0, 2.1]]
  | mat("ramp_glow", color=(0.3, 1, 0.75), emissive=(0.15, 1, 0.6))
ramp_tail = [box(0.06, 0.30, 0.30, at=(-3.4, 18 + s * 1.30, 0.55)) for s in [-1, 1]] | mat("tail_glow", color=(1, 0.08, 0.05), emissive=(1, 0.06, 0.03))

# ---- energy cell (y = -5)
cell_base = cyl(0.20, 0.80, segs=24, at=(0, -5, 1.0)) | mat("cell_glow", color=(0.3, 1, 0.75), emissive=(0.15, 1, 0.6))
cell_caps = [cyl(0.27, 0.12, segs=6, at=(0, -5, z)) for z in [0.56, 1.44]] | mat("steel", color=(0.6, 0.65, 0.7), metallic=0.9, roughness=0.3)
cell_ring = torus(0.62, 0.025, segs=40, rings=8, at=(0, -5, 1.0)) | mat("cell_glow", color=(0.3, 1, 0.75), emissive=(0.15, 1, 0.6))

# ---- street lamp (y = -10): the arm reaches toward -Y
lamp_base = cyl(0.22, 0.5, segs=12, z0=0, at=(0, -10, 0.25)) | mat("dark_steel", color=(0.10, 0.11, 0.14), metallic=0.7, roughness=0.45)
lamp_pole = tube([(0, -10, 0.4), (0, -10, 6.6), (0, -10.5, 7.5), (0, -12.6, 7.9)], r=0.09) | mat("dark_steel", color=(0.10, 0.11, 0.14), metallic=0.7, roughness=0.45)
lamp_light = box(0.34, 1.5, 0.07, at=(0, -12.4, 7.76)) | mat("lamp_glow", color=(1, 0.85, 0.6), emissive=(1, 0.78, 0.5))

# ---- checkpoint gantry (x = -20): spans the 18 m deck
gantry_base = box(0.7, 0.1, 0.1, at=(-20, 0, 12.2)) | mat("dark_steel", color=(0.10, 0.11, 0.14), metallic=0.7, roughness=0.45)
gantry_legs = [box(0.55, 0.55, 12.5, at=(-20, s * 10.4, 6.25)) for s in [-1, 1]] + [box(0.22, 20.8, 0.22, at=(-20 + a, 0, z)) for (a, z) in [(-0.35, 9.9), (-0.35, 12.2), (0.35, 9.9), (0.35, 12.2)]]
  | mat("dark_steel", color=(0.10, 0.11, 0.14), metallic=0.7, roughness=0.45)
gantry_neon = [box(0.10, 18.6, 0.10, at=(-20.52, 0, z)) for z in [9.75, 12.45]] + [box(0.10, 0.10, 11.9, at=(-20.33, s * 10.4, 6.15)) for s in [-1, 1]]
  | mat("neon", color=(1, 1, 1), emissive=(1, 1, 1))

# ---- tunnel rib (x = -32): faceted arch with a light strip on its inner edge
def arch(w, h) = [(-w, -1.0), (w, -1.0), (w, h * 0.62), (w * 0.62, h), (-w * 0.62, h), (-w, h * 0.62)]
rib_base = extrude2d(arch(10.6, 11.8), -0.5, 0.5, holes=[[(-9.7, -0.5), (9.7, -0.5), (9.7, 7.0), (5.9, 11.0), (-5.9, 11.0), (-9.7, 7.0)]]) | rot(90, 0, 0) | rot(0, 0, 90) | move(-32, 0, 0)
  | mat("dark_steel", color=(0.10, 0.11, 0.14), metallic=0.7, roughness=0.45)
rib_neon = [tube([(-32.56, -9.75, 0.9), (-32.56, -9.75, 7.05), (-32.56, -5.95, 11.05), (-32.56, 5.95, 11.05), (-32.56, 9.75, 7.05), (-32.56, 9.75, 0.9)], r=0.07)]
  | mat("neon", color=(1, 1, 1), emissive=(1, 1, 1))

# ---- expressway pier (x = -44): top at z = 0, foot at z = -16
pier_base = side([(-1.0, -16), (1.0, -16), (1.0, 0), (-1.0, 0)], 3.4) | add(side([(-1.2, -2.2), (1.2, -2.2), (1.2, 0), (-1.2, 0)], 15)) | move(-44, 0, 0)
  | mat("concrete", color=(0.20, 0.21, 0.25), roughness=0.9)

# ---- towers: 20 m footprint, foot at z = 0. Window bands have pseudo-random lengths so floors look half occupied.
def band(x, y, z, l, i, seed) = box(0.5 + (l - 0.5) * rand(i, seed), 0.24, 1.1, at=(x, y, z))
def face(x, seed, n, l) = [band(x + -6 + 6 * (i % 3), -10, 5 + 4 * (i // 3), l, i, seed) for i in range(3 * n)] + [band(x + -6 + 6 * (i % 3), 10, 5 + 4 * (i // 3), l, i, seed + 1) for i in range(3 * n)]
def facex(x, seed, n, l) = [box(0.24, 0.5 + (l - 0.5) * rand(i, seed), 1.1, at=(x - 10, -6 + 6 * (i % 3), 5 + 4 * (i // 3))) for i in range(3 * n)] + [box(0.24, 0.5 + (l - 0.5) * rand(i, seed + 1), 1.1, at=(x + 10, -6 + 6 * (i % 3), 5 + 4 * (i // 3))) for i in range(3 * n)]
towera_base = box(20, 20, 64, z0=0, at=(50, 0, 32)) | mat("tower_a", color=(0.09, 0.10, 0.15), metallic=0.3, roughness=0.55)
towera_top = [box(12, 12, 5, at=(50, 0, 66.5)), cyl(0.2, 14, segs=8, at=(50, 0, 75.9))] | mat("tower_a", color=(0.09, 0.10, 0.15), metallic=0.3, roughness=0.55)
towera_win = face(50, 3, 14, 5.2) + facex(50, 7, 14, 5.2) | mat("win_warm", color=(1, 0.8, 0.5), emissive=(1, 0.68, 0.36))
towerb_base = extrude2d([(-10, -10), (10, -10), (10, 10), (-10, 10)], 0, 44) | add(box(14, 14, 24, at=(0, 0, 55.9))) | move(80, 0, 0) | mat("tower_b", color=(0.07, 0.09, 0.13), metallic=0.3, roughness=0.5)
towerb_win = face(80, 11, 9, 4.6) + facex(80, 17, 9, 4.6) | mat("win_cool", color=(0.6, 0.85, 1), emissive=(0.35, 0.65, 1))
towerb_neon = [box(14.5, 14.5, 0.5, at=(80, 0, z)) for z in [50, 58, 66]] | mat("neon", color=(1, 1, 1), emissive=(1, 1, 1))
towerc_base = cyl(10, 72, segs=12, at=(110, 0, 36)) | mat("tower_a", color=(0.09, 0.10, 0.15), metallic=0.3, roughness=0.55)
towerc_win = [cyl(10.12, 0.7, segs=12, at=(110, 0, 8 + 7 * i)) for i in range(9)] | mat("win_cool", color=(0.6, 0.85, 1), emissive=(0.35, 0.65, 1))
towerc_neon = [cyl(10.3, 0.6, segs=12, at=(110, 0, 71.2))] | mat("neon", color=(1, 1, 1), emissive=(1, 1, 1))
