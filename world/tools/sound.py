"""Packs the recorded sounds: short ones into one file (sfx.bin + sfx.json), beds as loops.
Usage: py world/tools/sound.py <folder with the unpacked downloads listed in CREDITS.md>   (needs ffmpeg)"""
import sys, json, glob, subprocess
from concurrent.futures import ThreadPoolExecutor
S, OUT = sys.argv[1], 'public/world/a/'
def find(p): return sorted(glob.glob(f'{S}/{p}') or glob.glob(f'{S}/**/{p}', recursive=True))
# name: (files, seconds, peak dB, extra filters)
K, R, B, D = 'x_kenney_interfaceSounds/**/', 'x_80-CC0-RPG-SFX_0/', 'x_sfx_100_v2/sfx100v2_', 'x_100-CC0-SFX_0/'
SFX = {
 'step-stone': (['Fantozzi-StoneL1.ogg', 'Fantozzi-StoneR1.ogg', 'Fantozzi-StoneL2.ogg', 'Fantozzi-StoneR3.ogg'], .5, -8, ''),
 'step-sand': (['Fantozzi-SandL1.ogg', 'Fantozzi-SandR1.ogg', 'Fantozzi-SandL2.ogg', 'Fantozzi-SandR3.ogg'], .5, -8, ''),
 'step-metal': ([B + 'metal_hit_01.ogg', B + 'metal_hit_02.ogg', B + 'metal_01.ogg', B + 'metal_02.ogg'], .3, -13, 'lowpass=1500'),
 'step-wood': ([B + 'footstep_wood_01.ogg', B + 'footstep_wood_02.ogg', B + 'footstep_wood_03.ogg', B + 'footstep_wood_04.ogg'], .5, -7, ''),
 'step-snow': (['x_snow/**/*gravel_0[1-5].flac'], .7, -8, ''), 'step-wet': ([B + 'footstep_wet_01.ogg', B + 'footstep_wet_02.ogg', B + 'footstep_wet_03.ogg'], .5, -9, ''),
 'hover': ([K + 'tick_002.ogg'], .2, -18, ''), 'click': ([K + 'click_002.ogg'], .2, -9, ''), 'open': ([K + 'maximize_006.ogg'], .8, -12, ''), 'close': ([K + 'minimize_006.ogg'], .8, -13, ''), 'toggle': ([K + 'switch_002.ogg'], .3, -10, ''), 'confirm': ([K + 'confirmation_002.ogg'], .8, -12, ''), 'found': ([K + 'confirmation_004.ogg'], 1, -14, ''), 'blip': ([K + 'select_001.ogg', K + 'select_002.ogg'], .12, -20, ''), 'error': ([K + 'error_004.ogg'], .5, -12, ''),
 'page': (['book_flip.2.ogg', 'book_flip.5.ogg', 'book_flip.8.ogg'], 1.2, -8, ''), 'paper': ([D + 'paper_01.ogg', D + 'paper_03.ogg'], 1, -10, ''),
 'portal': (['teleport.wav'], 2, -6, ''), 'warp': (['x_sci-fi-sfx/**/teleport_01.ogg', 'x_sci-fi-sfx/**/teleport_02.ogg'], 2, -9, ''),
 'spell': (['Cure1.wav', 'Cure3.wav', 'Cure6.wav', 'Cure7.wav'], 2.2, -8, ''), 'magic': (['magic_words.wav'], 3.6, -8, ''), 'sparkle': ([R + 'item_gem_01.ogg', R + 'item_gem_03.ogg', R + 'item_gem_04.ogg'], .6, -11, ''), 'flame': ([R + 'spell_fire_02.ogg', R + 'spell_fire_05.ogg'], 1.4, -9, ''),
 'bell': (['bell_ding1.wav', 'bell_ding3.wav', 'bell_ding4.wav'], 2.3, -10, ''), 'gong': ([D + 'gong_01.ogg', D + 'gong_02.ogg'], 1.5, -7, ''), 'glass': ([D + 'glass_01.ogg', D + 'glass_03.ogg'], 1, -11, ''),
 'bark': (['x_dog/Dog/Dog Bark 1.wav', 'x_dog/Dog/Dog Bark 2.wav', 'x_dog/Dog/Dog Bark 3.wav'], 1.2, -7, ''), 'meow': (['Meow_0.ogg', 'cat_softmew.wav'], 1.6, -10, ''), 'purr': (['cat_purrsleepy_loop.ogg'], 3, -12, ''), 'gull': (['Seagull%20Ambient%201.wav', 'Seagull%20Ambient%203.wav', 'Seagull%20Ambient%205.wav'], 3.9, -14, ''), 'creature': ([R + 'creature_misc_03.ogg', R + 'creature_misc_05.ogg'], 1.5, -10, ''), 'roar': ([R + 'creature_roar_01.ogg', R + 'creature_roar_03.ogg'], 2.4, -7, ''),
 'crate': ([B + 'wood_hit_01.ogg', B + 'wood_hit_02.ogg', B + 'wood_hit_03.ogg'], .6, -8, ''), 'clang': ([B + 'metal_03.ogg', B + 'metal_05.ogg', B + 'metal_06.ogg'], .9, -11, ''), 'ball': ([D + 'plop_01.ogg', D + 'plop_02.ogg'], .4, -9, ''), 'stone': ([B + 'stones_01.ogg', B + 'stones_02.ogg'], .9, -9, ''),
 'splash': (['splash1_0.wav', D + 'splash_01.ogg'], 2, -8, ''), 'door': ([B + 'door_01.ogg', B + 'door_03.ogg'], 1.4, -8, ''), 'lever': ([D + 'switch_01.ogg', 'x_100-CC0-wood-metal-SFX/lock_open_01.ogg'], .8, -7, ''), 'jump': ([B + 'air_01.ogg', B + 'air_02.ogg'], .5, -15, ''), 'land': ([B + 'hit_01.ogg', B + 'hit_03.ogg'], .5, -11, 'lowpass=900'),
 'horn': (['bicycle-horn-1.wav'], .8, -9, ''), 'beep': (['x_sci-fi-sfx/**/terminal_01.ogg', 'x_sci-fi-sfx/**/terminal_04.ogg', 'x_sci-fi-sfx/**/terminal_07.ogg'], .5, -14, ''), 'robot': (['x_sci-fi-sfx/**/misc_02.ogg', 'x_sci-fi-sfx/**/misc_05.ogg', 'x_sci-fi-sfx/**/misc_08.ogg'], .8, -11, ''), 'type': (['typewriter1.wav', 'typewriter3.wav', 'typewriter5.wav'], .6, -13, ''), 'dishes': ([D + 'dishes_01.ogg', D + 'dishes_03.ogg'], 1.2, -11, ''), 'coin': ([R + 'item_coins_01.ogg', R + 'item_coins_03.ogg'], .8, -11, ''), 'air': ([B + 'air_03.ogg'], 1.2, -9, ''),
}
LOOP = { 'space': ('x_sfx_100_v2/sfx100v2_loop_machine_02.ogg', 10, 'lowpass=700'), 'hum': ('x_sci-fi-sfx/**/loop_ambient_01.ogg', 6, 'lowpass=1200'), 'fire': ('fire.wav', 8.7, ''), 'crickets': ('crickets_1.mp3', 11.4, 'highpass=900'), 'traffic': ('x_sfx_100_v2/sfx100v2_loop_highway.ogg', 16.6, 'lowpass=2600'), 'waves': ('shore.wav', 24, ''), 'wind': ('windy_ambiance_0.ogg', 32, ''), 'gale': ('space-wind_0.mp3', 32, ''), 'birds': ('park_ambience_birds.wav', 27, ''), 'water': ('x_sfx_100_v2/sfx100v2_loop_water_02.ogg', 8.7, ''), 'rain': ('rain-thunder_0.ogg', 40, ''), 'engine': ('loop_1_0.wav', .66, 'asetrate=44100*.62,aresample=32000,lowpass=1800') }
def run(f, secs, peak, extra, br, ch=1, trim=True):
    pre = (['silenceremove=start_periods=1:start_threshold=-58dB', 'asetpts=N/SR/TB'] if trim else []) + ([extra] if extra else []) + [f'atrim=0:{secs}', f'afade=t=out:st={max(0, secs - .12)}:d=0.12' if trim else 'anull']
    v = subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-af', ','.join(pre + ['volumedetect']), '-f', 'null', '-'], capture_output=True, text=True, errors='ignore').stderr
    top = float(v.split('max_volume: ')[1].split(' dB')[0]) if 'max_volume' in v else 0
    return subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f, '-af', ','.join(pre + [f'volume={peak - top}dB']), '-ac', str(ch), '-ar', '32000' if ch > 1 or not trim else '44100', '-c:a', 'libmp3lame', '-b:a', br, '-f', 'mp3', '-'], capture_output=True, check=True).stdout
jobs = []
for n, (fs, s, p, x) in SFX.items():
    got = [g for f in fs for g in (find(f)[:5] if '*' in f.split('/')[-1] else find(f)[:1])]
    if len(got) < len(fs): print('MISSING', n, fs)
    jobs += [(n, g, s, p, x) for g in got]
with ThreadPoolExecutor(12) as ex:
    bits = list(ex.map(lambda j: run(j[1], j[2], j[3], j[4], '80k'), jobs)); idx, blob = {}, b''
    for (n, *_), b in zip(jobs, bits): idx.setdefault(n, []).append([len(blob), len(b)]); blob += b
    open(OUT + 'sfx.bin', 'wb').write(blob); json.dump(idx, open(OUT + 'sfx.json', 'w'), separators=(',', ':')); print(len(jobs), 'sounds', len(blob) // 1024, 'KB')
    def loop(n): f, s, x = LOOP[n]; g = find(f); b = run(g[0], s, -9, x, '56k', 1, False) if g else b''; open(f'{OUT}l-{n}.mp3', 'wb').write(b); return n, len(b) // 1024
    print(*ex.map(loop, LOOP))
