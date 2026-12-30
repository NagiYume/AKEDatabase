import test from 'node:test'
import assert from 'node:assert/strict'
import { createVisitorAnalytics } from '../src/runtime/visitor-analytics.js'

function setup(t, host = 'www.akedata.wiki', privacy = false) {
    const window = new EventTarget()
    const document = Object.assign(new EventTarget(), { hidden: false, documentElement: { lang: 'zh-CN' } })
    const events = [], posts = [], intervals = new Set(), navigation = {}
    let preference
    const storage = new Map()
    const globals = {
        location: { hostname: host, protocol: 'https:' }, window, document,
        navigator: { globalPrivacyControl: privacy },
        setInterval(fn, ms) { assert.equal(ms, 60000); intervals.add(fn); return fn },
        clearInterval(fn) { intervals.delete(fn) },
        setTimeout() {}, clearTimeout() {},
        fetch(url, options) {
            posts.push({ url, ...options })
            events.push(...JSON.parse(options.body).events)
            return Promise.resolve()
        }
    }
    for (const [key, value] of Object.entries(globals)) {
        const original = Object.getOwnPropertyDescriptor(globalThis, key)
        Object.defineProperty(globalThis, key, { configurable: true, value })
        t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key])
    }
    const tracker = createVisitorAnalytics({ get: k => storage.get(k), set: (k,v) => storage.set(k,String(v)),
        remove: k => storage.delete(k) }, navigation, (_, onChange) => { preference = onChange })
    return { tracker, posts, events, storage, navigation, intervals, opt: value => preference(value),
        visible(value) {
            document.hidden = !value
            document.dispatchEvent(new Event('visibilitychange'))
        },
        beat() { for (const fn of intervals) fn() }
    }
}

test('direct entry, repeated title refresh, detail change, restore and background', t => {
    const a = setup(t)
    a.tracker.show('char', '角色')
    a.tracker.entry('char', 'A', 'A')
    a.tracker.entry('char', 'A', 'A')
    a.tracker.show('char', '角色')
    a.tracker.entry('char', 'B', 'B')
    a.beat()
    a.visible(false)
    a.beat()
    assert.equal(a.intervals.size, 0)
    a.visible(true)
    a.tracker.show(null)
    a.tracker.show('weapon')
    a.tracker.show('char')
    a.visible(false)
    assert.deepEqual(a.events.map(e => e.kind),
        ['view','entry','entry','beat','leave','resume','leave','view','leave','view','leave'])
    assert.deepEqual(a.events.filter(e => e.kind === 'view').map(e => e.module), ['char','weapon','char'])
    assert.ok(a.posts.every(p => p.credentials === 'omit' && p.referrerPolicy === 'no-referrer' &&
        p.url === 'https://analytics.akedata.wiki/v1/events'))
})

test('hidden startup is counted once on first foreground and search terms stay private', t => {
    const a = setup(t, 'beta.akedata.wiki')
    a.visible(false)
    a.tracker.show('char')
    a.tracker.entry('char','A','A')
    a.visible(true)
    a.tracker.show('search')
    a.tracker.entry('search','private','private')
    a.tracker.external('blueprint','Blueprint')
    assert.deepEqual(a.events.map(e => e.kind), ['view','entry','leave','view','external'])
    assert.ok(!JSON.stringify(a.posts).includes('private'))
})

test('opt out discards queued events and removes the visitor identifier', t => {
    const a = setup(t)
    a.tracker.show('home')
    a.opt(false)
    a.beat()
    a.visible(false)
    assert.equal(a.posts.length, 0)
    assert.ok(!a.storage.has('akedata-visitor-id'))
})

test('browser privacy preference prevents collection', t => {
    const a = setup(t, 'www.akedata.wiki', true)
    a.tracker.show('home')
    a.visible(false)
    assert.equal(a.navigation.analyticsLocked, true)
    assert.equal(a.posts.length, 0)
})

test('local previews do not upload data', t => {
    const a = setup(t, 'localhost')
    a.tracker.show('home')
    a.visible(false)
    assert.equal(a.posts.length, 0)
})
