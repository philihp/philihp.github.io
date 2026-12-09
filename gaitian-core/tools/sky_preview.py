"""Golden images of the dome: the light each tile makes at set moments, seen from below.

Builds tools/sky_dump, runs it for a summer day, and draws the 40 faces in a polar view
(zenith in the centre, horizon on the circle, north up, east on the left, as seen looking up).
Each tile shows the colour its LED mix makes; brightness is shown with a gentle curve so dim
sunset tiles stay visible, and tiles that are off are dark grey.

usage: python3 tools/sky_preview.py out.png [day_of_year]
"""
import json
import math
import subprocess
import sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon

ROOT = Path(__file__).resolve().parent.parent
LAT = 29.1


def build():
    exe = Path('/tmp/sky_dump')
    srcs = sorted(str(p) for p in (ROOT / 'components/gaitian_dome').glob('*.cpp') if not p.name.startswith('esphome_')) + [str(ROOT / 'tools/sky_dump.cpp')]
    subprocess.run(['g++', '-std=c++17', '-O2', '-o', str(exe), *srcs], check=True)
    return exe


def faces():
    text = (ROOT / 'components/gaitian_dome/dome2v.hpp').read_text()
    rows = [l.strip() for l in text.splitlines() if l.strip().startswith('{{') and l.count('{') == 7]
    nums = [[float(x) for x in r.replace('{', ' ').replace('}', ' ').replace(',', ' ').split()] for r in rows]
    return [list(zip(n[2::2], n[3::2])) for n in nums]


def sunset_hour(day):
    r = math.pi / 180
    dec = 23.44 * math.sin(2 * math.pi * (284 + day) / 365) * r
    return math.acos(-math.tan(LAT * r) * math.tan(dec)) / r / 15


def project(az, el):
    r = (90 - el) / 90
    return -r * math.sin(math.radians(az)), r * math.cos(math.radians(az))


def display(rgb):
    peak = max(rgb)
    if peak <= 1e-6:
        return (0.16, 0.17, 0.19)
    shown = min(peak, 1.0) ** 0.45  # perceptual lift so the dim sunset tiles are visible
    enc = lambda c: 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055  # sRGB encoding
    return tuple(min(1.0, enc(min(1.0, max(0.0, c / peak)) * shown) * 0.9 + 0.08) for c in rgb)


def label(m, sunset):
    minutes = round((m['hour'] - sunset) * 60)
    when = 'model noon' if abs(m['hour']) < 1e-6 else (f'{-minutes} min before sunset' if minutes < 0
                                                        else 'sunset' if minutes == 0 else f'{minutes} min after sunset')
    return f'{when}\nsun {m["el"]:.1f}°'


def main(out, day=172):
    sunset = sunset_hour(day)
    hours = [0, sunset - 3, sunset - 1, sunset - 0.4, sunset - 0.1, sunset + 0.12, sunset + 0.3, sunset + 0.45]
    exe = build()
    moments = json.loads(subprocess.run([str(exe), str(day), *map(str, hours)], check=True,
                                        capture_output=True, text=True).stdout)
    shapes = faces()
    fig, axes = plt.subplots(2, 4, figsize=(16, 8.6), facecolor='white')
    for ax, m in zip(axes.flat, moments):
        ax.set_aspect('equal'); ax.axis('off'); ax.set_xlim(-1.12, 1.12); ax.set_ylim(-1.12, 1.18)
        ax.add_patch(plt.Circle((0, 0), 1, fill=False, color='#999', lw=0.8))
        lit = 0
        for verts, rgb in zip(shapes, m['faces']):
            lit += max(rgb) > 1e-6
            ax.add_patch(Polygon([project(*v) for v in verts], closed=True, fc=display(rgb), ec='#555', lw=0.5))
        if m['el'] > -1:
            ax.add_patch(plt.Circle(project(m['az'], max(m['el'], 0)), 0.045, fc='#FAC775', ec='#854F0B', lw=1))
        for t, (x, y) in {'N': (0, 1.08), 'S': (0, -1.1), 'E': (-1.1, 0), 'W': (1.1, 0)}.items():
            ax.text(x, y, t, ha='center', va='center', fontsize=9, color='#666')
        ax.set_title(f'{label(m, sunset)} · {lit} of 40 lit', fontsize=11)
    fig.suptitle(f'盖天说 sky model v1, day {day}, Hermosillo latitude, seen from below', fontsize=13)
    fig.tight_layout()
    fig.savefig(out, dpi=110)
    print('saved', out)


if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 172)
