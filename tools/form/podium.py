"""Graduation podium: Al-Malwiya -> its stepping -> the arch -> half -> steps -> wings -> podium.
The panels are the Rhino model itself (public/assets/products/graduation-podium.glb, dumped by dump.mjs)."""
import sys
from lib import *
D = json.load(open(sys.argv[1])); K = 4.5 / 52   # the 52 m minaret drawn as tall as the podium's world (m)

# ── Al-Malwiya: a square two-step plinth, one ramp winding five times counter-clockwise, a round pavilion on top
mal = Part('malwiya'); TURNS, N = 5, 72; RB, W = 14.2, 2.25; Y0, YT = 3.0, 46.0; PITCH = (YT - Y0) / TURNS
R = lambda u: RB - W * u                       # u in turns
H = lambda u: Y0 + PITCH * min(max(u, 0), TURNS)
pt = lambda r, y, u: [r * math.cos(2 * math.pi * u - .5) * K, y * K, -r * math.sin(2 * math.pi * u - .5) * K]
V, F, tag = [], [], []
M = TURNS * N
for i in range(M + 1):
    u = i / N; low = H(u - 1) if u >= 1 else Y0; inner = R(u + 1)
    V += [pt(R(u), low, u), pt(R(u), H(u), u), pt(inner, H(u), u)]
for i in range(M):
    a, b = 3 * i, 3 * i + 3; F += [[a, b, b + 1], [a, b + 1, a + 1], [a + 1, b + 1, b + 2], [a + 1, b + 2, a + 2]]
i = mal._v(V, None, [.15 + .6 * (k // 3) / M for k in range(len(V))]); mal.F += [[i + a for a in f] for f in F]
for k in range(M):
    a = i + 3 * k; mal.L.append([a + 1, a + 4]); mal.L.append([a, a + 3])            # the edge of the ramp, the foot of the wall
    n0 = lambda j: [math.cos(2 * math.pi * (j + .5) / N - .5), 0, -math.sin(2 * math.pi * (j + .5) / N - .5)]
    mal.S.append([a, a + 1]); mal.SN.append(n0(k - 1) + n0(k))                       # the walls only where they turn away
mal.L += [[i, i + 1], [i + 3 * M, i + 3 * M + 1], [i + 3 * M + 1, i + 3 * M + 2]]
rt = R(TURNS + 1) + W  # the platform under the pavilion
v, f = revolve([(rt * K, (YT - PITCH) * K), (rt * K, YT * K), (0, YT * K)], 60); mal.mesh(v, f, d=.78, smooth=True)
rp = 2.35; v, f = revolve([(rp * K, YT * K), (rp * K, 52 * K), (0, 52 * K)], 60); mal.mesh(v, f, d=.85, smooth=True)
for k in range(8):   # its eight arched niches
    c = 2 * math.pi * k / 8 + .2; mal.line([[(rp + .03) * math.cos(c + x / rp) * K, (YT + .5 + y) * K, -(rp + .03) * math.sin(c + x / rp) * K] for x, y in arch(1.05, 3.9, 6)], d=.95)
for hw, y0, y1 in ((16.6, 0, 1.5), (15.9, 1.5, 3.0)): mal.prism([(-hw * K, -hw * K), (hw * K, -hw * K), (hw * K, hw * K), (-hw * K, hw * K)], (y1 - y0) * K, y0 * K, flat=False)

# ── its stepping: the front view of the tower, tier by tier, as a plate; one half of it is a stair
prof = [(16.6, 0), (16.6, 1.5), (15.9, 1.5), (15.9, 3)]
for k in range(TURNS): prof += [(R(k + .25), Y0 + PITCH * k), (R(k + .25), Y0 + PITCH * (k + 1))]
prof += [(rp, YT), (rp, 52)]; half = [(x * K, y * K) for x, y in prof]
stepL = Part('stepL'); stepR = Part('stepR')
plate(stepR, [(0, 0)] + half + [(0, 52 * K)], -.17, .17); plate(stepL, [(0, 0)] + [(-x, y) for x, y in half] + [(0, 52 * K)], -.17, .17)

# ── the gateway arch (the profile of the tallest panel), whole, then cut along its axis
HALF = [(-69.2, 0), (-69.3, -343.2), (-68.3, -350.8), (-65.3, -358.2), (-57.5, -367), (0, -400.5), (0, 0)]; e = 1.75
hl = [(x / 100 * e, -y / 100 * 1.06) for x, y in HALF]
archL, archR = Part('archL'), Part('archR'); plate(archL, hl, -.17, .17); plate(archR, [(-x, y) for x, y in hl], -.17, .17)

# ── the real panels
P = [mal, stepL, stepR, archL, archR]; names = {}
for n, d in D.items():
    V = np.array(d['pos']).reshape(-1, 3); F = np.array(d['idx']).reshape(-1, 3); m = trimesh.Trimesh(V, F, process=False); m.merge_vertices(merge_norm=True, merge_tex=True, digits_vertex=3); m.update_faces(m.nondegenerate_faces()); m.remove_unreferenced_vertices()
    p = Part(n.replace('-', '')); p.mesh(m.vertices, m.faces, sharp=.42, smooth=True); P.append(p); names[p.name] = m.bounds
arc = [n for n in names if n.startswith('arch')and n[4:].isdigit()]; win = [n for n in names if n.startswith('wings')]; stp = [n for n in names if n.startswith('steps')]
cx = {n: (names[n][0][0] + names[n][1][0]) / 2 for n in names}
on = lambda ns, **k: {n: dict(o=1, **k) for n in ns}
hid = lambda ns, f: {n: dict(o=0, t=f(n)) for n in ns}
toC = lambda n: [round(-cx[n] * .75, 3), 0, 0]
low = lambda n: [0, -.55, 0]
wide = [0, 1.75, .3, 3.35, 4.15]; tall = [0, 2.15, 0, 2.95, 2.3]
rest = {**hid(arc, toC), **hid(win, toC), **hid(stp, low)}
S = [
  dict(view=tall, parts={'malwiya': dict(o=1), 'stepL': dict(o=0), 'stepR': dict(o=0), 'archL': dict(o=0), 'archR': dict(o=0), **rest}),
  dict(view=tall, parts={'malwiya': dict(o=0, s=[1, 1, .06]), 'stepL': dict(o=1), 'stepR': dict(o=1), 'archL': dict(o=0), 'archR': dict(o=0), **rest}),
  dict(view=tall, parts={'malwiya': dict(o=0, s=[1, 1, .06]), 'stepL': dict(o=0, t=[-1.6, 0, 0]), 'stepR': dict(o=0, t=[1.6, 0, 0]), 'archL': dict(o=1), 'archR': dict(o=1), **rest}),
  dict(view=tall, parts={'malwiya': dict(o=0), 'stepL': dict(o=0), 'stepR': dict(o=0), 'archL': dict(o=1, t=[-.55, 0, 0]), 'archR': dict(o=1, t=[.55, 0, 0]), **rest}),
  dict(view=tall, parts={'malwiya': dict(o=0), 'stepL': dict(o=0), 'stepR': dict(o=0), 'archL': dict(o=0, t=[-.3, 0, -.5]), 'archR': dict(o=0, t=[.3, 0, -.5]), **on(arc), **hid(win, toC), **hid(stp, low)}),
  dict(view=wide, parts={'malwiya': dict(o=0), 'stepL': dict(o=0), 'stepR': dict(o=0), 'archL': dict(o=0), 'archR': dict(o=0), **on(arc), **on(win), **hid(stp, low)}),
  dict(view=wide, parts={'malwiya': dict(o=0), 'stepL': dict(o=0), 'stepR': dict(o=0), 'archL': dict(o=0), 'archR': dict(o=0), **on(arc), **on(win), **on(stp)}),
]
save('../../src/assets/form/podium.json', 1000, P, S)
