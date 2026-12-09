# How a map is built

Lucid builds every map the same way, whether it is a prebuilt map made by GitHub Actions or one you build live in your browser. The code is in [`src/data/buildMap.ts`](../src/data/buildMap.ts). This page will become the in-app "How it works" page.

## Steps

1. **Seeds.** For a paper, the seed is that paper. For a hand-picked list, the seeds are those papers. For a topic, the seeds are the top 10 search results on OpenAlex. Hand-picked lists make the sharpest maps; the World models maps are built that way.
2. **Expand.** For each seed, Lucid fetches every paper it cites, plus the 200 most-cited papers that cite it.
3. **Add foundations.** Some papers are cited by many papers in the map but are not in it yet, usually older work the whole field builds on. Any paper cited by at least two papers in the map is added.
4. **Merge duplicates.** OpenAlex sometimes holds one paper twice, for example a preprint and its published version. Records with the same title (30 characters or longer, ignoring case and punctuation) are merged into the most-cited one, and their citations are combined.
5. **Rank and trim.** Each paper is scored by how many links it has to other papers in the map. Papers that all of science cites (Adam, ResNet) would win that everywhere, so a paper's score is scaled down when its links in the map are fewer than 3% of its global citations. Field papers, and papers that cite into the field, are not affected. Global citation counts only break ties. The seeds are always kept; the rest are trimmed to the 500 best (adjustable). Papers left with no links after trimming are dropped.

Edges are citations between papers that are both in the map: "A cites B."

## Groups, key papers and layout

These run once when a map is built, so the map opens instantly.

1. **Groups.** The Louvain method splits the map into communities: sets of papers that cite each other more than they cite the rest. Up to 8 of the largest become named groups (one per color); groups under 2% of the map are folded into "Other". The random seed is fixed, so rebuilding a map gives the same groups.
2. **Group labels.** Each group is named by the two title terms (words or word pairs) that are most common in its titles and rarest in the rest of the map. Words the whole map shares, like the field's own name, don't count. Labels come from title words alone, so some are vague; AI-written summaries come later.
3. **Influence.** PageRank runs on the citation links: a paper ranks high when papers that rank high cite it. The same 3% discount as in step 5 applies, so field-wide staples don't top the list. Scores are scaled so the top paper is 1. Papers are drawn bigger the more influential they are in this map.
4. **Roles.** About 3% of papers get each role, and a paper gets at most one:
   - **Foundational:** the highest influence.
   - **Bridges:** at least 10 links, spread as evenly as possible across groups.
   - **Recent and rising:** from the last 3 years of the map, with the most in-map citations per year since publication.
5. **Layout.** ForceAtlas2 places linked papers close together. Papers with no links in the map are placed on a ring just outside the rest.

## Cost

Looking up a single paper is free on OpenAlex. A map from one paper takes about 8 list requests, around $0.001. A topic map with 10 seeds also runs one search and about 10 times as many list requests, around $0.01. A free OpenAlex key allows $1 a day.

## Known limits

- **Data gaps.** OpenAlex coverage is good but not perfect. Some papers have missing or wrong references (for example, a physics paper listed among the references of a machine-learning paper), very new preprints may have no citations yet, and some duplicates have different titles and are not merged.
- **One hop.** Lucid only looks one step out from the seeds, plus the frequently cited papers. Distant parts of a field may be missing.
- **Citing papers are capped.** For heavily cited seeds, only the 200 most-cited citing papers are considered, so recent papers with few citations yet are underrepresented.
