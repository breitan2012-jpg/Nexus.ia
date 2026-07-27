/* ============================================================
   NEXUS — capa de almacenamiento (IndexedDB)
   Guarda cada chat completo (mensajes + adjuntos en base64).
   Los chats "temporales" nunca pasan por aquí.
   ============================================================ */
const NexusDB = (() => {
  const DB_NAME = 'nexus-db';
  const DB_VERSION = 1;
  const STORE = 'chats';
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function getAllChats() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => {
        const chats = req.result || [];
        chats.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(chats);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function putChat(chat) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(chat);
      tx.oncomplete = () => resolve(chat);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function deleteChat(id) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function clearAll() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  return { getAllChats, putChat, deleteChat, clearAll };
})();
