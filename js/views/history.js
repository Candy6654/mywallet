import { h, icon, money, formatDayLabel } from "../ui.js";
import { state } from "../state.js";
import { getWallets } from "../wallets.js";
import { getTransactions } from "../transactions.js";
import { t } from "../i18n.js";
import { pageHeader, monthSwitcher, transactionRow, emptyState } from "./components.js";
import { openTransactionForm } from "./forms.js";

const filters = {
    type: "",
    walletId: "",
    keyword: ""
};

export async function renderHistory() {
    const wallets = await getWallets();
    const walletMap = new Map(wallets.map(w => [w.id, w]));

    const TYPE_FILTERS = [
        ["", t("tx.all")],
        ["expense", t("tx.expense")],
        ["income", t("tx.income")],
        ["transfer", t("tx.transfer")]
    ];

    const summaryBox = h("div", { class: "flow" });
    const listBox = h("div", { class: "history-list" });
    let searchTimer;

    const hasFilters = () => Boolean(filters.type || filters.walletId || filters.keyword.trim());

    async function load() {
        const list = await getTransactions({
            month: state.month,
            type: filters.type || undefined,
            walletId: filters.walletId || undefined,
            keyword: filters.keyword
        });

        let income = 0;
        let expense = 0;

        for (const tx of list) {
            if (tx.type === "income") income += tx.amount;
            if (tx.type === "expense") expense += tx.amount;
        }

        summaryBox.replaceChildren(
            h("div", { class: "flow-item" }, h("span", { class: "flow-label" }, t("home.income")), h("span", { class: "flow-value amt-income num" }, money(income))),
            h("div", { class: "flow-item" }, h("span", { class: "flow-label" }, t("home.expense")), h("span", { class: "flow-value amt-out num" }, money(expense)))
        );

        if (list.length === 0) {
            listBox.replaceChildren(
                hasFilters()
                    ? emptyState({ iconName: "search", title: t("tx.no_match"), text: t("tx.no_match_hint") })
                    : emptyState({
                        iconName: "list",
                        title: t("tx.empty_month"),
                        text: t("tx.empty_hint"),
                        actionLabel: t("home.add_tx"),
                        onAction: () => openTransactionForm()
                    })
            );
            return;
        }

        const groups = new Map();

        for (const tx of list) {
            if (!groups.has(tx.date)) groups.set(tx.date, []);
            groups.get(tx.date).push(tx);
        }

        listBox.replaceChildren(
            ...[...groups].map(([date, items]) => {
                const net = items.reduce((sum, tx) =>
                    sum + (tx.type === "income" ? tx.amount : tx.type === "expense" ? -tx.amount : 0), 0);

                return h(
                    "section",
                    { class: "tx-group" },
                    h(
                        "div",
                        { class: "tx-group-head" },
                        h("h3", { class: "tx-group-title" }, formatDayLabel(date)),
                        h("span", { class: "tx-group-net num" }, net === 0 ? "" : money(net, { sign: true }))
                    ),
                    h("div", { class: "tx-list" }, items.map(tx => transactionRow(tx, walletMap)))
                );
            })
        );
    }

    const typeButtons = TYPE_FILTERS.map(([value, label]) =>
        h("button", {
            class: "seg-btn",
            type: "button",
            "aria-pressed": String(filters.type === value),
            onclick: () => {
                filters.type = value;
                typeButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(TYPE_FILTERS[i][0] === value)));
                load();
            }
        }, label)
    );

    const search = h(
        "label",
        { class: "search" },
        icon("search", 18),
        h("span", { class: "sr-only" }, t("tx.search")),
        h("input", {
            type: "search",
            placeholder: t("tx.search"),
            value: filters.keyword,
            autocomplete: "off",
            oninput: event => {
                filters.keyword = event.target.value;
                clearTimeout(searchTimer);
                searchTimer = setTimeout(load, 150);
            }
        })
    );

    const walletSelect = wallets.length > 1
        ? h(
            "select",
            {
                class: "filter-select",
                "aria-label": t("tx.filter_wallet"),
                onchange: event => {
                    filters.walletId = event.target.value;
                    load();
                }
            },
            h("option", { value: "" }, t("tx.all_wallets")),
            wallets.map(w => h("option", { value: w.id }, w.name))
        )
        : null;

    if (walletSelect) walletSelect.value = filters.walletId;

    const page = h(
        "div",
        { class: "page" },
        pageHeader(t("nav.transactions")),
        h("section", { class: "panel" }, monthSwitcher(), summaryBox),
        h(
            "div",
            { class: "toolbar" },
            search,
            walletSelect,
            h("div", { class: "segmented segmented-scroll", role: "group", "aria-label": t("tx.filter_type") }, typeButtons)
        ),
        listBox
    );

    await load();

    return page;
}
