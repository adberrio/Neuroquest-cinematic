"""An original 120-second piano, divided strings and synth score.
Run after samples.py, outside the web root. No recordings are fetched at playback.
"""

import re
from pathlib import Path
from functools import lru_cache
import numpy as np
from scipy import signal
import pyloudnorm as loud
import soundfile as sf

rate = 32000
rng = np.random.default_rng(2018)
score = np.zeros((120 * rate, 2))
# Time, chord (cello and divisi), dynamic, piano (MIDI, offset, touch).
# The E–A–F "question" returns inverted and finally rests on an open D ninth.
bars = [
    (0, [38, 57, 64], 0.20, [(50, 0.12, 0.84), (64, 1.35, 0.65), (69, 2.18, 0.52), (65, 3.47, 0.59)]),
    (5, [34, 53, 62], 0.30, [(46, 0.03, 0.55), (62, 0.19, 0.78), (57, 1.87, 0.44)]),
    (10, [41, 55, 60], 0.34, [(48, 0.16, 0.55), (60, 1.82, 0.65), (64, 2.86, 0.48), (67, 4.1, 0.42)]),
    (15, [45, 53, 60], 0.49, [(53, 0.43, 0.56), (65, 2.52, 0.38)]),
    (20, [43, 53, 58], 0.42, [(55, 0.20, 0.54), (62, 1.78, 0.46), (57, 3.72, 0.43)]),
    (25, [38, 53, 57], 0.45, [(50, 0.07, 0.65), (64, 0.86, 0.52), (69, 2.64, 0.44), (65, 3.8, 0.5)]),
    (30, [34, 53, 62], 0.51, [(58, 0.23, 0.53), (60, 2.34, 0.46), (57, 4.32, 0.58)]),
    (35, [36, 55, 62], 0.55, [(48, 0.17, 0.44), (55, 1.27, 0.46), (64, 2.76, 0.41)]),
    (40, [38, 53, 57], 0.28, [(38, 0.19, 0.63), (57, 0.68, 0.56), (62, 1.94, 0.48)]),
    (45, [41, 53, 60], 0.36, [(65, 0.07, 0.58), (69, 1.55, 0.47), (72, 3.18, 0.50)]),
    (50, [46, 53, 62], 0.38, [(58, 0.12, 0.47), (69, 0.81, 0.4), (65, 3.06, 0.51)]),
    (55, [45, 52, 60], 0.53, [(52, 0.31, 0.54), (60, 1.28, 0.4), (64, 3.4, 0.38)]),
    (
        60,
        [43, 53, 58, 65],
        0.62,
        [(43, 0.35, 0.58), (62, 0.68, 0.62), (57, 2.3, 0.42), (60, 4.11, 0.37)],
    ),
    (65, [38, 53, 57, 64], 0.66, [(50, 0.18, 0.46), (65, 1.77, 0.55), (69, 3.2, 0.4)]),
    (
        70,
        [41, 57, 60, 67],
        0.71,
        [(53, 0.47, 0.54), (60, 1.23, 0.45), (72, 2.67, 0.44), (69, 4.11, 0.43)],
    ),
    (75, [34, 53, 62, 69], 0.70, [(53, 0.15, 0.46), (65, 1.75, 0.43), (74, 2.9, 0.51)]),
    (
        80,
        [36, 55, 62, 67],
        0.56,
        [(48, 0.07, 0.59), (67, 1.43, 0.46), (64, 2.51, 0.47), (62, 3.87, 0.39)],
    ),
    (85, [33, 52, 57], 0.47, [(45, 0.05, 0.47), (60, 0.72, 0.59), (64, 2.75, 0.34)]),
    (90, [38, 53, 57], 0.52, [(50, 0.13, 0.6), (57, 0.72, 0.44), (65, 2.17, 0.48), (64, 4.23, 0.40)]),
    (95, [34, 53, 60], 0.55, [(46, 0.08, 0.54), (62, 1.83, 0.45), (57, 3.82, 0.41)]),
    (100, [36, 52, 55, 62], 0.58, [(48, 0.7, 0.42), (55, 1.89, 0.42), (64, 2.5, 0.43)]),
    (105, [41, 57, 60], 0.32, [(41, 0.47, 0.54), (60, 0.9, 0.47), (65, 2.53, 0.58)]),
    (110, [34, 53, 62], 0.22, [(53, 0.19, 0.38), (69, 0.68, 0.45), (65, 2.12, 0.40), (64, 3.7, 0.48)]),
    (115, [38, 57, 64], 0.15, [(50, 0.24, 0.55), (57, 0.4, 0.34), (62, 0.7, 0.63)]),
]
library = {key: {} for key in ("piano", "cello", "viola")}
for path in sorted(Path("samples").glob("*.wav")):
    part = (
        "piano" if path.name.startswith("UR") else "cello" if path.name.startswith("sus") else "viola"
    )
    name, octave = re.search(r"_([A-G])(\d)_", path.name).groups()
    midi = 12 * (int(octave) + (1 if part == "piano" else 2)) + "C D EF G A B".index(name)
    library[part][midi] = path


def filter_audio(track, cutoff, mode="lowpass"):
    sos = signal.butter(2, cutoff, fs=rate, btype=mode, output="sos")
    return signal.sosfilt(sos, track, axis=0)


@lru_cache(maxsize=40)
def instrument(part, pitch):
    nearest = min(library[part], key=lambda candidate: abs(candidate - pitch))
    data, fs = sf.read(library[part][nearest], always_2d=True)
    ratio = (fs / rate) * 2 ** ((pitch - nearest) / 12)
    t = np.arange(0, len(data) - 1, ratio)
    y = np.stack([np.interp(t, np.arange(len(data)), ch) for ch in data.T], 1)
    piano = part == "piano"
    y = filter_audio(y, 50 if piano else 45, "highpass")
    y = filter_audio(y, 2300 if piano else 1500)
    y = 0.75 * y + 0.25 * y.mean(axis=1, keepdims=True)
    # Level each sample by the sustain on strings and the attack on piano.
    region = y[: rate * 2] if piano else y[rate : rate * 4]
    return y / np.sqrt(np.mean(region**2))


def play(part, midi, onset, length, gain, attack, decay, pan):
    data = instrument(part, midi)
    offset = round(onset * rate)
    n = min(len(data), round(length * rate), len(score) - offset)
    t = np.arange(n) / rate
    fade = np.sin(np.clip(t / attack, 0, 1) * np.pi / 2) ** 2
    fade *= np.sin(np.clip((t[-1] - t) / decay, 0, 1) * np.pi / 2) ** 2
    score[offset : offset + n] += data[:n] * (gain * fade[:, None]) * [1 - pan, 1 + pan]


for i, (start, chord, dyn, notes) in enumerate(bars):
    for note, beat, touch in notes:
        play("piano", note, start + beat, 6.2, touch, 0.028, 2.35, (note - 60) * 0.008)
    for j, note in enumerate(chord):
        play(
            "cello" if j == 0 else "viola",
            note,
            max(0, start - 0.74 + rng.random() * 0.22),
            6.65,
            dyn * (0.68 if j == 0 else 0.43),
            2.23,
            2.38,
            [0.19, -0.2, 0.06, -0.08][j],
        )
    # A pair of slightly beating fundamentals held a little past the bar.
    a, b = max(0, start - 1), min(120, start + 6.8)
    pos = int(a * rate)
    t = np.arange(round((b - a) * rate)) / rate
    f = 440 * 2 ** ((chord[0] - 69) / 12)
    for ch in (0, 1):
        carrier = (
            np.sin(2 * np.pi * (f + 0.12 * ch) * t)
            + 0.44 * np.sin(2 * np.pi * (2 * f - 0.16 * ch) * t)
            + 0.23 * np.sin(2 * np.pi * (3 * f + 0.24 * ch) * t)
        )
        score[pos : pos + len(t), ch] += dyn * 0.75 * carrier * np.sin(np.pi * t / (b - a)) ** 1.35

# Soft stereo room, without a rhythmic delay or percussion.
for ch in (0, 1):
    t = np.arange(4 * rate) / rate
    impulse = rng.normal(size=len(t)) * np.exp(-t * 1.94) * np.minimum(1, t / 0.08)
    impulse[: round(0.028 * rate)] = 0
    impulse = filter_audio(impulse, 3600)
    impulse /= np.linalg.norm(impulse)
    wet = signal.oaconvolve(score[:, ch], impulse)[: len(score)]
    score[:, ch] += wet * np.std(score[:, ch]) / np.std(wet) * 0.57
score = filter_audio(score, 36, "highpass")
envelope = np.interp(
    np.arange(len(score)) / rate,
    [0, 0.48, 6, 59, 75, 99, 105, 115, 117, 119.94],
    [0, 0.65, 0.86, 0.94, 1, 0.95, 0.78, 0.74, 0.49, 0],
)
score *= envelope[:, None]
meter = loud.Meter(rate)
score *= 10 ** ((-25.8 - meter.integrated_loudness(score)) / 20)
print("Unattenuated score", meter.integrated_loudness(score), "LUFS", abs(score).max(), "peak")
assert abs(score).max() < 0.65
sf.write("music.wav", score, rate, subtype="PCM_24")
