import { h, icon, bubble, toast, money } from "../ui.js";
import { state, refresh } from "../state.js";
import { getBudgetProgress, getBudgets, setBudget } from "../budgets.js";
import { addMonths } from "../utils.js";
import { t } from "../i18n.js";
import { pageHeader, monthSwitcher, emptyState } from "./components.js";
import { openBudgetForm } from "./forms.js";

async function copyFromPreviousMonth() {
    const previous = await getBudgets(addMonths(state.month, -1));

    if (previous.length === 0) {
        toast(t("budget.no_prev"));
        return;
    }

    for (const budget of previous) {
        await setBudget(state.month, budget.category, budget.limit);
    }

    await refresh();
    toast(t("budget.copied", previous.length));
}

export async function renderBudgets() {
    const progress = await getBudgetProgress(state.month);

    const STATUS_TEXT = {
        ok: t("budget.ok"),
        warning: t("budget.warning"),
        over: t("budget.over")
    };

    const totalLimit = progress.reduce((sum, p) => sum + p.limit, 0);
    const totalSpent = progress.reduce((sum, p) => sum + p.spent, 0);
    const totalPercent = totalLimit > 0
        ? Math.round((totalSpent / totalLimit) * 100)
        : totalSpent > 0 ? 100 : 0;
    const totalStatus = totalSpent > totalLimit ? "over" : totalPercent >= 80 ? "warning" : "ok";

    const summary = h(
        "section",
        { class: "panel" },
        monthSwitcher(),
        progress.length
            ? h(
                "div",
                { class: "budget-total" },
                h("p", { class: "flow-label" }, t("budget.on_limit")),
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
                                    h("span", { class: `budget-left status-text-${p.status} num` }, p.remaining >= 0 ? t("budget.left", money(p.remaining)) : t("budget.exceeded", money(-p.remaining)))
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
                title: t("budget.empty_title"),
                text: t("budget.empty_hint"),
                actionLabel: t("budget.set_first"),
                onAction: () => openBudgetForm({ month: state.month })
            }),
            h("button", { class: "btn btn-ghost btn-icon", type: "button", onclick: copyFromPreviousMonth }, icon("copy", 18), t("budget.copy_prev"))
        );

    const actions = progress.length
        ? h("button", { class: "btn btn-secondary btn-icon", type: "button", onclick: () => openBudgetForm({ month: state.month }) }, icon("plus", 18), t("budget.add"))
        : null;

    return h("div", { class: "page" }, pageHeader(t("nav.budgets")), summary, list, actions);
}
