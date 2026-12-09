"""Faces of an nV geodesic dome (class I: each icosahedron face split into n x n triangles,
pushed onto the sphere, a vertex at the zenith). The dome keeps the faces whose centre is above
the horizon; for odd n that edge is ragged, as on real 3V and 5V domes cut near the equator.
usage: python3 tools/domenv.py n  -> JSON list of faces, each [[az, el] x 3]"""
import json, sys
import numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from dome2v import icosahedron, rotation_to_zenith, unit, azel


def faces(n):
    verts, tris = icosahedron()
    rot = rotation_to_zenith(verts[5])
    verts = [rot @ v for v in verts]
    out = []
    for a, b, c in tris:
        A, B, C = verts[a], verts[b], verts[c]
        p = lambda i, j: unit(A + (B - A) * i / n + (C - A) * j / n)
        for i in range(n):
            for j in range(n - i):
                out.append([p(i, j), p(i + 1, j), p(i, j + 1)])
                if i + j < n - 1:
                    out.append([p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)])
    dome = [t for t in out if sum(q[2] for q in t) / 3 > 1e-9]
    centre = lambda t: azel(unit(sum(t)))
    dome.sort(key=lambda t: (-round(centre(t)[1], 2), centre(t)[0]))
    return [dict(c=centre(t), v=[azel(q) for q in t]) for t in dome]


# Which faces get tiles, per dome layout. Faces are numbered from the top down, so a
# layout is a prefix of the list.
#   1V: the top 5 faces only (the bottom row of 5 is empty).
#   2V: all 40 faces.
#   3V: all but the bottom ring (15 faces with centres about 3 degrees up): 75 tiles.
#   4V "blinkydome": the top 80 faces, down to about 30 degrees elevation.
LAYOUTS = {1: ('1V, bottom row empty', 5), 2: ('2V', 40), 3: ('3V, bottom ring empty', 75), 4: ('4V blinkydome, top 80', 80)}


def tiled(n):
    count = LAYOUTS.get(n, (None, None))[1]
    total = len(faces(n))
    return min(count or total, total)


if __name__ == '__main__':
    print(json.dumps(faces(int(sys.argv[1]))))
