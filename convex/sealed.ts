import type { Id } from './_generated/dataModel'
import type { MutationCtx } from './_generated/server'

/** Things locked on the phone (src/lib/seal.ts) arrive as this type; what they really are is locked inside. */
export const SEALED_TYPE = 'application/octet-stream'
/** What locking adds to a file, with room to spare. */
const SEALED_EXTRA_BYTES = 1024

/** Locked text can't be read here, so only its length is checked: 4 bytes a letter, as base64, plus the lock. */
export function checkSealed(sealed: string, maxLetters: number) {
  if (sealed.length < 100 || sealed.length > Math.ceil((maxLetters * 4 * 4) / 3) + 4000 || !/^[A-Za-z0-9+/]+=*$/.test(sealed)) {
    throw new Error('That could not be saved')
  }
}

/** Whether an uploaded file is a locked one of a fitting size. */
export async function isSealedFile(ctx: MutationCtx, id: Id<'_storage'>, maxBytes: number) {
  const file = await ctx.db.system.get('_storage', id)
  return file !== null && file.contentType === SEALED_TYPE && file.size <= maxBytes + SEALED_EXTRA_BYTES
}
