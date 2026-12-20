#!/usr/bin/env python3
"""
Ovio — NVIDIA Parakeet-TDT (0.6B v3) local streaming engine.

A tiny localhost FastAPI/WebSocket sidecar that owns the Parakeet-TDT model
and exposes it to the Electron app:

  GET  /health           -> engine/model/device status
  POST /transcribe-file  -> batch transcription of a wav file on disk
  WS   /stream           -> real-time streaming transcription

WS protocol
  client -> server:
    text  {"type": "start"}                 begin a session
    bin   <float32 LE, 16 kHz, mono>        audio (any size)
    text  {"type": "stop"}                  finalize the session
  server -> client:
    {"type": "ready"}
    {"type": "partial", "text": "..."}      live hypothesis for the un-committed window
    {"type": "final", "text": "..."}        committed text (append semantics)
    {"type": "stopped"}                     session fully flushed
    {"type": "error", "message": "..."}

Streaming design — no chunk-merging, no overlap stitching
  Incoming audio accumulates in a "pending" buffer. A decode loop re-decodes
  the WHOLE pending window with the model's batch (full-context) pipeline and
  publishes the result as a live partial. Because every decode sees the full
  pending window, there is nothing to merge and boundary words can never be
  lost or duplicated the way they are with overlap-stitching chunkers — this
  is what keeps streamed accuracy identical to batch accuracy.

  When pending grows past COMMIT_SECONDS, a commit point is chosen at the
  quietest ~60 ms frame (energy VAD) near the commit boundary so the split
  never lands mid-word; everything before it is decoded once and emitted as a
  FINAL segment, then dropped from the pending buffer.

  On "stop", whatever remains in pending is decoded and emitted as final.

TDT is extremely fast (~20x+ real-time even on Apple Silicon CPU, orders of
magnitude faster on NVIDIA GPUs), which makes full-window re-decoding cheap
while avoiding all the accuracy pitfalls of the older buffered/merge approach.

Run standalone:
  python parakeet_server.py --port 0
The server prints a ready line on stdout:  {"event": "ready", "port": N, ...}

Env knobs:
  PARAKEET_DEVICE        cuda | mps | cpu   (default: auto-detect)
  PARAKEET_STUB=1        protocol-only mode without NeMo (for testing)
  PARAKEET_PENDING_MAX_S max seconds of audio in a live partial window (45)
  PARAKEET_COMMIT_S      pending length that triggers a final commit (75)
  PARAKEET_KEEP_S        recent audio kept in pending after a commit (12)
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import socket
import sys
import tempfile
import threading
import time
import wave

import numpy as np

SAMPLE_RATE = 16000
MODEL_ID = "nvidia/parakeet-tdt-0.6b-v3"

PENDING_MAX_S = float(os.environ.get("PARAKEET_PENDING_MAX_S", 45))
COMMIT_S = float(os.environ.get("PARAKEET_COMMIT_S", 75))
KEEP_S = float(os.environ.get("PARAKEET_KEEP_S", 12))
MIN_PARTIAL_S = 0.8          # don't decode tiny slivers
DECODE_TICK_S = 0.5          # decode-loop cadence
LANGUAGE_SWITCH_MIN_S = 3.0  # don't split the stream more often than this
LANGUAGE_SWITCH_KEEP_S = 2.0 # new language needs a little audio of its own


# ---------------------------------------------------------------------------
# Language handling
# ---------------------------------------------------------------------------
# Nemotron is prompt-conditioned: every decode takes a target_lang locale
# ("hi-IN", "en-US", ...) or "auto" so the model detects the spoken language
# itself and tags each utterance. Parakeet-TDT has no language input at all, so
# a pin is ignored for it and the script guard below is what keeps a language
# switch from being decoded inside the previous language's window.
LANGUAGE_CODES = {
    "english": "en-US", "spanish": "es-US", "french": "fr-FR",
    "german": "de-DE", "italian": "it-IT", "portuguese": "pt-BR",
    "dutch": "nl-NL", "polish": "pl-PL", "czech": "cs-CZ",
    "slovak": "sk-SK", "hungarian": "hu-HU", "romanian": "ro-RO",
    "bulgarian": "bg-BG", "croatian": "hr-HR", "serbian": "sr-RS",
    "slovenian": "sl-SI", "greek": "el-GR", "russian": "ru-RU",
    "ukrainian": "uk-UA", "turkish": "tr-TR", "arabic": "ar-AR",
    "hebrew": "he-IL", "hindi": "hi-IN", "bengali": "bn-BD",
    "tamil": "ta-IN", "telugu": "te-IN", "urdu": "ur-PK",
    "japanese": "ja-JP", "korean": "ko-KR", "mandarin chinese": "zh-CN",
    "cantonese": "yue-HK", "vietnamese": "vi-VN", "thai": "th-TH",
    "indonesian": "id-ID", "malay": "ms-MY", "filipino": "fil-PH",
    "swedish": "sv-SE", "danish": "da-DK", "norwegian": "nb-NO",
    "finnish": "fi-FI", "estonian": "et-EE", "latvian": "lv-LV",
    "lithuanian": "lt-LT", "maltese": "mt-MT",
}


def normalize_lang(value) -> str:
    """Accept "Hindi", "hi-IN", "auto" or nothing and return a locale code."""
    if not value:
        return "auto"
    text = str(value).strip()
    if not text or text.lower() in ("auto", "auto detect", "autodetect"):
        return "auto"
    match = re.fullmatch(r"([a-zA-Z]{2,3})(?:[-_]([a-zA-Z]{2,4}))?", text)
    if match:
        base, region = match.group(1).lower(), match.group(2)
        return f"{base}-{region.upper()}" if region else base
    return LANGUAGE_CODES.get(text.lower(), "auto")


# Script fingerprints. Only used to notice that the spoken language CHANGED;
# it is deliberately cheap and never overrides the model's own detection.
_SCRIPTS = (
    ("hi", 0x0900, 0x097F), ("bn", 0x0980, 0x09FF), ("pa", 0x0A00, 0x0A7F),
    ("gu", 0x0A80, 0x0AFF), ("or", 0x0B00, 0x0B7F), ("ta", 0x0B80, 0x0BFF),
    ("te", 0x0C00, 0x0C7F), ("kn", 0x0C80, 0x0CFF), ("ml", 0x0D00, 0x0D7F),
    ("th", 0x0E00, 0x0E7F), ("ar", 0x0600, 0x06FF), ("he", 0x0590, 0x05FF),
    ("ru", 0x0400, 0x04FF), ("el", 0x0370, 0x03FF), ("ja", 0x3040, 0x30FF),
    ("ko", 0xAC00, 0xD7AF), ("zh", 0x4E00, 0x9FFF),
)


KNOWN_LANG_BASES = {code.split("-")[0] for code in LANGUAGE_CODES.values()}

# Qwen3-ASR answers with a canonical language name ("Hindi"); the rest of the
# engine speaks short language codes ("hi").
QWEN_NAME_TO_CODE = {
    "arabic": "ar", "cantonese": "yue", "chinese": "zh", "czech": "cs",
    "danish": "da", "dutch": "nl", "english": "en", "filipino": "fil",
    "finnish": "fi", "french": "fr", "german": "de", "greek": "el",
    "hindi": "hi", "hungarian": "hu", "indonesian": "id", "italian": "it",
    "japanese": "ja", "korean": "ko", "macedonian": "mk", "malay": "ms",
    "mandarin": "zh", "persian": "fa", "polish": "pl", "portuguese": "pt",
    "romanian": "ro", "russian": "ru", "spanish": "es", "swedish": "sv",
    "thai": "th", "turkish": "tr", "vietnamese": "vi",
}
QWEN_CODE_TO_NAME = {
    "ar": "Arabic", "yue": "Cantonese", "zh": "Chinese", "cs": "Czech",
    "da": "Danish", "nl": "Dutch", "en": "English", "fil": "Filipino",
    "fi": "Finnish", "fr": "French", "de": "German", "el": "Greek",
    "hi": "Hindi", "hu": "Hungarian", "id": "Indonesian", "it": "Italian",
    "ja": "Japanese", "ko": "Korean", "mk": "Macedonian", "ms": "Malay",
    "fa": "Persian", "pl": "Polish", "pt": "Portuguese", "ro": "Romanian",
    "ru": "Russian", "es": "Spanish", "sv": "Swedish", "th": "Thai",
    "tr": "Turkish", "vi": "Vietnamese",
}

# Default checkpoint when the app passes no local path (Apple Silicon MLX build).
QWEN3_MODEL_ID = "moona3k/mlx-qwen3-asr-0.6b-8bit"


def _looks_like_lang(tag: str) -> bool:
    """Only treat [..]/<..> as a language tag when it reads like one, so a
    transcript that says "[OK]" keeps its brackets."""
    tag = (tag or "").lower()
    return "-" in tag or "_" in tag or tag in KNOWN_LANG_BASES


def script_of(text: str) -> str:
    counts = {}
    latin = 0
    ascii_letters = 0
    for ch in text or "":
        cp = ord(ch)
        if cp < 128:
            ascii_letters += 1 if ch.isalpha() else 0
            continue
        for code, lo, hi in _SCRIPTS:
            if lo <= cp <= hi:
                counts[code] = counts.get(code, 0) + 1
                break
        else:
            if 0x00C0 <= cp <= 0x024F:
                latin += 1
    letters = ascii_letters + latin + sum(counts.values())
    if counts:
        best, n = max(counts.items(), key=lambda kv: kv[1])
        # A stray foreign word inside an otherwise English sentence must not
        # count as a language switch: require a real share of the letters.
        if n >= 3 and n >= letters * 0.35:
            return best
    return "latin" if letters else ""


# ---------------------------------------------------------------------------
# Audio helpers
# ---------------------------------------------------------------------------

def find_split_point(audio: np.ndarray, keep_s: float, search_s: float = 3.0, frame_ms: int = 60) -> int:
    """
    Pick the sample index at which to cut `audio` into [committed | kept].

    The cut should leave the newest `keep_s` seconds in the pending buffer, but
    the exact sample is nudged to the quietest 60 ms frame within ±search_s of
    that target so the boundary very likely lands in silence, not mid-word.
    Returns a sample index (0 if audio is too short to split).
    """
    sr = SAMPLE_RATE
    target = len(audio) - int(keep_s * sr)
    if target <= sr:  # less than ~1s would be committed — don't bother
        return 0
    frame = int(sr * frame_ms / 1000)
    lo = max(0, target - int(search_s * sr))
    hi = min(len(audio) - frame, target + int(search_s * sr))
    if hi <= lo:
        return target
    frames = np.lib.stride_tricks.sliding_window_view(audio[lo:hi], frame)[::frame]
    if len(frames) == 0:
        return target
    rms = np.sqrt((frames.astype(np.float64) ** 2).mean(axis=1))
    quiet = int(np.argmin(rms))
    return lo + quiet * frame


# ---------------------------------------------------------------------------
# Engine — owns the NeMo model (or a stub) and decodes audio buffers
# ---------------------------------------------------------------------------

class Engine:
    def __init__(self) -> None:
        self.stub = os.environ.get("PARAKEET_STUB") == "1"
        self.model = None
        self.qwen = None
        self.qwen_backend = ""
        self.device = "stub" if self.stub else "cpu"
        self.engine_name = "stub" if self.stub else "nemo"
        # NeMo's transcribe() MUTATES the model: it freezes encoder/decoder/joint
        # on entry and unfreezes them on exit (freeze() records a snapshot that
        # unfreeze() consumes). Two overlapping decodes therefore corrupt that
        # state and the second one dies with "Cannot unfreeze partially without
        # first freezing the module" — after which the stream goes silent.
        # MLX is not safe to drive from two threads either. Every decode goes
        # through this lock (RLock, so loading can happen under it).
        self.lock = threading.RLock()
        self._loaded = set()  # backends with weights resident

    def has(self, backend: str) -> bool:
        return backend in self._loaded

    def load_backend(self, backend: str) -> None:
        """Load one engine's weights on first use. Each model is optional: a
        machine that only downloaded Parakeet keeps working, and vice versa."""
        backend = backend if backend in ("parakeet", "qwen3") else "parakeet"
        if self.stub or backend in self._loaded:
            return
        with self.lock:
            if backend in self._loaded:
                return
            if backend == "qwen3":
                self._load_qwen()
            else:
                self._load()
            self._loaded.add(backend)

    def _load_qwen(self) -> None:
        model_path = ARGS.qwen3_path or QWEN3_MODEL_ID
        backend = getattr(ARGS, "qwen3_backend", "") or ""
        if not backend:
            # Transformers checkpoints carry tokenizer.json; MLX builds do not.
            backend = "transformers" if os.path.exists(os.path.join(model_path, "tokenizer.json")) else "mlx"
        label = os.path.basename(model_path.rstrip("/")) or model_path
        if backend == "transformers":
            import torch
            from transformers import AutoModelForMultimodalLM, AutoProcessor

            if not os.path.isdir(model_path):
                raise RuntimeError("Qwen3-ASR weights are not downloaded")
            device = os.environ.get("QWEN_DEVICE") or self._pick_qwen_device(torch)
            if device == "cuda":
                dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
            elif device == "mps":
                dtype = torch.float16
            else:
                dtype = torch.float32
            self._status(f"loading Qwen3-ASR with Transformers on {device} ({label})")
            processor = AutoProcessor.from_pretrained(model_path)
            model = AutoModelForMultimodalLM.from_pretrained(model_path, dtype=dtype).to(device).eval()
            self.qwen = {
                "kind": "transformers", "processor": processor,
                "model": model, "device": device, "dtype": dtype,
            }
            self.qwen_backend = "transformers"
            self.device = device
            return
        self._status(f"loading Qwen3-ASR with MLX ({label})")
        from mlx_qwen3_asr import Session as QwenSession

        self.qwen = QwenSession(model=model_path)
        self.qwen_backend = "mlx"
        self.device = "metal"

    @staticmethod
    def _pick_qwen_device(torch) -> str:
        if torch.cuda.is_available():
            return "cuda"
        try:
            if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
                return "mps"
        except Exception:
            pass
        return "cpu"

    def _load(self) -> None:
        import nemo.collections.asr as nemo_asr

        self.device = os.environ.get("PARAKEET_DEVICE") or self._pick_device()
        self._status(f"loading model on {self.device}")
        model_path = ARGS.model_path
        try:
            self.model = self._restore(nemo_asr, model_path, self.device)
        except Exception as err:
            if self.device == "cpu":
                raise
            self._status(f"{self.device} failed ({err}); retrying on cpu")
            self.device = "cpu"
            self.model = self._restore(nemo_asr, model_path, "cpu")

    def _restore(self, nemo_asr, model_path: str, device: str):
        if model_path and os.path.exists(model_path):
            model = nemo_asr.models.ASRModel.restore_from(model_path, map_location=device)
        else:
            model = nemo_asr.models.ASRModel.from_pretrained(MODEL_ID, map_location=device)
        model.to(device)
        model.eval()
        return model

    @staticmethod
    def _pick_device() -> str:
        import torch
        if torch.cuda.is_available():
            return "cuda"
        try:
            if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
                return "mps"
        except Exception:
            pass
        return "cpu"

    def _status(self, message: str) -> None:
        print(json.dumps({"event": "status", "message": message}), flush=True)

    def transcribe(self, audio, target_lang=None, backend: str = "parakeet"):
        """Decode one buffer with the chosen engine. Serialized across sessions
        and against finish(): the models are shared state.
        Returns (text, language) — language is "" when it cannot be told."""
        if backend not in ("parakeet", "qwen3"):
            backend = "parakeet"
        with self.lock:
            if not self.stub:
                self.load_backend(backend)
            if backend == "qwen3":
                return self._qwen_transcribe(audio, target_lang)
            return self._transcribe_locked(audio, target_lang)

    def _qwen_transcribe(self, audio, target_lang=None):
        """Qwen3-ASR (MLX on Apple Silicon, Transformers on every other OS).
        It detects the language itself and returns it with the text."""
        if audio is None or len(audio) == 0:
            return "", ""
        if self.stub:
            dur = len(audio) / SAMPLE_RATE
            return f"Stub transcript of {dur:.1f} seconds of audio.", ""
        if self.qwen is None:
            return "", ""
        audio = np.asarray(audio, dtype=np.float32)
        if audio.size == 0 or float(np.abs(audio).max()) < 1e-5:
            return "", ""
        # Remove DC offset and lift quiet microphone audio a little. Qwen3-ASR
        # keeps words that a low-gain mic would otherwise lose.
        audio = audio - float(audio.mean())
        peak = float(np.abs(audio).max())
        if peak < 1e-4:
            return "", ""
        if peak < 0.1:
            audio = audio * (0.5 / peak)
        base = normalize_lang(target_lang).split("-")[0].lower()
        name = QWEN_CODE_TO_NAME.get(base)
        if isinstance(self.qwen, dict) and self.qwen.get("kind") == "transformers":
            import torch

            kwargs = {"language": name} if name else {}
            inputs = self.qwen["processor"].apply_transcription_request(
                audio=[audio], **kwargs
            ).to(self.qwen["device"], self.qwen["dtype"])
            with torch.inference_mode():
                out = self.qwen["model"].generate(**inputs, max_new_tokens=320, do_sample=False)
            generated = out[:, inputs["input_ids"].shape[1]:]
            parsed = self.qwen["processor"].decode(generated, return_format="parsed")[0]
            if isinstance(parsed, dict):
                text = (parsed.get("transcription") or "").strip()
                raw = (parsed.get("language") or "").strip().lower()
            else:
                text = str(parsed or "").strip()
                raw = ""
            lang = QWEN_NAME_TO_CODE.get(raw, "") or script_of(text)
            return text, lang
        kwargs = {"language": name} if name else {}
        result = self.qwen.transcribe((audio, SAMPLE_RATE), **kwargs)
        text = (getattr(result, "text", "") or "").strip()
        raw = (getattr(result, "language", "") or "").strip().lower()
        lang = QWEN_NAME_TO_CODE.get(raw, "") or script_of(text)
        return text, lang

    def _transcribe_locked(self, audio, target_lang=None):
        if audio is None or len(audio) == 0:
            return "", ""
        if self.stub:
            dur = len(audio) / SAMPLE_RATE
            return f"Stub transcript of {dur:.1f} seconds of audio.", ""
        if self.model is None:
            return "", ""
        audio = np.asarray(audio, dtype=np.float32).copy()
        if audio.size == 0 or float(np.abs(audio).max()) < 1e-5:
            return "", ""  # pure silence — the model would output nothing anyway
        lang = normalize_lang(target_lang)
        try:
            out = self._decode(audio, lang)
        except Exception:
            # Some NeMo versions may not accept ndarray input — fall back to a
            # temp wav file, which every version supports.
            out = self._transcribe_via_wav(audio, lang)
        return self._split_output(out)

    def _prompt_model(self) -> bool:
        """True for the prompt-conditioned checkpoints (Nemotron). They have no
        meaningful "unprompted" decode: the transcribe config carries the
        language prompt, and without a valid key NeMo raises
        \"Unknown prompt key: 'None'\" and returns nothing at all."""
        try:
            return bool(self.model.cfg.model_defaults.get("initialize_prompt_feature", False))
        except Exception:
            return False

    def _prompt_config(self, lang: str):
        """Transcribe config for a prompt model. The Lhotse reader pickles the
        tokenizer into worker processes, which fails for these checkpoints, so
        decode in-process (num_workers=0) on the generated manifest instead."""
        cfg = self.model.get_transcribe_config()
        cfg.target_lang = lang or "auto"
        cfg.use_lhotse = False
        cfg.num_workers = 0
        return cfg

    def _decode(self, sample, lang: str):
        """One model call. Prompt-conditioned checkpoints always get an explicit
        target_lang (never None) plus the in-process dataloader settings; plain
        checkpoints such as Parakeet have no language input at all."""
        if self._prompt_model():
            return self.model.transcribe(
                [sample], batch_size=1, override_config=self._prompt_config(lang)
            )
        return self.model.transcribe([sample], batch_size=1)

    _TAG_RE = re.compile(r"[<\[]\s*([a-zA-Z]{2,3}(?:[-_][a-zA-Z]{2,4})?)\s*[>\]]")

    @classmethod
    def _split_output(cls, out):
        """Strip the language tag Nemotron appends (it is a label, not text)
        and return it with the text."""
        text = cls._text_of(out)
        tags = [tag for tag in cls._TAG_RE.findall(text) if _looks_like_lang(tag)]

        def strip(match):
            return " " if _looks_like_lang(match.group(1)) else match.group(0)

        clean = re.sub(r"\s{2,}", " ", cls._TAG_RE.sub(strip, text)).strip()
        lang = tags[-1].replace("_", "-") if tags else script_of(clean)
        return clean, lang

    def transcribe_file(self, path: str, backend: str = "parakeet") -> str:
        if self.stub:
            return f"Stub transcript of file {os.path.basename(path)}."
        if backend == "qwen3":
            import wave as _wave

            with _wave.open(path, "rb") as wav:
                if wav.getframerate() != SAMPLE_RATE or wav.getnchannels() != 1:
                    raise RuntimeError("Qwen3 file transcription needs mono 16 kHz wav audio")
                audio = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(np.float32) / 32768.0
            text, _lang = self.transcribe(audio, "auto", "qwen3")
            return text
        if self.model is None:
            raise RuntimeError("model not loaded")
        with self.lock:
            out = self._decode(path, "auto")
        return self._split_output(out)[0]

    def _transcribe_via_wav(self, audio: np.ndarray, lang: str = "auto"):
        fd, tmp = tempfile.mkstemp(suffix=".wav")
        os.close(fd)
        try:
            pcm16 = (np.clip(audio, -1.0, 1.0) * 32767.0).astype("<i2")
            with wave.open(tmp, "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(SAMPLE_RATE)
                w.writeframes(pcm16.tobytes())
            return self._decode(tmp, lang)
        finally:
            try:
                os.unlink(tmp)
            except OSError:
                pass

    @staticmethod
    def _text_of(out) -> str:
        if not out:
            return ""
        first = out[0]
        if isinstance(first, str):
            return first.strip()
        text = getattr(first, "text", None)
        if text is None and isinstance(first, (list, tuple)) and len(first) > 0:
            text = first[0]
        return (text or "").strip()


# ---------------------------------------------------------------------------
# Streaming session (one per WS connection)
# ---------------------------------------------------------------------------

class Session:
    def __init__(self, engine: Engine, ws, accuracy=None, language=None, route="parakeet") -> None:
        self.engine = engine
        self.ws = ws
        # Which engine serves this recording, chosen by Settings: parakeet | qwen3
        self.route = route if route in ("parakeet", "qwen3") else "parakeet"
        self.backend = self.route
        self.buf = np.zeros(0, dtype=np.float32)
        self.busy = False
        self.closed = False
        self.task = None
        self.last_beat = 0.0
        # Settings → Transcription: 0 (fastest, shorter windows, less compute)
        # to 100 (most accurate, longer context per decode, more compute).
        # The offline defaults are used when the client sends no value.
        self.pending_max_s = PENDING_MAX_S
        self.commit_s = COMMIT_S
        # Settings → Transcription language for the active model. Passed to the
        # engine on every decode; "auto" keeps per-utterance detection.
        self.target_lang = normalize_lang(language)
        self.seg_lang = ""       # language of the audio sitting in `buf`
        self.last_partial_text = ""
        self.last_partial_lang = ""
        self.switched_at = 0.0   # throttle for language-break commits
        if accuracy is not None:
            try:
                acc = max(0.0, min(100.0, float(accuracy)))
            except (TypeError, ValueError):
                acc = None
            if acc is not None:
                self.pending_max_s = 18.0 + acc * 0.37
                self.commit_s = 30.0 + acc * 0.60
        # Qwen3-ASR is a chunk model, not a streaming encoder. It stays
        # accurate on shorter windows and loses words when a commit cuts a
        # sentence in half, so keep comfortable windows and let every commit
        # land on a quiet frame.
        if self.route == "qwen3":
            self.pending_max_s = min(self.pending_max_s, 12.0)
            self.commit_s = min(self.commit_s, 18.0)

    def start(self) -> None:
        self.task = asyncio.ensure_future(self._loop())

    async def _decode(self, audio, target_lang=None):
        """Decode a buffer with this session's engine."""
        lang = self.target_lang if target_lang is None else target_lang
        return await asyncio.to_thread(self.engine.transcribe, audio, lang, self.backend)

    def _status(self, message: str) -> None:
        print(json.dumps({"event": "status", "message": message}), flush=True)

    def feed(self, payload: bytes) -> None:
        if self.closed:
            return
        chunk = np.frombuffer(payload, dtype="<f4").astype(np.float32, copy=False)
        max_samples = int(SAMPLE_RATE * (self.commit_s + 30))
        if len(self.buf) + len(chunk) > max_samples:
            # Bound memory if the decoder falls hopelessly behind.
            self.buf = self.buf[-max_samples:]
        self.buf = np.concatenate([self.buf, chunk])

    async def _loop(self) -> None:
        while not self.closed:
            await asyncio.sleep(DECODE_TICK_S)
            try:
                await self._commit_if_needed()
                await self._partial_if_needed()
                # Heartbeat: silence produces no partial/final text, so the
                # client cannot tell "quiet room" from "wedged engine" and
                # would sit on a dead stream forever. This is its liveness
                # signal (it never becomes transcript text).
                now = time.time()
                if now - self.last_beat >= 2.0:
                    self.last_beat = now
                    await self.ws.send_json({"type": "heartbeat"})
            except asyncio.CancelledError:
                raise
            except Exception as err:  # keep the session alive through decode hiccups
                try:
                    await self.ws.send_json({"type": "error", "message": str(err)})
                except Exception:
                    pass

    async def _partial_if_needed(self) -> None:
        if self.busy or self.closed or len(self.buf) < SAMPLE_RATE * MIN_PARTIAL_S:
            return
        self.busy = True
        try:
            window = self.buf[-int(SAMPLE_RATE * self.pending_max_s):]
            text, lang = await self._decode(window)
            if not text or self.closed:
                return

            prev_text = self.last_partial_text
            prev_lang = self.last_partial_lang or self.seg_lang

            # CRITICAL: Check for a language switch BEFORE emitting the new
            # partial so the new language never wipes out the previous
            # language's text on the client.
            if self._language_changed(lang):
                await self._commit_now(
                    keep_s=LANGUAGE_SWITCH_KEEP_S,
                    search_s=3.5,
                    lang_after=lang,
                    force_lang=prev_lang,
                    fallback_text=prev_text,
                )
                self.last_partial_text = ""
                self.last_partial_lang = ""
                if not self.closed and len(self.buf) >= SAMPLE_RATE * MIN_PARTIAL_S:
                    tail_text, tail_lang = await self._decode(
                        self.buf,
                        target_lang=lang if self.target_lang == "auto" else self.target_lang,
                    )
                    if tail_text and not self.closed:
                        self.last_partial_text = tail_text
                        self.last_partial_lang = tail_lang or lang
                        await self.ws.send_json({"type": "partial", "text": tail_text, "lang": tail_lang or lang})
                return

            self.last_partial_text = text
            self.last_partial_lang = lang
            await self.ws.send_json({"type": "partial", "text": text, "lang": lang})
        finally:
            self.busy = False

    def _language_changed(self, lang: str) -> bool:
        if self.closed or not lang:
            return False
        base = lang.split("-")[0].lower()
        if base in ("latin", "und"):
            return False
        if not self.seg_lang:
            self.seg_lang = base
            return False
        if base == self.seg_lang:
            return False
        now = time.time()
        if now - self.switched_at < LANGUAGE_SWITCH_MIN_S:
            return False
        if len(self.buf) < SAMPLE_RATE * (LANGUAGE_SWITCH_MIN_S + 1):
            return False
        self.switched_at = now
        return True

    async def _commit_now(
        self,
        keep_s=None,
        search_s: float = 3.0,
        lang_after=None,
        force_lang=None,
        fallback_text: str = "",
    ) -> None:
        """Decode everything before a quiet split point and emit it as final.
        Caller owns `self.busy`."""
        # Qwen3-ASR is chunk based: keep almost nothing after a commit so the
        # next window starts clean instead of repeating the tail of the last one.
        chunked = self.backend == "qwen3" or self.route == "qwen3"
        default_keep = 0.5 if chunked else KEEP_S
        buf_s = len(self.buf) / float(SAMPLE_RATE)
        effective_search = min(max(search_s, 4.0) if chunked else search_s, max(1.0, buf_s * 0.45))
        split = find_split_point(
            self.buf,
            keep_s=default_keep if keep_s is None else keep_s,
            search_s=effective_search,
        )
        if split <= 0:
            return
        committed = self.buf[:split].copy()
        self.buf = self.buf[split:].copy()

        # When committing a segment triggered by a language switch, decode with
        # the PREVIOUS language hint so the earlier paragraph stays accurate
        # instead of being mis-decoded as the new language.
        decode_lang = (
            force_lang
            if (force_lang and self.target_lang == "auto" and force_lang.split("-")[0].lower() not in ("latin", "und", ""))
            else None
        )
        text, lang = await self._decode(committed, target_lang=decode_lang)

        # If re-decoding returned nothing or accidentally flipped to the new
        # language, preserve the exact text that was already on screen.
        clean_new = (lang_after or "").split("-")[0].lower()
        clean_got = (lang or "").split("-")[0].lower()
        clean_prev = (force_lang or "").split("-")[0].lower()
        if fallback_text and (not text or (clean_prev and clean_new and clean_prev != clean_new and clean_got == clean_new)):
            text = fallback_text
            lang = force_lang or lang

        if lang_after:
            self.seg_lang = clean_new
        elif lang:
            self.seg_lang = clean_got
        if text and not self.closed:
            await self.ws.send_json({"type": "final", "text": text, "lang": lang})

    async def _commit_if_needed(self) -> None:
        if self.busy or self.closed or len(self.buf) < SAMPLE_RATE * self.commit_s:
            return
        self.busy = True
        try:
            await self._commit_now()
        finally:
            self.busy = False

    async def finish(self):
        """Flush everything and stop the loop. Returns (text, language)."""
        self.closed = True
        if self.task:
            self.task.cancel()
            # A decode already running in a worker thread is not cancellable:
            # let the cancelled loop unwind so it stops feeding, then the engine
            # lock below makes this flush wait for that decode instead of
            # decoding on top of it (which is what corrupted the model state).
            try:
                await asyncio.gather(self.task, return_exceptions=True)
            except Exception:
                pass
        if len(self.buf) < SAMPLE_RATE * 0.3:
            return "", ""
        text, lang = await self._decode(self.buf)
        self.buf = np.zeros(0, dtype=np.float32)
        return text, lang


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------

from fastapi import FastAPI, WebSocket, WebSocketDisconnect  # noqa: E402
from pydantic import BaseModel  # noqa: E402

app = FastAPI()
ENGINE = None  # type: Engine|None — set in main()
ARGS = None    # argparse namespace — set in main()


@app.get("/health")
async def health():
    return {
        "ok": True,
        "engine": ENGINE.engine_name if ENGINE else None,
        "model": (MODEL_ID if (ENGINE and not ENGINE.stub) else "stub") if ENGINE else None,
        "model_loaded": bool(ENGINE and (ENGINE.model is not None or ENGINE.qwen is not None or ENGINE.stub)),
        "route": ARGS.route if ARGS else None,
        "backends": sorted(ENGINE._loaded) if ENGINE else [],
        "device": (ENGINE.qwen_backend or ENGINE.device) if ENGINE and ENGINE.qwen is not None else (ENGINE.device if ENGINE else None),
        "sample_rate": SAMPLE_RATE,
    }


class TranscribeFileRequest(BaseModel):
    path: str


@app.post("/transcribe-file")
async def transcribe_file(req: TranscribeFileRequest):
    if not ENGINE:
        return {"ok": False, "error": "engine not loaded"}
    try:
        backend = ARGS.route if ARGS.route in ("parakeet", "qwen3") else "parakeet"
        text = await asyncio.to_thread(ENGINE.transcribe_file, req.path, backend)
        return {"ok": True, "text": text}
    except Exception as err:
        return {"ok": False, "error": str(err)}


@app.websocket("/stream")
async def stream(ws: WebSocket):
    await ws.accept()
    session = None
    try:
        while True:
            msg = await ws.receive()
            if msg["type"] == "websocket.disconnect":
                break
            if msg.get("bytes") is not None:
                if session:
                    session.feed(msg["bytes"])
                continue
            text = msg.get("text")
            if not text:
                continue
            try:
                data = json.loads(text)
            except ValueError:
                continue
            mtype = data.get("type")
            if mtype == "start":
                if session:
                    await session.finish()  # previous session was never stopped
                session = Session(
                    ENGINE, ws,
                    accuracy=data.get("accuracy"),
                    language=data.get("language"),
                    route=ARGS.route,
                )
                session.start()
                await ws.send_json({"type": "ready"})
            elif mtype == "stop" and session:
                final_text, final_lang = await session.finish()
                session = None
                if final_text:
                    await ws.send_json({"type": "final", "text": final_text, "lang": final_lang, "final": True})
                await ws.send_json({"type": "stopped"})
    except WebSocketDisconnect:
        pass
    finally:
        if session:
            session.closed = True
            if session.task:
                session.task.cancel()


# ---------------------------------------------------------------------------
# Weight download (Hugging Face repo -> userData/models)
# ---------------------------------------------------------------------------

def download_repo(repo: str, dest: str, include: str = "") -> int:
    """Fetch every file of a Hugging Face repo into `dest` and report byte
    progress as JSON lines, so the Electron UI can show a real percentage.

    `include` is an optional comma list of exact file names (for example the
    int8 ONNX files only, so the float32 copies are never downloaded).
    """
    import requests

    os.makedirs(dest, exist_ok=True)
    meta = requests.get(
        f"https://huggingface.co/api/models/{repo}",
        params={"blobs": "true"}, timeout=60,
    )
    meta.raise_for_status()
    siblings = meta.json().get("siblings", [])
    wanted = {part.strip() for part in (include or "").split(",") if part.strip()}
    files = [
        entry for entry in siblings
        if entry.get("rfilename")
        and entry["rfilename"] != ".gitattributes"
        and not entry["rfilename"].endswith(".md")
        and (not wanted or entry["rfilename"] in wanted)
    ]
    total = sum(int(entry.get("size") or 0) for entry in files)
    received = 0
    print(json.dumps({"event": "download", "files": len(files), "total": total, "progress": 0.0}), flush=True)

    for entry in files:
        name = entry["rfilename"]
        size = int(entry.get("size") or 0)
        out = os.path.join(dest, name)
        os.makedirs(os.path.dirname(out) or dest, exist_ok=True)
        if os.path.exists(out) and size and os.path.getsize(out) == size:
            received += size
            continue
        url = f"https://huggingface.co/{repo}/resolve/main/{name}"
        tmp = out + ".part"
        with requests.get(url, stream=True, timeout=120) as response:
            response.raise_for_status()
            with open(tmp, "wb") as handle:
                last_emit = 0.0
                for chunk in response.iter_content(chunk_size=1 << 20):
                    if not chunk:
                        continue
                    handle.write(chunk)
                    received += len(chunk)
                    now = time.time()
                    if now - last_emit >= 0.3:
                        last_emit = now
                        print(json.dumps({
                            "event": "download",
                            "file": name,
                            "received": received,
                            "total": total,
                            "progress": (received / total) if total else 0.0,
                        }), flush=True)
        os.replace(tmp, out)

    with open(os.path.join(dest, ".ovio-download-complete"), "w") as marker:
        marker.write(repo)
    print(json.dumps({"event": "download-done", "received": received, "total": total}), flush=True)
    return 0


def main() -> int:
    global ENGINE, ARGS
    parser = argparse.ArgumentParser(description="Ovio local streaming STT engine")
    parser.add_argument("--port", type=int, default=0, help="TCP port (0 = ephemeral)")
    parser.add_argument("--model-path", default=os.environ.get("PARAKEET_MODEL_PATH", ""))
    parser.add_argument("--qwen3-path", default=os.environ.get("QWEN3_MODEL_PATH", QWEN3_MODEL_ID))
    parser.add_argument("--qwen3-backend", default=os.environ.get("QWEN3_BACKEND", ""), choices=["", "mlx", "transformers"])
    parser.add_argument("--route", default="parakeet", choices=["parakeet", "qwen3"])
    parser.add_argument("--download-repo", default="")
    parser.add_argument("--download-dir", default="")
    parser.add_argument("--include", default="")
    ARGS = parser.parse_args()

    if ARGS.download_repo:
        if not ARGS.download_dir:
            print(json.dumps({"event": "fatal", "message": "--download-dir is required"}), flush=True)
            return 1
        try:
            return download_repo(ARGS.download_repo, ARGS.download_dir, ARGS.include)
        except Exception as err:
            print(json.dumps({"event": "fatal", "message": str(err)}), flush=True)
            return 1

    t0 = time.time()
    ENGINE = Engine()
    for backend in [ARGS.route]:
        try:
            ENGINE.load_backend(backend)
        except Exception as err:
            print(json.dumps({"event": "fatal", "message": f"{backend} failed to load: {err}"}), flush=True)
            return 1
    if not ENGINE.stub and not ENGINE._loaded:
        print(json.dumps({"event": "fatal", "message": "no transcription model could load"}), flush=True)
        return 1

    # Import uvicorn BEFORE announcing readiness: the import costs about a
    # second, and the renderer connects the moment it sees the ready line. The
    # old order printed first, so the first WebSocket hit a port with nothing
    # listening yet, failed instantly, and the app stopped without a usable model
    # that may not be installed — a recording that produced no transcript.
    import uvicorn

    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.bind(("127.0.0.1", ARGS.port))
    # Listen before announcing so a connecting client always finds a listener;
    # asyncio's create_server(sock=...) adjusts the backlog itself.
    sock.listen(64)
    port = sock.getsockname()[1]

    print(json.dumps({
        "event": "ready",
        "port": port,
        "device": ENGINE.device,
        "engine": ENGINE.engine_name,
        "route": ARGS.route,
        "backends": sorted(ENGINE._loaded),
        "load_seconds": round(time.time() - t0, 1),
        "pid": os.getpid(),
    }), flush=True)

    config = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning", loop="asyncio")
    server = uvicorn.Server(config)
    server.run(sockets=[sock])
    return 0


if __name__ == "__main__":
    sys.exit(main())
