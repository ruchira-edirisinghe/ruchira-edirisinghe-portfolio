"""The clips on the two reel screens in the gaming room, cut to the same length and shape and joined into one silent film,
and a sheet with the first frame of each:  py world/tools/reel.py <folder with the clips, named by id> public/world/v [tube]
Without `tube` it is the short clips from TikTok, with it the wide ones from YouTube."""
import subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
SRC, OUT, TUBE = Path(sys.argv[1]), Path(sys.argv[2]), 'tube' in sys.argv; W, H, COLS, NAME = (854, 480, 6, 'tube') if TUBE else (432, 768, 7, 'reel'); LEN = 6
# id, where to start (0 to 1), and what to cut away first
CLIPS = [('7713893093753294098', .36, ''), ('7360238204395457799', .3, ''), ('7467024057268063496', .5, ''), ('7419792545825295624', .35, ''), ('7377613011755797778', .55, ''), ('7498592985999887624', .4, ''), ('7615296376246783233', .33, ''),
         ('7710211689244790034', .14, ''), ('7544091784507608327', .33, ''), ('7378836392060800264', .35, ''), ('7368829146174065927', .4, 'crop=576:324'), ('7538892355844295944', .36, ''), ('7529621662380182792', .35, ''), ('7562439235584757013', .4, 'crop=720:404')]
# from YouTube only a part of each video is needed: id, where that part starts in the video in seconds (yt-dlp --download-sections), how far into it the clip is, and what to cut away. The streams lose the side with the chat
WIDE = [('_POW8XA-gKA', 6000, 25, 'crop=1000:562:44:70'), ('H2oTfy1_Ums', 0, 13, ''), ('pvXFqv0X1vE', 150, 4, ''), ('V16agNcDRX4', 5400, 4, ''), ('vuYubiF3JU4', 500, 29, ''), ('W2PLNdLl-fo', 0, 28, ''),
        ('6TweshBbmrc', 1300, 30, ''), ('JYE6QuF4gME', 9000, 34, 'crop=1000:562:44:70'), ('csMX-LxDibg', 10, 11, ''), ('7aFAOVVYves', 300, 29, ''), ('FFcv-Zz_2zQ', 2400, 33, ''), ('FPMUfXv_QxA', 6000, 38, '')]
if TUBE: CLIPS = [(id, at, crop) for id, _, at, crop in WIDE]
tmp = SRC / 'cut'; tmp.mkdir(exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
run = lambda *a: subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, a)], check=True)
def size(p): return [float(v) for v in subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height:format=duration', '-of', 'default=nw=1:nk=1', str(p)], text=True).split()]
def cut(c):
    i, (id, at, crop) = c; p = SRC / f'{id}.mp4'; w, h, d = size(p); tall = not crop and h / w > 1.5; pre = crop + ',' if crop else ''
    f = f'{pre}scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}' if tall else f"{pre}split[a][b];[a]crop='min(iw,ih*9/16)':ih,scale={W}:{H},gblur=sigma=26,eq=brightness=-.09:saturation=1.25[bg];[b]crop='min(iw,ih)':ih,scale={W}:-2:flags=lanczos[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2"
    if TUBE: f = f'{pre}scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}'
    run('-ss', f'{at if TUBE else d * at:.2f}', '-i', p, '-t', LEN + 1, '-an', '-filter_complex', f + ',fps=30,tpad=stop_mode=clone:stop=30,setsar=1,format=yuv420p', '-frames:v', LEN * 30, '-c:v', 'libx264', '-crf', 12, '-preset', 'fast', '-g', 60, tmp / f'{i:02}.mp4')
    run('-i', tmp / f'{i:02}.mp4', '-frames:v', 1, tmp / f'{i:02}.png')
with ThreadPoolExecutor(4) as ex: list(ex.map(cut, enumerate(CLIPS)))
(tmp / 'l.txt').write_text(''.join(f"file '{i:02}.mp4'\n" for i in range(len(CLIPS))))
run('-f', 'concat', '-safe', 0, '-i', tmp / 'l.txt', '-an', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', 27, '-maxrate', '1300k', '-bufsize', '2600k', '-g', 60, '-movflags', '+faststart', OUT / f'{NAME}.mp4')
s = Image.new('RGB', (W // 2 * COLS, H // 2 * 2))
for i in range(len(CLIPS)): s.paste(Image.open(tmp / f'{i:02}.png').convert('RGB').resize((W // 2, H // 2), Image.LANCZOS), (i % COLS * (W // 2), i // COLS * (H // 2)))
s.save(OUT / f'{NAME}.webp', quality=80, method=6)
