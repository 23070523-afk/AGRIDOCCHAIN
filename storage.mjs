const storage = new Promise((resolve, reject) => {
  const request = indexedDB.open('agridocchain', 2);
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains('bills')) {
      request.result.createObjectStore('bills', { keyPath: 'code' });
    }
    if (!request.result.objectStoreNames.contains('audit')) {
      request.result.createObjectStore('audit', { autoIncrement: true });
    }
  };
  request.onsuccess = () => {
    const database = request.result;
    database.onversionchange = () => database.close();
    resolve(database);
  };
  request.onblocked = () => reject(new Error('Hãy đóng các tab AgriDocChain cũ rồi tải lại.'));
  request.onerror = () => reject(request.error);
});

export async function listBills() {
  const database = await storage;
  return new Promise((resolve, reject) => {
    const request = database.transaction('bills').objectStore('bills').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getBill(code) {
  const database = await storage;
  return new Promise((resolve, reject) => {
    const request = database.transaction('bills').objectStore('bills').get(code);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}

export async function addBill(record) {
  const database = await storage;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('bills', 'readwrite');
    const request = transaction.objectStore('bills').add(record);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(request.error?.name === 'ConstraintError'
      ? new Error('Mã vận đơn đã tồn tại.') : transaction.error);
  });
}

export async function updateBill(code, update) {
  const database = await storage;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('bills', 'readwrite');
    const store = transaction.objectStore('bills');
    const request = store.get(code);
    let failure;
    request.onsuccess = () => {
      try {
        const current = request.result;
        if (!current) throw new Error('Không tìm thấy vận đơn.');
        const next = update(current);
        if (current.status !== 'draft') {
          if (next.code !== current.code || next.hash !== current.hash) {
            throw new Error('Không được phép chỉnh sửa mã vận đơn hoặc mã băm SHA-256 đã đăng ký.');
          }
          if (current.cid && next.cid !== current.cid) {
            throw new Error('Không được phép chỉnh sửa IPFS CID đã đăng ký.');
          }
        }
        store.put(next);
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(failure || transaction.error);
  });
}

function generateEventId() {
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 4).toUpperCase()
    : Math.random().toString(36).slice(2, 6).toUpperCase();
  return `EVT-${ts}-${rand}`;
}

export async function auditEvent(event) {
  const database = await storage;
  const entry = {
    eventId: event.eventId ?? generateEventId(),
    at: event.at ?? new Date().toISOString(),
    result: event.result ?? 'Thành công',
    ...event
  };
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('audit', 'readwrite');
    transaction.objectStore('audit').add(entry);
    transaction.oncomplete = () => resolve(entry);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function listAudit() {
  const database = await storage;
  return new Promise((resolve, reject) => {
    const request = database.transaction('audit').objectStore('audit').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
