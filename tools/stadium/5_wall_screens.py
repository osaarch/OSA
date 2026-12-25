"""The four screens: the wall above the last row, where the top of the stands dips and the wall stands clear of the crowd.
For every degree: the wall's distance, the last row under it, the roof over it -> src/scene/stadium/screens.json
    python3 5_wall_screens.py st.json      (st.json comes from tools/form/dump.mjs)"""
import json, math, os, sys
import numpy as np, trimesh
D = json.load(open(sys.argv[1]))
def M(n): d = D[n]; m = trimesh.Trimesh(np.array(d['pos']).reshape(-1, 3), np.array(d['idx']).reshape(-1, 3), process=False); m.merge_vertices(merge_norm=True, merge_tex=True, digits_vertex=2); return m
bowl, wall, roof = M('bowl'), M('wall'), M('roof'); V = bowl.vertices; A = np.arctan2(V[:, 2], V[:, 0]); prof = []; last = 165.
for deg in range(360):
    a = math.radians(deg); u = np.array([math.cos(a), 0, math.sin(a)]); k = np.abs((A - a + np.pi) % (2 * np.pi) - np.pi) < .022
    seat = V[k][:, 1].max(); y = min(69., seat + 3)
    h, _, _ = wall.ray.intersects_location([u * 100 + [0, y, 0]], [u], multiple_hits=False); r = float(np.hypot(h[0][0], h[0][2])) if len(h) else last; last = r
    top = 69.7
    for back in (.6, 3, 7):        # the lowest edge of the roof just in front of the wall
        h, _, _ = roof.ray.intersects_location([u * (r - back) + [0, seat - 1, 0]], [[0, 1, 0]], multiple_hits=False)
        if len(h): top = min(top, h[0][1] - .35)
    prof.append((deg, r, seat + 2.7, top))
prof = np.array(prof)
ok = prof[:, 3] - prof[:, 2] > 1.0; out = []; i0 = int(np.argmin(ok)); run = []
for q in range(361):
    i = (i0 + q) % 360
    if q < 360 and ok[i]: run.append(prof[i].tolist())
    elif run:
        if len(run) > 14: out.append(run)
        run = []
for s in out:
    s = np.array(s); h = s[:, 3] - s[:, 2]; print(int(s[0, 0]), int(s[-1, 0]), 'height max %.1f' % h.max(), 'width %.0f m' % (np.radians(len(s)) * s[:, 1].mean()), 'tops', s[::6, 3].round(1), 'bottoms', s[::6, 2].round(1), 'r', s[::6, 1].round(0))
json.dump([[[int(d), round(r, 2), round(b, 2), round(t, 2)] for d, r, b, t in s] for s in out], open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/scene/stadium/screens.json'), 'w'))
