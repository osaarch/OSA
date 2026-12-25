"""A footballer, made from scratch: rounded volumes -> one smooth surface per layer (skin, hair, shirt, shorts, socks, boots)
-> a skeleton -> one running cycle, baked as vertex positions (src/assets/stadium/player.json).
x = forward, y = up, z = to the side; metres; feet on y = 0. Frame 0 stands, frames 1..N are the run."""
import numpy as np, json, base64, sys, os
from skimage import measure
import fast_simplification as fs
H = .0125; X = np.arange(-.34, .40, H); Y = np.arange(-.03, 1.90, H); Z = np.arange(-.46, .46 + H, H)
G = np.stack(np.meshgrid(X, Y, Z, indexing='ij'), -1)
v = lambda *a: np.array(a, float)
def cone(a, b, ra, rb, sq=(1, 1, 1)):       # a limb: a capsule whose radius runs from ra to rb
    q = np.array(sq, float); p = G / q; a = v(*a) / q; b = v(*b) / q; ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def ell(c, r): d = (G - v(*c)) / v(*r); k = np.linalg.norm(d, axis=-1); return (k - 1) * min(r)
def tube(rows):                               # an upright body: (y, centre x, half depth, half width)
    R = np.array(rows, float); y = G[..., 1]; f = lambda k: np.interp(y, R[:, 0], R[:, k]); d = np.sqrt(((G[..., 0] - f(1)) / f(2)) ** 2 + (np.abs(G[..., 2]) / f(3)) ** 2)
    return np.maximum((d - 1) * f(2), np.maximum(R[0, 0] - y, y - R[-1, 0]))
def U(k, *s):
    r = s[0]
    for b in s[1:]: h = np.clip(.5 + .5 * (b - r) / k, 0, 1); r = b * (1 - h) + r * h - k * h * (1 - h)
    return r
cut = lambda d, n, o: np.maximum(d, G @ v(*n) - o)
J = {}
for s, k in ((1, 'R'), (-1, 'L')):
    J['hip' + k] = v(0, .925, s * .092); J['knee' + k] = v(.012, .50, s * .098); J['ank' + k] = v(-.012, .085, s * .098); J['toe' + k] = v(.15, .03, s * .108)
    J['sho' + k] = v(-.005, 1.45, s * .178); J['elb' + k] = v(-.02, 1.165, s * .262); J['wri' + k] = v(.03, .925, s * .315); J['fin' + k] = v(.06, .80, s * .325)
J['pel'] = v(0, .96, 0); J['che'] = v(0, 1.24, 0); J['nec'] = v(-.005, 1.505, 0); J['hed'] = v(.018, 1.70, 0)
lerp = lambda a, b, t: a + (b - a) * t
S = []
for k, s in (('R', 1), ('L', -1)):
    h, n, a, t, sh, e, w, f = (J[j + k] for j in ('hip', 'knee', 'ank', 'toe', 'sho', 'elb', 'wri', 'fin'))
    S.append(dict(
        leg=U(.03, cone(h, n, .083, .054), cone(n + v(-.004, .02, 0), n + v(.012, -.04, 0), .055, .05), cone(n, lerp(n, a, .32) + v(-.022, 0, 0), .047, .055), cone(lerp(n, a, .32) + v(-.022, 0, 0), a, .053, .034)),
        arm=U(.02, cone(lerp(sh, e, .3), lerp(sh, e, .45), .044, .046), cone(lerp(sh, e, .45), e, .046, .036), cone(e, lerp(e, w, .3), .038, .038), cone(lerp(e, w, .3), w, .038, .025), cone(w, lerp(w, f, .5), .025, .033, (1, 1, .62)), cone(lerp(w, f, .5), f, .031, .018, (1, 1, .62)), cone(w + v(.01, -.02, 0), lerp(w, f, .5) + v(.035, 0, -.0 * s), .015, .011)),
        sleeve=(cone(sh + v(0, -.026, -s * .022), lerp(sh, e, .62), .060, .073), sh, e),
        short=cone(h + v(0, -.06, 0), lerp(h, n, .74) + v(.004, 0, s * .006), .096, .106),
        sock=U(.02, cone(lerp(n, a, .16), lerp(n, a, .36) + v(-.02, 0, 0), .056, .062), cone(lerp(n, a, .36) + v(-.02, 0, 0), a + v(0, -.005, 0), .06, .042)),
        boot=U(.03, cone(a + v(-.02, -.035, 0), t + v(-.05, .012, 0), .043, .036, (1, .95, .9)), cone(t + v(-.06, .01, 0), t + v(.02, .004, 0), .034, .027, (1, .8, 1.15)), cone(a, a + v(.0, -.03, 0), .043, .042))))
head = U(.03, ell((.012, 1.715, 0), (.098, .112, .077)), ell((.034, 1.655, 0), (.068, .068, .058)), ell((.062, 1.632, 0), (.028, .024, .03)), cone((-.022, 1.60, 0), (-.012, 1.47, 0), .054, .06))
head = U(.012, head, ell((.108, 1.692, 0), (.02, .028, .013)), *[ell((.0, 1.695, s * .078), (.02, .033, .012)) for s in (1, -1)])
torso = tube([(.885, .006, .142, .204), (.95, .004, .134, .192), (1.02, .002, .122, .174), (1.10, 0, .116, .166), (1.22, 0, .124, .180), (1.33, .002, .130, .192), (1.41, -.004, .116, .186), (1.455, -.008, .092, .150), (1.50, -.012, .072, .082), (1.525, -.012, .06, .064)])
shirt = torso
for q in S: d, a, b = q['sleeve']; n = (b - a) / np.linalg.norm(b - a); e = lerp(a, b, .60); shirt = U(.045, shirt, cut(d, n, e @ n))
hips = tube([(.74, .0, .10, .11), (.84, -.006, .120, .176), (.92, -.004, .108, .160), (.97, 0, .096, .145)])
shorts = U(.03, hips, S[0]['short'], S[1]['short']); shorts = np.maximum(shorts, .60 - G[..., 1])
hair = np.maximum(U(.02, ell((.004, 1.722, 0), (.105, .118, .086)), ell((-.03, 1.68, 0), (.078, .085, .078))), np.maximum((G @ v(.75, -.66, 0)) - (.75 * .075 - .66 * 1.752), 1.632 - G[..., 1]))
L = [('skin', U(.0001, head, *[q['leg'] for q in S], *[q['arm'] for q in S]), 1900, 0), ('shirt', shirt, 1100, 1), ('shorts', shorts, 620, 2), ('hair', hair, 300, 3), ('socks', np.minimum(S[0]['sock'], S[1]['sock']), 420, 4), ('boots', np.minimum(S[0]['boot'], S[1]['boot']), 420, 5)]
V, F, P = [], [], []
for name, d, target, code in L:
    p, f, _, _ = measure.marching_cubes(d, 0, spacing=(H, H, H)); p += [X[0], Y[0], Z[0]]
    if name == 'skin':   # what the clothes hide is left out
        c = p[f].mean(1); hid = ((c[:, 1] > .70) & (np.abs(c[:, 2]) < .215) & (c[:, 1] < 1.44) & ~((np.abs(c[:, 2]) > .2) & (c[:, 1] < 1.25))) | ((c[:, 1] < .40) & (np.abs(c[:, 2]) < .2)); f = f[~hid]
    u = np.unique(f); m = -np.ones(len(p), int); m[u] = range(len(u)); p, f = p[u], m[f]
    p, f = fs.simplify(p.astype('f4'), f.astype('i4'), target_count=target, agg=4)
    n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); c = p[f].mean(1)
    F.append(f + sum(map(len, V))); V.append(p); P += [code] * len(p); print(name, len(p), len(f))
V = np.vstack(V).astype(float); F = np.vstack(F); P = np.array(P)
# outward faces
import trimesh
for code in range(6):
    k = P[F[:, 0]] == code; t = trimesh.Trimesh(V, F[k], process=False); trimesh.repair.fix_normals(t, multibody=True); F[k] = t.faces

# ── the skeleton: which bone carries which point
B = {'pel': ('pel', 'che'), 'che': ('che', 'nec'), 'hed': ('nec', 'hed')}
for k in 'RL': B |= {'thi' + k: ('hip' + k, 'knee' + k), 'shi' + k: ('knee' + k, 'ank' + k), 'foo' + k: ('ank' + k, 'toe' + k), 'uar' + k: ('sho' + k, 'elb' + k), 'far' + k: ('elb' + k, 'fin' + k)}
names = list(B); par = {'pel': None, 'che': 'pel', 'hed': 'che'}
for k in 'RL': par |= {'thi' + k: 'pel', 'shi' + k: 'thi' + k, 'foo' + k: 'shi' + k, 'uar' + k: 'che', 'far' + k: 'uar' + k}
def seg(p, a, b): ab = b - a; t = np.clip((p - a) @ ab / (ab @ ab), 0, 1); return np.linalg.norm(p - a - t[:, None] * ab, axis=1)
Wt = np.zeros((len(V), len(names)))
for i, n in enumerate(names):
    d = seg(V, J[B[n][0]], J[B[n][1]]) + .012; ok = np.ones(len(V), bool); side = 1 if n[-1] == 'R' else -1
    if n[:3] in ('thi', 'shi', 'foo'): ok = (V[:, 2] * side > -.02) & (V[:, 1] < 1.0) & ~np.isin(P, [1, 3])
    if n[:3] in ('uar', 'far'): ok = (V[:, 2] * side > .13) & ~np.isin(P, [2, 3, 4, 5]) & (V[:, 1] > .7) & ~((P == 0) & (np.abs(V[:, 2]) < .17) & (V[:, 1] < .95))
    if n[:3] in ('uar', 'far'): ok &= (P != 1) | ((V[:, 1] > 1.17) & (n[0] == 'u'))
    if n == 'hed': ok = V[:, 1] > 1.47
    if n in ('pel', 'che'): ok = np.isin(P, [1, 2]) | ((P == 0) & (V[:, 1] > 1.42) & (np.abs(V[:, 2]) < .12)); d = d * .62
    Wt[:, i] = np.where(ok, d ** -5., 0)
none = Wt.sum(1) == 0      # a point no rule covers goes to its nearest bone
for i, n in enumerate(names): Wt[none, i] = (seg(V[none], J[B[n][0]], J[B[n][1]]) + .012) ** -8.
hr = (P == 3) | ((P == 0) & (V[:, 1] > 1.60)); Wt[hr] = 0; Wt[hr, names.index('hed')] = 1
Wt /= Wt.sum(1, keepdims=True)
def rot(ax, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); return {'z': np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]), 'x': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 'y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])}[ax]
def pose(R):          # R: local rotations by bone
    M = {}
    for n in names:
        o = J[B[n][0]]; r = R.get(n, np.eye(3)); T = np.eye(4); T[:3, :3] = r; T[:3, 3] = o - r @ o; M[n] = T if par[n] is None else M[par[n]] @ T
    A = np.stack([M[n] for n in names]); h = np.c_[V, np.ones(len(V))]; return np.einsum('vb,bij,vj->vi', Wt, A, h)[:, :3]
def curve(K):
    from scipy.interpolate import CubicSpline
    K = sorted(K); x, y = zip(*K); return CubicSpline(list(x) + [1.], list(y) + [y[0]], bc_type='periodic')
hipc = curve([(0, 34), (.1, 24), (.2, 6), (.33, -20), (.46, -12), (.6, 20), (.75, 56), (.88, 50)]); knee = curve([(0, 20), (.12, 40), (.25, 27), (.33, 18), (.47, 78), (.6, 112), (.76, 82), (.9, 28)]); ank = curve([(0, 4), (.15, 18), (.33, -26), (.5, -14), (.72, 2), (.9, 6)])
N = 20; out = []
stand = {'thiR': rot('z', 7), 'shiR': rot('z', -9), 'thiL': rot('z', -4), 'shiL': rot('z', -6), 'uarR': rot('x', 4) @ rot('z', 6), 'farR': rot('z', 24), 'uarL': rot('x', -4) @ rot('z', -4), 'farL': rot('z', 20), 'che': rot('z', -4)}
def ground(p): return p - [0, p[:, 1].min(), 0]
out.append(ground(pose(stand))); root = []
for i in range(N):
    t = i / N; R = {}; tw = 11 * np.cos(2 * np.pi * (t - .02))
    R['pel'] = rot('y', -tw * .6) @ rot('z', -9); R['che'] = rot('y', tw * 1.5) @ rot('z', -4); R['hed'] = rot('y', -tw * .9) @ rot('z', 10)
    for k, q, s in (('R', t, 1), ('L', (t + .5) % 1, -1)):
        R['thi' + k] = rot('z', float(hipc(q)) + 9) @ rot('x', s * 2); R['shi' + k] = rot('z', -max(6, float(knee(q)))); R['foo' + k] = rot('z', float(ank(q)))
        a = -np.cos(2 * np.pi * (q - .02)); R['uar' + k] = rot('x', s * (6 - 5 * a)) @ rot('z', a * 42 - 6); R['far' + k] = rot('y', -s * 14) @ rot('z', 88 + 18 * a)
    p = pose(R); root.append(p[:, 1].min()); out.append(p)
# feet on the ground in stance, a little air between the steps
for i in range(N):
    q = (i / N) % .5; air = .055 * np.sin(np.pi * np.clip((q - .33) / .17, 0, 1)); out[i + 1] = out[i + 1] - [0, root[i] - air, 0]
out = np.array(out); b = lambda a: base64.b64encode(a.tobytes()).decode()
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/assets/stadium/player.json')
json.dump(dict(n=len(V), frames=N + 1, pos=b(np.rint(out * 10000).astype('<i2')), rest=b(np.rint(V * 10000).astype('<i2')), index=b(F.astype('<u2')), part=b(P.astype('u1'))), open(dst, 'w'))
print('verts', len(V), 'faces', len(F), os.path.getsize(dst) // 1024, 'kB'); np.savez('/tmp/player.npz', out=out, F=F, P=P, V=V)
