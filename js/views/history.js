import { h, icon, money, formatDayLabel } from "../ui.js";
import { state, refresh } from "../state.js";
import { getWallets } from "../wallets.js";
import { getTransactions } from "../transactions.js";
import { pageHeader, monthSwitcher, transactionRow, emptyState } from "./components.js";
import { openTransactionForm } from "./forms.js";

const TYPE_FILTERS = [
    ["", "Tất cả"],
    ["expense", "Chi tiêu"],
    ["income", "Thu nhập"],
    ["transfer", "Chuyển tiền"]
];

export async function renderHistory() {
    const wallets = await getWallets();
    const walletMap = new Map(wallets.map(w => [w.id, w]));
    const filters = state.filters;

    const summaryBox = h("div", { class: "flow flow-compact" });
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

        for (const t of list) {
            if (t.type === "income") income += t.amount;
            if (t.type === "expense") expense += t.amount;
        }

        summaryBox.replaceChildren(
            h("div", { class: "flow-item" }, h("span", { class: "flow-label" }, "Thu nhập"), h("span", { class: "flow-value amt-income num" }, money(income))),
            h("div", { class: "flow-item" }, h("span", { class: "flow-label" }, "Chi tiêu"), h("span", { class: "flow-value amt-out num" }, money(expense)))
        );

        if (list.length === 0) {
            listBox.replaceChildren(
                hasFilters()
                    ? emptyState({ iconName: "search", title: "Không có giao dịch phù hợp", text: "Thử đổi bộ lọc hoặc từ khóa tìm kiếm." })
                    : emptyState({
                        title: "Tháng này chưa có giao dịch",
                        text: "Bấm nút bên dưới để ghi khoản thu hoặc chi.",
                        actionLabel: "Thêm giao dịch",
                        onAction: () => openTransactionForm()
                    })
            );
            return;
        }

        // Gom theo ngày (danh sách đã sắp xếp mới nhất trước)
        const groups = new Map();

        for (const t of list) {
            if (!groups.has(t.date)) groups.set(t.date, []);
            groups.get(t.date).push(t);
        }

        listBox.replaceChildren(
            ...[...groups].map(([date, items]) => {
                const net = items.reduce((sum, t) =>
                    sum + (t.type === "income" ? t.amount : t.type === "expense" ? -t.amount : 0), 0);

                return h(
                    "section",
                    { class: "tx-group" },
                    h(
                        "div",
                        { class: "tx-group-head" },
                        h("h3", { class: "tx-group-title" }, formatDayLabel(date)),
                        h("span", { class: "tx-group-net num" }, net === 0 ? "" : money(net, { sign: true }))
                    ),
                    h("div", { class: "tx-list" }, items.map(t => transactionRow(t, walletMap)))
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
        h("span", { class: "sr-only" }, "Tìm theo ghi chú"),
        h("input", {
            type: "search",
            placeholder: "Tìm theo ghi chú",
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
                "aria-label": "Lọc theo ví",
                onchange: event => {
                    filters.walletId = event.target.value;
                    load();
                }
            },
            h("option", { value: "" }, "Tất cả ví"),
            wallets.map(w => h("option", { value: w.id }, w.name))
        )
        : null;

    if (walletSelect) walletSelect.value = filters.walletId;

    const page = h(
        "div",
        { class: "page" },
        pageHeader("Giao dịch"),
        h("section", { class: "panel" }, monthSwitcher(), summaryBox),
        h(
            "div",
            { class: "toolbar" },
            search,
            walletSelect,
            h("div", { class: "segmented segmented-scroll", role: "group", "aria-label": "Lọc theo loại" }, typeButtons)
        ),
        listBox
    );

    await load();

    return page;
}
