import { STORES, getAllByIndex, getById, saveItem, deleteItem } from "./database.js";
import { CATEGORIES, getCategoryName, getTransactions } from "./transactions.js";
import { isValidMonth, isPositiveInt } from "./utils.js";

// Mỗi (tháng, danh mục) chỉ có đúng một ngân sách: dùng id cố định nên đặt lại sẽ ghi đè, không trùng lặp.
const budgetId = (month, category) => `${month}_${category}`;

export async function setBudget(month, category, limit) {
    if (!isValidMonth(month)) throw new Error("Tháng không hợp lệ.");

    if (!CATEGORIES.expense.some(c => c.id === category)) {
        throw new Error("Chỉ đặt ngân sách cho danh mục chi tiêu.");
    }

    const amount = Number(limit);

    if (!isPositiveInt(amount)) {
        throw new Error("Hạn mức phải là số nguyên dương.");
    }

    const existing = await getById(STORES.BUDGETS, budgetId(month, category));

    const budget = {
        id: budgetId(month, category),
        month,
        category,
        limit: amount,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };

    await saveItem(STORES.BUDGETS, budget);

    return budget;
}

export function getBudgets(month) {
    return getAllByIndex(STORES.BUDGETS, "month", IDBKeyRange.only(month));
}

export async function removeBudget(month, category) {
    await deleteItem(STORES.BUDGETS, budgetId(month, category));
}

// Tiến độ chi tiêu so với ngân sách của một tháng
export async function getBudgetProgress(month) {
    const [budgets, transactions] = await Promise.all([
        getBudgets(month),
        getTransactions({ month, type: "expense" })
    ]);

    const spentByCategory = new Map();

    for (const t of transactions) {
        spentByCategory.set(t.category, (spentByCategory.get(t.category) ?? 0) + t.amount);
    }

    return budgets.map(b => {
        const spent = spentByCategory.get(b.category) ?? 0;
        const percent = b.limit > 0
            ? Math.round((spent / b.limit) * 100)
            : spent > 0 ? 100 : 0;

        return {
            category: b.category,
            name: getCategoryName(b.category),
            limit: b.limit,
            spent,
            remaining: b.limit - spent,
            percent,
            status: spent > b.limit ? "over" : percent >= 80 ? "warning" : "ok"
        };
    });
}
