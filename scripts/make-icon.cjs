// Turns logo.svg into build/icon.png, the source of every app icon. Run: npm run icon
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const SIZE = 1024
const root = join(__dirname, '..')

app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false })
  await window.loadURL('about:blank')
  const svg = readFileSync(join(root, 'logo.svg')).toString('base64')
  // Drawn on a canvas so the size does not depend on the screen's zoom.
  const png = await window.webContents.executeJavaScript(`new Promise((done, fail) => {
    const image = new Image()
    image.onload = () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: ${SIZE}, height: ${SIZE} })
      canvas.getContext('2d').drawImage(image, 0, 0, ${SIZE}, ${SIZE})
      done(canvas.toDataURL('image/png').split(',')[1])
    }
    image.onerror = fail
    image.src = 'data:image/svg+xml;base64,${svg}'
  })`)
  writeFileSync(join(root, 'build', 'icon.png'), Buffer.from(png, 'base64'))
  app.quit()
})
