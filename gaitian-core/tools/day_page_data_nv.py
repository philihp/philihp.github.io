"""Data files for the day simulator, one per dome frequency: sky-v<n>.json.
Each holds the faces and, for each day, every step's sun, totals, LED-group PWM and face colours.
usage: python3 tools/day_page_data_nv.py outdir step_minutes n [n...]
Writes sky-v<n>.json at the default sun focus κ = 1, and sky-v<n>-f0/-f25/-f50/-f75.json at κ = 0, 0.25, 0.5, 0.75."""
import base64, json, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from sky_preview import display
from domenv import faces, tiled

DAYS = [339, 172, 80]


def build():
    srcs = [str(p) for p in sorted((ROOT / 'components/gaitian_dome').glob('*.cpp')) if not p.name.startswith('esphome_')]
    subprocess.run(['g++', '-std=c++17', '-O2', '-o', '/tmp/day_dump_faces', *srcs, str(ROOT / 'tools/day_dump_faces.cpp')], check=True)


def hexcol(rgb):
    return '000000' if max(rgb) <= 1e-6 else ''.join(f'{round(c * 255):02x}' for c in display(rgb))


def one(n, step, focus):
    every = faces(n)
    fs, empty = every[:tiled(n)], every[tiled(n):]  # only tiled faces are lit and counted
    centres = ''.join(' '.join(str(x) for x in [*f['c'], *f['v'][0], *f['v'][1], *f['v'][2]]) + '\n' for f in fs)
    days, pwm = [], []
    for d in DAYS:
        raw = json.loads(subprocess.run(['/tmp/day_dump_faces', str(d), str(step), str(focus)], input=centres, check=True,
                                        capture_output=True, text=True).stdout)
        # Per-face PWM per group goes to a separate file (sky-v<n>-pwm.json), loaded only
        # when the page shows the LED pies: base64 bytes, faces x groups per sample.
        pwm.append([base64.b64encode(bytes.fromhex(s['p'])).decode() for s in raw['samples']])
        days.append(dict(day=d, step=step, full_lm=raw['full_lm'], groups=raw['groups'], samples=[
            dict(h=s['h'], el=s['el'], az=s['az'], sun=s['sun'], mA=s['mA'], lit=s['lit'], lm=s['lm'],
                 mean=s['mean'], peak=s['peak'], disc=s['disc'], c=''.join(hexcol(f) for f in s['faces'])) for s in raw['samples']]))
    return dict(v=n, faces=[f['v'] for f in fs], empty=[f['v'] for f in empty], days=days), dict(groups=len(raw['groups']), days=pwm)


if __name__ == '__main__':
    out, step = Path(sys.argv[1]), float(sys.argv[2])
    build()
    for n in map(int, sys.argv[3:]):
        for focus, tag in ((1.0, ''), (0.0, '-f0'), (0.25, '-f25'), (0.5, '-f50'), (0.75, '-f75')):
            p = out / f'sky-v{n}{tag}.json'
            main, pwm = one(n, step, focus)
            p.write_text(json.dumps(main, separators=(',', ':')))
            q = out / f'sky-v{n}{tag}-pwm.json'
            q.write_text(json.dumps(pwm, separators=(',', ':')))
            print(p.name, p.stat().st_size, q.name, q.stat().st_size)
