// Storage belongs to the standalone host, never the renderer or a DSPACE save.
// One transaction atomically commits both state and the immutable request receipt.
const clone = value => structuredClone(value);
// Only a genuinely absent key is a fresh session. A present nullish value is
// incompatible persisted data, never permission to erase replay protection.
function currentRecord(present,value) {
  if(!present)return null;
  if(value===null||value===undefined)throw Error('Incompatible or corrupt standalone host record; no reset performed');
  return value;
}

export function createMemoryQuestStore(seed = new Map()) {
  const sessions = new Map([...seed].map(([key, value]) => [key, clone(value)]));
  let tail = Promise.resolve();
  const serialize = fn => {
    const result = tail.then(fn);
    tail = result.catch(() => {});
    return result;
  };
  return {
    read: session => serialize(() => clone(currentRecord(sessions.has(session),sessions.get(session)))),
    transact: (session, mutate) => serialize(() => {
      const { record, result } = mutate(clone(currentRecord(sessions.has(session),sessions.get(session))));
      if (record !== undefined) sessions.set(session, clone(record));
      return clone(result);
    }),
    // Test-only export of this synthetic store; not a DSPACE import/export format.
    checkpoint: () => serialize(() => clone(sessions))
  };
}

// Separate IndexedDB namespace for standalone synthetic sessions only. No ambient
// account, network, DSPACE store, localStorage, or renderer state is consulted.
export function createIndexedDbQuestStore({ indexedDB = globalThis.indexedDB, database = 'world-standalone-host-v1' } = {}) {
  if (!indexedDB || typeof indexedDB.open !== 'function' || !/^world-standalone-host-v1(?:-[a-zA-Z0-9_-]+)?$/.test(database)) {
    throw Error('Standalone host storage unavailable or namespace incompatible');
  }
  const opened = new Promise((resolve, reject) => {
    let blocked=false;
    const req = indexedDB.open(database, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('sessions');
    req.onsuccess = () => {
      const db = req.result;
      if(blocked){db.close();return;}
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(Error('Standalone host storage open failed'));
    req.onblocked = () => {blocked=true;reject(Error('Standalone host storage upgrade blocked'));};
  });
  async function transaction(session, mode, mutate) {
    const db = await opened;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('sessions', mode);
      const store = tx.objectStore('sessions');
      const key = store.getKey(session); // Request key presence before value in the same transaction.
      const request = store.get(session);
      let result, error;
      request.onsuccess = () => {
        try {
          const current = currentRecord(key.result!==undefined,request.result);
          if (mode === 'readonly') result = current;
          else {
            const next = mutate(current);
            result = next.result;
            if (next.record !== undefined) store.put(next.record, session);
          }
        } catch (failure) {
          error = failure;
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(error ?? Error('Standalone host storage transaction aborted'));
      tx.onerror = () => {}; // onabort owns the single rejection.
    });
  }
  return {
    read: session => transaction(session, 'readonly'),
    transact: (session, mutate) => transaction(session, 'readwrite', mutate),
    close: async () => (await opened).close()
  };
}
