"""Geometry for the form-generation drawings: every part is a set of faces (they only hide what is behind
them) and a set of lines. Positions come in two states, A and B; the page eases between them.
Coordinates: x right, y up, z towards the viewer. Stored as integers (value * q)."""
import json, math
import numpy as np
import trimesh

class Part:
    def __init__(s, name, w=1.0, a=1.0):
        s.name, s.w, s.a = name, w, a          # line weight, line strength (1 = full ink)
        s.A, s.B, s.D, s.F, s.L, s.S, s.SN = [], [], [], [], [], [], []
    def _v(s, A, B, d):
        i = len(s.A); A = np.asarray(A, float); B = A if B is None else np.asarray(B, float)
        s.A += A.tolist(); s.B += B.tolist(); s.D += ([d] * len(A) if np.isscalar(d) else list(d)); return i
    # a triangle mesh; edges sharper than `sharp` are drawn, smooth ones only while they are the outline
    def mesh(s, V, F, flat=None, d=0.0, sharp=0.45, smooth=False, lines=True, faces=True, border=True):
        V = np.asarray(V, float); m = trimesh.Trimesh(V, F, process=False)
        f = flat if flat is not None else None
        i = s._v(m.vertices, None, d) if f is None else s._v([f(p) for p in m.vertices], m.vertices, d)
        if faces: s.F += (np.asarray(m.faces) + i).tolist()
        if not lines: return s
        ang, ed, adj = m.face_adjacency_angles, m.face_adjacency_edges, m.face_adjacency
        s.L += (ed[ang > sharp] + i).tolist()
        if border:
            e = np.sort(m.edges, 1); u, c = np.unique(e, axis=0, return_counts=True); s.L += (u[c == 1] + i).tolist()
        if smooth:
            k = (ang <= sharp) & (ang > .01); n = m.face_normals
            s.S += (ed[k] + i).tolist(); s.SN += [n[a].tolist() + n[b].tolist() for a, b in adj[k]]
        return s
    def line(s, P, B=None, close=False, d=0.0):
        n = len(P); dd = d if np.isscalar(d) else list(d); i = s._v(P, B, dd)
        s.L += [[i + k, i + k + 1] for k in range(n - 1)] + ([[i + n - 1, i]] if close else []); return s
    # a footprint raised to height h (A lies flat on the ground)
    def prism(s, poly, h, y0=0.0, d=0.0, base=True, flat=True):
        P = np.asarray(poly, float); n = len(P); area = .5 * sum(P[k][0] * P[(k + 1) % n][1] - P[(k + 1) % n][0] * P[k][1] for k in range(n))
        if area < 0: P = P[::-1]
        hs = [h] * n if np.isscalar(h) else h
        from shapely.geometry import Polygon
        import shapely
        lo = [[x, y0, z] for x, z in P]; hi = [[x, y0 + hs[k], z] for k, (x, z) in enumerate(P)]
        A = lo + ([[x, y0, z] for x, z in P] if flat else hi); i = s._v(A, lo + hi, d)
        for k in range(n):
            j = (k + 1) % n; s.F += [[i + k, i + j, i + n + j], [i + k, i + n + j, i + n + k]]; s.L += [[i + n + k, i + n + j], [i + k, i + n + k]]
            if base: s.L.append([i + k, i + j])
        pg = Polygon(P); idx = {(round(x, 4), round(z, 4)): k for k, (x, z) in enumerate(P)}
        for t in shapely.constrained_delaunay_triangles(pg).geoms:
            s.F.append([i + n + idx[(round(x, 4), round(z, 4))] for x, z in list(t.exterior.coords)[:3]])
        return s
    def out(s, q):
        I = lambda a: np.rint(np.asarray(a, float).reshape(-1) * q).astype(int).tolist()
        o = dict(n=s.name, w=s.w, a=s.a, A=I(s.A)); B = I(s.B)
        if B != o['A']: o['B'] = B
        if any(s.D): o['D'] = np.rint(np.clip(s.D, 0, 1) * 100).astype(int).tolist()
        if s.F: o['F'] = np.asarray(s.F).reshape(-1).tolist()
        o['L'] = np.asarray(s.L, int).reshape(-1).tolist()
        if s.S: o['S'] = np.asarray(s.S).reshape(-1).tolist(); o['N'] = np.rint(np.asarray(s.SN).reshape(-1) * 100).astype(int).tolist()
        return o

def save(path, q, parts, steps, hold=None):
    """steps = [{view:[x,y,z,radius], parts:{name:{o,m,t,s}}}], a part that is not named in a step is hidden"""
    names = [p.name for p in parts]
    for st in steps:
        for k in st['parts']: assert k in names, k
    json.dump(dict(q=q, parts=[p.out(q) for p in parts], steps=steps), open(path, 'w'), separators=(',', ':'))
    import os
    print(path, os.path.getsize(path) // 1024, 'kB', {p.name: (len(p.F), len(p.L), len(p.S)) for p in parts})

def revolve(prof, n=48, cx=0, cz=0):
    V = []; F = []
    for r, y in prof: V += [[cx + r * math.cos(2 * math.pi * k / n), y, cz - r * math.sin(2 * math.pi * k / n)] for k in range(n)]
    for j in range(len(prof) - 1):
        for k in range(n):
            a, b, c, d = j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k; F += [[a, b, c], [a, c, d]]
    m = trimesh.Trimesh(V, F, process=False); m.merge_vertices(); m.update_faces(m.nondegenerate_faces()); m.remove_unreferenced_vertices()
    return np.asarray(m.vertices), np.asarray(m.faces)

def arch(w, h, n=14, f=1.3):  # a pointed opening standing on y = 0, centred on x = 0
    k = w / 2; r = f * k; rise = math.sqrt(r * r - (r - k) ** 2); a = math.acos((r - k) / r)
    R = [(k - r + r * math.cos(a * i / n), h - rise + r * math.sin(a * i / n)) for i in range(n + 1)]
    return [(k, 0)] + R + [(-x, y) for x, y in R[::-1]][1:] + [(-k, 0)]

# a flat outline in x-y with a thickness in z
def plate(p, poly, z0, z1, d=0.0):
    from shapely.geometry import Polygon; import shapely
    P = [tuple(map(float, q)) for q in poly]
    if Polygon(P).exterior.is_ccw is False: P = P[::-1]
    n = len(P); i = p._v([[x, y, z1] for x, y in P] + [[x, y, z0] for x, y in P], None, d); idx = {(round(x, 4), round(y, 4)): k for k, (x, y) in enumerate(P)}
    for t in shapely.constrained_delaunay_triangles(Polygon(P)).geoms:
        q = [idx[(round(x, 4), round(y, 4))] for x, y in list(t.exterior.coords)[:3]]; p.F += [[i + k for k in q], [i + n + k for k in q]]
    for k in range(n):
        j = (k + 1) % n; p.F += [[i + k, i + j, i + n + j], [i + k, i + n + j, i + n + k]]; p.L += [[i + k, i + j], [i + n + k, i + n + j]]
        a, b, c = np.array(P[k - 1]), np.array(P[k]), np.array(P[j]); u, v = b - a, c - b
        if abs(math.atan2(u[0] * v[1] - u[1] * v[0], u @ v)) > .3: p.L.append([i + k, i + n + k])
    return p
