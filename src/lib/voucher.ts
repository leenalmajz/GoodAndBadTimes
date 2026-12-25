import type { Id } from '../../convex/_generated/dataModel'

/** The voucher someone picked: a PDF, or a picture (with a preview). */
export type VoucherFile = { blob: Blob; kind: 'pdf' | 'image'; name: string; url?: string }

/** Upload a voucher file; returns its storage id. */
export async function uploadVoucher(file: VoucherFile, uploadUrl: string): Promise<Id<'_storage'>> {
  const type = file.kind === 'pdf' ? 'application/pdf' : 'image/jpeg'
  const res = await fetch(uploadUrl, { method: 'POST', headers: { 'Content-Type': type }, body: file.blob })
  if (!res.ok) throw new Error('upload')
  return ((await res.json()) as { storageId: Id<'_storage'> }).storageId
}
