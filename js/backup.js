import { STORES, getAll, replaceStores } from "./database.js";
import { TRANSACTION_TYPES, CATEGORIES } from "./transactions.js";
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
    if (!data || data.format !== BACKUP_FORMAT) {
        throw new Error("Đây không phải file sao lưu của MyWallet.");
    }

    if (!Number.isInteger(data.version) || data.version > BACKUP_VERSION) {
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

        if (typeof w.id !== "string" || !w.id) throw new Error(`${label}: thiếu id.`);
        if (typeof w.name !== "string" || !w.name.trim()) throw new Error(`${label}: thiếu tên.`);
        if (!Number.isSafeInteger(w.initialBalance) || w.initialBalance < 0) {
            throw new Error(`${label}: số dư ban đầu không hợp lệ.`);
        }

        walletIds.add(w.id);
    });

    const transactionIds = new Set();

    data.transactions.forEach((t, i) => {
        const label = `Giao dịch #${i + 1}`;

        if (typeof t.id !== "string" || !t.id) throw new Error(`${label}: thiếu id.`);
        if (transactionIds.has(t.id)) throw new Error(`${label}: id bị trùng.`);
        transactionIds.add(t.id);

        if (!TRANSACTION_TYPES.includes(t.type)) throw new Error(`${label}: loại không hợp lệ.`);
        if (!isPositiveInt(t.amount)) throw new Error(`${label}: số tiền không hợp lệ.`);
        if (!isValidDate(t.date)) throw new Error(`${label}: ngày không hợp lệ.`);
        if (t.month !== monthOf(t.date)) throw new Error(`${label}: tháng không khớp với ngày.`);
        if (!walletIds.has(t.walletId)) throw new Error(`${label}: ví không tồn tại.`);

        if (t.type === "transfer") {
            if (!walletIds.has(t.toWalletId) || t.toWalletId === t.walletId) {
                throw new Error(`${label}: ví nhận không hợp lệ.`);
            }
        } else if (!CATEGORIES[t.type].some(c => c.id === t.category)) {
            throw new Error(`${label}: danh mục không hợp lệ.`);
        }
    });

    data.budgets.forEach((b, i) => {
        const label = `Ngân sách #${i + 1}`;

        if (typeof b.id !== "string" || !b.id) throw new Error(`${label}: thiếu id.`);
        if (!isValidMonth(b.month)) throw new Error(`${label}: tháng không hợp lệ.`);
        if (!CATEGORIES.expense.some(c => c.id === b.category)) throw new Error(`${label}: danh mục không hợp lệ.`);
        if (!isPositiveInt(b.limit)) throw new Error(`${label}: hạn mức không hợp lệ.`);
    });
}

// Khôi phục: THAY THẾ toàn bộ dữ liệu hiện tại (nhớ hỏi xác nhận người dùng trước khi gọi)
export async function importData(data) {
    validateBackup(data);

    await replaceStores({
        [STORES.WALLETS]: data.wallets,
        [STORES.TRANSACTIONS]: data.transactions,
        [STORES.BUDGETS]: data.budgets
    });

    if (data.appearance) {
        const appearance = normalizeAppearance(data.appearance);
        prefs.set("appearance", appearance);
        applyAppearance(appearance);
    }
}
