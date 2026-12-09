"""Make the data file for the day simulation page from the real firmware model (tools/day_dump.cpp).
usage: python3 tools/day_page_data.py out.json day [day...]"""
import json, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from sky_preview import faces, display  # same face table and display mapping as the golden images


def hexcol(rgb):
    return ''.join(f'{round(c * 255):02x}' for c in display(rgb))


def build():
    srcs = [str(p) for p in sorted((ROOT / 'components/gaitian_dome').glob('*.cpp')) if not p.name.startswith('esphome_')]
    subprocess.run(['g++', '-std=c++17', '-O2', '-o', '/tmp/day_dump', *srcs, str(ROOT / 'tools/day_dump.cpp')], check=True)


def day(d, step=4):
    raw = json.loads(subprocess.run(['/tmp/day_dump', str(d), str(step)], check=True, capture_output=True, text=True).stdout)
    pick = lambda s: dict(h=s['h'], el=s['el'], az=s['az'], sun=s['sun'], mA=s['mA'], lit=s['lit'], lm=s['lm'],
                          mean=s['mean'], peak=s['peak'], c=''.join(hexcol(f) if max(f) > 1e-6 else '000000' for f in s['faces']))
    return dict(day=d, step=step, groups=raw['groups'], samples=[pick(s) for s in raw['samples']])


if __name__ == '__main__':
    build()
    out = dict(faces=faces(), days=[day(int(d)) for d in sys.argv[2:]])
    Path(sys.argv[1]).write_text(json.dumps(out, separators=(',', ':')))
    print('wrote', sys.argv[1], Path(sys.argv[1]).stat().st_size)
