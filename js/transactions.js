import {
    STORES,
    getAll,
    getById,
    getAllByIndex,
    insertItem,
    saveItem,
    deleteItem
} from "./database.js";
import { uid, todayISO, monthOf, isValidDate, isPositiveInt } from "./utils.js";
import { t } from "./i18n.js";

export const TRANSACTION_TYPES = ["income", "expense", "transfer"];
export const MAX_TRANSACTION_AMOUNT = 100_000_000_000;

export const CATEGORIES = {
    expense: [
        { id: "food", name: "Ăn uống" },
        { id: "transport", name: "Di chuyển" },
        { id: "shopping", name: "Mua sắm" },
        { id: "bills", name: "Hóa đơn & tiện ích" },
        { id: "health", name: "Sức khỏe" },
        { id: "education", name: "Học tập" },
        { id: "entertainment", name: "Giải trí" },
        { id: "other_expense", name: "Khác" }
    ],
    income: [
        { id: "salary", name: "Lương" },
        { id: "bonus", name: "Thưởng" },
        { id: "allowance", name: "Tiền được cho" },
        { id: "other_income", name: "Khác" }
    ]
};

export function getCategoryName(categoryId) {
    if (!categoryId) return t("cat.transfer");
    const key = "cat." + categoryId;
    const translated = t(key);
    if (translated !== key) return translated;
    const all = [...CATEGORIES.expense, ...CATEGORIES.income];
    return all.find(c => c.id === categoryId)?.name ?? t("cat.transfer");
}

// Kiểm tra và chuẩn hóa dữ liệu. Trường `month` được tự sinh từ `date` để truy vấn nhanh bằng index.
async function validateTransaction(data) {
    if (!data || typeof data !== "object") {
        throw new Error("Dữ liệu giao dịch không hợp lệ.");
    }

    if (!TRANSACTION_TYPES.includes(data.type)) {
        throw new Error("Loại giao dịch không hợp lệ.");
    }

    const amount = Number(data.amount);

    if (!isPositiveInt(amount) || amount > MAX_TRANSACTION_AMOUNT) {
        throw new Error("Số tiền phải là số nguyên dương và không vượt quá 100 tỷ đồng.");
    }

    const date = data.date ?? todayISO();

    if (!isValidDate(date)) {
        throw new Error("Ngày không hợp lệ.");
    }

    if (typeof data.walletId !== "string" || !data.walletId) {
        throw new Error("Hãy chọn ví hợp lệ.");
    }

    const wallet = await getById(STORES.WALLETS, data.walletId);

    if (!wallet) throw new Error("Ví không tồn tại.");

    const clean = {
        type: data.type,
        walletId: wallet.id,
        amount,
        date,
        month: monthOf(date),
        note: String(data.note ?? "").trim().slice(0, 200)
    };

    if (data.type === "transfer") {
        if (typeof data.toWalletId !== "string" || !data.toWalletId || data.toWalletId === data.walletId) {
            throw new Error("Ví nhận phải khác ví gửi.");
        }

        const target = await getById(STORES.WALLETS, data.toWalletId);

        if (!target) throw new Error("Ví nhận không tồn tại.");

        clean.toWalletId = target.id;
        clean.category = null;
    } else {
        const valid = CATEGORIES[data.type].some(c => c.id === data.category);

        if (!valid) throw new Error("Danh mục không hợp lệ.");

        clean.category = data.category;
    }

    return clean;
}

export async function addTransaction(data) {
    const clean = await validateTransaction(data);

    const transaction = {
        id: uid(),
        ...clean,
        createdAt: new Date().toISOString()
    };

    await insertItem(STORES.TRANSACTIONS, transaction);

    return transaction;
}

export async function updateTransaction(id, changes) {
    const existing = await getById(STORES.TRANSACTIONS, id);

    if (!existing) throw new Error("Không tìm thấy giao dịch.");

    const clean = await validateTransaction({ ...existing, ...changes });

    const transaction = {
        ...clean,
        id: existing.id,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString()
    };

    await saveItem(STORES.TRANSACTIONS, transaction);

    return transaction;
}

export async function removeTransaction(id) {
    await deleteItem(STORES.TRANSACTIONS, id);
}

/**
 * Lấy danh sách giao dịch (mới nhất trước).
 * Bộ lọc (đều tùy chọn): month "YYYY-MM", walletId, type, category, keyword (tìm trong ghi chú).
 * Có `month` thì chỉ đọc đúng giao dịch của tháng đó nhờ index.
 */
export async function getTransactions(filters = {}) {
    const { month, walletId, type, category, keyword } = filters;

    let list = month
        ? await getAllByIndex(STORES.TRANSACTIONS, "month", IDBKeyRange.only(month))
        : await getAll(STORES.TRANSACTIONS);

    const search = keyword?.trim().toLowerCase();

    list = list.filter(t =>
        (!walletId || t.walletId === walletId || t.toWalletId === walletId) &&
        (!type || t.type === type) &&
        (!category || t.category === category) &&
        (!search || String(t.note ?? "").toLowerCase().includes(search))
    );

    return list.sort((a, b) =>
        b.date.localeCompare(a.date) ||
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))
    );
}
