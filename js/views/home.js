import { h, icon, prefs, bubble, maskedMoney, daysSince } from "../ui.js";
import { state, refresh } from "../state.js";
import { getWallets, getAllBalances } from "../wallets.js";
import { getTransactions } from "../transactions.js";
import { getMonthlySummary } from "../statistics.js";
import { getBudgetProgress } from "../budgets.js";
import { pageHeader, sectionHead, monthSwitcher, transactionRow, emptyState } from "./components.js";
import { openTransactionForm, openWalletForm } from "./forms.js";

export async function renderHome() {
    const [wallets, balances, summary, allTransactions, budgetProgress] = await Promise.all([
        getWallets(),
        getAllBalances(),
        getMonthlySummary(state.month),
        getTransactions(),
        getBudgetProgress(state.month)
    ]);

    const hidden = prefs.get("hideBalance", false);
    const walletMap = new Map(wallets.map(w => [w.id, w]));
    const total = [...balances.values()].reduce((sum, value) => sum + value, 0);

    /* Tổng số dư: con số quan trọng nhất, gạch chân đôi như dòng tổng trong sổ kế toán */
    const balance = h(
        "section",
        { class: "balance", "aria-label": "Tổng số dư" },
        h(
            "div",
            { class: "balance-top" },
            h("span", { class: "balance-label" }, "Tổng số dư"),
            h("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": hidden ? "Hiện số dư" : "Ẩn số dư",
                onclick: () => {
                    prefs.set("hideBalance", !hidden);
                    refresh();
                }
            }, icon(hidden ? "eyeOff" : "eye", 20))
        ),
        h("p", { class: "balance-amount num" }, maskedMoney(total, hidden))
    );

    /* Thu chi trong tháng */
    const spentShare = summary.income > 0 ? Math.min(100, Math.round((summary.expense / summary.income) * 100)) : null;

    const monthBlock = h(
        "section",
        { class: "panel" },
        monthSwitcher(),
        h(
            "div",
            { class: "flow" },
            h(
                "div",
                { class: "flow-item" },
                h("span", { class: "flow-label" }, "Thu nhập"),
                h("span", { class: "flow-value amt-income num" }, maskedMoney(summary.income, hidden))
            ),
            h(
                "div",
                { class: "flow-item" },
                h("span", { class: "flow-label" }, "Chi tiêu"),
                h("span", { class: "flow-value amt-out num" }, maskedMoney(summary.expense, hidden))
            )
        ),
        spentShare !== null
            ? h(
                "div",
                { class: "flow-meter" },
                h("div", { class: "progress", role: "img", "aria-label": `Đã chi ${spentShare}% thu nhập` },
                    h("span", { style: { width: `${spentShare}%` }, class: spentShare >= 100 ? "is-over" : "" })),
                h("p", { class: "hint" }, `Đã chi ${spentShare}% thu nhập của tháng`)
            )
            : h("p", { class: "hint" }, summary.expense > 0 ? "Tháng này chưa ghi khoản thu nào." : "Tháng này chưa có giao dịch.")
    );

    /* Danh sách ví */
    const walletPanel = h(
        "section",
        { class: "panel" },
        sectionHead("Ví của bạn"),
        h(
            "ul",
            { class: "plain-list" },
            wallets.map(w =>
                h(
                    "li",
                    {},
                    h("button", { class: "list-row", type: "button", onclick: () => openWalletForm(w) },
                        h("span", { class: "list-main" }, h("span", { class: "list-title" }, w.name)),
                        h("span", { class: "list-end num" }, maskedMoney(balances.get(w.id) ?? 0, hidden)))
                )
            )
        ),
        h("button", { class: "btn btn-ghost btn-icon", type: "button", onclick: () => openWalletForm() }, icon("plus", 18), "Thêm ví")
    );

    /* Ngân sách cần chú ý */
    const alerts = budgetProgress.filter(p => p.status !== "ok").sort((a, b) => b.percent - a.percent).slice(0, 3);

    const alertPanel = alerts.length
        ? h(
            "section",
            { class: "panel" },
            sectionHead("Ngân sách cần chú ý", { href: "#budgets", label: "Xem tất cả" }),
            h(
                "ul",
                { class: "plain-list" },
                alerts.map(p =>
                    h(
                        "li",
                        { class: "alert-row" },
                        bubble(p.category),
                        h(
                            "div",
                            { class: "alert-main" },
                            h("p", { class: "list-title" }, p.name),
                            h("div", { class: `progress status-${p.status}` }, h("span", { style: { width: `${Math.min(p.percent, 100)}%` } })),
                            h("p", { class: "hint" }, p.status === "over"
                                ? `Vượt hạn mức ${maskedMoney(-p.remaining, hidden)}`
                                : `Đã dùng ${p.percent}% hạn mức`)
                        )
                    )
                )
            )
        )
        : null;

    /* Nhắc sao lưu */
    const needBackup = allTransactions.length >= 10 && daysSince(prefs.get("lastBackup")) > 30;

    const backupBanner = needBackup
        ? h(
            "section",
            { class: "banner", role: "note" },
            h("p", {}, "Dữ liệu chỉ nằm trên thiết bị này. Hãy tải bản sao lưu để không mất khi đổi máy hoặc xóa dữ liệu trình duyệt."),
            h("a", { class: "btn btn-secondary", href: "#more" }, "Sao lưu ngay")
        )
        : null;

    /* Giao dịch gần đây */
    const recent = allTransactions.slice(0, 6);

    const recentPanel = h(
        "section",
        { class: "panel" },
        sectionHead("Giao dịch gần đây", recent.length ? { href: "#history", label: "Xem tất cả" } : null),
        recent.length
            ? h("div", { class: "tx-list" }, recent.map(t => transactionRow(t, walletMap, { showDate: true })))
            : emptyState({
                title: "Chưa có giao dịch nào",
                text: "Ghi khoản chi đầu tiên để bắt đầu theo dõi tiền của bạn.",
                actionLabel: "Thêm giao dịch",
                onAction: () => openTransactionForm()
            })
    );

    return h(
        "div",
        { class: "page" },
        pageHeader("Tổng quan"),
        balance,
        backupBanner,
        monthBlock,
        alertPanel,
        recentPanel,
        walletPanel
    );
}
