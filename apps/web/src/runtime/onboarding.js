import { navigation } from '../navigation.js'
import { getDirectoryDrawerTrigger } from './directory-drawer.js'

const moduleId = 'v3_character'
const characterId = 'chr_0013_aglina'
const completionKey = 'akedata-tutorial-v1'
const rowSelector = `[data-ake-shortcut-id="${characterId}"]`
const shortcutSelector = `[data-shortcut-module="${moduleId}"][data-shortcut-entry="${characterId}"]`
const detailSelector = `[data-character-detail-id="${characterId}"]`
const storageDone = new Set(['completed', 'skipped'])
const desktop = matchMedia('(min-width: 1000px)')
const hasMouse = matchMedia('(any-pointer: fine)')
const find = selector => document.querySelector(selector)
const byId = id => document.getElementById(id)
const field = id => byId(id)?.closest('.app-field')
const controls = (targets, key, next, extra = {}) => ({ targets, key, next, ...extra })
const loading = controls([], 'loading')

function clip(rect, other) {
    return {
        left: Math.max(rect.left, other.left),
        top: Math.max(rect.top, other.top),
        right: Math.min(rect.right, other.right),
        bottom: Math.min(rect.bottom, other.bottom)
    }
}

function hasArea(rect) {
    return rect.right > rect.left && rect.bottom > rect.top
}

function targetBounds(element, viewport) {
    if (!element?.getClientRects().length) return null
    let rect = clip(element.getBoundingClientRect(), viewport)
    for (let parent = element.parentElement; parent && hasArea(rect); parent = parent.parentElement) {
        const style = getComputedStyle(parent)
        if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
        const bounds = parent.getBoundingClientRect()
        rect = clip(rect, {
            left: style.overflowX === 'visible' ? 0 : bounds.left + parent.clientLeft,
            top: style.overflowY === 'visible' ? 0 : bounds.top + parent.clientTop,
            right: style.overflowX === 'visible' ? viewport.right : bounds.left + parent.clientLeft + parent.clientWidth,
            bottom: style.overflowY === 'visible' ? viewport.bottom : bounds.top + parent.clientTop + parent.clientHeight
        })
    }
    return hasArea(rect) ? rect : null
}

function keepVisible(element, previous, block = 'nearest', inline = 'nearest') {
    if (element && element !== previous) element.scrollIntoView({ block, inline, behavior: 'instant' })
    return element
}

function positionCard(card, targets, viewport) {
    const margin = 12
    const { offsetWidth: width, offsetHeight: height } = card
    const maxX = Math.max(margin, viewport.right - width - margin)
    const maxY = Math.max(margin, viewport.bottom - height - margin)
    const clamp = (value, max) => Math.max(margin, Math.min(value, max))
    const candidates = [[maxX, maxY], [maxX, margin], [margin, maxY], [margin, margin]]
    for (const rect of targets) {
        const x = clamp((rect.left + rect.right - width) / 2, maxX)
        const y = clamp((rect.top + rect.bottom - height) / 2, maxY)
        candidates.push([x, clamp(rect.bottom + margin, maxY)], [x, clamp(rect.top - height - margin, maxY)])
        candidates.push([clamp(rect.right + margin, maxX), y], [clamp(rect.left - width - margin, maxX), y])
    }
    let best = candidates[0]
    let bestOverlap = Infinity
    for (const [x, y] of candidates) {
        const bounds = { left: x, top: y, right: x + width, bottom: y + height }
        const overlap = targets.reduce((area, rect) => {
            const intersection = clip(bounds, rect)
            return area + (hasArea(intersection) ? (intersection.right - intersection.left) * (intersection.bottom - intersection.top) : 0)
        }, 0)
        if (overlap < bestOverlap) {
            best = [x, y]
            bestOverlap = overlap
        }
        if (!overlap) break
    }
    const transform = `translate(${Math.round(best[0])}px, ${Math.round(best[1])}px)`
    if (card.style.transform !== transform) card.style.transform = transform
}

function createOverlay() {
    const root = document.createElement('div')
    root.className = 'ake-tutorial'
    root.innerHTML = `
        <canvas class="ake-tutorial__shade" aria-hidden="true"></canvas>
        <section class="ake-tutorial__card ake-ui-popover" role="region">
            <p aria-live="polite"></p>
            <div class="ake-tutorial__actions">
                <button type="button" class="ake-ui-button ake-ui-button--secondary" data-tutorial-skip></button>
                <button type="button" class="ake-ui-button ake-ui-button--secondary" data-tutorial-demo hidden></button>
                <button type="button" class="ake-ui-button ake-ui-button--primary" data-tutorial-next hidden></button>
            </div>
        </section>`
    const canvas = root.querySelector('canvas')
    const context = canvas.getContext('2d')
    const card = root.querySelector('section')
    const message = card.querySelector('p')
    const skip = card.querySelector('[data-tutorial-skip]')
    const demo = card.querySelector('[data-tutorial-demo]')
    const next = card.querySelector('[data-tutorial-next]')
    let lastPaint = ''

    function draw(rects, viewport, emphasis, accent) {
        if (!context) return
        const width = viewport.right
        const height = viewport.bottom
        const scale = Math.min(devicePixelRatio || 1, 2)
        const coordinates = rect => Object.values(rect).map(Math.round)
        const paint = JSON.stringify([width, height, scale, rects.map(coordinates), emphasis.map(coordinates), accent])
        if (paint === lastPaint) return
        lastPaint = paint
        if (canvas.width !== Math.round(width * scale)) canvas.width = Math.round(width * scale)
        if (canvas.height !== Math.round(height * scale)) canvas.height = Math.round(height * scale)
        context.setTransform(scale, 0, 0, scale, 0, 0)
        context.clearRect(0, 0, width, height)
        context.fillStyle = 'rgba(62, 62, 62, .66)'
        context.fillRect(0, 0, width, height)
        for (const { left, top, right, bottom } of rects) {
            context.clearRect(left - 1, top - 1, right - left + 2, bottom - top + 2)
        }
        context.strokeStyle = accent || '#d69f00'
        context.lineWidth = 2
        for (const { left, top, right, bottom } of emphasis) {
            context.strokeRect(left + 1, top + 1, right - left - 2, bottom - top - 2)
        }
    }

    return { root, card, message, skip, demo, next, draw }
}

export function createOnboarding({
    storage, tr, populateLanguages, setLanguage, getTheme, setTheme, closeMobileMenu,
    closeRawValueTip, showExport, onEnd, enabled = () => true
}) {
    let completed = storageDone.has(storage.get(completionKey))
    let state

    const mobile = () => !desktop.matches
    const desktopList = () => find('#moduleListContainer .module-menu-slide:not([inert]) .module-list')
    const mobileList = () => byId(navigation.mobileSecondaryOpen ? 'mobile-secondary-modules' : 'mobileMenuList')
    const moduleSwitch = () => mobile()
        ? find(navigation.mobileSecondaryOpen ? '#mobileModuleDialog [data-mobile-menu-back]' : '#mobileModuleDialog [data-mobile-menu-forward]')
        : find('[data-module-menu-switch]')
    const catalogRow = () => mobile()
        ? find(`[data-ake-module="character"] [data-directory-drawer][data-open] #v2characterList ${rowSelector}`)
        : find(`#v2characterList ${rowSelector}`)
    const detail = () => find(detailSelector)
    const healthCell = () => detail()?.querySelector('[data-growth-attribute="hp"] [data-growth-level="89"]')
    const existingShortcut = () => navigation.primary.some(item => item.moduleId === moduleId && item.entryId === characterId)

    function menuPosition() {
        const index = navigation.primary.findIndex(item => item.id === moduleId)
        return index < 0
            ? { level: 'secondary', index: navigation.secondary.findIndex(item => item.id === moduleId) }
            : { level: 'primary', index }
    }

    function go(step) {
        if (state.step === 'export') showExport(false)
        state.step = step
        state.scrolled = null
        state.menuNode = null
        state.allowed = []
        state.chosen = false
        if (step === 'export') showExport(true)
    }

    function finish(status) {
        if (!state) return
        const previous = state
        state = null
        if (status) {
            completed = true
            storage.set(completionKey, status)
        }
        previous.listeners.abort()
        cancelAnimationFrame(previous.frame)
        previous.overlay.root.remove()
        previous.home?.setAttribute('hidden', '')
        previous.restoreGrowth?.()
        previous.restoreDirectory?.()
        closeRawValueTip()
        showExport(false)
        if (previous.openedMobileMenu) closeMobileMenu()
        if (status) onEnd()
    }

    function getMenuTargets() {
        if (mobile() && !navigation.mobileMenuOpen) return { opener: byId('mobileMenuBtn') }
        const list = mobile() ? mobileList() : desktopList()
        const row = list?.querySelector(`[data-id="${moduleId}"]`)
        const toggle = moduleSwitch()
        const nextMenu = menuPosition().level
        return { list, row, toggle, nextMenu }
    }

    function chooseModule() {
        const { opener, row, toggle, nextMenu } = getMenuTargets()
        if (opener) return controls([opener], 'openModules')
        if (!row) return toggle ? controls([toggle], nextMenu === 'primary' ? 'primaryMenu' : 'secondaryMenu') : loading
        state.scrolled = keepVisible(row, state.scrolled)
        return controls([row, toggle], 'operator')
    }

    function guideCharacter() {
        if (state.chosen) return detail() ? (go('growth'), describe()) : loading
        const row = catalogRow()
        if (!row) {
            const list = byId('v2characterList')
            if (list?.childElementCount && !list.querySelector(rowSelector) && state.preparedDirectory !== list) {
                state.preparedDirectory = list
                list.dispatchEvent(new CustomEvent('ake:reveal-character', { detail: characterId }))
                state.restoreDirectory = () => list.dispatchEvent(new CustomEvent('ake:reveal-character'))
            }
            if (mobile() && list?.querySelector(rowSelector) && !list.closest('[data-directory-drawer][data-open]')) {
                return controls([getDirectoryDrawerTrigger(list)], 'characterList')
            }
            return loading
        }
        state.scrolled = keepVisible(row, state.scrolled, 'center')
        return controls([row], 'character', null, { activate: row })
    }

    function guideHealth() {
        if (!detail()) return loading
        let cell = healthCell()
        const toggle = detail().querySelector('.toggle-char-levels-btn')
        if (!cell && !state.restoreGrowth && toggle?.getAttribute('aria-expanded') === 'false') {
            toggle.dispatchEvent(new CustomEvent('ake:set-growth-expanded', { detail: true }))
            state.restoreGrowth = () => {
                const current = detail()?.querySelector('.toggle-char-levels-btn')
                current?.dispatchEvent(new CustomEvent('ake:set-growth-expanded', { detail: false }))
            }
            cell = healthCell()
        }
        if (!cell) return loading
        state.scrolled = keepVisible(cell, state.scrolled, 'center', 'center')
        const value = cell.querySelector('.raw-value-tip')
        const targets = [
            detail().querySelector('thead [data-growth-level="89"]'),
            cell.parentElement.querySelector('th'),
            cell
        ]
        if (value?.getAttribute('aria-expanded') === 'true' && find('.raw-value-popover.visible')) {
            targets.push(find('.raw-value-popover.visible'))
            const params = { raw: cell.dataset.growthRaw, displayed: value.textContent.trim() }
            return controls(targets, 'formula', 'drag', { params, emphasis: [cell] })
        }
        return controls(targets, 'health', null, { allowed: [cell], emphasis: [cell] })
    }

    function guideDrag() {
        if (state.demoPage >= 0) {
            const pages = ['demoReorder', 'demoTransfer', 'demoTop', 'demoPin']
            return controls([], pages[state.demoPage], 'demo')
        }
        const optionalDemo = !hasMouse.matches || mobile()
        if (optionalDemo) return controls([], 'demoIntro', null, { demo: true })
        const { list, row, toggle } = getMenuTargets()
        const dragging = find('[data-module-dragging]')
        const position = menuPosition()

        if (state.reordered && state.transferred && position.level === 'primary' && position.index === 0 && !dragging) {
            go(existingShortcut() ? 'shortcut' : 'pin')
            if (existingShortcut()) navigation.setDesktopMenu('primary')
            return describe()
        }

        const key = !state.reordered ? 'reorder' : !state.transferred ? 'transfer' : 'top'
        if (!dragging && list !== state.menuNode) {
            state.menuNode = list
            if (row) keepVisible(row, null, 'nearest')
            if (key === 'top' && list?.dataset.moduleMenuList === 'primary' && !row) list.scrollTop = 0
        }
        const top = key === 'top' && list?.dataset.moduleMenuList === 'primary' ? list.firstElementChild : null
        const contentDrop = key !== 'reorder' || dragging ? find('[data-menu-content-drop]') : null
        const dropHint = find('.menu-content-drop-hint')
        const preview = find('.module-drag-preview')
        return controls([list, row, dragging, top, toggle, dropHint, preview], row || dragging ? key : 'showOperator', null, {
            dropArea: contentDrop,
            allowed: [list, toggle],
            dragSource: row,
            noClick: [list],
            dragging: Boolean(dragging),
            emphasis: [row, top],
            demo: state.usingTouch
        })
    }

    function guidePin() {
        if (existingShortcut()) {
            go('shortcut')
            return describe()
        }
        if (mobile() || !hasMouse.matches) return controls([], 'demoIntro', null, { demo: true })
        const row = catalogRow()
        const list = desktopList()
        const dragging = find('[data-module-dragging]')
        state.scrolled = keepVisible(row, state.scrolled)
        return row ? controls([row, list, find('.module-drag-preview')], 'pin', null, {
            allowed: [row, list], dragSource: row, noClick: [row, list], dragging: Boolean(dragging),
            emphasis: [row], demo: state.usingTouch
        }) : loading
    }

    function guideShortcut() {
        const { opener, list, toggle } = getMenuTargets()
        if (opener) return controls([opener], 'openModules')
        const shortcut = list?.querySelector(shortcutSelector)
        if (!shortcut) return controls([toggle], 'primaryMenu')
        state.scrolled = keepVisible(shortcut, state.scrolled)
        return controls([shortcut], 'shortcut', 'export')
    }

    function guideSettings() {
        const settingTargets = {
            hidden: field('modalShowHiddenCheck'),
            newTab: field('modalOpenEntriesInNewTab'),
            version: field('modalDataVersionSelect'),
            levels: field('modalLevelsEnabled')?.closest('.app-section'),
            enemies: field('modalEnemyAttrEnabled'),
            replayStep: byId('replayTutorialBtn')
        }
        const following = { hidden: 'newTab', newTab: 'version', version: 'levels', levels: 'enemies', enemies: 'replayStep' }
        const step = state.step
        const target = settingTargets[step]
        if (!target) return loading
        state.scrolled = keepVisible(target, state.scrolled, step === 'levels' ? 'start' : 'center')
        const targets = [target]
        if (step === 'enemies') {
            const body = byId('modalEnemyAttrBody')
            if (body && !body.hidden) {
                const firstOption = body.querySelector('.app-attr-option')
                state.enemyOption = keepVisible(firstOption, state.enemyOption)
                targets.push(body)
            } else {
                state.enemyOption = null
            }
        }
        return controls(targets, step, following[step] || 'finish', {
            demo: step === 'enemies'
        })
    }

    function describe() {
        switch (state.step) {
        case 'language':
            return controls([byId('homeTutorialLanguageField')], 'welcome', 'theme')
        case 'theme':
            return controls([byId('homeTutorialThemes')], 'theme', 'sidebar')
        case 'sidebar': {
            if (!navigation.ready) return loading
            const { opener, list, toggle } = getMenuTargets()
            return controls([opener, list, toggle], mobile() ? 'mobileSidebar' : 'sidebar', 'module', { allowed: [opener, toggle] })
        }
        case 'module':
            if (navigation.active === moduleId && byId('v2characterList')?.childElementCount) {
                go('character')
                return describe()
            }
            return state.openingModule ? loading : chooseModule()
        case 'character':
            return guideCharacter()
        case 'growth': {
            const link = detail()?.querySelector('.character-detail-nav [href="#character-growth"]')
            state.scrolled = keepVisible(link, state.scrolled)
            return link ? controls([link], 'growth', null, { activate: link, advance: 'health' }) : loading
        }
        case 'health':
            return guideHealth()
        case 'drag':
            return guideDrag()
        case 'pin':
            return state.demoPage >= 0 ? guideDrag() : guidePin()
        case 'shortcut':
            return guideShortcut()
        case 'export':
            return controls([byId(mobile() ? 'mobileExportBtn' : 'exportButton')], 'export', 'settings', { allowed: [] })
        case 'settings':
            return byId('settingsModal').hidden
                ? controls([byId(mobile() ? 'mobileSettingsBtn' : 'settingsButton')], 'settings')
                : (go('hidden'), describe())
        default:
            return guideSettings()
        }
    }

    function setText(element, text) {
        if (element.textContent !== text) element.textContent = text
    }

    function update() {
        if (!state) return
        const { overlay } = state
        const step = describe()
        const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
        const targets = step.targets.filter(Boolean)
        const menus = targets.flatMap(target => Array.from(target.querySelectorAll('.ake-ui-select__trigger[aria-expanded="true"]'))
            .map(trigger => byId(trigger.getAttribute('aria-controls'))).filter(Boolean))
        const rects = [...targets, ...menus].map(element => targetBounds(element, viewport)).filter(Boolean)
        state.allowed = [...(step.allowed ?? targets), ...menus]
        state.presentation = step
        state.next = step.next
        const waiting = !rects.length && targets.length
        setText(overlay.message, tr('tutorial.' + (waiting ? 'loading' : step.key), step.params))
        setText(overlay.skip, tr('tutorial.skip'))
        setText(overlay.next, tr('tutorial.' + ({ finish: 'finish', theme: 'continue', sidebar: 'start' }[step.next] || 'next')))
        setText(overlay.demo, tr(state.step === 'enemies' ? 'tutorial.skipStep' : 'tutorial.watchDemo'))
        overlay.card.setAttribute('aria-label', tr('tutorial.title'))
        overlay.next.hidden = !step.next || Boolean(waiting)
        overlay.next.disabled = state.changingLanguage
        overlay.demo.hidden = !step.demo
        if (overlay.root.dataset.step !== state.step) overlay.root.dataset.step = state.step
        overlay.card.classList.toggle('ake-tutorial__card--dragging', Boolean(step.dragging))
        positionCard(overlay.card, rects, viewport)

        if (step.dropArea) {
            const drop = targetBounds(step.dropArea, viewport)
            if (drop) {
                // Keep the pointer's path open and reveal the actual content target.
                rects.push(drop)
            }
        }
        const emphasis = (step.emphasis ?? []).map(element => targetBounds(element, viewport)).filter(Boolean)
        const accent = emphasis.length ? getComputedStyle(document.body).getPropertyValue('--accent-color').trim() : ''
        overlay.draw(rects, viewport, emphasis, accent)
        state.frame = requestAnimationFrame(update)
    }

    function nextStep() {
        if (!state?.next || state.changingLanguage) return
        const next = state.next
        if (next === 'finish') {
            finish('completed')
            return
        }
        if (next === 'demo') {
            if (++state.demoPage < 4) return
            state.demoPage = -1
            go(existingShortcut() ? 'shortcut' : 'export')
            if (state.step === 'shortcut' && !mobile()) navigation.setDesktopMenu('primary')
            return
        }
        if (state.step === 'language') {
            byId('homeTutorialLanguageField').hidden = true
            const themes = byId('homeTutorialThemes')
            themes.hidden = false
            for (const button of themes.querySelectorAll('button')) {
                button.setAttribute('aria-pressed', String(button.dataset.homeTheme === getTheme()))
            }
        }
        if (state.step === 'theme') state.home.hidden = true
        if (state.step === 'health') {
            closeRawValueTip()
            state.restoreGrowth?.()
            state.restoreGrowth = null
        }
        if (state.step === 'shortcut' && navigation.mobileMenuOpen) closeMobileMenu()
        go(next)
    }

    function handleInteraction(event) {
        const target = event.target
        if (!(target instanceof Element)) return
        const { overlay, allowed, presentation } = state
        if (overlay.root.contains(target)) return
        const within = allowed.some(node => node?.contains(target))
        if (event.pointerType === 'touch') state.usingTouch = true
        const draggable = target.closest('[data-module-draggable], [data-entry-shortcut], [data-ake-shortcut-id]')
        const dragStep = state.step === 'drag' || state.step === 'pin'
        const wrongDragSource = dragStep && draggable && !presentation?.dragSource?.contains(target)
        const blockedClick = event.type === 'click' && presentation?.noClick?.some(node => node?.contains(target))
        if (!within || (event.type === 'pointerdown' && wrongDragSource) || blockedClick) {
            if (event.type !== 'pointerdown') event.preventDefault()
            event.stopImmediatePropagation()
            return
        }
        if (event.type !== 'click') return
        if (target.closest('#mobileMenuBtn')) state.openedMobileMenu = true
        if (state.step === 'module' && target.closest(`[data-id="${moduleId}"]`)) state.openingModule = true
        if (!presentation?.activate?.contains(target)) return
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
            event.preventDefault()
            event.stopImmediatePropagation()
            return
        }
        if (state.step === 'character') state.chosen = true
        // Let the real click handler run before changing the guide.
        if (presentation.advance === 'health') queueMicrotask(() => {
            if (state?.step === 'growth') go('health')
        })
    }

    function start(replay = false) {
        const home = byId('homeTutorialPreferences')
        if (!enabled() || !home || state || (!replay && (completed || storageDone.has(storage.get(completionKey))))) return false
        const overlay = createOverlay()
        const listeners = new AbortController()
        const { signal } = listeners
        state = { overlay, listeners, home, demoPage: -1, reordered: false, transferred: false, changingLanguage: false }
        go('language')
        home.hidden = false
        byId('homeTutorialLanguageField').hidden = false
        byId('homeTutorialThemes').hidden = true
        const select = byId('homeTutorialLanguage')
        populateLanguages(select)
        select.addEventListener('change', async () => {
            const current = state
            current.changingLanguage = true
            select.disabled = true
            try {
                await setLanguage(select.value)
            } finally {
                select.disabled = false
                if (select.isConnected) populateLanguages(select)
                current.changingLanguage = false
            }
        }, { signal })
        byId('homeTutorialThemes').addEventListener('click', event => {
            const button = event.target.closest('[data-home-theme]')
            if (!button) return
            setTheme(button.dataset.homeTheme)
            for (const choice of button.parentElement.querySelectorAll('button')) {
                choice.setAttribute('aria-pressed', String(choice === button))
            }
        }, { signal })
        overlay.skip.addEventListener('click', () => finish('skipped'), { signal })
        overlay.next.addEventListener('click', nextStep, { signal })
        overlay.demo.addEventListener('click', () => {
            if (state.step === 'enemies') go('replayStep')
            else state.demoPage = 0
        }, { signal })
        document.body.append(overlay.root)
        window.addEventListener('click', handleInteraction, { capture: true, signal })
        window.addEventListener('pointerdown', handleInteraction, { capture: true, signal })
        update()
        return true
    }

    return {
        start,
        get active() { return Boolean(state) },
        interrupt() { finish() },
        isTutorialEntry: (plugin, id) => state?.step === 'character' && plugin === moduleId && id === characterId,
        beforeModuleDrop: id => state?.step === 'drag' && id === moduleId ? menuPosition() : null,
        afterModuleDrop(before) {
            if (!before || state?.step !== 'drag') return
            const after = menuPosition()
            if (after.level !== before.level) {
                state.transferred = true
                state.menuNode = null
                navigation.setDesktopMenu(after.level)
            } else if (after.index !== before.index && after.index >= 0) {
                state.reordered = true
            }
        }
    }
}
