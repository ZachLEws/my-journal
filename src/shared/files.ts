// Opening one of these would run it, so the journal only shows it in its folder.
const PROGRAMS = new Set(
  ('app appref-ms application bash bat cmd com command cpl desktop dmg exe gadget hta inf iso img jar js jse lnk msc msi msp ' +
    'pif pkg pl ps1 psm1 py pyw rb reg scpt scr sh terminal tool url vbe vbs workflow wsf wsh zsh ' +
    'accde ade adp apk appinstaller appx appxbundle chm csh diagcab fileloc fish inetloc jnlp ksh library-ms mde mpkg ' +
    'msix msixbundle mst msu prefpane ps1xml psd1 pyz pyzw scf sct search-ms settingcontent-ms vb vbscript webloc ' +
    'website ws wsc xll').split(' ')
)

export function isProgram(path: string) {
  // Windows ignores trailing dots and spaces, so "run.exe. " is still a program.
  const name = path.replace(/[. ]+$/, '').toLowerCase()
  // "run.exe::$DATA" is Windows' other way of writing run.exe.
  return name.includes('::$') || PROGRAMS.has(name.slice(name.lastIndexOf('.') + 1))
}

export const fileName = (path: string) => path.split(/[\\/]/).pop() || path

/** An address the browser can open, or '' when it is not a web address. */
export function webAddress(text: string) {
  const trimmed = text.trim()
  if (!trimmed) return ''
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch {
    return ''
  }
}
