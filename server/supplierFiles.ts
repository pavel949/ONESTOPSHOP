import {randomUUID} from 'node:crypto'
import {getApp} from 'firebase-admin/app'
import {getStorage} from 'firebase-admin/storage'
import firebaseConfig from '../firebase-applet-config.json'

export type FileStore = {
  save: (id: string, bytes: Buffer, contentType: string) => Promise<void>
  read: (id: string) => Promise<Buffer>
  remove: (id: string) => Promise<void>
  /** Copies one private photo to the public listing folder and returns its link. */
  publish: (id: string, contentType: string, folder: string) => Promise<string>
}

/** `supplier-files/` is closed by storage.rules: only this server reads it, for administrators. */
export function supplierBucket(): FileStore {
  const bucket = () => {
    if (process.env.FIRESTORE_EMULATOR_HOST && !process.env.FIREBASE_STORAGE_EMULATOR_HOST) throw Error('Storage emulator required')
    return getStorage(getApp('ledger')).bucket(firebaseConfig.storageBucket)
  }
  const path = (id: string) => 'supplier-files/' + id
  return {
    save: (id, bytes, contentType) => bucket().file(path(id)).save(bytes, {resumable: false, contentType}),
    read: async id => (await bucket().file(path(id)).download())[0],
    remove: async id => { await bucket().file(path(id)).delete({ignoreNotFound: true}) },
    async publish(id, contentType, folder) {
      const to = `listings/${folder}/${id}.${contentType === 'image/jpeg' ? 'jpg' : contentType.slice(6)}`, token = randomUUID()
      const [bytes] = await bucket().file(path(id)).download()
      await bucket().file(to).save(bytes, {resumable: false, contentType, metadata: {metadata: {firebaseStorageDownloadTokens: token}}})
      return `https://firebasestorage.googleapis.com/v0/b/${bucket().name}/o/${encodeURIComponent(to)}?alt=media&token=${token}`
    },
  }
}
