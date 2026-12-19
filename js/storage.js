/**
 * Offline-first Draft Persistence via IndexedDB (stores project JSON + binary blobs
 * for main audio, logo PNG, optional SFX, and uploaded Mushaf page images per scene)
 * with localStorage JSON backup.
 */

const DB_NAME = 'uswah-quran-linguistics-db';
const DB_VERSION = 1;
const STORE_NAME = 'drafts';
const DRAFT_KEY = 'latest-draft';
const LS_FALLBACK_KEY = 'uswah-quran-linguistics-meta-v1';

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * @param {object} project
 * @param {object} assets - { mainAudioBlob, mainAudioName, logoBlob, sfxBlob, sfxName, mushafBlobsObj }
 */
export async function saveDraft(project, assets = {}) {
  const payload = {
    savedAt: Date.now(),
    project: structuredClone(project),
    assets: {
      mainAudioBlob: assets.mainAudioBlob || null,
      mainAudioName: assets.mainAudioName || '',
      logoBlob: assets.logoBlob || null,
      sfxBlob: assets.sfxBlob || null,
      sfxName: assets.sfxName || '',
      mushafBlobsObj: assets.mushafBlobsObj || {}
    }
  };

  try {
    localStorage.setItem(
      LS_FALLBACK_KEY,
      JSON.stringify({ savedAt: payload.savedAt, project: payload.project })
    );
  } catch {
    // ignore quota issues on fallback
  }

  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, DRAFT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return { ok: true, storage: 'indexeddb', savedAt: payload.savedAt };
  } catch {
    return { ok: true, storage: 'localstorage', savedAt: payload.savedAt };
  }
}

export async function loadDraft() {
  try {
    const db = await openDB();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(DRAFT_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record && record.project) {
      return record;
    }
  } catch {
    // fall through
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.project) {
      return {
        savedAt: parsed.savedAt || Date.now(),
        project: parsed.project,
        assets: {}
      };
    }
  } catch {
    return null;
  }

  return null;
}
