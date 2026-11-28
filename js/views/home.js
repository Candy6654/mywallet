import { h, icon, prefs, bubble, maskedMoney, daysSince } from "../ui.js";
import { state, refresh } from "../state.js";
import { getWallets, getAllBalances } from "../wallets.js";
import { getTransactions } from "../transactions.js";
import { getMonthlySummary } from "../statistics.js";
import { getBudgetProgress } from "../budgets.js";
import { t } from "../i18n.js";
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

    /* Tổng số dư */
    const balance = h(
        "section",
        { class: "balance", "aria-label": t("home.total_balance") },
        h(
            "div",
            { class: "balance-top" },
            h("span", { class: "balance-label" }, t("home.total_balance")),
            h("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": hidden ? t("home.show_balance") : t("home.hide_balance"),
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
                h("span", { class: "flow-label" }, t("home.income")),
                h("span", { class: "flow-value amt-income num" }, maskedMoney(summary.income, hidden))
            ),
            h(
                "div",
                { class: "flow-item" },
                h("span", { class: "flow-label" }, t("home.expense")),
                h("span", { class: "flow-value amt-out num" }, maskedMoney(summary.expense, hidden))
            )
        ),
        spentShare !== null
            ? h(
                "div",
                { class: "flow-meter" },
                h("div", { class: "progress", role: "img", "aria-label": t("home.spent_pct", spentShare) },
                    h("span", { style: { width: `${spentShare}%` }, class: spentShare >= 100 ? "is-over" : "" })),
                h("p", { class: "hint" }, t("home.spent_pct", spentShare))
            )
            : h("p", { class: "hint" }, summary.expense > 0 ? t("home.no_income") : t("home.no_tx"))
    );

    /* Danh sách ví */
    const walletPanel = h(
        "section",
        { class: "panel" },
        sectionHead(t("home.wallets")),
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
        h("button", { class: "btn btn-ghost btn-icon", type: "button", onclick: () => openWalletForm() }, icon("plus", 18), t("home.add_wallet"))
    );

    /* Ngân sách cần chú ý */
    const alerts = budgetProgress.filter(p => p.status !== "ok").sort((a, b) => b.percent - a.percent).slice(0, 3);

    const alertPanel = alerts.length
        ? h(
            "section",
            { class: "panel" },
            sectionHead(t("home.budget_alerts"), { href: "#budgets", label: t("home.view_all") }),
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
                                ? `${t("home.over_budget")} ${maskedMoney(-p.remaining, hidden)}`
                                : t("home.used_pct", p.percent))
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
            h("p", {}, t("home.backup_msg")),
            h("a", { class: "btn btn-secondary", href: "#more" }, t("home.backup_now"))
        )
        : null;

    /* Giao dịch gần đây */
    const recent = allTransactions.slice(0, 6);

    const recentPanel = h(
        "section",
        { class: "panel" },
        sectionHead(t("home.recent"), recent.length ? { href: "#history", label: t("home.view_all") } : null),
        recent.length
            ? h("div", { class: "tx-list" }, recent.map(tx => transactionRow(tx, walletMap, { showDate: true })))
            : emptyState({
                iconName: "wallet",
                title: t("home.no_tx_yet"),
                text: t("home.first_tx"),
                actionLabel: t("home.add_tx"),
                onAction: () => openTransactionForm()
            })
    );

    return h(
        "div",
        { class: "page" },
        pageHeader(t("nav.overview")),
        balance,
        backupBanner,
        monthBlock,
        alertPanel,
        recentPanel,
        walletPanel
    );
}
