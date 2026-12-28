# Sources of the rhyme lists

`de.txt` and `en.txt` are word lists, the most frequent words first; `en.txt` also holds how each word sounds. They were selected, sorted, and re-encoded from the sources below by [`scripts/rhyme-words.mjs`](https://github.com/frankhildebrandt/JustPaper/blob/main/scripts/rhyme-words.mjs), slurs for origin, faith, disability, or sexuality were taken out, and vulgar words and insults carry a `!` in front. Rebuild them with `node scripts/rhyme-words.mjs <empty folder>`.

The data in `de.txt` and `en.txt` is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), because the words are chosen and sorted by FrequencyWords, by Hermit Dave, from OpenSubtitles 2018. We changed the data: we filtered, reordered, and re-encoded it. JustPaper's code stays under AGPL-3.0-only. The sounds in `en.txt` come from CMUdict, whose license is printed at the end.

## What the lists contain

| Source | Used for | License |
| --- | --- | --- |
| [german-wordlist](https://github.com/enz/german-wordlist) by Markus Enzenberger, commit `1071d87` | German words | CC0 1.0 |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave, 2018 lists, commit `525f9b5`, counted in the [OpenSubtitles](https://www.opensubtitles.org/) corpus of [OPUS](https://opus.nlpl.eu/) | which words are frequent, and their order | CC BY-SA 4.0 |
| [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict), commit `7479086` | English words and their sounds | BSD 2-clause style, see below |

## What only helped to choose

These filtered the lists or settled a spelling; their texts are not shipped.

| Source | Used for | License |
| --- | --- | --- |
| [ENABLE2K](https://github.com/en-wl/wordlist), release 2020.12.07, by Alan Beale and M. Cooper | keeping names out of the English list | public domain |
| [german-ipa-dict](https://github.com/devio-at/german-ipa-dict) in [ipa-dict](https://github.com/open-dict-data/ipa-dict), commit `972cd67`, from the German [Wiktionary](https://de.wiktionary.org/) | dropping words that are not spoken as they are spelled | CC BY-SA (not the MIT license of ipa-dict) |
| German sentences of [Tatoeba](https://tatoeba.org/), export of December 2026 | choosing upper or lower case | CC BY 2.0 FR |

Tatoeba only offers its latest export, so a rebuild can differ in the case of a few words.

## License of the CMU Pronouncing Dictionary

```
Copyright (C) 1993-2015 Carnegie Mellon University. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.
   The contents of this file are deemed to be source code.

2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in
   the documentation and/or other materials provided with the
   distribution.

This work was supported in part by funding from the Defense Advanced
Research Projects Agency, the Office of Naval Research and the National
Science Foundation of the United States of America, and by member
companies of the Carnegie Mellon Sphinx Speech Consortium. We acknowledge
the contributions of many volunteers to the expansion and improvement of
this dictionary.

THIS SOFTWARE IS PROVIDED BY CARNEGIE MELLON UNIVERSITY ``AS IS'' AND
ANY EXPRESSED OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO,
THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE ARE DISCLAIMED.  IN NO EVENT SHALL CARNEGIE MELLON UNIVERSITY
NOR ITS EMPLOYEES BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
