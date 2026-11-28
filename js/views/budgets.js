import { h, icon, bubble, toast, money } from "../ui.js";
import { state, refresh } from "../state.js";
import { getBudgetProgress, getBudgets, setBudget } from "../budgets.js";
import { addMonths } from "../utils.js";
import { pageHeader, monthSwitcher, emptyState } from "./components.js";
import { openBudgetForm } from "./forms.js";

const STATUS_TEXT = {
    ok: "Trong hạn mức",
    warning: "Sắp chạm hạn mức",
    over: "Đã vượt hạn mức"
};

async function copyFromPreviousMonth() {
    const previous = await getBudgets(addMonths(state.month, -1));

    if (previous.length === 0) {
        toast("Tháng trước chưa có ngân sách để sao chép");
        return;
    }

    for (const budget of previous) {
        await setBudget(state.month, budget.category, budget.limit);
    }

    await refresh();
    toast(`Đã sao chép ${previous.length} ngân sách`);
}

export async function renderBudgets() {
    const progress = await getBudgetProgress(state.month);

    const totalLimit = progress.reduce((sum, p) => sum + p.limit, 0);
    const totalSpent = progress.reduce((sum, p) => sum + p.spent, 0);
    const totalPercent = totalLimit ? Math.round((totalSpent / totalLimit) * 100) : 0;
    const totalStatus = totalSpent > totalLimit ? "over" : totalPercent >= 80 ? "warning" : "ok";

    const summary = h(
        "section",
        { class: "panel" },
        monthSwitcher(),
        progress.length
            ? h(
                "div",
                { class: "budget-total" },
                h("p", { class: "flow-label" }, "Đã chi trên tổng hạn mức"),
                h("p", { class: "budget-total-value num" }, `${money(totalSpent)} / ${money(totalLimit)}`),
                h("div", { class: `progress status-${totalStatus}` }, h("span", { style: { width: `${Math.min(totalPercent, 100)}%` } })),
                h("p", { class: "hint" }, STATUS_TEXT[totalStatus])
            )
            : null
    );

    const list = progress.length
        ? h(
            "div",
            { class: "panel" },
            h(
                "ul",
                { class: "plain-list" },
                progress.map(p =>
                    h(
                        "li",
                        {},
                        h(
                            "button",
                            { class: "budget-row", type: "button", onclick: () => openBudgetForm({ month: state.month, category: p.category }) },
                            bubble(p.category),
                            h(
                                "span",
                                { class: "budget-main" },
                                h("span", { class: "budget-top" }, h("span", { class: "list-title" }, p.name), h("span", { class: "num budget-percent" }, `${p.percent}%`)),
                                h("span", { class: `progress status-${p.status}` }, h("span", { style: { width: `${Math.min(p.percent, 100)}%` } })),
                                h(
                                    "span",
                                    { class: "budget-meta" },
                                    h("span", { class: "num" }, `${money(p.spent)} / ${money(p.limit)}`),
                                    h("span", { class: `budget-left status-text-${p.status} num` }, p.remaining >= 0 ? `Còn ${money(p.remaining)}` : `Vượt ${money(-p.remaining)}`)
                                )
                            )
                        )
                    )
                )
            )
        )
        : h(
            "div",
            { class: "panel" },
            emptyState({
                iconName: "target",
                title: "Chưa đặt ngân sách cho tháng này",
                text: "Đặt hạn mức cho từng danh mục để biết khi nào chi tiêu sắp vượt.",
                actionLabel: "Đặt ngân sách đầu tiên",
                onAction: () => openBudgetForm({ month: state.month })
            }),
            h("button", { class: "btn btn-ghost btn-icon", type: "button", onclick: copyFromPreviousMonth }, icon("copy", 18), "Sao chép từ tháng trước")
        );

    const actions = progress.length
        ? h("button", { class: "btn btn-secondary btn-icon", type: "button", onclick: () => openBudgetForm({ month: state.month }) }, icon("plus", 18), "Thêm ngân sách")
        : null;

    return h("div", { class: "page" }, pageHeader("Ngân sách"), summary, list, actions);
}
