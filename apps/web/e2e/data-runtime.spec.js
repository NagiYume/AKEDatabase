import { expect, test } from '@playwright/test'
import { sharedLoad } from '../src/runtime/shared-request.js'

async function openFixture(page) {
  await page.route('**/index-fixture', route => route.fulfill({contentType: 'text/html', body: '<!doctype html>'}))
  await page.goto('/index-fixture')
}

test('a late baseline response cannot hide a missing current table', async ({page}) => {
  await openFixture(page)
  const missing = await page.evaluate(async () => {
    const {default: init} = await import('/src/runtime/ake-data-loader.js')
    init()
    window.dispatchEvent(new CustomEvent('ake:module-loading', {detail: {moduleId: 'demo'}}))
    const loader = window.akeDataLoader
    let release
    const pending = new Promise(resolve => { release = resolve })
    loader.registerTableLoader(async ({version}) => {
      if (version) return pending
      throw new TypeError('network error')
    })
    const historical = loader.loadTable('Example', {id: 'old'})
    await loader.loadTable('Example')
    release({row: {}})
    await historical
    return window.akeMissingData.hasMissing()
  })
  expect(missing).toBe(true)
})

test('parallel JSON parsing preserves large IDs and isolates invalid responses', async ({page}) => {
  await openFixture(page)
  const result = await page.evaluate(async () => {
    const {default: init} = await import('/src/runtime/ake-data-worker.js')
    init()
    const {parse} = window.akeDataWorker
    const tasks = await Promise.allSettled([
      parse('{"id":1234567890123456789}'), parse('{'), parse('{"id":-1234567890123456789}')
    ])
    return tasks.map(task => task.value?.id || task.status)
  })
  expect(result).toEqual(['1234567890123456789', 'rejected', '-1234567890123456789'])
})

test('mounted controller routes use the live controller even without a visible directory row', async ({page}) => {
  await openFixture(page)
  const result = await page.evaluate(async () => {
    const {createModuleController} = await import('/src/runtime/module-controller.js')
    const calls = []
    const module = createModuleController(() => ({
      onRoute(id) { calls.push(id); return id !== 'missing' }
    }), {id: 'demo'}, 'first', document.body, () => {})
    await module.mount()
    const accepted = await module.selectEntry('next')
    const missing = await module.selectEntry('missing')
    const selected = module.context.routeId
    module.destroy()
    return {calls, accepted, missing, selected, disposed: !module.canSelectEntry}
  })
  expect(result).toEqual({calls: ['next', 'missing'], accepted: true, missing: false, selected: 'next', disposed: true})
})

test('primary preload respects accessible pages, shortcut owners and snapshot boundaries', async ({page}) => {
  await openFixture(page)
  const result = await page.evaluate(async () => {
    const {navigation} = await import('/src/navigation.js')
    navigation.primary = [{id: 'a'}, {moduleId: 'a'}, {moduleId: 'b'}, {id: 'locked'}, {id: 'external'}]
    navigation.configurable = [{id: 'a', page: 'SettingsPage'}, {id: 'b', page: 'AboutPage'},
      {id: 'other', page: 'ItemPage'}, {id: 'external', page: 'ItemPage', externalUrl: 'https://example.org'}]
    window.AKESearchIndex = {a: {tables: ['First', 'Shared'], baselineTables: ['First']}, b: {tables: ['Shared']}}
    window.akeDataSource = {ready: Promise.resolve({comparison: {baseline: {id: 'previous'}}})}
    window.akeDataLoader = {preloadI18n: async () => ({incomplete: false})}
    const {preload, preloadPrimary, stopPreload} = await import('/src/primary-preload.js')
    let release
    const pending = new Promise(done => { release = done })
    const started = new Promise(resolve => {
      window.AKEV3 = {table: () => { resolve(); return pending }}
    })
    const old = preloadPrimary()
    await started
    stopPreload()
    const calls = []
    window.AKEV3.table = async (name, version, options) => {
      calls.push([name, version?.id || 'current', options.priority, options.reportMissing])
      return {}
    }
    await preloadPrimary()
    release({})
    await old
    return {calls, phase: preload.phase, done: preload.done, pages: preload.pages}
  })
  expect(result).toEqual({phase: 'complete', done: 5, pages: 2, calls: [
    ['First', 'current', 'prefetch', false], ['Shared', 'current', 'prefetch', false],
    ['First', 'previous', 'prefetch', false]
  ]})
})

test('all preload includes unpinned and special pages and skips external and inaccessible entries', async ({page}) => {
  await openFixture(page)
  const result = await page.evaluate(async () => {
    const {navigation} = await import('/src/navigation.js')
    navigation.primary = [{id: 'locked'}]
    navigation.configurable = [{id: 'a', page: 'AboutPage'}, {id: 'b', page: 'AboutPage'},
      {id: 'external', page: 'ItemPage', externalUrl: 'https://example.org'}]
    navigation.top = [{id: 'search', page: 'SearchPage'}]
    navigation.bottom = [{id: 'settings', page: 'SettingsPage'}]
    window.AKESearchIndex = {a: {tables: ['Shared'], baselineTables: true}, b: {tables: ['Shared', 'Other']},
      locked: {tables: ['Locked']}, external: {tables: ['External']}, search: {tables: []}, settings: {tables: []}}
    const calls = []
    window.akeDataSource = {ready: Promise.resolve({comparison: {baseline: {id: 'previous'}}})}
    window.akeDataLoader = {preloadI18n: async () => ({incomplete: false})}
    window.AKEV3 = {table: async (name, version) => { calls.push(name + ':' + (version?.id || 'current')); return {} }}
    window.akeLoadMaps = async () => { calls.push('maps') }
    window.AKESearchData = {prepare: async () => { calls.push('search') }}
    const {preloadAll, preload} = await import('/src/primary-preload.js')
    await preloadAll()
    return {calls: calls.sort(), phase: preload.phase, pages: preload.pages, tables: preload.tables}
  })
  expect(result).toEqual({phase: 'complete', pages: 3, tables: 3,
    calls: ['Other:current', 'Shared:current', 'Shared:previous', 'maps', 'search']})
})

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
    const refs = JSON.stringify({1: [['PrtsReading', 'book', 'list', 0, 'name']]})
    const maps = {localized: {1: 'Title'}, chinese: {}}
    window.AKEV3.preloadTextTable = async () => maps
    window.akeDataSource = {getState: () => ({baseUrl: location.origin})}
    window.akeAssetIndex = {ready: {searchData: {root: 'public/search', files: {
      'references.json': {size: refs.length, md5: 'a'.repeat(32)}
    }}}}
    window.akeFetch = async url => {
      if (url !== location.origin + '/public/search/references.json?v=' + 'a'.repeat(32)) throw new Error(url)
      return new Response(refs)
    }
    initialize()
    const {results} = await window.AKESearchData.search('title')
    return results[0].targets.map(target => target.id)
  })
  expect(targets).toEqual(['first', 'second', 'third'])
})

test('local search preserves signed IDs, all paths and unmapped text without sending queries', async ({page}) => {
  await openFixture(page)
  const result = await page.evaluate(async () => {
    const {default: initialize} = await import('/src/runtime/search-data.js')
    const id = '-8604254710766028328'
    const maps = {localized: {[id]: 'Needle', 2: '', 3: 'unrelated'}, chinese: {2: 'Needle fallback'}}
    const refs = JSON.stringify({[id]: [['CharacterTable', 'a.b', 'name'], ['CharacterTable', 'c', 'name']]})
    const rows = {'a.b': {name: {id, text: 'Needle'}}, c: {name: {id: '9', text: 'changed'}}}
    const requests = []
    window.akeI18n = {getLanguageInfo: () => ({table: 'EN'})}
    window.akeData = {getModules: () => [{id: 'v3_character'}], isTokenUnlocked: () => true}
    window.AKESearchIndex = {v3_character: {tables: ['CharacterTable']}}
    window.AKEV3 = {table: async () => rows, text: value => value?.text || '', preloadTextTable: async () => maps}
    window.akeDataSource = {getState: () => ({baseUrl: location.origin})}
    window.akeAssetIndex = {ready: {searchData: {root: 'public/search', files: {
      'references.json': {size: refs.length, md5: 'b'.repeat(32)}
    }}}}
    window.akeFetch = async url => { requests.push(new URL(url).pathname); return new Response(refs) }
    initialize()
    await window.AKESearchData.prepare()
    const {results} = await window.AKESearchData.search('needle')
    const empty = await window.AKESearchData.search('absent')
    return {requests, empty: empty.results.length, matches: results.map(hit =>
      [hit.Id, hit.status, hit.targets.map(target => target.id)])}
  })
  expect(result).toEqual({requests: ['/public/search/references.json'], empty: 0, matches: [
    ['-8604254710766028328', 'resolved', ['a.b']],
    ['-8604254710766028328', 'versionMismatch', []],
    ['2', 'unresolved', []]
  ]})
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
