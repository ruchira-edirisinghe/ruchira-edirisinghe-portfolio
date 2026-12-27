"""Writes the music for each world: original pieces, played on instruments made from sine waves.
Usage: py world/tools/music.py [world ...]   (needs numpy, scipy and ffmpeg)"""
import sys, subprocess, numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
SR = 32000
rng = np.random.default_rng(4)
hz = lambda n: 440 * 2 ** ((n - 69) / 12)

def env(n, a, r):
    e = np.ones(n); a, r = min(int(a * SR), n // 2), min(int(r * SR), n // 2)
    if a: e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if r: e[-r:] = np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return e
def organ(f, d, a=.5, r=1.2):
    t = np.arange(int(d * SR)) / SR; y = np.zeros(len(t)); w = 1 + .0008 * np.sin(2 * np.pi * 5.1 * t)
    for h, k in ((.5, .5), (1, 1), (2, .6), (3, .22), (4, .3), (6, .08), (8, .07)):
        for dt in (-.0011, .0012): y += k * np.sin(2 * np.pi * f * h * (1 + dt) * t * w + rng.random() * 6.28) * .5
    return y * env(len(t), a, r) * .16 * min(1, (260 / f) ** .5)
def strings(f, d, a=1.6, r=2):
    t = np.arange(int(d * SR)) / SR; y = np.zeros(len(t))
    for dt in (-.006, -.002, .003, .007):
        v = np.cumsum(f * (1 + dt) * (1 + .003 * np.sin(2 * np.pi * (4.6 + dt * 60) * t + dt * 900))) / SR * 2 * np.pi
        for h in range(1, 9): y += np.sin(v * h + dt * 1000) / h ** 1.75
    return y * env(len(t), a, r) * .045
def celesta(f, d=2.6):
    t = np.arange(int(d * SR)) / SR
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 2.1) + .35 * np.sin(2 * np.pi * f * 4.02 * t) * np.exp(-t * 7) + .12 * np.sin(2 * np.pi * f * 9.7 * t) * np.exp(-t * 18)) * env(len(t), .002, .1) * .24
def pluck(f, d=3, bright=.5):
    n = int(SR / f); b = rng.uniform(-1, 1, n); b = np.convolve(b, np.ones(3) / 3, 'same') if bright < .6 else b; N = int(d * SR); y = np.zeros(N); y[:n] = b; g = .5 * (.9965 if f < 400 else .992)
    for i in range(n, N, n - 1):
        m = min(n - 1, N - i); s = i - n; y[i:i + m] = g * (y[s:s + m] + y[s + 1:s + 1 + m])
    return y * env(N, .001, .3) * .34
def keys(f, d=3):
    t = np.arange(int(d * SR)) / SR; return np.sin(2 * np.pi * f * t + 1.1 * np.exp(-t * 3) * np.sin(2 * np.pi * f * t)) * np.exp(-t * 1.3) * env(len(t), .004, .2) * .2
def marimba(f, d=1.4):
    t = np.arange(int(d * SR)) / SR; return (np.sin(2 * np.pi * f * t) * np.exp(-t * 5) + .3 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 14)) * env(len(t), .002, .05) * .3
def glass(f, d=6):
    t = np.arange(int(d * SR)) / SR; return sum(k * np.sin(2 * np.pi * f * h * t + 2 * np.sin(t * .7 + h)) for h, k in ((1, 1), (2.76, .25), (5.4, .08))) * env(len(t), 1.4, 3.4) * .13
def tick(k=1.):
    t = np.arange(int(.08 * SR)) / SR; return (np.sin(2 * np.pi * 2300 * t) * np.exp(-t * 90) + rng.normal(size=len(t)) * np.exp(-t * 260) * .5) * .16 * k
def drum(f=70, d=.7):
    t = np.arange(int(d * SR)) / SR; return np.sin(2 * np.pi * (f * t + 14 * (1 - np.exp(-t * 26)))) * np.exp(-t * 7) * .5

def room(secs, dark):
    n = int(secs * SR); t = np.arange(n) / SR; ir = rng.normal(size=(2, n)) * np.exp(-t * 6.9 / secs) * np.minimum(1, t / .02); s = butter(2, dark, 'lp', fs=SR, output='sos'); ir = np.array([sosfilt(s, c) for c in ir]); return ir / np.sqrt((ir ** 2).sum(1, keepdims=True))
class Piece:
    def __init__(s, bars, beat, tail=7): s.beat = beat; s.L = int(bars * 4 * beat * SR); s.T = int(tail * SR); s.x = np.zeros((2, s.L + s.T)); s.w = s.x.copy()
    def put(s, y, beat, pan=0, wet=.5, k=1.):
        i = int(beat * s.beat * SR); n = min(len(y), s.x.shape[1] - i)
        if n <= 0: return
        g = np.array([[np.cos((pan + 1) * np.pi / 4)], [np.sin((pan + 1) * np.pi / 4)]]) * 1.3 * k; s.x[:, i:i + n] += y[:n] * g * (1 - wet * .5); s.w[:, i:i + n] += y[:n] * g * wet
    def write(s, name, secs=5, dark=4200, level=.5):
        ir = room(secs, dark); y = s.x + np.array([fftconvolve(s.w[i], ir[i])[:s.x.shape[1]] for i in (0, 1)]) * .8
        y[:, :s.T] += y[:, s.L:]; y = y[:, :s.L]                              # the end rings on into the beginning
        y = np.tanh(y / np.sqrt((y ** 2).mean()) * .16) * level / .5
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', f'public/world/a/{name}.mp3'], input=y.T.astype('<f4').tobytes(), check=True); print(name, round(s.L / SR, 1), 's')

def station():  # a slow organ, rising, with a turning figure above it
    p = Piece(16, .75); ch = [(45, 57, 64, 72), (41, 57, 65, 72), (48, 55, 64, 71), (43, 55, 62, 71)]
    for b in range(16):
        c = ch[b // 2 % 4]
        if b % 2 == 0:
            for i, n in enumerate(c): p.put(organ(hz(n), 8 * .75 + 1.4), b * 4, (i - 1.5) * .3, .6, .8 + .4 * (b / 16))
        f = [c[2] + 12, c[3] + 12, c[1] + 24, c[3] + 12]
        for i in range(8): p.put(organ(hz(f[i % 4]), .5, .02, .3), b * 4 + i / 2, .5 * np.sin(b + i), .8, .35 + .35 * np.sin(np.pi * b / 16))
    p.write('m-station', 6, 3600)
def library():  # a small waltz for celesta over quiet strings
    p = Piece(12, .62); ch = [(52, 59, 67), (52, 60, 69), (47, 59, 66), (52, 59, 67), (48, 60, 67), (45, 60, 69), (47, 63, 69), (52, 59, 67)]; mel = [[(0, 83), (1.5, 88), (2.5, 87)], [(0, 88), (1, 91), (2, 90)], [(0, 88), (2, 95)], [(0, 94), (2, 90)], [(0, 88), (1.5, 91), (2.5, 88)], [(0, 86), (1, 88), (2, 81)], [(0, 83), (1.5, 87), (2.5, 90)], [(0, 88)]]
    for b in range(16):
        c = ch[b % 8]
        for i, n in enumerate(c): p.put(strings(hz(n), 3 * .62 + 1.8), b * 3, (i - 1) * .5, .6)
        for i in (1, 2): p.put(celesta(hz(c[1 + i % 2] + 12), 1.5), b * 3 + i, -.4, .5, .4)
        for t, n in mel[b % 8]: p.put(celesta(hz(n)), b * 3 + t, .25, .6, 1 if b < 8 else .8); b >= 8 and p.put(celesta(hz(n - 12)), b * 3 + t, -.2, .6, .5)
    p.write('m-library', 3.6, 5200)
def sea():  # time running out: a clock, and an organ that swells like the tide
    p = Piece(12, 1.0); ch = [(38, 50, 57, 65), (36, 52, 60, 67), (34, 50, 58, 65), (33, 52, 57, 64)]
    for b in range(12):
        c = ch[b % 4]
        for i, n in enumerate(c): p.put(organ(hz(n), 6.4, 2.2, 2.4), b * 4, (i - 1.5) * .3, .6)
        for i in range(4): p.put(tick(1 if i else 1.3), b * 4 + i, .3 if i % 2 else -.3, .25)
        for i, n in enumerate((c[3] + 12, c[2] + 12, c[3] + 14)): p.put(strings(hz(n), 2.4, .7, 1.2), b * 4 + i * 1.33, .4 * (i - 1), .8, .6)
    p.write('m-sea', 6.5, 3000)
def colombo():  # warm evening keys, a plucked string and a soft hand drum
    p = Piece(16, .72); ch = [(50, 57, 65, 69, 72), (43, 59, 65, 69, 74), (48, 55, 64, 67, 71), (45, 57, 60, 64, 67)]; sc = [62, 64, 65, 69, 71, 72, 76]
    for b in range(16):
        c = ch[b % 4]
        for i, n in enumerate(c): p.put(keys(hz(n), 3.4), b * 4 + i * .04, (i - 2) * .25, .5); i > 1 and p.put(strings(hz(n), 3.9), b * 4, -(i - 3) * .5, .6, .5)
        for i, r in enumerate((0, 1, 1.5, 2.5, 3)): (b + i) % 3 and p.put(pluck(hz(sc[(b * 3 + i * 2) % 7] + (12 if i == 2 else 0)), 2.2, .7), b * 4 + r, .45, .5, .55)
        for r, f, k in ((0, 72, .7), (1.5, 105, .35), (2, 82, .5), (2.75, 118, .3), (3.5, 105, .35)): p.put(drum(f, .5), b * 4 + r, -.2, .3, k)
    p.write('m-colombo', 2.8, 4600)
def ice():  # glass and long breaths
    p = Piece(12, 1.05); ch = [(50, 62, 69, 76), (47, 62, 66, 74), (55, 62, 71, 78), (45, 61, 69, 76)]
    for b in range(12):
        c = ch[b // 2 % 4 if b < 8 else b % 4]
        for i, n in enumerate(c): p.put(glass(hz(n + 12), 7), b * 4 + i * .9, np.sin(b * 2 + i) * .8, .9); i < 3 and p.put(strings(hz(n), 6, 2.4, 2.6), b * 4, (i - 1) * .4, .7, .7)
        if b % 2: p.put(celesta(hz(c[3] + 12)), b * 4 + 2.5, .6, .9, .6)
    p.write('m-ice', 8, 5600)
def gallery():  # harp and high strings, golden and light
    p = Piece(16, .68); ch = [(53, 60, 65, 69, 76), (52, 60, 64, 67, 74), (50, 57, 65, 69, 72), (46, 58, 65, 69, 74)]
    for b in range(16):
        c = ch[b % 4]
        for i, n in enumerate(c[1:]): p.put(strings(hz(n), 4.2), b * 4, (i - 1.5) * .4, .6, .8)
        for i, q in enumerate((0, 1, 2, 3, 4, 3, 2, 1)): p.put(pluck(hz(c[q] + (12 if q else 0)), 2.6, .3), b * 4 + i / 2, .5 * np.sin(i), .5, .5 if i else .75)
        if b % 4 == 3: p.put(celesta(hz(c[4] + 12)), b * 4 + 2, .3, .7, .7)
    p.write('m-gallery', 4.6, 5600)
def signal():  # a lonely call and, further off, somebody answering in chords
    p = Piece(12, .9); ch = [(43, 55, 62), (41, 53, 60), (46, 53, 62), (43, 55, 62)]; talk = [(67, 71, 74), (69, 72, 76), (62, 67, 71), (71, 74, 79)]
    for b in range(12):
        c = ch[b % 4]
        for i, n in enumerate(c): p.put(organ(hz(n), 5.4, 1.8, 1.8), b * 4, (i - 1) * .4, .7, .8)
        if b % 3 == 0:
            for i, n in enumerate((79, 74, 76)): p.put(keys(hz(n), 2.4), b * 4 + i * .75, -.5, .8, .8)
        if b % 3 == 1:
            for j in range(3): [p.put(marimba(hz(n)), b * 4 + j * .5 + (j == 2) * .5, .6, .9, .8) for n in talk[(b + j) % 4]]
    p.write('m-signal', 5.5, 3800)
for n in sys.argv[1:] or ['station', 'library', 'sea', 'colombo', 'ice', 'gallery', 'signal']: globals()[n]()
