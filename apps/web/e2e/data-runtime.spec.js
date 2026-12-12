import { expect, test } from '@playwright/test'
import { sharedLoad } from '../src/runtime/shared-request.js'

async function openFixture(page) {
  await page.route('**/index-fixture', route => route.fulfill({contentType: 'text/html', body: '<!doctype html>'}))
  await page.goto('/index-fixture')
}

test('a new asset index replaces the whole directory snapshot', async ({page}) => {
  await openFixture(page)
  const result = await page.evaluate(async () => {
    const {default: initialize} = await import('/src/runtime/ake-asset-index.js')
    const state = {baseUrl: location.origin}
    let requests = 0
    window.akeDataSource = {ready: Promise.resolve(state), getState: () => state, setAssetRevision: () => {}}
    const record = {size: 1, md5: '0'.repeat(32)}
    let files = {'old/a.json': record, 'old/b.json': record}
    window.fetch = async () => {
      const revision = String(++requests)
      return Response.json({schemaVersion: 2, revision, datasets: {json: {root: 'public/Json', files}}})
    }
    initialize()
    const index = window.akeAssetIndex
    const names = async prefix => (await index.listJsonFiles(prefix)).map(entry => entry.id)
    const before = await Promise.all([names('old'), names('new')])
    files = {'new/deeper/d.json': record, 'old/c.json': record, 'old/b.json': record,
      'new/z.json': record, 'new/a.json': {...record, meta: {hidden: true}}}
    index.clear()
    const after = await Promise.all([names('old'), names('new'), names('new/deeper')])
    const all = await index.listJsonFiles('new', {hidden: true})
    return {before, after, requests, roots: await index.listJsonDirectories(),
      removed: await index.getJsonFile('old/a.json'), all: all.map(entry => [entry.id, entry.priority])}
  })
  expect(result).toEqual({before: [['a', 'b'], []], after: [['b', 'c'], ['z'], ['d']],
    requests: 2, roots: ['new', 'old'], removed: null, all: [['a', 10], ['z', 11]]})
})

test('search keeps source order and every distinct archive owner', async ({page}) => {
  await openFixture(page)
  const targets = await page.evaluate(async () => {
    const {default: initialize} = await import('/src/runtime/search-data.js')
    window.akeI18n = {getLanguageInfo: () => ({table: 'CN'})}
    window.akeData = {getModules: () => [{id: 'v3_archive'}], isTokenUnlocked: () => true}
    window.AKESearchIndex = {v3_archive: {tables: ['PrtsReading']}}
    const tables = {
      PrtsReading: {book: {list: [{contentId: 'text', prtsId: 'first', name: {id: '1', text: 'title'}}]}},
      PrtsAllItem: {a: {id: 'first'}, b: {id: 'second', contentId: 'text'}, c: {id: 'third', contentId: 'text'}}
    }
    window.AKEV3 = {table: async name => tables[name], text: value => value?.text || ''}
    window.akeFetch = async () => Response.json([{Table: 'PrtsReading', Path: '$.book.list[0].name', Id: 1}])
    initialize()
    const {results} = await window.AKESearchData.search('title')
    return results[0].targets.map(target => target.id)
  })
  expect(targets).toEqual(['first', 'second', 'third'])
})

test('a cancelled subscriber and a late failure cannot evict another load', async () => {
  const cache = new Map()
  const controller = new AbortController()
  let rejectOld
  const old = sharedLoad(cache, 'file', () => new Promise((_, reject) => { rejectOld = reject }))
  const cancelled = sharedLoad(cache, 'file', () => 'unexpected', controller.signal)
  controller.abort()
  await expect(cancelled).rejects.toMatchObject({name: 'AbortError'})
  expect(cache.get('file')).toBe(old)
  cache.clear()
  const current = sharedLoad(cache, 'file', () => 'current')
  rejectOld(new Error('stale'))
  await expect(old).rejects.toThrow('stale')
  expect(cache.get('file')).toBe(current)
  await expect(current).resolves.toBe('current')
})
