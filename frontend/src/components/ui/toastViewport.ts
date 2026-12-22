// A shared host per corner stacks fixed notifications without moving page content.
function createToastViewport(className: string) {
  let host: HTMLDivElement | null = null
  const listeners = new Set<() => void>()
  return {
    get: () => host,
    subscribe(listener: () => void) {
      listeners.add(listener)
      if (!host) {
        host = document.createElement('div')
        host.className = className
        document.body.append(host)
        listeners.forEach(notify => notify())
      }
      return () => {
        listeners.delete(listener)
        if (!listeners.size) { host?.remove(); host = null }
      }
    },
  }
}

export const toastViewports = {
  'top-right': createToastViewport('lf-toast-viewport'),
  'bottom-right': createToastViewport('lf-toast-viewport lf-toast-viewport--bottom lf-student-toast-anchor'),
}
export const getServerToastViewport = () => null
