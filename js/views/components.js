import { h, icon, bubble, money, formatMonthLabel, formatDayLabel } from "../ui.js";
import { state, refresh } from "../state.js";
import { addMonths, currentMonth } from "../utils.js";
import { getCategoryName } from "../transactions.js";
import { t } from "../i18n.js";
import { openTransactionForm } from "./forms.js";
import { helpButton } from "./guide.js";

export function pageHeader(title, { showSettings = true } = {}) {
    return h(
        "header",
        { class: "page-header" },
        h("h1", { class: "page-title" }, title),
        h(
            "div",
            { class: "page-header-actions" },
            helpButton(),
            showSettings
                ? h("a", { class: "header-action-btn", href: "#more", "aria-label": t("nav.settings") }, icon("settings", 20))
                : null
        )
    );
}

export function sectionHead(title, link) {
    return h(
        "div",
        { class: "section-head" },
        h("h2", { class: "section-title" }, title),
        link ? h("a", { class: "link-btn", href: link.href }, link.label) : null
    );
}

export function monthSwitcher() {
    const go = delta => {
        state.month = addMonths(state.month, delta);
        refresh();
    };

    return h(
        "div",
        { class: "month-switcher" },
        h("button", { class: "icon-btn", type: "button", "aria-label": t("prev_month"), onclick: () => go(-1) }, icon("chevronLeft")),
        h("button", {
            class: "month-label",
            type: "button",
            title: t("go_current"),
            onclick: () => {
                state.month = currentMonth();
                refresh();
            }
        }, formatMonthLabel(state.month)),
        h("button", { class: "icon-btn", type: "button", "aria-label": t("next_month"), onclick: () => go(1) }, icon("chevronRight"))
    );
}

export function emptyState({ iconName, title, text, actionLabel, onAction }) {
    return h(
        "div",
        { class: "empty" },
        h("div", { class: "empty-icon", "aria-hidden": "true" }, icon(iconName ?? "wallet")),
        h("p", { class: "empty-title" }, title),
        text ? h("p", { class: "muted" }, text) : null,
        actionLabel ? h("button", { class: "btn", type: "button", onclick: onAction }, actionLabel) : null
    );
}

export function transactionRow(tx, walletMap, { showDate = false } = {}) {
    const isTransfer = tx.type === "transfer";
    const fromName = walletMap.get(tx.walletId)?.name ?? t("tx.deleted_wallet");
    const toName = walletMap.get(tx.toWalletId)?.name ?? t("tx.deleted_wallet");

    const title = isTransfer ? t("cat.transfer") : getCategoryName(tx.category);
    const amountText = tx.type === "income"
        ? money(tx.amount, { sign: true })
        : tx.type === "expense"
            ? money(-tx.amount, { sign: true })
            : money(tx.amount);

    return h(
        "button",
        { class: "tx-row", type: "button", onclick: () => openTransactionForm(tx) },
        bubble(isTransfer ? "transfer" : tx.category),
        h(
            "span",
            { class: "tx-main" },
            h("span", { class: "tx-title" }, title),
            h(
                "span",
                { class: "tx-sub" },
                showDate ? h("span", { class: "tx-date" }, formatDayLabel(tx.date)) : null,
                h("span", { class: "pill" }, fromName),
                isTransfer ? h("span", { class: "tx-note" }, `\u2192 ${toName}`) : null,
                tx.note ? h("span", { class: "tx-note" }, tx.note) : null
            )
        ),
        h("span", { class: `tx-amount amt-${tx.type} num` }, amountText)
    );
}
