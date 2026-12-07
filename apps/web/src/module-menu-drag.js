import { shallowRef } from 'vue'

const viewportSelector = '[data-module-menu]'
const listSelector = '[data-module-menu-list]'
const switchSelector = '[data-module-menu-switch]'
const itemSelector = '[data-module-draggable]'
const dragThreshold = 5
const scrollEdge = 28

export function createModuleMenuDrag({ getMenu, setMenu, moveModule }) {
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
    const { pointerId, root, source, origin, active } = gesture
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
    if (target) {
      moveModule(source.dataset.id, target.menu.dataset.moduleMenuList, target.anchor?.dataset.id, target.after)
    } else {
      setMenu(origin)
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
    const source = event.target.closest?.(itemSelector)
    if (!source) return
    gesture = {
      source, root: event.currentTarget, pointerId: event.pointerId, origin: getMenu(),
      startX: event.clientX, startY: event.clientY, label: source.title,
      active: false, onSwitch: false
    }
  }

  function menuAt(element) {
    const viewport = element?.closest(viewportSelector)
    return viewport?.querySelector(`${listSelector}[data-module-menu-list="${getMenu()}"]`)
  }

  function destination(menu, element, clientY) {
    if (!menu) return null
    const rows = [...menu.querySelectorAll(itemSelector)]
    // While sliding, use the destination list's vertical rows across the whole viewport.
    const item = menu.contains(element) ? element.closest(itemSelector) : rows.find(row => {
      const bounds = row.getBoundingClientRect()
      return clientY >= bounds.top && clientY < bounds.bottom
    })
    const { source, origin } = gesture
    if (item?.dataset.id === source.dataset.id) return null
    if (!item) return { menu, anchor: null, after: true }

    const promoted = menu.dataset.moduleMenuList === 'primary' && origin === 'primary'
      && source.hasAttribute('data-module-promoted')
    if (promoted === item.hasAttribute('data-module-promoted')) {
      const bounds = item.getBoundingClientRect()
      return { menu, anchor: item, after: clientY >= bounds.top + bounds.height / 2 }
    }

    // Keep temporary promotions after the manually pinned modules.
    const group = rows.filter(entry => entry.dataset.id !== source.dataset.id
      && entry.hasAttribute('data-module-promoted') === promoted)
    return { menu, anchor: promoted ? group[0] : group.at(-1), after: !promoted }
  }

  function updateTarget() {
    const { x, y } = preview.value
    const element = document.elementFromPoint(x, y)
    const switchButton = element?.closest(switchSelector)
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
    }
    event.preventDefault()
    preview.value = { label: gesture.label, x: event.clientX, y: event.clientY }
    cancelAnimationFrame(frame)
    scroll()
  }

  function finish(event) {
    if (event.pointerId !== gesture?.pointerId) return
    const element = gesture.active && document.elementFromPoint(event.clientX, event.clientY)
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

  return { preview, start, move, finish, cancel, click }
}
