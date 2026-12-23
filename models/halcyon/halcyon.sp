# Halcyon v5: long, low red capsule motorcycle slung between two oversized fat wheels, open mid-section
# with trellis frame and an electric drive (motor, battery, inverter). See SPEC.md.
# Meters, Z-up, X forward, wheels on the ground at z=0.
wr = 0.37
tr = 0.12
wb = 1.80
fx = wb / 2
rx = -wb / 2
kf = 1.25
kr = 1.667

# Side-profile helper: polygon in (x, z), extruded symmetrically across Y.
def side(pts, w) = extrude2d(pts, -w / 2, w / 2) | rot(90, 0, 0)
# Section helper: polygon in (y, z), extruded along X from x0 to x1.
def xsect(pts, x0, x1) = extrude2d(pts, x0, x1) | rot(90, 0, 0) | rot(0, 0, 90)
def well(x, k) = cyl(wr + 0.02, 2 * (tr * k + 0.055), segs=56, axis=y, at=(x, 0, wr))

# Wheels: fat tires with tread grooves and gold sidewall stripes, domed red hub covers, silver ring at the tire.
def tire(x, k) = torus(wr - tr, tr, segs=64, rings=20, rot=(90, 0, 0), at=(x, 0, wr))
  | cut([torus(wr - tr + sqrt(tr * tr - g * g), 0.007, segs=64, rings=8, rot=(90, 0, 0), at=(x, g, wr)) for g in [-0.04, 0, 0.04]])
  | scale(1, k, 1)
def dome(x, k) = revolve([(0, -(tr * k + 0.035)), (0.13, -(tr * k + 0.03)), (0.24, -(tr * k + 0.012)), (0.30, -(tr * k - 0.02)), (0.30, tr * k - 0.02), (0.24, tr * k + 0.012), (0.13, tr * k + 0.03), (0, tr * k + 0.035)], segs=64)
  | rot(90, 0, 0) | move(x, 0, wr)
  | cut([torus(0.20, 0.007, segs=64, rings=8, rot=(90, 0, 0), at=(x, s * (tr * k + 0.019), wr)) for s in [-1, 1]])
def ports(x, k) = [cyl(0.022, 0.03, segs=20, axis=y, at=(x + 0.13 * cos(pi * (i // 2) / 3), (2 * (i % 2) - 1) * (tr * k + 0.03), wr + 0.13 * sin(pi * (i // 2) / 3))) for i in range(12)]
def ring(x, k) = [torus(0.30, 0.01, segs=64, rings=8, rot=(90, 0, 0), at=(x, s * (tr * k - 0.012), wr)) for s in [-1, 1]]
def stripe(x, k) = [torus(0.33, 0.006, segs=64, rings=8, rot=(90, 0, 0), at=(x, s * k * 0.0894, wr)) for s in [-1, 1]]
tires = [tire(fx, kf), tire(rx, kr)] | mat("rubber", color=(0.05, 0.05, 0.06), roughness=0.9)
stripes = stripe(fx, kf) + stripe(rx, kr) | mat("gold", color=(0.85, 0.65, 0.2), metallic=0.6, roughness=0.35)
hubs = [dome(fx, kf) | cut(ports(fx, kf)), dome(rx, kr)] | mat("red_paint", color=(0.88, 0.16, 0.08), metallic=0.3, roughness=0.2)
rims = ring(fx, kf) + ring(rx, kr) | mat("chrome", color=(0.8, 0.82, 0.85), metallic=1.0, roughness=0.12)
hub_caps = [cyl(0.055, 0.03, segs=32, axis=y, at=(rx + 0.08, s * (tr * kr + 0.03), wr + 0.17)) | bevel(outer_rim, 0.01) for s in [-1, 1]]
  | mat("chrome", color=(0.8, 0.82, 0.85), metallic=1.0, roughness=0.12)

# Front fairing: narrow upper body over a wider lower flank, shoulder crease between, raked nose.
# The lower flanks hang beside the front wheel; the chin cuts diagonally behind it into the keel.
fairing_upper = side([(0.20, 0.60), (0.99, 0.60), (1.00, 0.70), (0.95, 0.80), (0.80, 0.84), (0.20, 0.83)], 0.34)
  | bevel(all, 0.035, segs=3)
  | cut(well(fx, kf))
  | mat("red_paint", color=(0.88, 0.16, 0.08), metallic=0.3, roughness=0.2)
fairing_lower = side([(0.24, 0.26), (0.53, 0.42), (0.98, 0.42), (1.03, 0.50), (1.02, 0.62), (0.97, 0.72), (0.22, 0.72)], 0.47)
  | bevel(all, 0.03, segs=3)
  | cut(well(fx, kf))
  | cut([box(0.014, 0.03, 0.12, at=(0.30 + 0.04 * (i // 2), (2 * (i % 2) - 1) * 0.235, 0.55)) for i in range(8)])
  | mat("red_paint", color=(0.88, 0.16, 0.08), metallic=0.3, roughness=0.2)
sensors = [cyl(0.025, 0.012, segs=24, axis=y, at=(0.75, s * 0.238, 0.64)) | bevel(outer_rim, 0.004) for s in [-1, 1]]
  | mat("chrome", color=(0.8, 0.82, 0.85), metallic=1.0, roughness=0.12)

# Stepped tank on the upper body, raised faceted center ridge.
tank = [side([(0.30, 0.82), (0.30, 0.86), (0.50, 0.88), (0.80, 0.86), (0.90, 0.82)], 0.26) | bevel(all, 0.02, segs=2),
        side([(0.56, 0.87), (0.56, 0.90), (0.64, 0.92), (0.80, 0.89), (0.80, 0.86)], 0.14) | bevel(all, 0.015, segs=2)]
  | mat("red_paint", color=(0.88, 0.16, 0.08), metallic=0.3, roughness=0.2)

# Windscreen: thin smoked sheet, open at the bottom and rear, tapered in plan, center dip between two horns.
_scr = side([(0.30, 0.80), (0.97, 0.80), (0.88, 0.88), (0.76, 0.96), (0.62, 1.02), (0.48, 1.05), (0.36, 1.06), (0.30, 1.05)], 0.40)
  | intersect(extrude2d([(0.2, -0.16), (0.45, -0.17), (1.0, -0.14), (1.0, 0.14), (0.45, 0.17), (0.2, 0.16)], 0, 1.5))
screen = _scr
  | cut(_scr | move(-0.30, 0, -0.80) | scale(1.036, 0.97, 0.985) | move(0.27, 0, 0.79))
  | cut(cyl(0.13, 0.28, segs=40, axis=x, at=(0.39, 0, 1.03)))
  | cut(box(0.08, 0.10, 0.06), at=[(0.645, 0.18, 0.86), (0.645, -0.18, 0.86)])
  | mat("smoke_glass", color=(0.06, 0.06, 0.08, 0.6), alpha=0.6, transmission=0.3, roughness=0.04, double_sided=true)

# Clip-on grips: low stubs on the fairing top; grips angle out and back through notches in the screen sides.
clipons = [tube([(0.67, s * 0.15, 0.82), (0.665, s * 0.17, 0.85), (0.66, s * 0.19, 0.87)], r=0.016) for s in [-1, 1]]
  | mat("gunmetal", color=(0.22, 0.23, 0.26), metallic=0.85, roughness=0.35)
grips = [tube([(0.66, s * 0.19, 0.87), (0.63, s * 0.31, 0.845)], r=0.026) for s in [-1, 1]]
  | mat("grip_black", color=(0.06, 0.06, 0.07), roughness=0.8)

# Open mid-section. Trellis frame: top and bottom rails per side joined by zigzag diagonals.
def rails(s) = [tube([(0.30, s * 0.145, 0.60), (-0.44, s * 0.145, 0.58)], r=0.012), tube([(0.30, s * 0.145, 0.43), (-0.44, s * 0.145, 0.44)], r=0.012)]
def zig(s) = [tube([(0.28 - 0.17 * j, s * 0.145, 0.595), (0.195 - 0.17 * j, s * 0.145, 0.435)], r=0.01) for j in range(4)]
def zag(s) = [tube([(0.195 - 0.17 * j, s * 0.145, 0.435), (0.11 - 0.17 * j, s * 0.145, 0.595)], r=0.01) for j in range(4)]
frame = rails(1) + rails(-1) + zig(1) + zig(-1) + zag(1) + zag(-1) | mat("frame_black", color=(0.05, 0.05, 0.06), metallic=0.6, roughness=0.45)
# Knee panels close the mid-section above z=0.45: shallow knee recesses, a window showing the cylinder fins.
knee_panels = side([(0.24, 0.465), (0.24, 0.70), (0.08, 0.66), (-0.05, 0.58), (-0.42, 0.56), (-0.42, 0.465)], 0.40) | bevel(all, 0.015, segs=2)
  | cut(box(0.17, 0.02, 0.20), at=[(0.135, 0.20, 0.62), (0.135, -0.20, 0.62)])
  | cut(box(0.26, 0.5, 0.08, at=(-0.03, 0, 0.51)))
  | mat("red_paint", color=(0.88, 0.16, 0.08), metallic=0.3, roughness=0.2)

# Electric drive: large finned drum motor ahead of the pegs with ribbed side caps and a glowing coil ring,
# battery pack above it, finned inverter behind it, orange high-voltage cables.
motor = cyl(0.14, 0.24, segs=56, axis=y, at=(0.03, 0, 0.298)) | bevel(outer_rim, 0.02, segs=3)
  | mat("alloy", color=(0.62, 0.63, 0.66), metallic=0.9, roughness=0.35)
motor_fins = [cyl(0.15, 0.008, segs=56, axis=y, at=(0.03, -0.09 + 0.03 * i, 0.298)) for i in range(7)]
  | mat("fin_dark", color=(0.12, 0.12, 0.13), metallic=0.7, roughness=0.4)
motor_caps = [cyl(0.11, 0.03, segs=48, axis=y, at=(0.03, s * 0.13, 0.30)) | bevel(outer_rim, 0.01, segs=2)
              | cut([box(0.012, 0.02, 0.07, rot=(0, 30 * i, 0), at=(0.03 + 0.07 * sin(pi * i / 6), s * 0.145, 0.30 + 0.07 * cos(pi * i / 6))) for i in range(12)]) for s in [-1, 1]]
  | mat("chrome", color=(0.8, 0.82, 0.85), metallic=1.0, roughness=0.12)
motor_hubs = [cyl(0.035, 0.03, segs=32, axis=y, at=(0.03, s * 0.15, 0.30)) | bevel(outer_rim, 0.008) for s in [-1, 1]]
  | mat("gunmetal", color=(0.22, 0.23, 0.26), metallic=0.85, roughness=0.35)
coil_glow = [torus(0.128, 0.006, segs=56, rings=8, rot=(90, 0, 0), at=(0.03, s * 0.122, 0.30)) for s in [-1, 1]]
  | mat("coil_blue", color=(0.3, 0.7, 1.0), emissive=(0.3, 0.7, 1.0), emissive_strength=5)
battery = box(0.40, 0.22, 0.12, at=(-0.03, 0, 0.515)) | bevel(all, 0.015, segs=2)
  | cut(box(0.008, 0.3, 0.08), at=[(-0.19 + 0.04 * i, 0, 0.51) for i in range(9)])
  | mat("battery_dark", color=(0.10, 0.11, 0.13), metallic=0.4, roughness=0.5)
inverter = box(0.10, 0.16, 0.12, at=(-0.26, 0, 0.30)) | bevel(all, 0.012, segs=2)
  | cut(box(0.12, 0.012, 0.08), at=[(-0.26, -0.06 + 0.024 * i, 0.34) for i in range(6)])
  | mat("alloy", color=(0.62, 0.63, 0.66), metallic=0.9, roughness=0.35)
hv_cables = [tube([(-0.22, s * 0.05, 0.33), (-0.17, s * 0.08, 0.36), (-0.12, s * 0.09, 0.33)], r=0.012) for s in [-1, 1]] + [tube([(-0.24, s * 0.04, 0.36), (-0.22, s * 0.05, 0.42), (-0.20, s * 0.05, 0.46)], r=0.012) for s in [-1, 1]]
  | mat("hv_orange", color=(1.0, 0.45, 0.05), roughness=0.5)

# Rear-set footpegs on brackets off the lower frame rail.
pegs = [cyl(0.013, 0.10, segs=20, axis=y, at=(-0.14, s * 0.25, 0.30)) | cut([cyl(0.016, 0.004, segs=20, axis=y, at=(-0.14, s * (0.21 + 0.02 * i), 0.30)) for i in range(5)]) for s in [-1, 1]]
  | mat("alloy", color=(0.62, 0.63, 0.66), metallic=0.9, roughness=0.35)
peg_brackets = [box(0.04, 0.05, 0.17, at=(-0.14, s * 0.175, 0.37)) | bevel(all, 0.008) for s in [-1, 1]]
  | mat("frame_black", color=(0.05, 0.05, 0.06), metallic=0.6, roughness=0.45)
skid = side([(0.30, 0.27), (0.14, 0.10), (-0.24, 0.10), (-0.42, 0.26), (-0.36, 0.28), (-0.20, 0.14), (0.10, 0.14), (0.24, 0.29)], 0.26)
  | bevel(all, 0.01)
  | mat("gunmetal", color=(0.22, 0.23, 0.26), metallic=0.85, roughness=0.35)

# Seat: low quilted pan with side bolsters, low padded bum-stop backed by the tail hood.
seat = [side([(0.18, 0.58), (0.18, 0.63), (0.10, 0.65), (-0.38, 0.65), (-0.40, 0.58)], 0.36) | bevel(all, 0.025, segs=3)
        | cut(box(0.014, 0.5, 0.04), at=[(-0.02, 0, 0.65), (-0.20, 0, 0.65)])
        | cut(box(0.50, 0.012, 0.03), at=[(-0.10, -0.07, 0.65), (-0.10, 0.07, 0.65)]),
        side([(-0.38, 0.60), (-0.38, 0.80), (-0.41, 0.82), (-0.46, 0.82), (-0.46, 0.60)], 0.32) | bevel(all, 0.02, segs=3)]
  | mat("seat_black", color=(0.07, 0.07, 0.08), roughness=0.7)
bolsters = [sphere(1, segs=32, rings=16) | scale(0.25, 0.035, 0.03) | move(-0.10, s * 0.165, 0.65) for s in [-1, 1]]
  | mat("seat_black", color=(0.07, 0.07, 0.08), roughness=0.7)
leds = [tube([(-0.375, s * 0.15, 0.64), (-0.375, s * 0.15, 0.79)], r=0.006) for s in [-1, 1]]
  | mat("blue_led", color=(0.2, 0.5, 1.0), emissive=(0.2, 0.5, 1.0), emissive_strength=4)

# Tail: narrow rounded hood rising behind the rider's lower back, then a long fender sloping over the rear tire.
_hood = side([(-0.42, 0.56), (-0.44, 0.88), (-0.48, 0.98), (-0.54, 1.02), (-0.64, 1.01), (-0.70, 0.95), (-0.70, 0.56)], 0.40)
  | intersect(union([cyl(0.20, 0.6, segs=40, axis=x, at=(-0.56, 0, 0.82)), box(0.6, 0.40, 0.40, at=(-0.56, 0, 0.62))]))
_fender = side([(-0.50, 0.46), (-0.56, 0.98), (-0.72, 0.93), (-0.88, 0.86), (-1.00, 0.80), (-1.07, 0.77), (-1.09, 0.73), (-1.05, 0.70), (-0.90, 0.62), (-0.70, 0.50)], 0.48)
  | bevel(all, 0.03, segs=3)
tail = union([_hood, _fender]) | cut(well(rx, kr))
  | mat("red_paint", color=(0.88, 0.16, 0.08), metallic=0.3, roughness=0.2)

# Swingarm: one massive stepped arm per side on a diagonal from the body pivot to the rear hub center.
def seg(len, h, t, u, s) = box(len, t, h) | bevel(all, 0.025, segs=2) | rot(0, -9.1, 0) | move(-0.40 - 0.5 * u, s * 0.30, 0.45 - 0.08 * u)
def arm(s) = [seg(0.21, 0.24, 0.14, 0.17, s), seg(0.20, 0.21, 0.125, 0.50, s), seg(0.19, 0.18, 0.11, 0.83, s)]
swingarm = arm(1) + arm(-1) | mat("red_paint", color=(0.88, 0.16, 0.08), metallic=0.3, roughness=0.2)
arm_caps = [cyl(0.075, 0.03, segs=40, axis=y, at=(rx, s * 0.37, wr)) | bevel(outer_rim, 0.012, segs=2) for s in [-1, 1]]
  | mat("red_paint", color=(0.88, 0.16, 0.08), metallic=0.3, roughness=0.2)

# Lamps: headlight low on the nose, amber corner markers, amber top lamp, red tail bar under the fender tip.
headlight = cyl(0.035, 0.025, segs=32, axis=x) | rot(0, -25, 0) | move(0.968, 0, 0.775)
  | mat("white_lamp", color=(1.0, 0.95, 0.85), emissive=(1.0, 0.95, 0.85), emissive_strength=4)
markers = [box(0.06, 0.02, 0.025, at=(0.23, s * 0.17, 0.79)) | bevel(all, 0.006) for s in [-1, 1]]
  | mat("amber_lamp", color=(1.0, 0.6, 0.15), emissive=(1.0, 0.55, 0.1), emissive_strength=3)
top_lamp = sphere(0.04, segs=24, rings=12) | scale(1.4, 1, 0.8) | move(-0.58, 0, 1.02)
  | mat("amber_lamp", color=(1.0, 0.6, 0.15), emissive=(1.0, 0.55, 0.1), emissive_strength=3)
taillight = box(0.02, 0.24, 0.03, at=(-1.09, 0, 0.745)) | bevel(vertical, 0.008)
  | mat("red_lamp", color=(1.0, 0.15, 0.1), emissive=(1.0, 0.1, 0.05), emissive_strength=4)

# Fit check: hidden 1.75 m rider in an 18-degree tuck (SPEC section 15). Helpers only, never exported.
# To see the rider, append rider_view.sp:  cat halcyon.sp rider_view.sp | sculta eval --scene --render out.png
# limb(): tapered segment from (x0,y0,z0) to (x1,y1,z1), radius r0 at the start and r1 at the end.
def len3(dx, dy, dz) = sqrt(dx * dx + dy * dy + dz * dz)
def limb(x0, y0, z0, x1, y1, z1, r0, r1) = cone(r0, r1, len3(x1 - x0, y1 - y0, z1 - z0), segs=24)
  | rot(0, acos((z1 - z0) / len3(x1 - x0, y1 - y0, z1 - z0)) * 180 / pi, 0) | rot(0, 0, atan2(y1 - y0, x1 - x0) * 180 / pi)
  | move((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
def blob(sx, sy, sz, p, x, y, z) = sphere(1, segs=24, rings=14) | scale(sx, sy, sz) | rot(0, p, 0) | move(x, y, z)
# Joints (SPEC section 15): shoulder S, elbow E, wrist W, hip H, knee K, ankle A (mirrored in y by s).
def r_arm(s) = [sphere(0.058, segs=20, rings=10) | move(0.195, s * 0.185, 0.90), limb(0.195, s * 0.185, 0.90, 0.43, s * 0.27, 0.84, 0.048, 0.038), sphere(0.039, segs=20, rings=10) | move(0.43, s * 0.27, 0.84), limb(0.43, s * 0.27, 0.84, 0.615, s * 0.29, 0.855, 0.038, 0.029)]
def r_leg(s) = [limb(-0.30, s * 0.10, 0.74, 0.14, s * 0.25, 0.65, 0.08, 0.052), sphere(0.052, segs=20, rings=10) | move(0.14, s * 0.25, 0.65), limb(0.14, s * 0.25, 0.65, -0.20, s * 0.27, 0.37, 0.05, 0.036)]
_r_jacket = union([limb(-0.30, 0, 0.77, 0.12, 0, 0.90, 0.12, 0.14), blob(0.15, 0.15, 0.11, -18, -0.08, 0, 0.84), blob(0.17, 0.20, 0.125, -18, 0.07, 0, 0.885), limb(0.17, 0, 0.90, 0.26, 0, 0.955, 0.08, 0.072) | cut(limb(0.15, 0, 0.89, 0.30, 0, 0.98, 0.056, 0.05))] + r_arm(1) + r_arm(-1))
_r_pants = union([blob(0.13, 0.17, 0.11, -18, -0.29, 0, 0.765)] + r_leg(1) + r_leg(-1))
_r_skin = union([limb(0.21, 0, 0.915, 0.30, 0, 0.98, 0.048, 0.042), blob(0.095, 0.075, 0.105, -10, 0.36, 0, 1.03), blob(0.055, 0.06, 0.045, 0, 0.405, 0, 0.975), cone(0.013, 0.005, 0.02, segs=12) | rot(0, 100, 0) | move(0.452, 0, 1.025), blob(0.012, 0.008, 0.028, 0, 0.35, 0.077, 1.03), blob(0.012, 0.008, 0.028, 0, 0.35, -0.077, 1.03)])
_r_hair = union([blob(0.105, 0.083, 0.105, -10, 0.345, 0, 1.045) | cut(box(0.2, 0.3, 0.2, at=(0.51, 0, 0.97))), limb(0.30, 0, 1.12, 0.21, 0, 1.15, 0.03, 0.004), limb(0.28, 0.05, 1.11, 0.20, 0.09, 1.12, 0.025, 0.004), limb(0.28, -0.05, 1.11, 0.20, -0.09, 1.12, 0.025, 0.004), limb(0.39, 0, 1.12, 0.45, 0, 1.10, 0.025, 0.004)])
_r_gloves = union([blob(0.05, 0.045, 0.032, 0, 0.637, s * 0.285, 0.852) for s in [-1, 1]] + [blob(0.022, 0.012, 0.012, 0, 0.632, s * 0.25, 0.87) for s in [-1, 1]])
_r_boots = union([limb(-0.20, s * 0.27, 0.37, -0.084, s * 0.267, 0.47, 0.042, 0.045) for s in [-1, 1]] + [blob(0.12, 0.045, 0.042, 11.6, -0.14, s * 0.26, 0.322) for s in [-1, 1]] + [box(0.05, 0.08, 0.03, at=(-0.235, s * 0.26, 0.31)) for s in [-1, 1]])
_rider = union([_r_jacket, _r_pants, _r_skin, _r_hair, _r_gloves, _r_boots])
