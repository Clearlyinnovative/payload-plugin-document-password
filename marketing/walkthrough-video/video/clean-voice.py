# Cleans the recorded voiceover: noise reduction, then each phrase brought to the same level.
# usage: python3 clean-voice.py in.m4a out.wav   (needs ffmpeg, no Python packages)
import array, math, subprocess, sys

SR, HOP = 48000, 480  # 10 ms
DENOISE = 'highpass=f=80,afftdn=nr=24:nf=-52:tn=1,afftdn=nr=10:nf=-62'
# gentle compression, soften pauses, catch peaks
FINISH = ('acompressor=threshold=-22dB:ratio=2.5:attack=8:release=200,'
          'agate=threshold=0.014:ratio=2.5:range=0.12:attack=4:release=300,'
          'volume={gain}dB,alimiter=limit=0.84:attack=3:release=80:level=false')

def ff(args, data=None):
    return subprocess.run(['ffmpeg', '-v', 'error', '-y'] + args, input=data, capture_output=True, check=True).stdout

x = array.array('f', ff(['-i', sys.argv[1], '-af', DENOISE, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']))
power = [sum(v * v for v in x[i:i + HOP]) / HOP for i in range(0, len(x), HOP)]
voiced = [p > 10 ** (-42 / 10) for p in power]

# phrases: voiced stretches, bridging pauses shorter than 0.35 s
phrases, start, last = [], None, None
for i, v in enumerate(voiced):
    if not v:
        continue
    if start is None:
        start = i
    elif i - last > 35:
        phrases.append((start, last + 1))
        start = i
    last = i
if start is not None:
    phrases.append((start, last + 1))

TARGET = -20.0
points = []
for a, b in phrases:
    p = [power[i] for i in range(a, b) if voiced[i]]
    if len(p) < 30:  # clicks and breaths are not speech
        continue
    level = 10 * math.log10(sum(p) / len(p))
    gain = max(-8.0, min(12.0, TARGET - level))
    points += [(a, gain), (b, gain)]

# one gain value per 10 ms, sliding between phrases
env, j = [], 0
for i in range(len(power)):
    while j < len(points) and points[j][0] <= i:
        j += 1
    if j == 0:
        env.append(points[0][1])
    elif j == len(points):
        env.append(points[-1][1])
    else:
        (a, ga), (b, gb) = points[j - 1], points[j]
        env.append(ga + (gb - ga) * (i - a) / max(1, b - a))
amp = [10 ** (g / 20) for g in env]
for i in range(len(x)):
    k = i // HOP
    n = amp[min(k + 1, len(amp) - 1)]
    x[i] *= amp[k] + (n - amp[k]) * (i % HOP) / HOP

raw = ['-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-']
def loudness(gain):
    out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats'] + raw + ['-af', FINISH.format(gain=gain) + ',ebur128', '-f', 'null', '-'],
                         input=x.tobytes(), capture_output=True, check=True).stderr.decode()
    return float(out.split('Summary:')[1].split('I:')[1].split('LUFS')[0])

gain = 0.0
for _ in range(2):
    gain = round(gain + (-16.0 - loudness(gain)), 2)
ff(raw + ['-af', FINISH.format(gain=gain), '-ac', '2', '-ar', str(SR), sys.argv[2]], x.tobytes())
print(f'cleaned voice: {len(points) // 2} phrases, final gain {gain} dB')
