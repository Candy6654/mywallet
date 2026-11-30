import { isValidDate, monthOf } from "./utils.js";

export const DB_NAME = "MyWalletDB";
export const DB_VERSION = 2;

export const STORES = {
    WALLETS: "wallets",
    TRANSACTIONS: "transactions",
    BUDGETS: "budgets"
};

// Lưu Promise (không lưu instance) để nhiều nơi gọi cùng lúc vẫn chỉ mở DB một lần.
let dbPromise = null;

export function openDatabase() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = event => {
            const db = request.result;

            // Mỗi lần nâng DB_VERSION, thêm một khối "if (event.oldVersion < N)" mới
            // để người dùng cũ được nâng cấp mà không mất dữ liệu.
            if (event.oldVersion < 1) {
                db.createObjectStore(STORES.WALLETS, { keyPath: "id" });

                const transactions = db.createObjectStore(STORES.TRANSACTIONS, {
                    keyPath: "id"
                });
                transactions.createIndex("date", "date");
                transactions.createIndex("month", "month");
                transactions.createIndex("walletId", "walletId");
                transactions.createIndex("toWalletId", "toWalletId");
                transactions.createIndex("type", "type");

                const budgets = db.createObjectStore(STORES.BUDGETS, {
                    keyPath: "id"
                });
                budgets.createIndex("month", "month");
            }

            if (event.oldVersion < 2) {
                const transactions = request.transaction.objectStore(STORES.TRANSACTIONS);
                const cursorRequest = transactions.openCursor();

                cursorRequest.onsuccess = () => {
                    const cursor = cursorRequest.result;
                    if (!cursor) return;

                    const transaction = cursor.value;
                    let changed = false;

                    if (isValidDate(transaction.date)) {
                        const month = monthOf(transaction.date);
                        if (transaction.month !== month) {
                            transaction.month = month;
                            changed = true;
                        }
                        if (typeof transaction.createdAt !== "string" || !transaction.createdAt) {
                            transaction.createdAt = `${transaction.date}T00:00:00.000Z`;
                            changed = true;
                        }
                    }

                    if (typeof transaction.note !== "string") {
                        transaction.note = "";
                        changed = true;
                    }

                    if (changed) cursor.update(transaction);
                    cursor.continue();
                };
            }
        };

        request.onsuccess = () => {
            const db = request.result;

            db.onversionchange = () => {
                db.close();
                dbPromise = null;
            };

            resolve(db);
        };

        request.onerror = () => {
            dbPromise = null;
            reject(request.error);
        };

        // Chỉ là cảnh báo tạm thời (tab khác đang giữ kết nối cũ).
        // Khi tab kia đóng, onsuccess vẫn được gọi, nên KHÔNG reject ở đây.
        request.onblocked = () => {
            console.warn("Cơ sở dữ liệu đang bị chặn bởi một tab khác. Hãy đóng các tab MyWallet khác.");
        };
    });

    return dbPromise;
}

/**
 * Chạy một transaction. `work(tx, abort)` thực hiện các thao tác và có thể trả về một request;
 * `abort(error)` dùng trong callback bất đồng bộ để hủy transaction và trả lỗi cụ thể.
 * Kết quả của request (nếu có) được trả về sau khi transaction hoàn tất.
 */
export async function runTransaction(storeNames, mode, work) {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        let tx;
        let request;
        let transactionError = null;

        try {
            tx = db.transaction(storeNames, mode);
        } catch (error) {
            dbPromise = null; // kết nối có thể đã bị đóng, lần sau mở lại
            reject(error);
            return;
        }

        const abort = error => {
            if (transactionError) return;
            transactionError = error;

            try {
                tx.abort();
            } catch {
                reject(error);
            }
        };

        tx.oncomplete = () => resolve(request ? request.result : undefined);
        tx.onerror = () => reject(transactionError || tx.error);
        tx.onabort = () => reject(transactionError || tx.error || new Error("Giao dịch cơ sở dữ liệu bị hủy."));

        try {
            request = work(tx, abort);
        } catch (error) {
            abort(error);
        }
    });
}

export function getAll(storeName) {
    return runTransaction(storeName, "readonly", tx =>
        tx.objectStore(storeName).getAll()
    );
}

export function getById(storeName, id) {
    return runTransaction(storeName, "readonly", tx =>
        tx.objectStore(storeName).get(id)
    );
}

// Truy vấn theo index, ví dụ: getAllByIndex("transactions", "month", IDBKeyRange.only("2026-11"))
export function getAllByIndex(storeName, indexName, query) {
    return runTransaction(storeName, "readonly", tx =>
        tx.objectStore(storeName).index(indexName).getAll(query)
    );
}

export function countByIndex(storeName, indexName, query) {
    return runTransaction(storeName, "readonly", tx =>
        tx.objectStore(storeName).index(indexName).count(query)
    );
}

export async function saveItem(storeName, item) {
    await runTransaction(storeName, "readwrite", tx =>
        tx.objectStore(storeName).put(item)
    );

    return item;
}

export async function insertItem(storeName, item) {
    await runTransaction(storeName, "readwrite", tx =>
        tx.objectStore(storeName).add(item)
    );

    return item;
}

export async function deleteItem(storeName, id) {
    await runTransaction(storeName, "readwrite", tx =>
        tx.objectStore(storeName).delete(id)
    );

    return true;
}

export async function clearStore(storeName) {
    await runTransaction(storeName, "readwrite", tx =>
        tx.objectStore(storeName).clear()
    );

    return true;
}

// Thay toàn bộ dữ liệu trong MỘT transaction: hoặc thành công hết, hoặc giữ nguyên dữ liệu cũ.
// data = { wallets: [...], transactions: [...], budgets: [...] }
export async function replaceStores(data) {
    const names = Object.values(STORES);

    await runTransaction(names, "readwrite", tx => {
        for (const name of names) {
            const store = tx.objectStore(name);

            store.clear();

            for (const item of data[name] ?? []) {
                store.put(item);
            }
        }
    });

    return true;
}
