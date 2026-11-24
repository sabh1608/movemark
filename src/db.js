// Minimal IndexedDB wrapper. Everything stays on the device — no server, no account.
const DB_NAME = 'movemark';
const DB_VERSION = 1;
let dbPromise;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('properties', { keyPath: 'id' });
      const rooms = db.createObjectStore('rooms', { keyPath: 'id' });
      rooms.createIndex('propertyId', 'propertyId');
      const photos = db.createObjectStore('photos', { keyPath: 'id' });
      photos.createIndex('propertyId', 'propertyId');
      photos.createIndex('roomId', 'roomId');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        const result = fn(s);
        t.oncomplete = () => resolve(result && 'result' in result ? result.result : result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      })
  );
}

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export const put = (store, value) => tx(store, 'readwrite', (s) => s.put(value)).then(() => value);
export const get = (store, id) => tx(store, 'readonly', (s) => s.get(id));
export const del = (store, id) => tx(store, 'readwrite', (s) => s.delete(id));
export const all = (store) => tx(store, 'readonly', (s) => s.getAll());
export const byIndex = (store, index, key) => tx(store, 'readonly', (s) => s.index(index).getAll(key));

export async function deleteProperty(propertyId) {
  const [rooms, photos] = await Promise.all([
    byIndex('rooms', 'propertyId', propertyId),
    byIndex('photos', 'propertyId', propertyId),
  ]);
  await Promise.all([
    ...rooms.map((r) => del('rooms', r.id)),
    ...photos.map((p) => del('photos', p.id)),
    del('properties', propertyId),
  ]);
}

export async function deleteRoom(roomId) {
  const photos = await byIndex('photos', 'roomId', roomId);
  await Promise.all([...photos.map((p) => del('photos', p.id)), del('rooms', roomId)]);
}
