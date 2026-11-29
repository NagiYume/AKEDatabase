const pending = new Map()

export function loadLibrary(path) {
  if (pending.has(path)) return pending.get(path)
  const request = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const url = new URL(path, location.origin)
    url.searchParams.set('v', window.__akeBootstrapVersion?.appversion || '')
    script.src = url.href
    script.onload = resolve
    script.onerror = () => {
      script.remove()
      reject(new Error('无法加载 ' + path))
    }
    document.head.appendChild(script)
  }).catch(error => {
    pending.delete(path)
    throw error
  })
  pending.set(path, request)
  return request
}
