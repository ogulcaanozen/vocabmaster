#!/usr/bin/env python3
"""Build the compact, licensed B2-C2 English -> Turkish discovery asset."""

from __future__ import annotations

import csv
import io
import json
import re
import sqlite3
import tarfile
import tempfile
import urllib.request
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "src" / "assets" / "english-discovery-b2-c2.json"

CEFR_J_URL = (
    "https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/"
    "cefrj-vocabulary-profile-1.5.csv"
)
OCTANOVE_URL = (
    "https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/"
    "octanove-vocabulary-profile-c1c2-1.0.csv"
)
WIKTIONARY_URL = (
    "https://raw.githubusercontent.com/open-dsl-dict/wiktionary-dict/master/"
    "src/en-tr-enwiktionary.txt"
)
FREEDICT_URL = (
    "https://download.freedict.org/dictionaries/eng-tur/0.3/"
    "freedict-eng-tur-0.3.src.tar.xz"
)
NAWL_URL = (
    "https://raw.githubusercontent.com/koba-ninkigumi/ngsl/master/"
    "NAWL-1.0.csv"
)
WORD_CEFR_DB_URL = (
    "https://raw.githubusercontent.com/bonkey/words-cefr-dataset/"
    "c05858cf109efbc81775d86908a873ca54fa85ff/word_cefr_minified.db"
)
ELEVATED_WORDS_URL = (
    "https://raw.githubusercontent.com/lukefwalton/a-new-word-every-day/"
    "main/WordOfTheDay/Resources/words.json"
)

VALID_HEADWORD = re.compile(r"[a-z]+(?:-[a-z]+)*")
WIKTIONARY_LINE = re.compile(r"^(.+?) \{([^}]+)\}(?: \((.*?)\))? :: (.+)$")
LEADING_QUALIFIER = re.compile(r"^\([^)]{1,24}\)\s*")
TRAILING_QUALIFIER = re.compile(r"\s*\([^)]{1,24}\)\s*$")

POS_MAP = {
    "n": "noun",
    "v": "verb",
    "adj": "adjective",
    "adv": "adverb",
    "prep": "preposition",
    "conj": "conjunction",
    "pron": "pronoun",
    "interj": "interjection",
}

PENN_POS_MAP = {
    "NN": "noun",
    "NNS": "noun",
    "VB": "verb",
    "VBD": "verb",
    "VBG": "verb",
    "VBN": "verb",
    "VBP": "verb",
    "VBZ": "verb",
    "JJ": "adjective",
    "JJR": "adjective",
    "JJS": "adjective",
    "RB": "adverb",
    "RBR": "adverb",
    "RBS": "adverb",
}

LEVEL_ORDER = {"B2": 0, "C1": 1, "C2": 2}
ELEVATED_POS_MAP = {
    "n": "noun",
    "v": "verb",
    "adj": "adjective",
    "adv": "adverb",
}

# The source dictionaries are broad and old. These corrections only repair obvious
# typography in otherwise useful entries; sense selection remains model-assisted.
TYPO_FIXES = {
    "alinti": "alıntı",
    "askiya almak": "askıya almak",
    "kanştırmak": "karıştırmak",
    "kulağna söylemek": "kulağına söylemek",
    "yalnizlik": "yalnızlık",
    "terketmek": "terk etmek",
}


def download(url: str) -> bytes:
    last_error: Exception | None = None
    for _attempt in range(3):
        request = urllib.request.Request(url, headers={"User-Agent": "VocabMaster asset builder"})
        try:
            with urllib.request.urlopen(request, timeout=90) as response:
                return response.read()
        except Exception as error:  # network failures are retried, then surfaced
            last_error = error
    assert last_error is not None
    raise last_error


def download_in_ranges(url: str, chunk_size: int = 2_000_000) -> bytes:
    probe = urllib.request.Request(
        url,
        headers={"User-Agent": "VocabMaster asset builder", "Range": "bytes=0-0"},
    )
    with urllib.request.urlopen(probe, timeout=90) as response:
        content_range = response.headers.get("Content-Range", "")
    match = re.search(r"/(\d+)$", content_range)
    if not match:
        return download(url)

    total_size = int(match.group(1))
    chunks: list[bytes] = []
    for start in range(0, total_size, chunk_size):
        end = min(start + chunk_size - 1, total_size - 1)
        last_error: Exception | None = None
        for _attempt in range(3):
            request = urllib.request.Request(
                url,
                headers={
                    "User-Agent": "VocabMaster asset builder",
                    "Range": f"bytes={start}-{end}",
                },
            )
            try:
                with urllib.request.urlopen(request, timeout=90) as response:
                    chunk = response.read()
                if len(chunk) != end - start + 1:
                    raise RuntimeError(f"Incomplete byte range {start}-{end}")
                chunks.append(chunk)
                break
            except Exception as error:
                last_error = error
        else:
            assert last_error is not None
            raise last_error
    return b"".join(chunks)


def profile_rows(data: bytes, wanted_level: str) -> list[tuple[str, str, str]]:
    reader = csv.DictReader(io.StringIO(data.decode("utf-8-sig")))
    result: list[tuple[str, str, str]] = []
    for row in reader:
        word = row["headword"].strip().lower()
        level = row["CEFR"].strip()
        part_of_speech = row["pos"].strip().lower()
        if level == wanted_level and VALID_HEADWORD.fullmatch(word):
            result.append((word, level, part_of_speech))
    return result


def split_translations(raw: str) -> list[str]:
    return re.split(r"\s*[,;]\s*", raw)


def clean_translation(raw: str) -> str | None:
    value = re.sub(r"\s+", " ", raw.replace("\u00ad", "")).strip(" .,:;")
    value = re.sub(r"\{[^}]+\}", "", value).strip()
    value = re.sub(r"^\[\d+\]\s*", "", value)
    value = LEADING_QUALIFIER.sub("", value)
    value = TRAILING_QUALIFIER.sub("", value)
    value = TYPO_FIXES.get(value, value)
    if not value or len(value) > 48 or len(value.split()) > 6:
        return None
    if any(character in value for character in (".", ":", "=", '"', "?")):
        return None
    if any(character.isdigit() for character in value):
        return None
    return value


def append_candidates(target: list[str], raw_values: list[str]) -> None:
    for raw_value in raw_values:
        for piece in split_translations(raw_value):
            cleaned = clean_translation(piece)
            if cleaned and cleaned.casefold() not in {item.casefold() for item in target}:
                target.append(cleaned)


def wiktionary_entries(data: bytes) -> dict[tuple[str, str], list[str]]:
    entries: dict[tuple[str, str], list[str]] = defaultdict(list)
    for line in data.decode("utf-8").splitlines():
        match = WIKTIONARY_LINE.match(line)
        if not match:
            continue
        word, source_pos, _gloss, translations = match.groups()
        key = (word.strip().lower(), POS_MAP.get(source_pos, source_pos))
        append_candidates(entries[key], [translations])
    return entries


def freedict_entries(data: bytes) -> dict[str, list[str]]:
    entries: dict[str, list[str]] = defaultdict(list)
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:xz") as archive:
        source = archive.extractfile("eng-tur/eng-tur.tei")
        if source is None:
            raise RuntimeError("FreeDict source archive does not contain eng-tur.tei")
        root = ET.parse(source).getroot()

    namespace = {"tei": "http://www.tei-c.org/ns/1.0"}
    for entry in root.findall(".//tei:entry", namespace):
        word = entry.findtext("tei:form/tei:orth", default="", namespaces=namespace).strip().lower()
        if not word:
            continue
        raw_values = [
            (quote.text or "").strip()
            for quote in entry.findall('.//tei:cit[@type="trans"]/tei:quote', namespace)
            if (quote.text or "").strip()
        ]
        append_candidates(entries[word], raw_values)
    return entries


def nawl_headwords(nawl_data: bytes) -> set[str]:
    return {
        row[0].strip().lower()
        for row in csv.reader(io.StringIO(nawl_data.decode("utf-8-sig")))
        if row and VALID_HEADWORD.fullmatch(row[0].strip().lower())
        and len(row[0].strip()) >= 4
    }


def elevated_rows(data: bytes) -> list[tuple[str, str, str]]:
    """Map practical difficulty bands from a hand-authored CC0 corpus.

    Its bands are not official CEFR labels, so generated entries remain marked
    as estimated. Band 6 is intentionally omitted because it targets arcane
    vocabulary rather than broadly useful advanced English.
    """
    result: list[tuple[str, str, str]] = []
    for row in json.loads(data.decode("utf-8")):
        word = str(row.get("word", "")).strip().lower()
        part_of_speech = ELEVATED_POS_MAP.get(str(row.get("pos", "")))
        band = row.get("band")
        if (
            not VALID_HEADWORD.fullmatch(word)
            or part_of_speech is None
            or not isinstance(band, int)
            or band < 1
            or band > 5
        ):
            continue
        level = "C1" if band <= 3 else "C2"
        result.append((word, level, part_of_speech))
    return result


def inferred_rows(
    database_data: bytes,
    dictionary_parts: set[tuple[str, str]],
    eligible_parts: set[tuple[str, str]],
    minimum_frequency: int,
) -> list[tuple[str, str, str]]:
    with tempfile.NamedTemporaryFile(suffix=".db") as database_file:
        database_file.write(database_data)
        database_file.flush()
        connection = sqlite3.connect(database_file.name)
        rows = connection.execute(
            """
            SELECT w.word, p.tag, wp.level, wp.frequency_count
            FROM word_pos wp
            JOIN words w ON w.word_id = wp.word_id
            JOIN pos_tags p ON p.tag_id = wp.pos_tag_id
            WHERE p.tag NOT IN ('NNP', 'NNPS')
              AND wp.lemma_word_id IS NULL
              AND wp.frequency_count >= ?
            """
            , (minimum_frequency,)
        ).fetchall()
        connection.close()

    by_word_and_part: dict[tuple[str, str], tuple[float, int]] = {}
    for word, tag, level, frequency_count in rows:
        normalized = str(word).strip().lower()
        part_of_speech = PENN_POS_MAP.get(tag)
        if (
            part_of_speech is None
            or (normalized, part_of_speech) not in dictionary_parts
            or (normalized, part_of_speech) not in eligible_parts
        ):
            continue
        key = (normalized, part_of_speech)
        candidate = (float(level), int(frequency_count))
        if candidate[1] > by_word_and_part.get(key, (0.0, -1))[1]:
            by_word_and_part[key] = candidate

    result: list[tuple[str, str, str]] = []
    for (word, part_of_speech), (inferred_level, _frequency) in sorted(by_word_and_part.items()):
        if inferred_level < 5.0:
            continue
        level = "C2" if inferred_level >= 5.75 else "C1"
        result.append((word, level, part_of_speech))
    return result


def main() -> None:
    wiktionary = wiktionary_entries(download(WIKTIONARY_URL))
    freedict = freedict_entries(download(FREEDICT_URL))
    word_cefr_data = download_in_ranges(WORD_CEFR_DB_URL)
    nawl = nawl_headwords(download(NAWL_URL))
    elevated = elevated_rows(download(ELEVATED_WORDS_URL))
    profile = profile_rows(download(CEFR_J_URL), "B2")
    octanove_data = download(OCTANOVE_URL)
    profile.extend(profile_rows(octanove_data, "C1"))
    profile.extend(profile_rows(octanove_data, "C2"))
    inferred_academic = inferred_rows(
        word_cefr_data,
        set(wiktionary),
        {(word, part) for word in nawl for part in PENN_POS_MAP.values()},
        0,
    )

    ngsl_words = [
        word.strip().lower()
        for word in (ROOT / "src" / "assets" / "ngsl-1.2-ranked.txt").read_text().splitlines()
        if word.strip()
    ]
    # CEFR profiles occasionally assign an advanced level to a rare sense of a
    # visually elementary word (for example, "will" as a legal noun). Requiring
    # the headword to sit outside NGSL's first 1,499 entries keeps Discover aimed
    # at visibly upper-level vocabulary as well as advanced senses.
    beginner_words = set(ngsl_words[:1499])

    grouped: dict[str, dict[str, object]] = {}
    for word, level, part_of_speech in profile:
        if word in beginner_words:
            continue
        item = grouped.setdefault(
            word,
            {"word": word, "level": level, "partsOfSpeech": [], "source": "profile"},
        )
        if LEVEL_ORDER[level] < LEVEL_ORDER[str(item["level"])]:
            item["level"] = level
        parts = item["partsOfSpeech"]
        assert isinstance(parts, list)
        if part_of_speech not in parts:
            parts.append(part_of_speech)

    direct_profile_words = set(grouped)
    for source, inferred in (("academic", inferred_academic), ("elevated", elevated)):
        for word, level, part_of_speech in inferred:
            if word in beginner_words or word in direct_profile_words:
                continue
            item = grouped.setdefault(
                word,
                {"word": word, "level": level, "partsOfSpeech": [], "source": source},
            )
            if source == "academic":
                item["source"] = "academic"
            if LEVEL_ORDER[level] < LEVEL_ORDER[str(item["level"])]:
                item["level"] = level
            parts = item["partsOfSpeech"]
            assert isinstance(parts, list)
            if part_of_speech not in parts:
                parts.append(part_of_speech)

    output: list[dict[str, object]] = []
    for word in sorted(grouped):
        item = grouped[word]
        parts = item["partsOfSpeech"]
        assert isinstance(parts, list)
        candidates: list[str] = []
        for part_of_speech in parts:
            append_candidates(candidates, wiktionary.get((word, part_of_speech), []))
        append_candidates(candidates, freedict.get(word, []))
        if not candidates:
            continue
        output.append({
            **item,
            "partsOfSpeech": sorted(parts),
            "translationCandidates": candidates[:16],
        })

    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n")
    counts = {level: sum(1 for item in output if item["level"] == level) for level in LEVEL_ORDER}
    academic_count = sum(1 for item in output if item["source"] == "academic")
    estimated_count = sum(1 for item in output if item["source"] != "profile")
    print(
        f"Wrote {len(output)} words "
        f"({counts['B2']} B2, {counts['C1']} C1, {counts['C2']} C2; "
        f"{estimated_count} inferred, including {academic_count} NAWL cross-checked) to {OUTPUT}"
    )


if __name__ == "__main__":
    main()
