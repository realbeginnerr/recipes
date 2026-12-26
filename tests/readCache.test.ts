import { describe, expect, it, vi } from 'vitest'
import { cachedList, expireReadCache, READ_CACHE_TTL_MS } from '../src/services/readCache'

const server = (data: string[], offline = false) => vi.fn(async () => ({ data, offline }))

describe('read cache', () => {
  it('reads the server once for repeated and simultaneous calls', async () => {
    const load = server(['a'])
    await Promise.all([cachedList('list', load), cachedList('list', load)])
    expect(await cachedList('list', load)).toEqual(['a'])
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('reads again after the time limit, a write, or when fresh data is required', async () => {
    vi.useFakeTimers()
    const load = server(['a'])
    await cachedList('list', load)
    vi.advanceTimersByTime(READ_CACHE_TTL_MS)
    await cachedList('list', load)
    expireReadCache('list')
    await cachedList('list', load)
    await cachedList('list', load, true)
    expect(load).toHaveBeenCalledTimes(4)
    vi.useRealTimers()
  })

  it('shows the old copy when the server refuses, but not when fresh data is required', async () => {
    await cachedList('list', server(['old']))
    expireReadCache('list')
    const refused = vi.fn(async (): Promise<{ data: string[]; offline: boolean }> => { throw new Error('quota') })
    expect(await cachedList('list', refused)).toEqual(['old'])
    expect(await cachedList('list', server([], true))).toEqual(['old'])
    await expect(cachedList('list', refused, true)).rejects.toThrow('quota')
  })

  it('does not report an unreachable server as an empty list', async () => {
    await expect(cachedList('list', server([], true))).rejects.toThrow()
  })

  it('does not keep a result that was requested before a write', async () => {
    let finish!: (value: { data: string[]; offline: boolean }) => void
    const slow = cachedList('list', () => new Promise<{ data: string[]; offline: boolean }>(resolve => { finish = resolve }))
    expireReadCache('list')
    finish({ data: ['before'], offline: false })
    await slow
    expect(await cachedList('list', server(['after']))).toEqual(['after'])
  })
})
