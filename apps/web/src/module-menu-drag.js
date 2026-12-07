import { shallowRef } from 'vue'

const viewportSelector = '[data-module-menu]'
const listSelector = '[data-module-menu-list]'
const switchSelector = '[data-module-menu-switch]'
const itemSelector = '[data-module-draggable]'
const shortcutSelector = '[data-entry-shortcut]'
const rowSelector = `${itemSelector}, ${shortcutSelector}`
const contentDropSelector = '[data-menu-content-drop]'
const dragThreshold = 5
const scrollEdge = 28

export function createModuleMenuDrag({ getMenu, setMenu, moveModule, getEntry, addShortcut, moveShortcut, removeShortcut }) {
  const preview = shallowRef(null)
  let gesture = null
  let indicator = null
  let frame = 0
  let suppressClick = false

  function indicate(element, position) {
    if (indicator === element && indicator?.dataset.moduleDrop === position) return
    if (indicator) delete indicator.dataset.moduleDrop
    indicator = element
    if (indicator) indicator.dataset.moduleDrop = position
  }

  function end(target) {
    if (!gesture) return
    const { pointerId, root, source, origin, active, kind, entry, shortcut } = gesture
    gesture = null
    if (!active) return

    indicate(null)
    delete source.dataset.moduleDragging
    preview.value = null
    cancelAnimationFrame(frame)
    frame = 0
    window.removeEventListener('keydown', keyDown, true)
    if (root.hasPointerCapture(pointerId)) root.releasePointerCapture(pointerId)
    suppressClick = true
    if (!target) {
      setMenu(origin)
      return
    }
    const targetId = target.anchor?.dataset.id
    if (target.remove) {
      removeShortcut(shortcut)
    } else if (kind === 'entry') {
      addShortcut(entry, targetId, target.after)
    } else if (kind === 'shortcut') {
      moveShortcut(shortcut, targetId, target.after)
    } else {
      moveModule(source.dataset.id, target.level ?? target.menu.dataset.moduleMenuList, targetId, target.after)
    }
  }

  function keyDown(event) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    end()
  }

  function start(event) {
    if (gesture?.active || !event.isPrimary || event.button !== 0) return
    gesture = null
    suppressClick = false
    if (event.pointerType === 'touch' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const shortcut = event.target.closest?.(shortcutSelector)
    const module = event.target.closest?.(itemSelector)
    const entry = !shortcut && !module && getEntry(event.target)
    const source = shortcut || module || (entry && event.target.closest('[data-ake-shortcut-id], a[href], [data-ake-entry-id]'))
    if (!source) return
    const origin = getMenu()
    gesture = {
      source, root: event.currentTarget, pointerId: event.pointerId, origin,
      startX: event.clientX, startY: event.clientY, label: entry?.label || source.title,
      kind: shortcut ? 'shortcut' : entry ? 'entry' : 'module',
      oppositeLevel: origin === 'primary' ? 'secondary' : 'primary',
      entry, shortcut: shortcut?.dataset.entryShortcut,
      active: false, onSwitch: false
    }
  }

  function menuAt(element) {
    const viewport = element?.closest(viewportSelector)
    return viewport?.querySelector(`${listSelector}[data-module-menu-list="${getMenu()}"]`)
  }

  function destination(menu, element, clientY) {
    if (!menu) return null
    const { source, origin, kind } = gesture
    const level = menu.dataset.moduleMenuList
    if (kind !== 'module' && level !== 'primary') return null
    const rows = [...menu.querySelectorAll(rowSelector)]
    // While sliding, use the destination list's vertical rows across the whole viewport.
    const item = menu.contains(element) ? element.closest(rowSelector) : rows.find(row => {
      const bounds = row.getBoundingClientRect()
      return clientY >= bounds.top && clientY < bounds.bottom
    })
    const sourceId = kind === 'entry' ? null : source.dataset.id
    if (item && item.dataset.id === sourceId) return null
    if (!item) return { menu, anchor: null, after: true }

    const promoted = kind === 'module' && level === 'primary' && origin === 'primary'
      && source.hasAttribute('data-module-promoted')
    if (promoted === item.hasAttribute('data-module-promoted')) {
      const bounds = item.getBoundingClientRect()
      return { menu, anchor: item, after: clientY >= bounds.top + bounds.height / 2 }
    }

    // Keep temporary promotions below the regular modules and shortcuts.
    const group = rows.filter(entry => entry.dataset.id !== sourceId
      && entry.hasAttribute('data-module-promoted') === promoted)
    return { menu, anchor: promoted ? group[0] : group.at(-1), after: !promoted }
  }

  function updateTarget() {
    const { x, y } = preview.value
    const element = document.elementFromPoint(x, y)
    if (gesture.kind !== 'entry') {
      const overContent = Boolean(element?.closest(contentDropSelector))
      if (overContent !== preview.value.overContent) preview.value = { ...preview.value, overContent }
    }
    const switchButton = gesture.kind === 'module' && element?.closest(switchSelector)
    if (switchButton) {
      if (!gesture.onSwitch) {
        gesture.onSwitch = true
        setMenu(getMenu() === 'primary' ? 'secondary' : 'primary')
      }
      indicate(switchButton, 'append')
      return
    }

    gesture.onSwitch = false
    const menu = menuAt(element)
    const target = destination(menu, element, y)
    const anchor = target?.anchor
    indicate(anchor || target?.menu || null, anchor ? (target.after ? 'after' : 'before') : 'append')
    if (!menu) return

    const rect = menu.getBoundingClientRect()
    const distance = Math.min(y - rect.top, rect.bottom - y)
    if (distance >= scrollEdge) return
    const previous = menu.scrollTop
    menu.scrollTop += (y < rect.top + scrollEdge ? -1 : 1) * Math.ceil((scrollEdge - distance) / 2)
    if (menu.scrollTop !== previous) frame = requestAnimationFrame(scroll)
  }

  function scroll() {
    frame = 0
    updateTarget()
  }

  function move(event) {
    if (event.pointerId !== gesture?.pointerId) return
    if ((event.buttons & 1) === 0) {
      end()
      return
    }
    if (!gesture.active) {
      const distance = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY)
      if (distance < dragThreshold) return
      gesture.active = true
      gesture.root.setPointerCapture(event.pointerId)
      gesture.source.dataset.moduleDragging = 'true'
      window.addEventListener('keydown', keyDown, true)
      if (gesture.kind === 'entry') setMenu('primary')
    }
    event.preventDefault()
    preview.value = {
      label: gesture.label, kind: gesture.kind, oppositeLevel: gesture.oppositeLevel,
      x: event.clientX, y: event.clientY, overContent: preview.value?.overContent ?? false
    }
    cancelAnimationFrame(frame)
    scroll()
  }

  function finish(event) {
    if (event.pointerId !== gesture?.pointerId) return
    if (!gesture.active) {
      end()
      return
    }
    const element = document.elementFromPoint(event.clientX, event.clientY)
    if (gesture.kind !== 'entry' && element?.closest(contentDropSelector)) {
      end(gesture.kind === 'shortcut' ? { remove: true } : { level: gesture.oppositeLevel })
      return
    }
    end(destination(menuAt(element), element, event.clientY))
  }

  function cancel(event) {
    if (event.pointerId === gesture?.pointerId) end()
  }

  function click(event) {
    if (!suppressClick || !event.detail) return
    suppressClick = false
    event.preventDefault()
    event.stopPropagation()
  }

  function preventNativeDrag(event) {
    if (gesture) event.preventDefault()
  }

  return { preview, start, move, finish, cancel, click, preventNativeDrag }
}
