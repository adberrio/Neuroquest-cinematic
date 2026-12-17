"""Offline narration production. Run in the directory with the ONNX and voice files.
See docs/cinematic.md for dependencies, checksums, timing and licensing.
"""

from pathlib import Path
import json
import hashlib
import numpy as np
import soundfile as sf
import scipy.signal as sig
import pyloudnorm as pyln
import onnxruntime as ort
from kokoro_onnx import Kokoro

here = Path(__file__).resolve().parent
script = json.loads((here / "script.json").read_text())
sr = 24000
meter = pyln.Meter(sr, block_size=0.25)


def check(name, digest):
    with open(name, "rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != digest:
            raise ValueError("Wrong model file " + name)


def phonetics(voice, text):
    # eSpeak's vowels in these two words would otherwise say "pre-cun" and "Whit-acre".
    line = text.replace("|", " ").replace("2018", "twenty eighteen")
    line = line.replace("a head as", "a head, as").replace("whole-brain", "whole brain")
    line = line.replace("precuneus and", "precuneus, and")
    words = voice.tokenizer.phonemize(line, "en-gb")
    replacements = {
        "pɹɪkˈʌnɪəs": "pɹiːkjˈuːniəs",
        "wˈɪteɪkə": "wˈɪtəkə",
        "ɐnɐlˈɒdʒɪkəl": "ˌænəlˈɒdʒɪkəl",
        "sˈɛɹɪbɹəl": "səɹˈiːbɹəl",
        "wˈɒn": "wˈʌn",
        "dʌznˌɒt": "dʌz nˈɒt",
        "fəðə": "fə ðə",
        "dʒ": "ʤ",
        "tʃ": "ʧ",
        " and ": " ənd ",
        "aɪ": "I",
        "aʊ": "W",
        "eɪ": "A",
        "əʊ": "Q",
        "ɔɪ": "Y",
    }
    for key, value in replacements.items():
        words = words.replace(key, value)
    if "a second location" in text or "semantic matching tasks" in text:
        words = words.replace(" ənd ", " ænd ")
    if text.startswith("We can"):
        words = words.replace("wiː kan", "wˈiː kən")
    if "precuneus" in text:
        assert "kjˈuːniəs" in words
    if "Whitaker" in text:
        assert "wˈɪtəkə" in words
    return words


def read(voice, style, words, speed):
    data, rate = voice.create(words, style, speed=speed, is_phonemes=True, trim=False)
    assert rate == sr
    data = data.astype(np.float64)
    # Trim the padding outside each sentence without losing its final consonant.
    hot = np.flatnonzero(abs(data) > 0.002)
    start = max(0, hot[0] - 840)
    data = data[start : hot[-1] + 1728]
    data[:180] *= np.linspace(0, 1, 180)
    data[-480:] *= np.linspace(1, 0, 480)
    return data


def produce():
    check("voices.bin", "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d")
    check("kokoro.onnx", "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5")
    ort.disable_telemetry_events()
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    session = ort.InferenceSession("kokoro.onnx", options, providers=["CPUExecutionProvider"])
    voice = Kokoro.from_session(session, "voices.bin")
    style = (
        voice.voices["bm_george"] * 0.68
        + voice.voices["bm_fable"] * 0.20
        + voice.voices["am_michael"] * 0.12
    )
    score = np.zeros(120 * sr)
    for i, (a, b, text) in enumerate(script):
        words = phonetics(voice, text)
        target = b - a
        speed = 1.25 if text.startswith("We can") else 1.0
        line = read(voice, style, words, speed)
        for _ in range(3):
            ratio = len(line) / sr / target
            if 0.92 < ratio < 1.017 or (speed <= 0.88 and ratio < 1):
                break
            speed = float(np.clip(speed * (ratio / 0.985) ** 0.93, 0.88, 1.35))
            line = read(voice, style, words, speed)
        print(i, round(len(line) / sr, 2), "of", round(target, 2), "speed", round(speed, 3), words)
        assert a + len(line) / sr <= (script[i + 1][0] - 0.14 if i + 1 < len(script) else 119.88)
        line = sig.sosfilt(sig.butter(2, 68, btype="highpass", fs=sr, output="sos"), line)
        line *= 10 ** ((-18 - meter.integrated_loudness(line)) / 20)
        # Gentle peak softening. Leave headroom for the ducked stereo score.
        line = 0.78 * np.tanh(line / 0.78)
        j = round(a * sr)
        score[j : j + len(line)] = line
    sf.write("narration.wav", score, sr, subtype="PCM_24")
    print("Voice LUFS", meter.integrated_loudness(score), "peak", abs(score).max())


if __name__ == "__main__":
    produce()
