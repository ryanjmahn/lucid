# How a map is built

Lucid builds every map the same way, whether it is a prebuilt map made by GitHub Actions or one you build live in your browser. The code is in [`src/data/buildMap.ts`](../src/data/buildMap.ts). This page will become the in-app "How it works" page.

## Steps

1. **Seeds.** For a paper, the seed is that paper. For a topic, the seeds are the top 10 search results on OpenAlex.
2. **Expand.** For each seed, Lucid fetches every paper it cites, plus the 200 most-cited papers that cite it.
3. **Add foundations.** Some papers are cited by many papers in the map but are not in it yet, usually older work the whole field builds on. Any paper cited by at least two papers in the map is added.
4. **Merge duplicates.** OpenAlex sometimes holds one paper twice, for example a preprint and its published version. Records with the same title (30 characters or longer, ignoring case and punctuation) are merged into the most-cited one, and their citations are combined.
5. **Rank and trim.** Each paper is scored by how many links it has to other papers in the map. Global citation counts only break ties, so a paper that is central to this field outranks one that is famous elsewhere. The seeds are always kept; the rest are trimmed to the 500 best (adjustable). Papers left with no links after trimming are dropped.

Edges are citations between papers that are both in the map: "A cites B."

## Cost

Looking up a single paper is free on OpenAlex. A map from one paper takes about 8 list requests, around $0.001. A topic map with 10 seeds also runs one search and about 10 times as many list requests, around $0.01. A free OpenAlex key allows $1 a day.

## Known limits

- **Data gaps.** OpenAlex coverage is good but not perfect. Some papers have missing or wrong references (for example, a physics paper listed among the references of a machine-learning paper), very new preprints may have no citations yet, and some duplicates have different titles and are not merged.
- **One hop.** Lucid only looks one step out from the seeds, plus the frequently cited papers. Distant parts of a field may be missing.
- **Citing papers are capped.** For heavily cited seeds, only the 200 most-cited citing papers are considered, so recent papers with few citations yet are underrepresented.
