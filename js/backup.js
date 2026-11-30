import { STORES, getAll, replaceStores } from "./database.js";
import { TRANSACTION_TYPES, MAX_TRANSACTION_AMOUNT, CATEGORIES } from "./transactions.js";
import { todayISO, monthOf, isValidDate, isValidMonth, isPositiveInt } from "./utils.js";
import { prefs, applyAppearance, normalizeAppearance, DEFAULT_APPEARANCE } from "./ui.js";

const BACKUP_FORMAT = "mywallet-backup";
const BACKUP_VERSION = 1;

export async function exportData() {
    const [wallets, transactions, budgets] = await Promise.all([
        getAll(STORES.WALLETS),
        getAll(STORES.TRANSACTIONS),
        getAll(STORES.BUDGETS)
    ]);

    return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        appearance: normalizeAppearance(prefs.get("appearance", DEFAULT_APPEARANCE)),
        wallets,
        transactions,
        budgets
    };
}

export async function downloadBackup() {
    const data = await exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `mywallet-backup-${todayISO()}.json`;
    document.body.append(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readBackupFile(file) {
    try {
        return JSON.parse(await file.text());
    } catch {
        throw new Error("File không phải JSON hợp lệ.");
    }
}

// Kiểm tra kỹ TRƯỚC khi ghi để file hỏng/sai không làm hỏng dữ liệu hiện có
export function validateBackup(data) {
    if (!data || typeof data !== "object" || Array.isArray(data) || data.format !== BACKUP_FORMAT) {
        throw new Error("Đây không phải file sao lưu của MyWallet.");
    }

    if (!Number.isInteger(data.version) || data.version < 1) {
        throw new Error("Phiên bản file sao lưu không hợp lệ.");
    }

    if (data.version > BACKUP_VERSION) {
        throw new Error("File sao lưu thuộc phiên bản mới hơn, hãy cập nhật ứng dụng.");
    }

    if (data.appearance !== undefined) {
        if (!data.appearance || typeof data.appearance !== "object" || !["default", "custom"].includes(data.appearance.mode)) {
            throw new Error("Cấu hình giao diện trong file sao lưu không hợp lệ.");
        }
        for (const key of ["primary", "accent", "background"]) {
            if (typeof data.appearance[key] !== "string" || !/^#[\da-f]{6}$/i.test(data.appearance[key])) {
                throw new Error("Màu giao diện trong file sao lưu không hợp lệ.");
            }
        }
    }

    for (const key of ["wallets", "transactions", "budgets"]) {
        if (!Array.isArray(data[key])) {
            throw new Error(`Thiếu dữ liệu "${key}" trong file sao lưu.`);
        }
    }

    if (data.wallets.length === 0) {
        throw new Error("File sao lưu không có ví nào.");
    }

    const walletIds = new Set();

    data.wallets.forEach((w, i) => {
        const label = `Ví #${i + 1}`;

        if (!w || typeof w !== "object" || Array.isArray(w)) throw new Error(`${label}: dữ liệu không hợp lệ.`);
        if (typeof w.id !== "string" || !w.id) throw new Error(`${label}: thiếu id.`);
        if (walletIds.has(w.id)) throw new Error(`${label}: id ví bị trùng.`);
        if (typeof w.name !== "string" || !w.name.trim()) throw new Error(`${label}: thiếu tên.`);
        if (w.initialBalance !== undefined && (!Number.isSafeInteger(w.initialBalance) || w.initialBalance < 0)) {
            throw new Error(`${label}: số dư ban đầu không hợp lệ.`);
        }
        if (w.createdAt !== undefined && typeof w.createdAt !== "string") {
            throw new Error(`${label}: ngày tạo không hợp lệ.`);
        }

        walletIds.add(w.id);
    });

    const transactionIds = new Set();

    data.transactions.forEach((t, i) => {
        const label = `Giao dịch #${i + 1}`;

        if (!t || typeof t !== "object" || Array.isArray(t)) throw new Error(`${label}: dữ liệu không hợp lệ.`);
        if (typeof t.id !== "string" || !t.id) throw new Error(`${label}: thiếu id.`);
        if (transactionIds.has(t.id)) throw new Error(`${label}: id bị trùng.`);
        transactionIds.add(t.id);

        if (!TRANSACTION_TYPES.includes(t.type)) throw new Error(`${label}: loại không hợp lệ.`);
        if (!isPositiveInt(t.amount) || t.amount > MAX_TRANSACTION_AMOUNT) {
            throw new Error(`${label}: số tiền phải lớn hơn 0 và không vượt quá 100 tỷ đồng.`);
        }
        if (!isValidDate(t.date)) throw new Error(`${label}: ngày không hợp lệ.`);
        if (t.month !== undefined && t.month !== monthOf(t.date)) throw new Error(`${label}: tháng không khớp với ngày.`);
        if (t.note !== undefined && typeof t.note !== "string") throw new Error(`${label}: ghi chú không hợp lệ.`);
        if (t.createdAt !== undefined && typeof t.createdAt !== "string") throw new Error(`${label}: thời điểm tạo không hợp lệ.`);
        if (!walletIds.has(t.walletId)) throw new Error(`${label}: ví không tồn tại.`);

        if (t.type === "transfer") {
            if (typeof t.toWalletId !== "string" || !walletIds.has(t.toWalletId) || t.toWalletId === t.walletId) {
                throw new Error(`${label}: ví nhận không hợp lệ.`);
            }
        } else {
            if (t.toWalletId !== undefined && t.toWalletId !== null) {
                throw new Error(`${label}: chỉ giao dịch chuyển tiền mới có ví nhận.`);
            }
            if (!CATEGORIES[t.type].some(c => c.id === t.category)) {
                throw new Error(`${label}: danh mục không hợp lệ.`);
            }
        }
    });

    const budgetIds = new Set();
    data.budgets.forEach((b, i) => {
        const label = `Ngân sách #${i + 1}`;

        if (!b || typeof b !== "object" || Array.isArray(b)) throw new Error(`${label}: dữ liệu không hợp lệ.`);
        if (typeof b.id !== "string" || !b.id) throw new Error(`${label}: thiếu id.`);
        if (!isValidMonth(b.month)) throw new Error(`${label}: tháng không hợp lệ.`);
        if (!CATEGORIES.expense.some(c => c.id === b.category)) throw new Error(`${label}: danh mục không hợp lệ.`);
        if (!Number.isSafeInteger(b.limit) || b.limit < 0) throw new Error(`${label}: hạn mức không hợp lệ.`);
        if (b.id !== `${b.month}_${b.category}` || budgetIds.has(b.id)) {
            throw new Error(`${label}: mã ngân sách không hợp lệ hoặc bị trùng.`);
        }
        budgetIds.add(b.id);
    });
}

// Khôi phục: THAY THẾ toàn bộ dữ liệu hiện tại (nhớ hỏi xác nhận người dùng trước khi gọi)
export async function importData(data) {
    validateBackup(data);
    const importedAt = new Date().toISOString();

    await replaceStores({
        [STORES.WALLETS]: data.wallets.map(wallet => ({
            ...wallet,
            initialBalance: wallet.initialBalance ?? 0,
            createdAt: wallet.createdAt ?? importedAt
        })),
        [STORES.TRANSACTIONS]: data.transactions.map(transaction => ({
            ...transaction,
            month: transaction.month ?? monthOf(transaction.date),
            note: transaction.note ?? "",
            createdAt: transaction.createdAt ?? `${transaction.date}T00:00:00.000Z`
        })),
        [STORES.BUDGETS]: data.budgets
    });

    if (data.appearance) {
        const appearance = normalizeAppearance(data.appearance);
        prefs.set("appearance", appearance);
        applyAppearance(appearance);
    }
}
