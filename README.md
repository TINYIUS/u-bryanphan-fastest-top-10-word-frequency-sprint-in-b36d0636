# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/TINYIUS/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/rank.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/TINYIUS/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/reward.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty "Fastest Top-10 Word Frequency Sprint in
Node": read the single `/input/<id>.in` file (lowercase a-z words separated
by spaces/tabs/CR/LF) and write the 10 most frequent words to
`/output/<id>.out` as `<word> <count>`, count descending, then word
ascending in byte order.

## Approach

One pass over the raw Buffer with no per-word string allocation. A word of
up to 12 letters is packed into two integers (5 bits per letter), counted
in a custom open-addressing hash table over Int32Arrays; words longer than
12 letters fall back to a Map keyed by the actual string, so hash
collisions can never merge different words. The table is sized to the file
and grows ahead of need when the distinct-word rate demands it. The final
top-10 scan touches only distinct words, comparing packed keys
left-aligned, which is exactly byte order.

Run with Node.js 22: `node main.ts` (reads `/input`, writes `/output`;
`MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` override the directories).
