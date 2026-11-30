import {
    STORES,
    getAll,
    getById,
    getAllByIndex,
    insertItem,
    saveItem,
    runTransaction
} from "./database.js";
import { uid } from "./utils.js";

const MAX_NAME_LENGTH = 50;

export const WALLET_ICON_OPTIONS = [
    { id: "cash", icon: "banknote", labelKey: "wallet.type_cash" },
    { id: "momo", icon: "momo", labelKey: "wallet.type_momo" },
    { id: "bank", icon: "landmark", labelKey: "wallet.type_bank", optionLabelKey: "wallet.option_bank" },
    { id: "credit", icon: "creditCard", labelKey: "wallet.type_credit" },
    { id: "wallet", icon: "wallet", labelKey: "wallet.type_wallet", optionLabelKey: "wallet.option_ewallet" },
    { id: "savings", icon: "piggyBank", labelKey: "wallet.type_savings", optionLabelKey: "wallet.option_savings" },
    { id: "family", icon: "users", labelKey: "wallet.type_family" },
    { id: "investment", icon: "trendingUp", labelKey: "wallet.type_investment" }
];

const WALLET_ICON_IDS = new Set(WALLET_ICON_OPTIONS.map(option => option.id));
const WALLET_ICON_BY_ID = new Map(WALLET_ICON_OPTIONS.map(option => [option.id, option]));

export function walletIconFromName(name) {
    const normalized = String(name ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

    if (normalized.includes("momo")) return "momo";
    if (normalized.includes("ngan hang") || normalized.includes("bank")) return "bank";
    if (normalized.includes("tien mat") || normalized.includes("cash")) return "cash";
    if (/\bthe\b/.test(normalized) || normalized.includes("card")) return "credit";
    if (normalized.includes("tiet kiem") || /\bsavings?\b/.test(normalized)) return "savings";
    if (normalized.includes("quy gia dinh") || /\bfamily\b/.test(normalized)) return "family";
    if (normalized.includes("dau tu") || /\binvest(?:ment|ing)?\b/.test(normalized)) return "investment";

    return "wallet";
}

export function getWalletIconInfo(wallet) {
    const id = WALLET_ICON_IDS.has(wallet?.icon) ? wallet.icon : walletIconFromName(wallet?.name);

    return WALLET_ICON_BY_ID.get(id);
}

function assertWalletIcon(icon) {
    if (!WALLET_ICON_IDS.has(icon)) {
        throw new Error("Biểu tượng ví không hợp lệ.");
    }

    return icon;
}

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

    return wallets.sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));
}

export async function addWallet(name, initialBalance = 0, icon = walletIconFromName(name)) {
    const fields = cleanFields(name, initialBalance);
    const wallets = await getAll(STORES.WALLETS);

    assertUniqueName(wallets, fields.name);

    const walletIds = new Set(wallets.map(wallet => wallet.id));

    for (let attempt = 0; attempt < 5; attempt++) {
        const id = `wallet_${uid()}`;
        if (walletIds.has(id)) continue;

        const wallet = {
            id,
            ...fields,
            icon: assertWalletIcon(icon),
            createdAt: new Date().toISOString()
        };

        try {
            return await insertItem(STORES.WALLETS, wallet);
        } catch (error) {
            if (error?.name !== "ConstraintError") throw error;
            walletIds.add(id);
        }
    }

    throw new Error("Không thể tạo mã ví duy nhất. Vui lòng thử lại.");
}

export async function updateWallet(id, changes) {
    const existing = await getById(STORES.WALLETS, id);

    if (!existing) throw new Error("Không tìm thấy ví.");

    const fields = cleanFields(
        changes.name ?? existing.name,
        changes.initialBalance ?? existing.initialBalance
    );
    const icon = changes.icon === undefined ? existing.icon : assertWalletIcon(changes.icon);
    const wallets = await getAll(STORES.WALLETS);

    assertUniqueName(wallets, fields.name, id);

    const wallet = {
        ...existing,
        ...fields,
        ...(icon === undefined ? {} : { icon }),
        updatedAt: new Date().toISOString()
    };

    await saveItem(STORES.WALLETS, wallet);

    return wallet;
}

export async function getWalletTransactions(id) {
    const query = IDBKeyRange.only(id);
    const [outgoing, incoming] = await Promise.all([
        getAllByIndex(STORES.TRANSACTIONS, "walletId", query),
        getAllByIndex(STORES.TRANSACTIONS, "toWalletId", query)
    ]);

    return [...new Map([...outgoing, ...incoming].map(transaction => [transaction.id, transaction])).values()];
}

function appendDeletedWalletNote(note) {
    const label = "[Chuyển từ ví đã xóa]";
    const existing = String(note ?? "").trimEnd();
    const separator = existing ? " " : "";
    const available = 200 - label.length - separator.length;
    const prefix = existing.slice(0, available).trimEnd();

    return `${prefix}${prefix ? " " : ""}${label}`;
}

function moveTransaction(transaction, deletedWalletId, targetWalletId) {
    const moved = {
        ...transaction,
        note: appendDeletedWalletNote(transaction.note)
    };
    const sourceDeleted = transaction.walletId === deletedWalletId;
    const destinationDeleted = transaction.toWalletId === deletedWalletId;
    let convertedTransfer = false;

    if (transaction.type === "transfer") {
        if (sourceDeleted && destinationDeleted) {
            throw new Error("Không thể chuyển giao dịch có cùng ví gửi và ví nhận.");
        }

        const remainingWalletId = sourceDeleted ? transaction.toWalletId : transaction.walletId;

        if (remainingWalletId === targetWalletId) {
            moved.type = sourceDeleted ? "income" : "expense";
            moved.walletId = targetWalletId;
            moved.category = sourceDeleted ? "other_income" : "other_expense";
            delete moved.toWalletId;
            convertedTransfer = true;
        } else if (sourceDeleted) {
            moved.walletId = targetWalletId;
        } else if (destinationDeleted) {
            moved.toWalletId = targetWalletId;
        }
    } else {
        if (sourceDeleted) moved.walletId = targetWalletId;
        if (destinationDeleted) moved.toWalletId = targetWalletId;
    }

    return { transaction: moved, convertedTransfer };
}

export async function removeWallet(id, {
    transactionAction,
    targetWalletId,
    expectedTransactionIds
} = {}) {
    const result = { transactionCount: 0, convertedTransfers: 0 };

    await runTransaction(
        [STORES.WALLETS, STORES.TRANSACTIONS],
        "readwrite",
        (tx, abort) => {
            const walletStore = tx.objectStore(STORES.WALLETS);
            const transactionStore = tx.objectStore(STORES.TRANSACTIONS);
            const requests = [
                walletStore.getAll(),
                transactionStore.index("walletId").getAll(IDBKeyRange.only(id)),
                transactionStore.index("toWalletId").getAll(IDBKeyRange.only(id))
            ];
            const results = [];
            let remainingRequests = requests.length;

            const applyRemoval = () => {
                if (--remainingRequests > 0) return;

                try {
                    const wallets = results[0];
                    const relatedTransactions = [
                        ...new Map([...results[1], ...results[2]].map(transaction => [transaction.id, transaction])).values()
                    ];

                    if (!wallets.some(wallet => wallet.id === id)) {
                        throw new Error("Không tìm thấy ví.");
                    }

                    if (wallets.length <= 1) {
                        throw new Error("Cần giữ lại ít nhất 1 ví");
                    }

                    if (expectedTransactionIds) {
                        const expectedIds = new Set(expectedTransactionIds);
                        const currentIds = new Set(relatedTransactions.map(transaction => transaction.id));

                        if (expectedIds.size !== currentIds.size || [...expectedIds].some(transactionId => !currentIds.has(transactionId))) {
                            throw new Error("Giao dịch của ví vừa thay đổi. Hãy xác nhận lại trước khi xóa.");
                        }
                    }

                    if (
                        relatedTransactions.length &&
                        transactionAction !== "delete" &&
                        transactionAction !== "move"
                    ) {
                        throw new Error("Hãy chọn cách xử lý giao dịch trước khi xóa ví.");
                    }

                    if (transactionAction === "move") {
                        if (!targetWalletId || targetWalletId === id || !wallets.some(wallet => wallet.id === targetWalletId)) {
                            throw new Error("Ví nhận giao dịch không hợp lệ.");
                        }

                        for (const transaction of relatedTransactions) {
                            const { transaction: moved, convertedTransfer } = moveTransaction(transaction, id, targetWalletId);
                            transactionStore.put(moved);
                            if (convertedTransfer) result.convertedTransfers += 1;
                        }
                    } else if (transactionAction === "delete") {
                        for (const transaction of relatedTransactions) {
                            transactionStore.delete(transaction.id);
                        }
                    }

                    result.transactionCount = relatedTransactions.length;
                    walletStore.delete(id);
                } catch (error) {
                    abort(error);
                }
            };

            requests.forEach((request, index) => {
                request.onsuccess = () => {
                    results[index] = request.result;
                    applyRemoval();
                };
                request.onerror = () => abort(request.error || new Error("Không thể đọc dữ liệu ví."));
            });
        }
    );

    return result;
}

/**
 * Hàm thuần (không đọc DB) tính số dư của mọi ví trong MỘT lần duyệt.
 * Thu nhập: +, Chi tiêu: -, Chuyển tiền: trừ ví nguồn, cộng ví đích.
 */
export function calculateBalances(wallets, transactions) {
    const balances = new Map(wallets.map(wallet => {
        const initialBalance = wallet.initialBalance ?? 0;
        if (!Number.isSafeInteger(initialBalance) || initialBalance < 0) {
            throw new Error("Số dư ban đầu của ví không hợp lệ.");
        }

        return [wallet.id, initialBalance];
    }));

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
    const snapshot = await getWalletSnapshot();

    return snapshot.balances;
}

export async function getWalletSnapshot() {
    let wallets;
    let transactions;

    await runTransaction([STORES.WALLETS, STORES.TRANSACTIONS], "readonly", tx => {
        const walletRequest = tx.objectStore(STORES.WALLETS).getAll();
        const transactionRequest = tx.objectStore(STORES.TRANSACTIONS).getAll();

        walletRequest.onsuccess = () => { wallets = walletRequest.result; };
        transactionRequest.onsuccess = () => { transactions = transactionRequest.result; };
    });

    wallets.sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));
    return { wallets, transactions, balances: calculateBalances(wallets, transactions) };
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
