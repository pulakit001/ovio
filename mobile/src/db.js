// Phone storage.
//
// The desktop stores its library in userData/library/*.json through the main
// process. A phone browser has no file system, and localStorage is small and
// easy to lose, so the mobile build keeps recordings in IndexedDB. Minutes of
// transcript are text — a few kilobytes each — so one store is enough.

const DB_NAME = "ovio-mobile";
const DB_VERSION = 1;
const STORE = "recordings";

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser has no local database, so recordings cannot be saved."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function run(mode, work) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        let result;
        try {
          result = work(store);
        } catch (error) {
          reject(error);
          return;
        }
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      })
  );
}

export async function listRecordings() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () =>
      resolve((request.result || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
    request.onerror = () => reject(request.error);
  });
}

export async function getRecording(id) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

export function saveRecording(recording) {
  return run("readwrite", (store) => {
    store.put(recording);
    return recording;
  });
}

export function deleteRecording(id) {
  return run("readwrite", (store) => {
    store.delete(id);
    return id;
  });
}

export function clearRecordings() {
  return run("readwrite", (store) => {
    store.clear();
    return true;
  });
}

export function newId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `r-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
