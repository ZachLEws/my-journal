// Gives the page the same `window.journal` and `window.shell` as the Electron preload script.
(() => {
  const invoke = (command, args) =>
    window.__TAURI__.core.invoke(command, args).catch((message) => { throw new Error(message) })

  window.journal = Object.fromEntries(
    __API_METHODS__.map((method) => [method, (...args) => invoke('api', { method, args })])
  )
  // On a phone there is no window to move or resize.
  window.phone = /Android/.test(navigator.userAgent)
  window.shell = {
    send: (action, a = 0, b = 0) => {
      if (!window.phone) void invoke('window_action', { action, a: Number(a), b: Number(b) })
    }
  }
  // Windows serves custom protocols over http.
  window.coverBase = 'http://cover.localhost/'

  // While clicks pass through the window the page gets no mouse events, so Rust reports the pointer.
  window.__journalHover = (clientX, clientY) =>
    window.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY, bubbles: true }))

  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[target=_blank]')
    if (!link) return
    event.preventDefault()
    void invoke('open_web_page', { url: link.href })
  })
})()
