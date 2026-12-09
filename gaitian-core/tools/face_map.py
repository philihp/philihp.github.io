"""Printable map of the 2V dome's faces, as seen from below looking up (north up, east on the left).
Each face shows its number and a dot at its "top corner" (corner 0 in map mode: the highest
corner; the lowest azimuth wins a tie). Map mode asks where the red LED is relative to that corner.
usage: python3 tools/face_map.py out.pdf [frequency]   (default 2: the firmware's own 2V table)"""
import math, sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon, FancyArrowPatch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sky_preview import faces  # the firmware's face table, in its order
from domenv import faces as faces_nv, tiled, LAYOUTS  # any frequency, same numbering rule (top down, then clockwise from north)


def view(az, el):
    r = (90 - el) / 90
    return -r * math.sin(math.radians(az)), r * math.cos(math.radians(az))


def top_corner(verts):
    return max(range(3), key=lambda k: (round(verts[k][1], 6), -verts[k][0]))


def main(out, n=2):
    fs = faces() if n == 2 else [f['v'] for f in faces_nv(n)]
    size = {1: 14, 2: 12, 3: 9, 4: 7, 5: 5.5, 6: 4.5}.get(n, 4)
    fig, ax = plt.subplots(figsize=(8.27, 11.69))  # A4 portrait
    ax.set_aspect('equal'); ax.axis('off'); ax.set_xlim(-1.15, 1.15); ax.set_ylim(-1.55, 1.25)
    ax.add_patch(plt.Circle((0, 0), 1, fill=False, color='#999', lw=0.8))
    used = tiled(n)
    for k, verts in enumerate(fs):
        pts = [view(*v) for v in verts]
        if k >= used:  # a facet with no tile
            ax.add_patch(Polygon(pts, closed=True, fc='#d9d6d0', ec='#999', lw=0.5, hatch='////'))
            continue
        ax.add_patch(Polygon(pts, closed=True, fc='#f6f3ee', ec='#333', lw=0.9 if n <= 2 else 0.6))
        cx, cy = sum(p[0] for p in pts) / 3, sum(p[1] for p in pts) / 3
        ax.text(cx, cy, str(k), ha='center', va='center', fontsize=size, fontweight='bold', color='#111')
        tx, ty = pts[top_corner(verts)]
        ax.plot(cx + (tx - cx) * 0.68, cy + (ty - cy) * 0.68, 'o', ms=max(1.6, size * 0.38), color='#d0312d')
    for t, (x, y) in {'N': (0, 1.08), 'S': (0, -1.08), 'E': (-1.08, 0), 'W': (1.08, 0)}.items():
        ax.text(x, y, t, ha='center', va='center', fontsize=13, color='#444')
    ax.add_patch(FancyArrowPatch((0.55, 1.02), (1.0, 0.55), connectionstyle='arc3,rad=-0.25', arrowstyle='-|>',
                                 mutation_scale=14, color='#666'))
    ax.text(0.98, 0.98, 'clockwise\n(from below)', fontsize=9, color='#666', ha='left')
    name = LAYOUTS.get(n, (f'{n}V', None))[0]
    ax.text(0, 1.2, f'盖天说 dome: {name}: {used} tiles, seen from below', ha='center', fontsize=15, fontweight='bold')
    notes = ['Red dot: the face\'s top corner (corner 0), the one nearest the top of the dome. Hatched facets have no tile.',
             'Chains come up from under the dome and start at the lowest tiled faces.',
             'Map mode, for each tile:',
             f'1. Look at one tile. Answer N if it is lit, S if dark, until the OLED names the tile.',
             '2. Find the tile on this map and set its face number (E/W, then N).',
             '3. The tile shows red at one corner, green and blue at the others.',
             '    Say where red is: top corner, next clockwise, or next counter-clockwise.',
             '4. Say whether red > green > blue goes clockwise or counter-clockwise. N saves it.']
    for k, line in enumerate(notes):
        ax.text(-1.12, -1.2 - k * 0.05, line, fontsize=9.5, color='#222', ha='left')
    fig.savefig(out, bbox_inches='tight')
    print('saved', out)


if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 2)
