
const DB_NAME = 'WebAnimateDB'
const STORE_NAME = 'videos'
const DB_VERSION = 1

export interface StoredVideo {
    id: string
    blob: Blob
    mimeType: string
    timestamp: number
}

export const initDB = (): Promise<IDBDatabase> => {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION)

        request.onerror = () => reject(request.error)
        request.onsuccess = () => resolve(request.result)

        request.onupgradeneeded = (event) => {
            const db = (event.target as IDBOpenDBRequest).result
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id' })
            }
        }
    })
}

export const saveVideo = async (blob: Blob, mimeType: string): Promise<void> => {
    const db = await initDB()
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite')
        const store = transaction.objectStore(STORE_NAME)
        const request = store.put({
            id: 'current-draft',
            blob,
            mimeType,
            timestamp: Date.now()
        })

        request.onerror = () => reject(request.error)
        request.onsuccess = () => resolve()
    })
}

export const getVideo = async (): Promise<StoredVideo | null> => {
    const db = await initDB()
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readonly')
        const store = transaction.objectStore(STORE_NAME)
        const request = store.get('current-draft')

        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
            resolve(request.result as StoredVideo || null)
        }
    })
}
