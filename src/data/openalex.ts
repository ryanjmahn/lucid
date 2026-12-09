// OpenAlex client shared by the browser (live mode) and the build-maps script.
// Docs: https://help.openalex.org/api/ (auth, pricing and limits checked Dec 2026).
// - Single lookups by id are free; list/filter calls cost $0.0001; searches $0.001.
// - Free key: $1/day, 30 req/s. No key: $0.10/day shared per IP.
// - The API sends CORS headers, so browsers can call it directly.

const BASE = 'https://api.openalex.org'
const MAX_OR = 100 // max values in one `a|b|c` filter, and max per_page
const BATCH_FIELDS =
  'id,doi,display_name,publication_year,authorships,primary_location,cited_by_count,open_access,referenced_works'

/** The slim work record Lucid uses. Ids are short ("W123"), DOIs bare. */
export interface Work {
  id: string
  title: string
  authors: string[]
  year: number | null
  venue?: string
  citations: number
  doi?: string
  oa?: string
  abstract?: string
  refs: string[]
}

/** Any async key-value store. idb-keyval's get/set fit as-is. */
export interface Cache {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
}

export class OpenAlexError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface ClientOptions {
  apiKey?: string
  cache?: Cache
  fetch?: typeof fetch
  maxRetries?: number
}

export function createClient(opts: ClientOptions = {}) {
  const doFetch = opts.fetch ?? fetch.bind(globalThis)
  const mem = new Map<string, unknown>()
  const cache: Cache = opts.cache ?? {
    get: async (k) => mem.get(k),
    set: async (k, v) => void mem.set(k, v),
  }
  const maxRetries = opts.maxRetries ?? 4
  /** Spend reported by OpenAlex for this client's requests, and the budget left after the last one. */
  const usage = { requests: 0, costUsd: 0, remainingUsd: undefined as number | undefined }

  async function get(path: string, params: Record<string, string | number> = {}): Promise<any> {
    const url = new URL(path, BASE)
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
    // Header, not ?api_key=, so the key never shows up in URLs or logs.
    const headers: Record<string, string> = opts.apiKey ? { Authorization: `Bearer ${opts.apiKey}` } : {}

    for (let attempt = 0; ; attempt++) {
      let res: Response | undefined
      try {
        res = await doFetch(url, { headers })
      } catch (e) {
        if (attempt >= maxRetries) throw e // network error: retry below
      }
      if (res?.ok) {
        usage.requests++
        usage.costUsd += Number(res.headers.get('x-ratelimit-cost-usd') ?? 0)
        const left = res.headers.get('x-ratelimit-remaining-usd')
        if (left !== null) usage.remainingUsd = Number(left)
        return res.json()
      }
      if (res) {
        const body: any = await res.json().catch(() => ({}))
        const retryable = res.status === 429 || res.status >= 500
        // A spent daily budget will not come back until midnight UTC: fail now.
        if (!retryable || body.reason === 'daily_budget' || attempt >= maxRetries)
          throw new OpenAlexError(res.status, body.message ?? body.error ?? `OpenAlex HTTP ${res.status}`)
        const after = Number(res.headers.get('retry-after') ?? body.retryAfter)
        if (Number.isFinite(after)) {
          await sleep(after * 1000)
          continue
        }
      }
      await sleep(500 * 2 ** attempt)
    }
  }

  return {
    usage,

    /** One work by OpenAlex id, DOI or arXiv id (see toLookupId). Free. Includes the abstract. */
    async getWork(lookupId: string): Promise<Work> {
      const key = `w:${lookupId}`
      const hit = (await cache.get(key)) as Work | undefined
      if (hit?.abstract !== undefined) return hit
      const raw = await get(`/works/${lookupId}`, { select: `${BATCH_FIELDS},abstract_inverted_index` })
      const w = toWork(raw)
      w.abstract ??= ''
      await cache.set(key, w)
      if (w.id !== lookupId) await cache.set(`w:${w.id}`, w)
      return w
    },

    /** Many works by OpenAlex id, 100 per request, skipping cached ones. Unknown ids are left out. */
    async getWorks(ids: string[]): Promise<Work[]> {
      const unique = [...new Set(ids)]
      const found = new Map<string, Work>()
      const missing: string[] = []
      for (const id of unique) {
        const hit = (await cache.get(`w:${id}`)) as Work | undefined
        if (hit) found.set(id, hit)
        else missing.push(id)
      }
      for (let i = 0; i < missing.length; i += MAX_OR) {
        const chunk = missing.slice(i, i + MAX_OR)
        const page = await get('/works', {
          filter: `ids.openalex:${chunk.join('|')}`,
          select: BATCH_FIELDS,
          per_page: MAX_OR,
        })
        for (const raw of page.results) {
          const w = toWork(raw)
          found.set(w.id, w)
          await cache.set(`w:${w.id}`, w)
        }
      }
      return unique.flatMap((id) => found.get(id) ?? [])
    },

    /** Works that cite `id`, most cited first. */
    citing: (id: string, limit = 100) => list({ filter: `cites:${id}`, sort: 'cited_by_count:desc' }, limit),

    /** Full-text search over works, most relevant first. Costs 10x a list call. */
    search: (query: string, limit = 25) => list({ search: query }, limit),
  }

  async function list(params: Record<string, string>, limit: number): Promise<Work[]> {
    const key = `l:${JSON.stringify(params)}:${limit}`
    const hit = (await cache.get(key)) as Work[] | undefined
    if (hit) return hit
    const out: Work[] = []
    // shortcut: page-number paging caps at 10,000 results; switch to cursor=* if maps ever need more.
    for (let page = 1; out.length < limit; page++) {
      const perPage = Math.min(MAX_OR, limit - out.length)
      const res = await get('/works', { ...params, select: BATCH_FIELDS, per_page: perPage, page })
      out.push(...res.results.map(toWork))
      if (res.results.length < perPage) break
    }
    for (const w of out) await cache.set(`w:${w.id}`, w)
    await cache.set(key, out)
    return out
  }
}

/**
 * Turn what a user typed into an id OpenAlex can look up directly, or null if it
 * looks like a search query. Accepts OpenAlex ids/URLs, DOIs/doi.org URLs and arXiv ids/URLs.
 */
export function toLookupId(input: string): string | null {
  const s = input.trim()
  const w = s.match(/^(?:https?:\/\/openalex\.org\/)?(W\d+)$/i)
  if (w) return w[1].toUpperCase()
  const doi = s.match(/(?:^doi:|doi\.org\/|^)(10\.\d{4,9}\/\S+)$/i)
  if (doi) return `doi:${doi[1]}`
  const arxiv = s.match(/^(?:arxiv:|https?:\/\/arxiv\.org\/(?:abs|pdf)\/)?(\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?$/i)
  if (arxiv) return `arxiv:${arxiv[1]}`
  return null
}

const shortId = (url: string) => url.replace('https://openalex.org/', '')

function toWork(raw: any): Work {
  return {
    id: shortId(raw.id),
    title: raw.display_name ?? '(untitled)',
    authors: (raw.authorships ?? []).slice(0, 5).map((a: any) => a.author?.display_name).filter(Boolean),
    year: raw.publication_year ?? null,
    venue: raw.primary_location?.source?.display_name ?? undefined,
    citations: raw.cited_by_count ?? 0,
    doi: raw.doi?.replace('https://doi.org/', '') ?? undefined,
    oa: raw.open_access?.oa_url ?? undefined,
    abstract: raw.abstract_inverted_index ? fromInvertedIndex(raw.abstract_inverted_index) : undefined,
    refs: (raw.referenced_works ?? []).map(shortId),
  }
}

/** OpenAlex ships abstracts as { word: [positions] }; rebuild the text. */
export function fromInvertedIndex(index: Record<string, number[]>): string {
  const words: string[] = []
  for (const [word, positions] of Object.entries(index)) for (const p of positions) words[p] = word
  return words.filter((w) => w !== undefined).join(' ')
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
