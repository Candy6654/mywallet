import { STORES, getAllByIndex } from "./database.js";
import { getTransactions, getCategoryName } from "./transactions.js";
import { addMonths } from "./utils.js";

// Thống kê KHÔNG tính chuyển tiền giữa các ví (vì tiền chỉ đổi chỗ, không phải thu hay chi).

export async function getMonthlySummary(month) {
    const transactions = await getTransactions({ month });

    let income = 0;
    let expense = 0;
    const byCategory = new Map();
    const byDay = new Map();

    for (const t of transactions) {
        if (t.type === "transfer") continue;

        const day = byDay.get(t.date) ?? { date: t.date, income: 0, expense: 0 };

        if (t.type === "income") {
            income += t.amount;
            day.income += t.amount;
        } else {
            expense += t.amount;
            day.expense += t.amount;
            byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount);
        }

        byDay.set(t.date, day);
    }

    const categories = [...byCategory]
        .map(([category, total]) => ({
            category,
            name: getCategoryName(category),
            total,
            percent: expense ? Math.round((total / expense) * 1000) / 10 : 0
        }))
        .sort((a, b) => b.total - a.total);

    return {
        month,
        income,
        expense,
        net: income - expense,
        byCategory: categories,
        byDay: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))
    };
}

// Thu/chi của `months` tháng gần nhất tính đến endMonth (tháng không có giao dịch vẫn hiện với giá trị 0)
export async function getTrend(endMonth, months = 6) {
    const startMonth = addMonths(endMonth, -(months - 1));

    // Chuỗi "YYYY-MM" so sánh theo thứ tự chữ cái vẫn đúng thứ tự thời gian
    const list = await getAllByIndex(
        STORES.TRANSACTIONS,
        "month",
        IDBKeyRange.bound(startMonth, endMonth)
    );

    const result = new Map();

    for (let i = 0; i < months; i++) {
        const month = addMonths(startMonth, i);
        result.set(month, { month, income: 0, expense: 0, net: 0 });
    }

    for (const t of list) {
        if (t.type === "transfer") continue;

        const row = result.get(t.month);

        if (t.type === "income") row.income += t.amount;
        else row.expense += t.amount;

        row.net = row.income - row.expense;
    }

    return [...result.values()];
}

// ===== BÁO CÁO NĂM =====

export async function getYearlySummary(year) {
    const startMonth = `${year}-01`;
    const endMonth = `${year}-12`;

    const list = await getAllByIndex(
        STORES.TRANSACTIONS,
        "month",
        IDBKeyRange.bound(startMonth, endMonth)
    );

    let totalIncome = 0;
    let totalExpense = 0;
    const byMonth = new Map();
    const byCategory = new Map();

    // Khởi tạo 12 tháng
    for (let m = 1; m <= 12; m++) {
        const key = `${year}-${String(m).padStart(2, "0")}`;
        byMonth.set(key, { month: key, income: 0, expense: 0, net: 0 });
    }

    for (const t of list) {
        if (t.type === "transfer") continue;

        const row = byMonth.get(t.month);
        if (!row) continue;

        if (t.type === "income") {
            totalIncome += t.amount;
            row.income += t.amount;
        } else {
            totalExpense += t.amount;
            row.expense += t.amount;
            byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount);
        }

        row.net = row.income - row.expense;
    }

    const categories = [...byCategory]
        .map(([category, total]) => ({
            category,
            name: getCategoryName(category),
            total,
            percent: totalExpense ? Math.round((total / totalExpense) * 1000) / 10 : 0
        }))
        .sort((a, b) => b.total - a.total);

    const savingsRate = totalIncome > 0
        ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100)
        : 0;

    return {
        year,
        income: totalIncome,
        expense: totalExpense,
        net: totalIncome - totalExpense,
        savingsRate,
        byMonth: [...byMonth.values()],
        byCategory: categories
    };
}
