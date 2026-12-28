const t = (key, params) => window.akeI18n.t('modules.combat.rangeGuide.' + key, params)
const escape = value => String(value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch])
const join = values => values.filter(Boolean).join(' · ')
const number = value => Number(value.toFixed(2))
const read = field => field?.resolved && !field.scenarioOnly && Number.isFinite(field.value) ? field.value : null
const radiusOf = field => field?.profile?.base ?? read(field)

export { measurements, location, priority, destination, read as readDimension }

// Each figure shows one shape in its own local coordinates. The dot is
// its centre, not necessarily the caster or the destination of a pull.
function diagram({ shape, dimensions = {} }) {
    const width = read(dimensions.sizeX)
    const depth = read(dimensions.sizeZ)
    const angle = read(dimensions.angle)
    let figure = ''
    if (shape === 'Distance') {
        figure = '<path d="M7 26h38m-6-6 6 6-6 6M7 19v14" fill="none"/>'
    } else if (width > 0 && depth > 0 && !dimensions.angle) {
        const scale = 40 / Math.max(width, depth)
        const w = width * scale
        const h = depth * scale
        figure = `<rect x="${26 - w / 2}" y="${26 - h / 2}" width="${w}" height="${h}"/>`
    } else if (radiusOf(dimensions.radius) > 0 && (!dimensions.angle || angle === 360)) {
        const profile = dimensions.radius.profile
        const inner = profile?.upgraded > profile?.base ? 20 * profile.base / profile.upgraded : 20
        figure = (inner < 20 ? '<circle cx="26" cy="26" r="20" stroke-dasharray="3 2"/>' : '')
            + `<circle cx="26" cy="26" r="${inner}"/><path d="M26 26H46" stroke-dasharray="3 2"/>`
    } else if (radiusOf(dimensions.radius) > 0 && angle > 0 && angle < 360) {
        const half = angle * Math.PI / 360
        const x = 20 * Math.sin(half)
        const y = 26 - 20 * Math.cos(half)
        figure = `<path d="M26 26L${26 - x} ${y}A20 20 0 ${angle > 180 ? 1 : 0} 1 ${26 + x} ${y}Z"/>`
    }
    return figure ? `<svg viewBox="0 0 52 52" aria-hidden="true" stroke="currentColor" stroke-width="1.5"
        fill="currentColor" fill-opacity=".12">${figure}${shape === 'Distance' ? '' : '<circle cx="26" cy="26" r="2" fill-opacity="1"/>'}</svg>` : ''
}

function measurements(geometry) {
    const d = geometry.dimensions || {}
    const radius = radiusOf(d.radius)
    const distance = read(d.distance)
    const width = read(d.sizeX)
    const depth = read(d.sizeZ)
    const angle = read(d.angle)
    if (geometry.shape === 'Global') return t('global')
    const options = d.radius?.scenarioOnly && !d.radius.profile
        ? [...new Set((d.radius.variants || []).filter(v => v.resolved && v.value > 0 && Number.isFinite(v.value))
            .map(v => number(v.value)))].sort((a, b) => a - b) : []
    return join([
        options.length && t('possibleRadii', { values: options.join(' / ') }),
        distance > 0 && t('distance', { n: number(distance) }),
        radius > 0 && t(d.radius.profile ? 'baseRadius' : 'radius', { n: number(radius) }),
        radius > 0 && (!d.angle || angle === 360) && t('diameter', { n: number(radius * 2) }),
        width > 0 && depth > 0 && t('box', { w: number(width), d: number(depth) }),
        read(d.width) > 0 && t('width', { n: number(read(d.width)) }),
        angle > 0 && angle < 360 && t('sector', { angle: number(angle) })
    ])
}

function location(fact) {
    const a = fact.anchor || {}
    const owner = fact.origin ? t('entity') : t('caster')
    let base = ''
    if (a.positionRef === 'OwnerMountPoint') {
        base = a.selectorOwner === 'MainCharacter' ? t('leader') : a.selectorOwner === 'ActionOwner' ? owner : ''
    } else if (!a.positionRef || a.positionRef === 'InputCenter') {
        if (['Owner', 'ActionOwner'].includes(a.center)) base = owner
        else if (['InputTarget', 'Target'].includes(a.center)) base = t('target')
        else if (['ContextTarget', 'Context'].includes(a.center)) base = t('point')
        else if (a.center === 'ActionSource') base = t('source')
    }
    const x = read(a.centerOffset?.x)
    const z = read(a.centerOffset?.z)
    if (!base || x == null || z == null) return ''
    const offset = number(Math.hypot(x, z))
    if (!offset) return t('center', { base })
    if (a.directionRef === 'OwnerForward' && a.positionRef === 'OwnerMountPoint' && z > 0 && !number(x)) {
        return t('ahead', { base, n: offset })
    }
    return t('offset', { base, n: offset })
}

function destination(pull) {
    if (pull.destination === 'Owner') return pull.origin ? t('toEntity') : t('toCaster')
    if (pull.destination === 'Context') return t('toPoint')
    if (pull.destination === 'Source') return t('toSource')
    return ''
}

function priority(fact) {
    const rule = fact?.priority
    if (!rule?.limitMaxNum || !Number.isInteger(rule.maxNum) || rule.maxNum < 1
        || rule.processTargetType !== 'Targets' || !String(rule.$type).includes('+PriorityFilter+')) return ''
    const anchor = fact.anchor || {}
    const from = rule.filterType === 'DistanceFromCenterAsc' ? t('areaCenter')
        : rule.filterType === 'DistanceFromOwnerAsc' && anchor.selectorOwner === 'ActionOwner'
            ? t(fact.origin ? 'entity' : 'caster') : ''
    return from ? t('nearest', { from, n: rule.maxNum }) : t('limit', { n: rule.maxNum })
}

function pullCount(fact) {
    const cap = priority(fact)
    if (cap) return cap
    return fact?.unrestrictedSearch ? t('allInRange') : t('countUnknown')
}

function example(radius, profile) {
    if (profile?.upgraded > radius) {
        const whole = Math.floor(radius) + 1
        const between = whole < profile.upgraded ? whole : number((radius + profile.upgraded) / 2)
        if (between > radius && between < profile.upgraded) {
            return t('extraReach', { n: between, level: profile.level })
        }
    }
    const step = Math.min(1, radius / 2)
    return t('pullExample', { inside: number(radius - step), outside: number(radius + step) })
}

export function combatRangeOverview(analysis, raw, character, describeConditions) {
    const spatial = analysis?.spatial
    if (!spatial) return ''
    const searches = new Map((spatial.targetSearches || []).map(fact => [fact.id, fact]))
    const used = new Set()
    const descriptions = new Set()
    const purposes = new Set()
    const pulls = []
    const primary = []
    const more = []
    let pullExample = ''
    const add = (purpose, fact, notes, pull) => {
        const size = fact?.geometry && measurements(fact.geometry)
        if (!size && !pull) return
        const d = fact?.geometry?.dimensions || {}
        const radius = radiusOf(d.radius)
        const profile = d.radius?.profile
        const circle = radius > 0 && (!d.angle || read(d.angle) === 360)
        const enemyPull = purpose === 'pullEnemy'
        const title = enemyPull ? t('pullEnemy') + ' ' + pullCount(fact) : join([t(purpose), size || t('unknown')])
        const sizing = enemyPull ? size || t('unknown') : ''
        const upgrade = profile?.upgraded > 0 && number(profile.upgraded) !== number(radius)
            ? t(circle ? 'upgradedCircle' : 'upgradedRadius', {
                level: profile.level, n: number(profile.upgraded), width: number(profile.upgraded * 2)
            }) : ''
        if (circle && purpose === 'pullEnemy' && radius >= .1) {
            pullExample = example(radius, profile)
            notes.push(pullExample)
        }
        if (purpose === 'damage' && character) {
            if (circle) notes.push(t('circleTip'))
            else if (read(d.sizeX) > 0 && read(d.sizeZ) >= 2 * read(d.sizeX)) notes.push(t('boxTip'))
        }
        const conditions = [...(fact?.conditions || []), ...(pull?.conditions || [])]
        const body = join([...notes, !enemyPull && priority(fact), conditions.length && describeConditions(conditions),
            !profile && fact?.resolution === 'conditional' && t('variable')])
        // Consolidate repeated descriptions only. The detailed view retains
        // every separate action, frame, branch and shape.
        const key = JSON.stringify([title, sizing, upgrade, body, circle ? 'circle' : fact?.geometry?.shape])
        if (descriptions.has(key)) return
        descriptions.add(key)
        const measures = [sizing, upgrade].filter(Boolean)
            .map(value => `<div class="combatv3-range-size">${escape(value)}</div>`).join('')
        const html = `<article class="combatv3-range-item" data-range="${purpose}">${size ? diagram(fact.geometry) : ''}
            <div><strong>${escape(title)}</strong>${measures}${body ? `<p>${escape(body)}</p>` : ''}</div></article>`
        if (enemyPull && !pulls.length) pulls.push(html)
        else if (!purposes.has(purpose) && primary.length < 4) primary.push(html)
        else more.push(html)
        purposes.add(purpose)
    }
    for (const fact of spatial.castLimits || []) {
        if (fact.origin || (raw?.skillId && fact.skillId !== raw.skillId)) continue
        if (!['FromLeader', 'FromCaster'].includes(fact.checkType)) continue
        add(fact.custom ? 'cast' : 'reference', fact, [t(fact.checkType === 'FromLeader' ? 'leaderDistance' : 'casterDistance')])
    }
    for (const pull of spatial.pulls || []) {
        const matches = (pull.searchIds || []).map(id => searches.get(id)).filter(Boolean)
        for (const fact of matches.length ? matches : [null]) {
            if (fact) used.add(fact.id)
            const anchor = fact?.anchor
            const atCenter = pull.origin && pull.destination === 'Owner' && anchor?.positionRef === 'OwnerMountPoint'
                && anchor.selectorOwner === 'ActionOwner' && anchor.positionMountPoint === 'None'
                && read(anchor.centerOffset?.x) === 0 && read(anchor.centerOffset?.z) === 0
            const position = atCenter ? [t('towardCenter')] : [fact && location(fact), destination(pull)]
            add(pull.targetType === 'Enemy' ? 'pullEnemy' : 'pull', fact,
                [...position, pull.attenuation && t('resistance')], pull)
        }
    }
    for (const fact of spatial.impactVolumes || []) {
        used.add(fact.sourceFactId)
        if (fact.consumers?.every(item => item.actionType === 'PullAction')) continue
        add(fact.consumers?.some(item => item.category === 'damage') ? 'damage' : 'effect', fact, [location(fact)])
    }
    for (const fact of spatial.persistentFields || []) {
        add('field', fact, [location(fact), fact.anchor?.fixedWhenStart && t('fixed')])
    }
    for (const fact of searches.values()) {
        if (!used.has(fact.id)) add(character && fact.autoFaction && fact.targetFaction === 'Anti' ? 'enemies' : 'search', fact, [location(fact)])
    }
    for (const fact of spatial.selectionHints || []) {
        if (!fact.origin) add('hint', fact, [t('hintNote')])
    }
    if (!primary.length && !pulls.length) return ''
    const grid = items => items.length ? `<div class="combatv3-range-grid">${items.join('')}</div>` : ''
    const extras = more.length ? `<details class="ake-ui-details">
        <summary>${escape(t('more', { n: more.length }))}${window.AKEUI.icon('disclosure').outerHTML}</summary>
        <div class="ake-ui-details__body">${grid(more)}</div></details>` : ''
    const note = ['damage', 'effect', 'field', 'enemies', 'search'].some(key => purposes.has(key)) ? t('note') : ''
    const notes = [note, !pullExample && spatial.pulls?.length && t('pullNote')].filter(Boolean).join(' ')
    return `<div class="combatv3-range">${grid(pulls)}${grid(primary)}${extras}${notes ? `<p>${escape(notes)}</p>` : ''}</div>`
}
