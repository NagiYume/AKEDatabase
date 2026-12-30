// This channel never participates in data loading, progress tracking or the home status poll.
const endpoint = 'https://analytics.akedata.wiki/v1/events'
const preference = 'akedata-visitorAnalytics'
const visitorKey = 'akedata-visitor-id'
const sites = ['www.akedata.wiki', 'beta.akedata.wiki']
const validId = /^[\w.:-]{1,128}$/
const randomId = () => crypto.randomUUID().replaceAll('-', '')

export function createVisitorAnalytics(storage, navigation, watch) {
    const supported = sites.includes(location.hostname) && location.protocol === 'https:' &&
        !import.meta.env?.DEV && !navigator.webdriver && !!globalThis.crypto?.randomUUID
    const privateMode = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1'
    navigation.analyticsLocked = privateMode
    navigation.visitorAnalytics = !privateMode && storage.get(preference) !== 'false'
    let visitor, tab, sequence = 0, timer, heartbeat, since, page, detail, pendingEntry
    const queue = []

    function flush() {
        clearTimeout(timer)
        if (!visitor || !queue.length) return
        const events = queue.splice(0)
        try {
            const data = window.akeDataSource?.getState()
            const body = JSON.stringify({
                visitor, tab, events, language: document.documentElement.lang.slice(0, 16),
                version: String(data?.selected?.id || '').slice(0, 64)
            })
            fetch(endpoint, {
                method: 'POST', body, credentials: 'omit', referrerPolicy: 'no-referrer',
                keepalive: true, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout?.(8000)
            }).catch(() => {})
        } catch { /* Analytics is best effort, including during page teardown. */ }
    }

    function emit(kind, target = page, entry = '', label = '') {
        if (!visitor || !target) return
        const now = performance.now()
        const active = kind !== 'external'
        const ms = active && since != null ? Math.min(90000, Math.max(0, Math.round(now - since))) : 0
        if (active) since = kind === 'leave' ? null : now
        queue.push({ seq: ++sequence, kind, module: target.module, title: target.title, entry, label: label.slice(0, 80), ms })
        if (queue.length >= 8 || kind === 'external') flush()
        else if (queue.length === 1) timer = setTimeout(flush, 400)
    }

    function pause() {
        if (since != null) emit('leave')
        clearInterval(heartbeat)
        flush()
    }

    function resume() {
        if (!visitor || !page || document.hidden || since != null) return
        emit(page.seen ? 'resume' : 'view')
        page.seen = true
        if (pendingEntry) {
            emit('entry', page, pendingEntry.id, pendingEntry.name)
            pendingEntry = null
        }
        clearInterval(heartbeat)
        heartbeat = setInterval(() => {
            if (!document.hidden && since != null) emit('beat')
        }, 60000)
    }

    function enable(allowed) {
        clearInterval(heartbeat)
        clearTimeout(timer)
        queue.length = 0
        since = visitor = null
        pendingEntry = null
        detail = ''
        if (!allowed || privateMode) {
            storage.remove(visitorKey)
            return
        }
        if (!supported) return
        try {
            tab = randomId()
            visitor = storage.get(visitorKey)
            if (!/^[a-f0-9]{32}$/.test(visitor)) {
                visitor = randomId()
                storage.set(visitorKey, visitor)
            }
            resume()
        } catch { visitor = null }
    }

    enable(navigation.visitorAnalytics)
    watch(() => navigation.visitorAnalytics, allowed => {
        storage.set(preference, allowed)
        enable(allowed)
    }, { flush: 'sync' })
    window.addEventListener('storage', event => {
        if (event.key === preference) navigation.visitorAnalytics = !privateMode && event.newValue !== 'false'
    })
    document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume())
    window.addEventListener('pagehide', pause)
    window.addEventListener('pageshow', resume)

    return {
        show(module, title) {
            if (page?.module === module) return
            if (since != null) emit('leave')
            clearInterval(heartbeat)
            page = module ? { module, title: String(title || module).slice(0, 60) } : null
            detail = ''
            pendingEntry = null
            resume()
        },
        entry(module, id, name) {
            if (!visitor || page?.module !== module || module === 'search') return
            if (!id) { detail = ''; pendingEntry = null; return }
            if (detail === id || !validId.test(id)) return
            detail = id
            if (since == null) pendingEntry = { id, name: name || '' }
            else emit('entry', page, id, name || '')
        },
        external(module, title) {
            emit('external', { module, title: String(title || module).slice(0, 60) })
        }
    }
}
