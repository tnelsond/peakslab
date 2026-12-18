"""Encode recordings with the general voice (~/code/tnefar/general/gen.fcq: one codebook for any speaker; the app
plays them through its neural decoder, tnefar/aux/tnefar-decoder.slab), from their FARGAN features, at 900 bps
(PESQ-WB ~0.25 better than 700, and about what a speaker's own codebook + postfilter was).

  python3 general.py < list      each line: out.tnefar<TAB>features.f32 (its last tab: out can have one, word<TAB>2.tnefar) (20 floats a frame, fargan_demo's)

BPS=..., FCQ=... the encoder (default ~/code/tnefar/fcq), CODEBOOK=... (default its general/gen.fcq). Runs on every core,
with the encoder's fast planner (--plans 2/1,3/1 --lam0 2: the same quality, 7x less CPU). A slab coded this way
has no tnefar.voice: delete the old ones."""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

FCQ = os.environ.get('FCQ', os.path.expanduser('~/code/tnefar/fcq'))
CODEBOOK = os.environ.get('CODEBOOK', os.path.expanduser('~/code/tnefar/general/gen.fcq'))
BPS = os.environ.get('BPS', '900')
ENV = {**os.environ, 'OMP_NUM_THREADS': '1'}


def one(job):
    out, feat = job
    r = subprocess.run(['nice', FCQ, 'encode', '-c', CODEBOOK, '-i', feat, '-o', out + '.tmp', '--bps', BPS,
                        '--plans', '2/1,3/1', '--lam0', '2'], capture_output=True, env=ENV)
    if r.returncode:
        return f'failed: {feat} -> {out}'
    os.replace(out + '.tmp', out)


jobs = [l.rstrip('\n').rsplit('\t', 1) for l in sys.stdin if l.strip()]  # (a slab's file names can have a tab in them)
with ThreadPoolExecutor(os.cpu_count()) as ex:
    bad = [m for m in ex.map(one, jobs) if m]
print('\n'.join(bad), file=sys.stderr)
print(f'{len(jobs) - len(bad)} encoded, {len(bad)} failed')
sys.exit(1 if bad else 0)
