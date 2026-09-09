# Discover data attribution

`english-discovery-b2-c2.json` is a mechanically derived data file used only by
VocabMaster's English-to-Turkish Discover feature.

## Proficiency levels

- **CEFR-J Vocabulary Profile 1.5** — compiled by Yukio Tono, Tokyo University
  of Foreign Studies. The source permits research and commercial use without
  charge when cited. VocabMaster uses its B2 entries.
- **Octanove Vocabulary Profile C1/C2 1.0** — created by Octanove Labs and
  distributed under the Creative Commons Attribution-ShareAlike 4.0
  International license. VocabMaster uses its C1 and C2 entries.
- Source repository: https://github.com/openlanguageprofiles/olp-en-cefrj

### Cross-checked academic supplement

- **New Academic Word List (NAWL) 1.0** — created by Charles Browne, Brent
  Culligan, and Joseph Phillips from a 288-million-word academic corpus and
  distributed under CC BY-SA 4.0. VocabMaster uses headwords only.
  Source copy: https://github.com/koba-ninkigumi/ngsl/blob/master/NAWL-1.0.csv
- **Words CEFR Dataset** — created by Maxim Belikov and distributed under the
  MIT License. Its CEFR values are estimates derived from frequency, lemma,
  stem, part-of-speech, and CEFR-J data.
  Source: https://github.com/bonkey/words-cefr-dataset

An academic headword is included as a supplement only when its most frequent
dictionary-backed part of speech is independently estimated at C1 or C2. These
inferred entries never override a directly annotated CEFR-J or Octanove level.

### Curated elevated-vocabulary supplement

- **A New Word Every Day English corpus** — a hand-authored list of elevated
  English words, parts of speech, definitions, and six relative difficulty
  bands, dedicated to the public domain under CC0.
  Source: https://github.com/lukefwalton/a-new-word-every-day

VocabMaster uses bands 1-3 as estimated C1 and bands 4-5 as estimated C2, after
requiring an English-to-Turkish dictionary match. The deliberately arcane sixth
band is excluded. Because these are difficulty bands rather than official CEFR
annotations, the app displays their levels with a `~` marker.

The 1,499 highest-frequency entries from NGSL 1.2 are excluded so that a common
word with an unusual advanced sense does not look like beginner vocabulary on a
Discover card.

## English-to-Turkish translation candidates

- **English Wiktionary bilingual dictionary**, snapshot 2015-01-02, prepared by
  Matthias Buchmeier and the Open DSL Dictionary Project. It is dual-licensed
  under CC BY-SA 3.0 and the GNU Free Documentation License.
  Source: https://github.com/open-dsl-dict/wiktionary-dict
- **FreeDict English-Turkish 0.3**, 36,589 headwords, copyright 1999-2017 by its
  listed contributors. It is licensed under GNU GPL version 2.0 or later.
  Source: https://download.freedict.org/dictionaries/eng-tur/0.3/

The generated asset preserves short Turkish equivalents, removes long usage
notes, applies a small set of explicit typo corrections, and groups candidates
with each B2-C2 headword. VocabMaster uses the local model to choose a permitted
candidate for the intended part of speech; it does not let the model invent the
displayed Turkish translation.

The source licenses and attribution requirements continue to apply to the
corresponding portions of the generated data.
