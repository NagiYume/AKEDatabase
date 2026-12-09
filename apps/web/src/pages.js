import { h, KeepAlive, render } from 'vue'

const initializedHosts = new WeakSet()
const pages = import.meta.glob('./pages/*.vue')

export async function loadPageModule(name) {
  const load = pages['./pages/' + name + '.vue']
  if (!load) throw new Error('未知页面 ' + name)
  const page = await load()
  await page.prepare?.()
  return page
}

export function showPage(host, component, props = {}, { cache = true } = {}) {
  if (!initializedHosts.has(host)) {
    host.replaceChildren()
    initializedHosts.add(host)
  }
  render(h(KeepAlive, { include: /Page$/ }, {
    default: () => cache ? h(component, props) : h(() => h(component, props))
  }), host)
}
