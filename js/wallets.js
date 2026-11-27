import {
    STORES,
    getAll,
    getById,
    saveItem,
    deleteItem,
    countByIndex
} from "./database.js";
import { uid } from "./utils.js";

const MAX_NAME_LENGTH = 50;

function cleanFields(name, initialBalance) {
    if (typeof name !== "string" || !name.trim()) {
        throw new Error("Tên ví không được để trống.");
    }

    const cleanName = name.trim();

    if (cleanName.length > MAX_NAME_LENGTH) {
        throw new Error(`Tên ví tối đa ${MAX_NAME_LENGTH} ký tự.`);
    }

    const balance = Number(initialBalance);

    if (!Number.isSafeInteger(balance) || balance < 0) {
        throw new Error("Số dư ban đầu không hợp lệ.");
    }

    return { name: cleanName, initialBalance: balance };
}

function assertUniqueName(wallets, name, ignoreId = null) {
    const duplicated = wallets.some(
        w => w.id !== ignoreId && w.name.toLowerCase() === name.toLowerCase()
    );

    if (duplicated) throw new Error("Đã có ví trùng tên.");
}

export async function getWallets() {
    const wallets = await getAll(STORES.WALLETS);

    return wallets.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function addWallet(name, initialBalance = 0) {
    const fields = cleanFields(name, initialBalance);
    const wallets = await getAll(STORES.WALLETS);

    assertUniqueName(wallets, fields.name);

    const wallet = {
        id: uid(),
        ...fields,
        createdAt: new Date().toISOString()
    };

    await saveItem(STORES.WALLETS, wallet);

    return wallet;
}

export async function updateWallet(id, changes) {
    const existing = await getById(STORES.WALLETS, id);

    if (!existing) throw new Error("Không tìm thấy ví.");

    const fields = cleanFields(
        changes.name ?? existing.name,
        changes.initialBalance ?? existing.initialBalance
    );
    const wallets = await getAll(STORES.WALLETS);

    assertUniqueName(wallets, fields.name, id);

    const wallet = { ...existing, ...fields, updatedAt: new Date().toISOString() };

    await saveItem(STORES.WALLETS, wallet);

    return wallet;
}

export async function removeWallet(id) {
    const wallets = await getAll(STORES.WALLETS);

    if (wallets.length <= 1) {
        throw new Error("Bạn phải giữ lại ít nhất một ví.");
    }

    // Dùng index để đếm, không cần tải toàn bộ giao dịch (ví là nguồn hoặc đích chuyển tiền đều tính)
    const used =
        await countByIndex(STORES.TRANSACTIONS, "walletId", id) +
        await countByIndex(STORES.TRANSACTIONS, "toWalletId", id);

    if (used > 0) {
        throw new Error("Ví đang có giao dịch. Hãy xử lý giao dịch trước khi xóa ví.");
    }

    await deleteItem(STORES.WALLETS, id);
}

/**
 * Hàm thuần (không đọc DB) tính số dư của mọi ví trong MỘT lần duyệt.
 * Thu nhập: +, Chi tiêu: -, Chuyển tiền: trừ ví nguồn, cộng ví đích.
 */
export function calculateBalances(wallets, transactions) {
    const balances = new Map(wallets.map(w => [w.id, w.initialBalance]));

    const change = (walletId, delta) => {
        if (balances.has(walletId)) {
            balances.set(walletId, balances.get(walletId) + delta);
        }
    };

    for (const t of transactions) {
        if (t.type === "income") {
            change(t.walletId, t.amount);
        } else if (t.type === "expense") {
            change(t.walletId, -t.amount);
        } else if (t.type === "transfer") {
            change(t.walletId, -t.amount);
            change(t.toWalletId, t.amount);
        }
    }

    return balances;
}

// Trả về Map<walletId, số dư>
export async function getAllBalances() {
    const [wallets, transactions] = await Promise.all([
        getAll(STORES.WALLETS),
        getAll(STORES.TRANSACTIONS)
    ]);

    return calculateBalances(wallets, transactions);
}

export async function getWalletBalance(walletId) {
    const balances = await getAllBalances();

    return balances.get(walletId) ?? 0;
}

export async function getTotalBalance() {
    const balances = await getAllBalances();

    let total = 0;
    for (const value of balances.values()) total += value;

    return total;
}
