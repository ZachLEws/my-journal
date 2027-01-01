/** The journal is locked with the passphrase before it leaves the device. */

const ROUNDS = 600_000

export function toBase64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

const pipe = async (bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer())

export const newSalt = () => toBase64(crypto.getRandomValues(new Uint8Array(16)))

/** The key cannot be read back out, so it is safe to keep on the device. */
export async function deriveKey(passphrase: string, salt: string) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase.normalize()), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations: ROUNDS },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

export async function encrypt(key: CryptoKey, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const packed = await pipe(new TextEncoder().encode(text), new CompressionStream('gzip'))
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, packed)
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(locked)) }
}

/** Throws when the key is not the one that locked the data, or the data was altered. */
export async function decrypt(key: CryptoKey, iv: string, data: string) {
  const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv) }, key, fromBase64(data))
  return new TextDecoder().decode(await pipe(new Uint8Array(packed), new DecompressionStream('gzip')))
}

export async function hash(text: string) {
  return toBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))))
}
