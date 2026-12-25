"""Al Rafidain Stadium: river -> its trace -> the ground breaks -> the fragments rise -> the bowl between them -> one landscape.
Everything comes from the project's own model (public/assets/stadium/stadium.glb, dumped by dump.mjs)."""
import sys
from lib import *
from shapely.geometry import LineString, Polygon
D = json.load(open(sys.argv[1]))
def mesh(n):
    d = D[n]; m = trimesh.Trimesh(np.array(d['pos']).reshape(-1, 3), np.array(d['idx']).reshape(-1, 3), process=False)
    m.merge_vertices(merge_norm=True, merge_tex=True, digits_vertex=2); m.update_faces(m.nondegenerate_faces()); m.update_faces(m.unique_faces()); m.remove_unreferenced_vertices(); return m
def area(m):   # the plan of a flat layer as one clean polygon
    from shapely.ops import unary_union
    T = m.triangles[:, :, [0, 2]]; P = [Polygon(t).buffer(.15, join_style=2) for t in T if abs((t[1][0]-t[0][0])*(t[2][1]-t[0][1]) - (t[1][1]-t[0][1])*(t[2][0]-t[0][0])) > .02]
    return unary_union(P).buffer(.4).buffer(-.4)
def rim(g, tol=1.5, long=60, holes=True):
    out = []
    for q in getattr(g, 'geoms', [g]):
        for r in [q.exterior] + (list(q.interiors) if holes else []):
            if r.length > long: out.append(np.array(r.simplify(tol).coords))
    return out
flat = lambda P, y=0: [[x, y, z] for x, z in P]
def grow(p, P, d0=0., d1=.9, y=0): p.line(flat(P, y), d=[d0 + (d1 - d0) * k / (len(P) - 1) for k in range(len(P))])
def clip(L, R=1180): return [l for l in L if np.abs(l).max() < 5000]

river, trace, site = Part('river', 1.1), Part('trace', 1.0), Part('site', 1.0)
W = area(mesh('water')); G = area(mesh('grass')); big = max(W.geoms, key=lambda q: q.area); rest = [q for q in W.geoms if q is not big and q.area > 400]
# the site: the outer arc, its two straight sides, and the bank of the river between them
g = np.vstack([np.array(q.exterior.coords) for q in G.geoms]); hull = np.array(Polygon(g).convex_hull.exterior.coords) if False else None
from shapely.geometry import MultiPoint
hu = np.array(MultiPoint(g[g[:, 1] > -100]).convex_hull.exterior.coords)[:-1]; i0 = np.argmin(hu[:, 0]); i1 = np.argmax(hu[:, 0]); L, R = hu[i0], hu[i1]
arc_ = [p for p in hu if p[1] > L[1] + (R[1] - L[1]) * (p[0] - L[0]) / (R[0] - L[0]) + 1]; arc_ = sorted(arc_, key=lambda p: p[0])
bk = np.array(big.exterior.simplify(3).coords); south = []
for x in np.linspace(-552, 740, 60):
    hit = LineString([(x, 400), (x, -1500)]).intersection(big.exterior); ys_ = [q.y for q in getattr(hit, 'geoms', [hit])]; south.append((x, max(ys_) + 6))
south = np.array(LineString(south).simplify(3).coords)
grow(site, np.array([south[0], L, *arc_, R, south[-1]]))
from shapely.geometry import Point
from shapely.ops import linemerge, unary_union
zone = Polygon([L, *arc_, R, *south[::-1]]).buffer(0); disc = Point(80, -150).buffer(985, 64)      # the drawing is cut like a round model base
def cut(p, g, area_, long, tol=1.5, **k):   # the outline of a flat shape, only inside area_
    e = unary_union([q.exterior for q in getattr(g, 'geoms', [g])] + [r for q in getattr(g, 'geoms', [g]) for r in q.interiors]).intersection(area_)
    if e.geom_type != 'LineString': e = linemerge([q for q in e.geoms if q.geom_type == 'LineString'])
    for l in getattr(e, 'geoms', [e]):
        if l.length > long: grow(p, np.array(l.simplify(tol).coords), **k)
cut(river, big, disc, 200, 2)
cut(trace, unary_union(rest), zone, 120, 1.2); cut(trace, area(mesh('stone')), zone, 400, 1.2)

# the fragments: every roof plane of the model, lying on the ground (A) and in its place (B)
roof = mesh('roof'); comps = [c for c in roof.split(only_watertight=False) if c.extents[[0, 2]].max() > 14]
inn, out = Part('fragments'), Part('outer', .9)
for c in comps:
    o = c.bounds.mean(0); r = math.hypot(o[0], o[2]); main = r < 215 and c.bounds[1][1] > 25
    (inn if main else out).mesh(c.vertices, c.faces, flat=lambda v: [v[0], 0, v[2]], d=min(1, r / (260 if main else 800)) * .9, sharp=.3)

# the same fragments as cracks in flat ground: one clean outline each, no overlaps
cracks = Part('cracks', 1.0); done = None
for c in sorted(comps, key=lambda c: -c.extents[0] * c.extents[2]):
    g = area(c); g = g if done is None else g.difference(done.buffer(3)); done = g if done is None else done.union(g)
    for q in getattr(g, 'geoms', [g]):
        if q.area > 250: l = np.array(q.exterior.simplify(1.6).coords); r = math.hypot(*l.mean(0)); cracks.line(flat(l), d=min(1, r / 800) * .85)

# the bowl: its real terraces cut every few metres, over a light surface that hides what is behind it
import fast_simplification as fs
bowl = Part('bowl', .75); b = mesh('bowl'); v, f = fs.simplify(b.vertices.astype('f4'), b.faces.astype('i4'), target_count=3200); bowl.mesh(v, f, flat=lambda q: [q[0], 0, q[2]], lines=False)
def rings(p, m, ys, tol=.5, d=lambda k: 0, long=16):
    for k, y in enumerate(ys):
        g = trimesh.intersections.mesh_plane(m, [0, 1, 0], [0, y, 0]); g = np.round(g[:, :, [0, 2]], 2)
        g = linemerge([LineString(q) for q in g if np.abs(q[0] - q[1]).max() > .02]); 
        for l in getattr(g, 'geoms', [g]):
            if l.length > long: P = np.array(l.simplify(tol).coords); p.line(flat(P), flat(P, y), d=d(k))
ys = np.arange(1.5, 66, 4.6); rings(bowl, b, ys, d=lambda k: .8 * k / len(ys))
low = b.vertices[b.vertices[:, 1] < .5][:, [0, 2]]; c = low.mean(0); w, U = np.linalg.eigh(np.cov((low - c).T)); ax, ay = U[:, 1], U[:, 0]
pitch = Part('pitch', .75); PT = lambda x, y: [c[0] + ax[0]*x + ay[0]*y, 1.6, c[1] + ax[1]*x + ay[1]*y]
circ = lambda r, x=0, a0=0, a1=2*math.pi, n=40: [PT(x + r*math.cos(a0+(a1-a0)*k/n), r*math.sin(a0+(a1-a0)*k/n)) for k in range(n+1)]
pitch.line([PT(-52.5,-34),PT(52.5,-34),PT(52.5,34),PT(-52.5,34)], close=True); pitch.line([PT(0,-34),PT(0,34)]); pitch.line(circ(9.15))
for s in (-1, 1):
    pitch.line([PT(s*52.5,-20.15),PT(s*36,-20.15),PT(s*36,20.15),PT(s*52.5,20.15)]); pitch.line([PT(s*52.5,-9.15),PT(s*47,-9.15),PT(s*47,9.15),PT(s*52.5,9.15)]); a = math.acos(5.5/9.15); pitch.line(circ(9.15, s*41.5, *( (math.pi-a, math.pi+a) if s > 0 else (-a, a)), 12))
walls = Part('walls', .7)
for m in mesh('wall').split(only_watertight=False):
    e = m.extents
    if e[1] > 9 and max(e[0], e[2]) > 30 and math.hypot(*m.bounds.mean(0)[[0, 2]]) < 260:
        if len(m.faces) > 130: vv, ff = fs.simplify(m.vertices.astype('f4'), m.faces.astype('i4'), target_count=110); m = trimesh.Trimesh(vv, ff, process=True)
        walls.mesh(m.vertices, m.faces, flat=lambda q: [q[0], 0, q[2]], d=.2, sharp=.6)
b2 = mesh('bowl2'); second = Part('second', .75); v, f = fs.simplify(b2.vertices.astype('f4'), b2.faces.astype('i4'), target_count=1200); second.mesh(v, f, flat=lambda q: [q[0], 0, q[2]], lines=False); rings(second, b2, np.arange(1.5, 27, 4.2))

green, paths, palms = Part('green', .7, .6), Part('paths', .7, .7), Part('palms', .7, .75)
cut(green, G, zone.buffer(-4), 120, d1=.8); cut(paths, area(mesh('paving')), zone, 160, 1.2, d1=.8)
pal = json.load(open('../../src/scene/stadium/palms.json')); k = 0
for x, y, z in pal:
    if not zone.contains(Point(x, z)): continue
    k += 1
    if k % 3: continue
    h = 11 + (k * 7 % 5); T = [[x, h, z]]; d = min(.9, math.hypot(x, z) / 1100)
    palms.line([[x, 0, z], [x, 0, z]], [[x, 0, z], [x, h, z]], d=d)
    for j in range(5):
        a = j * 1.2566 + k; q = [[x, h, z], [x + 3 * math.cos(a), h + 1.4, z + 3 * math.sin(a)], [x + 5.4 * math.cos(a), h - 1.6, z + 5.4 * math.sin(a)]]
        palms.line([[u, 0, w] for u, v, w in q], q, d=d)
print('palms', k // 3)

P = [river, site, trace, cracks, inn, out, bowl, pitch, walls, second, green, paths, palms]
wide = [80, 0, -150, 520, 985]; frac = [0, 0, -30, 330, 640]; mid = [0, 25, 0, 300, 540]; near = [0, 105, 0, 262, 330]
b1 = {'river': dict(o=1), 'site': dict(o=1), 'trace': dict(o=1)}; low = {'fragments': dict(o=0), 'outer': dict(o=0)}
fr = lambda y=0: {'fragments': dict(o=1, m=1, t=[0, y, 0]), 'outer': dict(o=1, m=1)}
bw = {'bowl': dict(o=1, m=1), 'pitch': dict(o=1), 'walls': dict(o=1, m=1), 'second': dict(o=1, m=1)}
S = [dict(view=wide, parts={'river': dict(o=1), 'site': dict(o=1)}), dict(view=wide, parts=b1), dict(view=frac, parts={**b1, 'cracks': dict(o=1), **low}), dict(view=mid, parts={**b1, **fr()}),
     dict(view=near, parts={**b1, **fr(150), **bw}), dict(view=wide, parts={**b1, **fr(), **bw, 'green': dict(o=1), 'paths': dict(o=1), 'palms': dict(o=1, m=1)})]
save('../../src/assets/form/stadium.json', 10, P, S)
