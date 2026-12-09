import { describe, expect, it } from 'vitest'
import { createClient, fromInvertedIndex, OpenAlexError, toLookupId } from './openalex'

const raw = (n: number) => ({
  id: `https://openalex.org/W${n}`,
  display_name: `Paper ${n}`,
  publication_year: 2020,
  authorships: [{ author: { display_name: 'Ada' } }],
  primary_location: { source: { display_name: 'NeurIPS' } },
  cited_by_count: n,
  doi: `https://doi.org/10.1/${n}`,
  open_access: { oa_url: null },
  referenced_works: ['https://openalex.org/W1'],
})

/** Fake fetch: answers a batch filter with the ids it asked for, and records each URL. */
function fakeFetch(responses: Array<(url: URL) => Response> = []) {
  const calls: URL[] = []
  const f = async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    calls.push(url)
    const next = responses.shift()
    if (next) return next(url)
    const ids = url.searchParams.get('filter')!.replace('ids.openalex:', '').split('|')
    return Response.json({ results: ids.map((id) => raw(Number(id.slice(1)))) })
  }
  return { f: f as typeof fetch, calls }
}

describe('toLookupId', () => {
  it.each([
    ['W2741809807', 'W2741809807'],
    ['https://openalex.org/w2741809807', 'W2741809807'],
    ['10.48550/arXiv.1706.03762', 'doi:10.48550/arXiv.1706.03762'],
    ['https://doi.org/10.1038/nature14539', 'doi:10.1038/nature14539'],
    ['doi:10.1038/nature14539', 'doi:10.1038/nature14539'],
    ['1706.03762', 'arxiv:1706.03762'],
    ['https://arxiv.org/abs/1706.03762v5', 'arxiv:1706.03762'],
    ['https://arxiv.org/pdf/1706.03762.pdf', 'arxiv:1706.03762'],
    ['attention is all you need', null],
  ])('%s', (input, expected) => expect(toLookupId(input)).toBe(expected))
})

describe('client', () => {
  it('batches 250 ids into 3 requests and maps fields', async () => {
    const { f, calls } = fakeFetch()
    const ids = Array.from({ length: 250 }, (_, i) => `W${i + 1}`)
    const works = await createClient({ fetch: f }).getWorks(ids)
    expect(calls).toHaveLength(3)
    expect(works).toHaveLength(250)
    expect(works[0]).toMatchObject({ id: 'W1', venue: 'NeurIPS', doi: '10.1/1', refs: ['W1'], oa: undefined })
  })

  it('serves repeat lookups from cache', async () => {
    const { f, calls } = fakeFetch()
    const client = createClient({ fetch: f })
    await client.getWorks(['W1', 'W2'])
    await client.getWorks(['W2', 'W3'])
    expect(calls).toHaveLength(2)
    expect(calls[1].searchParams.get('filter')).toBe('ids.openalex:W3')
  })

  it('sends the key as a header, never in the URL', async () => {
    let auth: string | null = null
    const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
      auth = new Headers(init?.headers).get('authorization')
      expect(String(input)).not.toContain('secret')
      return Response.json({ results: [] })
    }) as typeof fetch
    await createClient({ fetch: f, apiKey: 'secret' }).getWorks(['W1'])
    expect(auth).toBe('Bearer secret')
  })

  it('retries a 429 after Retry-After and tracks cost', async () => {
    const { f, calls } = fakeFetch([
      () => Response.json({ reason: 'requests_per_second' }, { status: 429, headers: { 'retry-after': '0' } }),
      (url) =>
        Response.json(
          { results: [raw(Number(url.searchParams.get('filter')!.slice(-1)))] },
          { headers: { 'x-ratelimit-cost-usd': '0.0001', 'x-ratelimit-remaining-usd': '0.9' } },
        ),
    ])
    const client = createClient({ fetch: f })
    expect(await client.getWorks(['W7'])).toHaveLength(1)
    expect(calls).toHaveLength(2)
    expect(client.usage).toEqual({ requests: 1, costUsd: 0.0001, remainingUsd: 0.9 })
  })

  it('fails fast on a spent daily budget and on 403', async () => {
    for (const res of [
      Response.json({ reason: 'daily_budget', error: 'Daily budget exceeded' }, { status: 429 }),
      Response.json({ error: 'key_not_activated' }, { status: 403 }),
    ]) {
      const { f, calls } = fakeFetch([() => res])
      await expect(createClient({ fetch: f }).getWorks(['W1'])).rejects.toBeInstanceOf(OpenAlexError)
      expect(calls).toHaveLength(1)
    }
  })

  it('pages through citing works up to the limit', async () => {
    const page = (n: number) => () => Response.json({ results: Array.from({ length: n }, (_, i) => raw(i + 1)) })
    const { f, calls } = fakeFetch([page(100), page(50)])
    const works = await createClient({ fetch: f }).citing('W9', 150)
    expect(works).toHaveLength(150)
    expect(calls[0].searchParams.get('filter')).toBe('cites:W9')
    expect(calls[1].searchParams.get('per_page')).toBe('50')
  })
})

it('rebuilds abstracts from the inverted index', () => {
  expect(fromInvertedIndex({ world: [1], hello: [0, 2] })).toBe('hello world hello')
})
