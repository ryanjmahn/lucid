# Map file format (version 1)

A map is one JSON file in `public/maps/<id>.json`. The source of truth is [`src/data/schema.ts`](../src/data/schema.ts): every map is checked against it when it is built and when it is loaded. Keys are short so that large maps download fast.

## Top level

| Key | Type | Meaning |
|---|---|---|
| `v` | `1` | Schema version. Bump it on any breaking change. |
| `meta` | object | Information about the map itself (see below). |
| `nodes` | array | Papers. |
| `edges` | array | Citations between papers in the map. |
| `clusters` | array | Groups of related papers. Empty until clustering runs. |

## `meta`

| Key | Type | Meaning |
|---|---|---|
| `id` | string | Lowercase letters, digits and `-`. Same as the file name. |
| `title` | string | Shown in the gallery and page header. |
| `seed` | `{ kind, q }` | What the map was built from. `kind` is `"work"` (one paper), `"works"` (a hand-picked list) or `"topic"`. `q` is the paper id, DOI, arXiv id, title or topic query; for `"works"` it is a list of ids. |
| `seeds` | string[] | Optional. Ids of the nodes the map was grown from, so the UI can highlight them. |
| `built` | ISO 8601 date-time | When the map was generated. |
| `source` | `"openalex"` or `"sample"` | Where the data came from. `"sample"` is hand-made data for development only. |

## `nodes[]`

| Key | Type | Required | Meaning |
|---|---|---|---|
| `id` | string | yes | OpenAlex work id, e.g. `W2741809807`. Unique in the map. |
| `t` | string | yes | Title. |
| `a` | string[] | yes | Authors, first few only. |
| `y` | integer or `null` | yes | Publication year. `null` if unknown. |
| `ve` | string | no | Venue (journal or conference). |
| `c` | integer | yes | Citation count across all of OpenAlex, not just this map. |
| `doi` | string | no | Bare DOI, without `https://doi.org/`. |
| `oa` | URL | no | Open-access PDF or landing page. |
| `ab` | string | no | Abstract. |
| `cl` | integer | no | Cluster id. Must match an entry in `clusters`. |
| `pr` | number | no | Influence inside this map (PageRank), scaled 0 to 1 where 1 is the most influential paper. |
| `ro` | `"f"`, `"b"` or `"r"` | no | Key-paper role: foundational (most influential in the map), bridge (links several groups), or recent and rising (new and cited quickly). About 3% of papers get each role. |
| `px`, `py` | number | no | Layout position, computed when the map is built so it opens instantly and every visitor sees the same picture. Without them the browser lays the map out live. |

## `edges[]`

| Key | Type | Meaning |
|---|---|---|
| `s` | node id | The citing paper. |
| `t` | node id | The cited paper. |

Both ends must be nodes in the map. Version 1 of the app (Lineage) will add the relationship type, the supporting sentence and a confidence level as new optional keys.

## `clusters[]`

| Key | Type | Meaning |
|---|---|---|
| `id` | integer | Referenced by `nodes[].cl`. |
| `l` | string | Short label. |
| `sm` | string | Optional summary. AI-generated summaries are labeled as such in the UI. |

## Checks beyond types

- Node ids are unique.
- Every edge points to nodes that exist.
- Every `cl` matches a cluster.
