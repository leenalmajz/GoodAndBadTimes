import { openJson, sealJson } from './seal'
import { uploadFile } from './upload'

/** Lock a file that was saved before the lock: fetch it, lock it, upload the locked one. */
export async function lockFile(url: string, uploadUrl: string, publicKey: string) {
  const res = await fetch(url)
  if (!res.ok) throw new Error('download')
  const file = await res.blob()
  return await uploadFile(uploadUrl, file, file.type, publicKey)
}

/** Lock some text, and make sure this phone can open it again before the readable one is replaced. */
export async function lockText(value: object, publicKey: string, keys: CryptoKey[]) {
  const sealed = await sealJson(publicKey, value)
  if (JSON.stringify(await openJson(keys, sealed)) !== JSON.stringify(value)) throw new Error('lock')
  return sealed
}
