#!/usr/bin/env python3
"""
Ovio — offline Hindi/English translation worker.

Reads one JSON request per line on stdin and writes one JSON reply per line
on stdout:

  {"id": 1, "text": "...", "direction": "hi-en" | "en-hi"}

  {"id": 1, "ok": true, "text": "..."}
  {"id": 1, "ok": false, "error": "..."}

Model: NLLB-200 distilled 600M (int8 CTranslate2). One checkpoint handles both
directions and runs on CPU (CUDA when available) with the same code on macOS,
Windows and Linux. It is much stronger on Hindi than the old OPUS-MT pair.

Every line is split into sentences before translation, so a long Hindi or
English sentence is never cut short and each clause keeps its own context.

Hinglish: a Hindi sentence often carries English words ("meeting", "report").
NLLB translates the whole sentence as one unit, so the Hindi grammar stays
correct and English words stay in English instead of being translated or
broken into fragments. Pure English lines pass through unchanged for hi->en.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys

_DEVANAGARI_RUN = re.compile(r"[\u0900-\u097F][\u0900-\u097F\s,।!?;:'\"-]*")
_DEVANAGARI_CHAR = re.compile(r"[\u0900-\u097F]")
_LATIN_CHAR = re.compile(r"[A-Za-z]")
_SENTENCE_END = re.compile(r"(?<=[।!?\.])\s+")


class Translator:
    def __init__(self, path: str) -> None:
        self.path = path
        self._tokenizer = None
        self._translator = None

    def _load(self):
        if self._translator is not None:
            return self._translator, self._tokenizer
        marker = os.path.join(self.path, ".ovio-download-complete") if self.path else ""
        if not self.path or not os.path.isdir(self.path) or not os.path.exists(marker):
            raise RuntimeError(
                "The Hindi/English translation model is not downloaded. "
                "Download the Hindi pack in Settings."
            )
        import ctranslate2
        from transformers import AutoTokenizer

        tokenizer = AutoTokenizer.from_pretrained(self.path)
        try:
            cuda = ctranslate2.get_cuda_device_count() > 0
        except Exception:
            cuda = False
        translator = ctranslate2.Translator(
            self.path,
            device="cuda" if cuda else "cpu",
            compute_type="int8",
            inter_threads=1,
            intra_threads=max(1, min(8, os.cpu_count() or 4)),
        )
        self._tokenizer = tokenizer
        self._translator = translator
        return translator, tokenizer

    def _translate_batch(self, texts: list[str], src: str, tgt: str) -> list[str]:
        if not texts:
            return []
        translator, tokenizer = self._load()
        token_lists = []
        for text in texts:
            ids = tokenizer.encode(text, src_lang=src)
            token_lists.append(tokenizer.convert_ids_to_tokens(ids))
        results = translator.translate_batch(
            token_lists,
            target_prefix=[[tgt]] * len(token_lists),
            beam_size=5,
            max_decoding_length=512,
            repetition_penalty=1.1,
            no_repeat_ngram_size=3,
        )
        outputs = []
        for result in results:
            tokens = list(result.hypotheses[0])
            if tokens and tokens[0] == tgt:
                tokens = tokens[1:]
            ids = tokenizer.convert_tokens_to_ids(tokens)
            text = tokenizer.decode(ids, skip_special_tokens=True)
            outputs.append(re.sub(r"\s+", " ", text).strip())
        return outputs

    @staticmethod
    def _sentences(line: str) -> list[str]:
        parts = [part.strip() for part in _SENTENCE_END.split(line.strip()) if part.strip()]
        return parts or ([line.strip()] if line.strip() else [])

    def _translate_line(self, line: str, direction: str) -> str:
        sentences = self._sentences(line)
        if not sentences:
            return line
        src, tgt = ("hin_Deva", "eng_Latn") if direction == "hi-en" else ("eng_Latn", "hin_Deva")
        translated = self._translate_batch(sentences, src, tgt)
        out = " ".join(piece for piece in translated if piece)
        if direction == "en-hi" and out and not out.rstrip().endswith(("।", ".", "!", "?")):
            out += "।"
        return out or line

    def _translate_hinglish(self, line: str) -> str:
        """Translate Devanagari runs, keep English spans untouched."""
        matches = list(_DEVANAGARI_RUN.finditer(line))
        cores = [match.group(0).strip() for match in matches]
        cores = [core for core in cores if core and _DEVANAGARI_CHAR.search(core)]
        if not cores:
            return line
        translated = iter(self._translate_batch(cores, "hin_Deva", "eng_Latn"))
        pieces = []
        cursor = 0
        for match in matches:
            start, end = match.span()
            if start > cursor:
                pieces.append(line[cursor:start])
            run = match.group(0)
            core = run.strip()
            if core and _DEVANAGARI_CHAR.search(core):
                out = next(translated, core)
                lead = run[: len(run) - len(run.lstrip())]
                trail = run[len(run.rstrip()):]
                pieces.append(f"{lead}{out}{trail}")
            else:
                pieces.append(run)
            cursor = end
        if cursor < len(line):
            pieces.append(line[cursor:])
        return re.sub(r"[ \t]{2,}", " ", "".join(pieces)).strip()

    def translate(self, text: str, direction: str = "hi-en", protect_english: bool = True) -> str:
        if not text or not text.strip():
            return ""
        if direction not in ("hi-en", "en-hi"):
            raise ValueError(f"Unknown translation direction: {direction}")
        out_lines = []
        for line in text.split("\n"):
            if not line.strip():
                out_lines.append(line)
                continue
            if direction == "hi-en":
                has_devanagari = bool(_DEVANAGARI_CHAR.search(line))
                if not has_devanagari:
                    out_lines.append(line)  # already English, nothing to translate
                    continue
                if _LATIN_CHAR.search(line) and protect_english:
                    # Hinglish: translate the whole sentence so Hindi grammar
                    # stays intact; NLLB keeps the English words in English.
                    out_lines.append(self._translate_line(line, direction))
                    continue
                out_lines.append(self._translate_line(line, direction))
            else:
                if not _LATIN_CHAR.search(line) and _DEVANAGARI_CHAR.search(line):
                    out_lines.append(line)  # already Hindi
                    continue
                out_lines.append(self._translate_line(line, direction))
        return "\n".join(out_lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="Ovio offline translation worker")
    parser.add_argument("--nllb-path", default="")
    # Older app versions passed two paths; accept them as a fallback so the
    # worker still starts if a stale launcher is used.
    parser.add_argument("--hi-en-path", default="")
    parser.add_argument("--en-hi-path", default="")
    args = parser.parse_args()

    path = args.nllb_path or args.hi_en_path or args.en_hi_path
    translator = Translator(path)
    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        try:
            req = json.loads(raw)
            req_id = req.get("id")
            text = translator.translate(
                str(req.get("text") or ""),
                str(req.get("direction") or "hi-en"),
                bool(req.get("protectEnglish", True)),
            )
            reply = {"id": req_id, "ok": True, "text": text}
        except Exception as err:  # keep the worker alive for the next request
            reply = {
                "id": req.get("id") if isinstance(req, dict) else None,
                "ok": False,
                "error": str(err),
            }
        print(json.dumps(reply, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
