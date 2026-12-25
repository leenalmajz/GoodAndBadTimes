/**
 * Locking private things on the phone, so the database only ever holds scrambled text and files.
 *
 * Everyone who turns it on has a key pair. Anyone can lock something for them with the public half; only the private
 * half opens it. The private half is stored on their phone, and on the server only wrapped with their code, which
 * the server never sees.
 *
 * One locked thing: a one-time public key (65 bytes), an IV (12 bytes), then AES-GCM. No browser-only parts here
 * except Blob and WebCrypto, so it can be checked outside the app.
 */
type Bytes = Uint8Array<ArrayBuffer>

const CURVE = { name: 'ECDH', namedCurve: 'P-256' } as const
const EPHEMERAL_BYTES = 65
const IV_BYTES = 12
const utf8 = (s: string): Bytes => new TextEncoder().encode(s)

const concat = (...parts: Bytes[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

export function toBase64(bytes: Bytes): string {
  let s = ''
  // In pieces: a long text would be too many arguments at once.
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
export const fromBase64 = (text: string): Bytes => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

/** No I, L, O or U, so it can't be misread. 24 letters of 5 bits each: far too many to guess. */
const CODE_LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const CODE_LENGTH = 24

/** A new code, like "7QK2-M9XD-…". */
export function newCode(): string {
  const letters = [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((b) => CODE_LETTERS[b % 32]).join('')
  return letters.match(/.{4}/g)!.join('-')
}

/** What someone typed, tidied up: spaces, dashes, small letters and look-alikes don't matter. Null if it can't be a code. */
export function cleanCode(typed: string): string | null {
  const letters = typed.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  return letters.length === CODE_LENGTH && [...letters].every((l) => CODE_LETTERS.includes(l)) ? letters : null
}

async function deriveKey(secret: Bytes, info: Bytes, use: KeyUsage): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey'])
  return await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    [use],
  )
}

const codeKey = (code: string, use: KeyUsage) => deriveKey(utf8(code), utf8('purple-corn code v1'), use)

const importPrivate = (pkcs8: Bytes) => crypto.subtle.importKey('pkcs8', pkcs8, CURVE, false, ['deriveBits'])

export type NewLock = { publicKey: string; wrapped: string; privateKey: CryptoKey }

/** A new key pair, with the private half wrapped by the code for the server. */
export async function createLock(code: string): Promise<NewLock> {
  const clean = cleanCode(code)
  if (!clean) throw new Error('Bad code')
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits'])
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await codeKey(clean, 'encrypt'), pkcs8),
  )
  return {
    publicKey: toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
    wrapped: toBase64(concat(iv, sealed)),
    // Kept on the phone in a form that can be used but not copied out.
    privateKey: await importPrivate(pkcs8),
  }
}

/** The private key, from the server's wrapped copy and the code. Null if the code doesn't fit. */
export async function unwrapLock(wrapped: string, code: string): Promise<CryptoKey | null> {
  const clean = cleanCode(code)
  if (!clean) return null
  const bytes = fromBase64(wrapped)
  try {
    const pkcs8 = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.subarray(0, IV_BYTES) },
      await codeKey(clean, 'decrypt'),
      bytes.subarray(IV_BYTES),
    )
    return await importPrivate(new Uint8Array(pkcs8))
  } catch {
    return null
  }
}

/** The one-time key both sides can work out: from the one-time pair and the receiver's pair. */
async function sharedKey(privateKey: CryptoKey, otherPublic: CryptoKey, ephemeral: Bytes, use: KeyUsage) {
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: otherPublic }, privateKey, 256)
  return await deriveKey(new Uint8Array(bits), concat(utf8('purple-corn seal v1'), ephemeral), use)
}

const importPublic = (raw: Bytes) => crypto.subtle.importKey('raw', raw, CURVE, true, [])

/** Lock bytes so only the owner of `publicKey` can open them. */
export async function sealBytes(publicKey: string, plain: Bytes): Promise<Bytes> {
  const once = await crypto.subtle.generateKey(CURVE, true, ['deriveBits'])
  const ephemeral = new Uint8Array(await crypto.subtle.exportKey('raw', once.publicKey))
  const key = await sharedKey(once.privateKey, await importPublic(fromBase64(publicKey)), ephemeral, 'encrypt')
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  return concat(ephemeral, iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)))
}

/** Open locked bytes with whichever of these keys fits. Throws when none does. */
export async function openBytes(privateKeys: CryptoKey[], sealed: Bytes): Promise<Bytes> {
  const ephemeral = sealed.slice(0, EPHEMERAL_BYTES)
  const iv = sealed.slice(EPHEMERAL_BYTES, EPHEMERAL_BYTES + IV_BYTES)
  const body = sealed.subarray(EPHEMERAL_BYTES + IV_BYTES)
  const once = await importPublic(ephemeral)
  for (const privateKey of privateKeys) {
    const key = await sharedKey(privateKey, once, ephemeral, 'decrypt')
    try {
      return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, body))
    } catch {
      // Locked for another key: try the next one.
    }
  }
  throw new Error('No key fits')
}

export const sealJson = async (publicKey: string, value: unknown) =>
  toBase64(await sealBytes(publicKey, utf8(JSON.stringify(value))))

export const openJson = async (privateKeys: CryptoKey[], sealed: string): Promise<unknown> =>
  JSON.parse(new TextDecoder().decode(await openBytes(privateKeys, fromBase64(sealed))))

/** A locked file. What kind of file it is (its type) is locked inside too. */
export async function sealFile(publicKey: string, file: Blob, type: string): Promise<Blob> {
  const kind = utf8(type.slice(0, 200))
  const plain = concat(new Uint8Array([kind.length]), kind, new Uint8Array(await file.arrayBuffer()))
  return new Blob([await sealBytes(publicKey, plain)], { type: SEALED_TYPE })
}

export async function openFile(privateKeys: CryptoKey[], sealed: ArrayBuffer): Promise<Blob> {
  const plain = await openBytes(privateKeys, new Uint8Array(sealed))
  const start = 1 + plain[0]
  return new Blob([plain.subarray(start)], { type: new TextDecoder().decode(plain.subarray(1, start)) })
}

/** The type every locked file is uploaded with. */
export const SEALED_TYPE = 'application/octet-stream'
