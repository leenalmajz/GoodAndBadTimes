import type { Id } from '../../convex/_generated/dataModel'
import { SEALED_TYPE, sealFile } from './seal'

/** Upload a file, locked on this phone first when there's a key to lock it with. */
export async function uploadFile(uploadUrl: string, file: Blob, type: string, publicKey: string | null): Promise<Id<'_storage'>> {
  const body = publicKey ? await sealFile(publicKey, file, type) : file
  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'Content-Type': publicKey ? SEALED_TYPE : type },
    body,
  })
  if (!res.ok) throw new Error('upload')
  return ((await res.json()) as { storageId: Id<'_storage'> }).storageId
}
