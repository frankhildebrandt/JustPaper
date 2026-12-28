# Sources of the synonym lists

`de.txt` and `en.txt` hold one meaning per line, with the words that share it; `en-forms.txt` leads from irregular English forms to their base form. They were selected, sorted, and re-encoded from the sources below by [`scripts/synonyms.mjs`](https://github.com/frankhildebrandt/JustPaper/blob/main/scripts/synonyms.mjs). Rebuild them with `node scripts/synonyms.mjs <empty folder>`.

The data in `de.txt`, `en.txt`, and `en-forms.txt` is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), because OpenThesaurus and FrequencyWords are. JustPaper's code stays under AGPL-3.0-only.

| Source | Used for | License |
| --- | --- | --- |
| [OpenThesaurus](https://www.openthesaurus.de/), text export of 2026-12-26, Copyright (C) 2003-2025 Daniel Naber | German synonyms and notes | CC BY-SA 4.0, chosen from the two licenses on offer (the other is the LGPL) |
| [Open English WordNet](https://github.com/globalwordnet/english-wordnet), 2026 edition, by the Open English WordNet team, derived from Princeton WordNet | English synonyms, notes, and irregular forms | CC BY 4.0, and the WordNet license below |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave, 2018 lists, commit `525f9b5`, counted in the [OpenSubtitles](https://www.opensubtitles.org/) corpus of [OPUS](https://opus.nlpl.eu/) | which meanings and words come first; the counts are not shipped | CC BY-SA 4.0 |

OpenThesaurus only offers its latest export, so a rebuild can differ.

OpenThesaurus comes without any warranty. Its export says:

```
Copyright (C) 2003-2025 Daniel Naber

This library is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
```

## What we changed

- Slurs for origin, skin color, faith, disability, or sexuality were taken out. Vulgar words and insults carry a `!`.
- Notes such as "ugs." and what belongs around a word ("sich … nach") are kept apart from the word. Some notes, and phrases with a gap or more than six words, were left out.
- Of WordNet, only words that share a meaning are used, and similar adjectives. Definitions, examples, names of people and places, trade names, and Latin names of species were left out, and some notes were put into German.
- Meanings and words were put in a new order.

## License of Open English WordNet and WordNet

Copied from the data files of Open English WordNet. The [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) license applies to the changes its team made.

```
This software and database is being provided to you, the LICENSEE, by
the Open English Wordnet team under the Creative Commons Attribution 4.0
International License (CC-BY 4.0).

Open English Wordnet 2026 Copyright 2026 by the Open English Wordnet team.

Permission to use, copy, modify and distribute this software and
database and its documentation for any purpose and without fee or
royalty is hereby granted, provided that you agree to comply with
the following copyright notice and statements, including the disclaimer,
and that the same appear on ALL copies of the software, database and
documentation, including modifications that you make for internal
use or for distribution.

WordNet 3.1 Copyright 2011 by Princeton University.  All rights reserved.

THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND PRINCETON
UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES, EXPRESS OR
IMPLIED.  BY WAY OF EXAMPLE, BUT NOT LIMITATION, PRINCETON
UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES OF MERCHANT-
ABILITY OR FITNESS FOR ANY PARTICULAR PURPOSE OR THAT THE USE
OF THE LICENSED SOFTWARE, DATABASE OR DOCUMENTATION WILL NOT
INFRINGE ANY THIRD PARTY PATENTS, COPYRIGHTS, TRADEMARKS OR
OTHER RIGHTS.

The name of Princeton University or Princeton may not be used in
advertising or publicity pertaining to distribution of the software
and/or database.  Title to copyright in this software, database and
any associated documentation shall at all times remain with
Princeton University and LICENSEE agrees to preserve same.
```
