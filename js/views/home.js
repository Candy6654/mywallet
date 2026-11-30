import { h, svg, icon, prefs, maskedMoney, daysSince, formatCompactMoney } from "../ui.js";
import { refresh } from "../state.js";
import { getWalletSnapshot } from "../wallets.js";
import { t, tRaw, getLanguage } from "../i18n.js";
import { pageHeader } from "./components.js";
import { openTransactionForm, openWalletForm } from "./forms.js";
import { walletVisual } from "./wallet-visual.js";
import { formatVND, toDateString, currentMonth, addMonths, isValidDate, isValidMonth, monthOf } from "../utils.js";

function percentageLabel(value) {
    const rounded = Math.round(value * 10) / 10;
    const sign = rounded > 0 ? "+" : rounded < 0 ? "\u2212" : "";
    const locale = getLanguage() === "en" ? "en-US" : "vi-VN";
    const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(Math.abs(rounded));

    return `${sign}${formatted}%`;
}

function shownCompact(value, hidden) {
    return hidden ? "\u2022\u2022\u2022\u2022" : formatCompactMoney(value);
}

function monthHeading(month) {
    const [year, m] = month.split("-");
    const monthNum = Number(m);

    if (getLanguage() === "en") {
        const names = tRaw("dash.month_names");
        const name = Array.isArray(names) ? names[monthNum - 1] : m;

        return `${name} ${year}`;
    }

    return t("month_label", monthNum, year);
}

function formatDMY(iso) {
    const [year, month, day] = iso.split("-");

    return `${day}/${month}/${year}`;
}

function formatMMYY(month) {
    const [year, m] = month.split("-");

    return `${m}/${year.slice(2)}`;
}

function summarizeMonth(transactions, month) {
    let income = 0;
    let expense = 0;

    for (const tx of transactions) {
        if (tx.month !== month || tx.type === "transfer") continue;
        if (tx.type === "income") income += tx.amount;
        else if (tx.type === "expense") expense += tx.amount;
    }

    return { income, expense, net: income - expense };
}

function isCreditWallet(wallet) {
    const name = String(wallet.name || "")
        .normalize("NFC")
        .toLowerCase();

    return /th[eẻ]\s*t[ií]n\s*d[uụ]ng|t[ií]n\s*d[uụ]ng|credit|visa|mastercard|master\s*card|\bjcb\b|amex|american\s*express/.test(name);
}

function lastUsedByWallet(transactions) {
    const map = new Map();

    for (const tx of transactions) {
        for (const id of [tx.walletId, tx.toWalletId]) {
            if (!id) continue;
            const prev = map.get(id);
            if (!prev || tx.date > prev) map.set(id, tx.date);
        }
    }

    return map;
}

function last7Days(transactions) {
    const today = new Date();
    const days = [];

    for (let i = 6; i >= 0; i--) {
        const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        const iso = toDateString(date);
        let expense = 0;

        for (const tx of transactions) {
            if (tx.date === iso && tx.type === "expense") expense += tx.amount;
        }

        const [, month, day] = iso.split("-");
        days.push({ iso, label: `${day}/${month}`, expense });
    }

    return days;
}

/* Số dư cuối mỗi tháng, 8 tháng gần nhất. Chuyển khoản không đổi tổng. */
function balanceTrend(wallets, transactions) {
    const end = currentMonth();
    const start = addMonths(end, -7);
    const initialByMonth = new Map();
    let running = 0;

    for (const wallet of wallets) {
        const initialBalance = Number(wallet.initialBalance) || 0;
        const createdAt = typeof wallet.createdAt === "string" ? new Date(wallet.createdAt) : null;
        const createdMonth = createdAt && Number.isFinite(createdAt.getTime())
            ? `${createdAt.getFullYear()}-${String(createdAt.getMonth() + 1).padStart(2, "0")}`
            : "";

        if (isValidMonth(createdMonth) && createdMonth >= start) {
            initialByMonth.set(createdMonth, (initialByMonth.get(createdMonth) ?? 0) + initialBalance);
        } else if (!isValidMonth(createdMonth) || createdMonth < start) {
            running += initialBalance;
        }
    }

    const byMonth = new Map();

    for (const tx of transactions) {
        if (tx.type !== "income" && tx.type !== "expense") continue;

        const month = isValidDate(tx.date) ? monthOf(tx.date) : tx.month;
        if (!isValidMonth(month)) continue;

        const sign = tx.type === "income" ? 1 : -1;
        byMonth.set(month, (byMonth.get(month) ?? 0) + sign * tx.amount);
    }

    for (const [month, net] of byMonth) {
        if (month < start) running += net;
    }

    const points = [];

    for (let i = 0; i < 8; i++) {
        const month = addMonths(start, i);
        running += initialByMonth.get(month) ?? 0;
        running += byMonth.get(month) ?? 0;
        points.push({ month, balance: running });
    }

    return points;
}

function metricRow(label, value, hidden, tone, isNet = false) {
    return h(
        "div",
        { class: `dash-metric${isNet ? " dash-metric-net" : ""}` },
        h("span", { class: "dash-metric-label" }, label),
        h("span", { class: `dash-metric-value num ${tone}`, title: hidden ? undefined : formatVND(value) }, shownCompact(value, hidden))
    );
}

function summaryColumn(month, summary, hidden) {
    const tone = summary.net > 0 ? "dash-pos" : summary.net < 0 ? "dash-neg" : "dash-muted";

    return h(
        "div",
        { class: "dash-compare-col" },
        h("p", { class: "dash-month" }, monthHeading(month)),
        h("div", { class: "dash-ledger" },
            metricRow(t("dash.income"), summary.income, hidden, "dash-pos"),
            metricRow(t("dash.expense"), summary.expense, hidden, "dash-neg"),
            metricRow(t("dash.net"), summary.net, hidden, tone, true)
        )
    );
}

function summaryFlow(summary, hidden) {
    const spentRatio = summary.income > 0 ? summary.expense / summary.income : 0;
    const spentPercent = summary.income > 0 ? Math.round(spentRatio * 100) : null;
    const spentWidth = summary.income > 0
        ? Math.min(100, Math.max(0, spentRatio * 100))
        : summary.expense > 0 ? 100 : 0;
    const status = summary.income > 0
        ? t("dash.spent_ratio", spentPercent)
        : summary.expense > 0 ? t("dash.no_income_ratio") : t("dash.no_flow");
    const netText = hidden
        ? "\u2022\u2022\u2022\u2022"
        : `${summary.net > 0 ? "+" : ""}${formatCompactMoney(summary.net)}`;
    const netTone = summary.net > 0 ? "dash-pos" : summary.net < 0 ? "dash-neg" : "dash-muted";
    const remainingWidth = summary.income > 0 ? 100 - spentWidth : 0;
    const hasFlow = summary.income > 0 || summary.expense > 0;

    return h("div", { class: "dash-flow" },
        h("div", {
            class: `dash-flow-track${hasFlow ? "" : " is-empty"}`,
            role: "img",
            "aria-label": summary.income > 0
                ? t("dash.spent_ratio", spentPercent)
                : status
        },
        h("span", { class: "dash-flow-spent", style: { width: `${spentWidth}%` } }),
        h("span", { class: "dash-flow-remaining", style: { width: `${remainingWidth}%` } })),
        h("div", { class: "dash-flow-caption" },
            h("span", { class: "dash-flow-status" }, status),
            h("strong", {
                class: `dash-flow-net num ${netTone}`,
                title: hidden ? undefined : formatVND(summary.net)
            }, netText)
        )
    );
}

function smoothLine(points, minY, maxY) {
    if (points.length < 2) return `M ${points[0].x} ${points[0].y}`;

    let d = `M ${points[0].x} ${points[0].y}`;
    const clampY = value => Math.max(minY, Math.min(maxY, value));

    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i - 1] || points[i];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[i + 2] || p2;
        const c1x = p1.x + (p2.x - p0.x) / 6;
        const c1y = clampY(p1.y + (p2.y - p0.y) / 6);
        const c2x = p2.x - (p3.x - p1.x) / 6;
        const c2y = clampY(p2.y - (p3.y - p1.y) / 6);

        d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
    }

    return d;
}

function areaChart(points) {
    const width = 320;
    const height = 112;
    const padX = 6;
    const padTop = 10;
    const padBottom = 8;
    const values = points.map(point => point.balance);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min;
    const padding = range > 0 ? range * 0.15 : Math.max(Math.abs(min) * 0.15, 1);
    const minValue = min - padding;
    const maxValue = max + padding;
    const span = maxValue - minValue;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;
    const coords = points.map((point, index) => ({
        x: padX + (index / (points.length - 1)) * innerW,
        y: padTop + (1 - (point.balance - minValue) / span) * innerH
    }));
    const line = smoothLine(coords, padTop, height - padBottom);
    const first = coords[0];
    const last = coords[coords.length - 1];
    const baseY = height - padBottom;
    const area = `${line} L ${last.x} ${baseY} L ${first.x} ${baseY} Z`;

    return svg(
        "svg",
        {
            viewBox: `0 0 ${width} ${height}`,
            class: "dash-area",
            preserveAspectRatio: "none",
            role: "img",
            "aria-label": t("dash.balance")
        },
        svg("defs", {},
            svg("linearGradient", { id: "dash-balance-fill", x1: "0", y1: "0", x2: "0", y2: "1" },
                svg("stop", { offset: "0%", "stop-color": "var(--balance-area)", "stop-opacity": "0.8" }),
                svg("stop", { offset: "100%", "stop-color": "var(--balance-area)", "stop-opacity": "0.05" })
            )
        ),
        svg("path", { d: area, fill: "url(#dash-balance-fill)" }),
        svg("path", {
            d: line,
            fill: "none",
            stroke: "var(--income)",
            "stroke-width": "2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "vector-effect": "non-scaling-stroke"
        })
    );
}

function card(title, iconName, body, extra, className = "") {
    return h(
        "section",
        { class: `dash-card${className ? ` ${className}` : ""}` },
        h("div", { class: "dash-card-head" },
            h("h2", { class: "dash-card-title" }, icon(iconName, 18), title),
            extra
        ),
        h("div", { class: "dash-card-body" }, body)
    );
}

export async function renderHome() {
    const { wallets, balances, transactions } = await getWalletSnapshot();

    const hidden = prefs.get("hideBalance", false);
    const now = currentMonth();
    const previous = addMonths(now, -1);
    const thisMonth = summarizeMonth(transactions, now);
    const lastMonth = summarizeMonth(transactions, previous);
    const lastUsed = lastUsedByWallet(transactions);
    const days = last7Days(transactions);
    const trend = balanceTrend(wallets, transactions);
    const maxExpense = Math.max(...days.map(day => day.expense), 0);
    const today = toDateString(new Date());
    const totalBalance = [...balances.values()].reduce((sum, balance) => sum + balance, 0);
    const previousBalance = totalBalance - thisMonth.net;
    const balanceChange = previousBalance === 0
        ? totalBalance === 0 ? 0 : null
        : ((totalBalance - previousBalance) / Math.abs(previousBalance)) * 100;
    const balanceChangeLabel = balanceChange === null ? "—%" : percentageLabel(balanceChange);

    let owned = 0;
    let creditDebt = 0;
    let hasCreditWallet = false;

    for (const wallet of wallets) {
        const balance = balances.get(wallet.id) ?? 0;
        if (isCreditWallet(wallet)) hasCreditWallet = true;
        if (balance > 0) owned += balance;
        else if (balance < 0) creditDebt += -balance;
    }

    const showCredit = hasCreditWallet || creditDebt > 0;

    const heroEye = h("button", {
        class: "dash-hero-eye",
        type: "button",
        "aria-label": hidden ? t("home.show_balance") : t("home.hide_balance"),
        onclick: () => {
            prefs.set("hideBalance", !hidden);
            refresh();
        }
    }, icon(hidden ? "eyeOff" : "eye", 18));

    const heroCard = h("section", { class: "dash-hero" },
        h("div", { class: "dash-hero-heading" },
            h("span", { class: "dash-hero-label" }, t("home.current_balance")),
            heroEye
        ),
        h("strong", { class: "dash-hero-total num" }, maskedMoney(totalBalance, hidden)),
        h("div", { class: "dash-hero-change-row" },
            h("span", {
                class: "dash-hero-change",
                "aria-label": `${balanceChangeLabel} ${t("home.balance_change")}`,
                title: balanceChange === null ? t("home.change_unavailable") : undefined
            },
            balanceChange === null
                ? null
                : icon(balanceChange >= 0 ? "trendingUp" : "trendingDown", 14),
            balanceChangeLabel),
            h("span", { class: "dash-hero-change-caption" }, t("home.balance_change"))
        ),
        h("div", { class: "dash-hero-actions" },
            h("button", { class: "dash-quick-btn", type: "button", onclick: () => openTransactionForm() },
                icon("plus", 18),
                h("span", {}, t("home.quick_add"))
            ),
            h("button", {
                class: "dash-quick-btn",
                type: "button",
                disabled: wallets.length < 2,
                title: wallets.length < 2 ? t("need_2w") : undefined,
                onclick: () => openTransactionForm(null, { initialType: "transfer" })
            },
            icon("catTransfer", 18),
            h("span", {}, t("home.quick_transfer"))),
            h("a", { class: "dash-quick-btn", href: "#history" },
                icon("list", 18),
                h("span", {}, t("home.quick_history"))
            ),
            h("a", { class: "dash-quick-btn", href: "#budgets" },
                icon("target", 18),
                h("span", {}, t("home.quick_budgets"))
            )
        )
    );

    const summaryCard = card(
        t("dash.summary"),
        "chart",
        h(
            "div",
            { class: "dash-summary-body" },
            h("div", { class: "dash-compare" },
                summaryColumn(now, thisMonth, hidden),
                summaryColumn(previous, lastMonth, hidden)
            ),
            summaryFlow(thisMonth, hidden)
        ),
        undefined,
        "dash-card-summary"
    );

    const accountsCard = card(
        t("dash.accounts"),
        "wallet",
        h("div", { class: "dash-accounts" },
            wallets.map(wallet => {
                const balance = balances.get(wallet.id) ?? 0;
                const used = lastUsed.get(wallet.id);

                return h("button", {
                    class: "dash-account",
                    type: "button",
                    onclick: () => openWalletForm(wallet)
                },
                h("span", { class: "dash-account-main" },
                    h("span", { class: "dash-account-heading" },
                        walletVisual(wallet, "dash-account-icon"),
                        h("span", { class: "dash-account-name" }, wallet.name)
                    ),
                    h("span", { class: "dash-account-sub" }, used ? t("dash.last_used", formatDMY(used)) : t("dash.never_used"))
                ),
                h("span", {
                    class: `dash-account-bal num ${balance < 0 ? "dash-neg" : "dash-pos"}`
                }, maskedMoney(balance, hidden)));
            }),
            h("button", {
                class: "btn btn-ghost btn-icon dash-add",
                type: "button",
                onclick: () => openWalletForm()
            }, icon("plus", 18), t("home.add_wallet"))
        )
    );

    const expensesCard = card(
        t("dash.expenses_7d"),
        "bars",
        h("div", {
            class: "dash-bars",
            role: "img",
            "aria-label": `${t("dash.expenses_7d")}: ${days.map(day => `${day.label}: ${hidden ? "••••" : formatVND(day.expense)}`).join("; ")}`
        },
            days.map(day => {
                const height = maxExpense > 0 && day.expense > 0
                    ? Math.max(8, Math.round((day.expense / maxExpense) * 100))
                    : 0;
                const highlighted = maxExpense > 0 &&
                    (day.expense === maxExpense || (day.iso === today && day.expense > 0));
                const amountTitle = hidden ? undefined : formatVND(day.expense);

                return h("div", { class: "dash-bar-col" },
                    h("div", { class: "dash-bar-track", title: amountTitle },
                        h("span", {
                            class: `dash-bar-val num${highlighted ? " is-highlight" : ""}`,
                            style: { bottom: `calc(${height}% + 4px)` },
                            title: amountTitle
                        }, shownCompact(day.expense, hidden)),
                        day.expense === 0 ? h("span", { class: "dash-bar-zero", "aria-hidden": "true" }) : null,
                        h("div", {
                            class: `dash-bar${highlighted ? " is-highlight" : ""}`,
                            style: { height: `${height}%` },
                            title: amountTitle,
                            "aria-hidden": "true"
                        })
                    ),
                    h("span", { class: `dash-bar-date num${day.iso === today ? " is-current" : ""}` }, day.label)
                );
            })
        ),
        undefined,
        "dash-card-expenses"
    );

    const balanceCard = card(
        t("dash.balance"),
        "trend",
        h("div", { class: "dash-balance-body" },
            h("div", { class: showCredit ? "dash-figures" : "dash-figures is-single" },
                h("div", { class: "dash-figure" },
                    h("span", { class: "dash-figure-label" }, t("dash.owned")),
                    h("strong", { class: "dash-figure-value num dash-pos" }, maskedMoney(owned, hidden))
                ),
                showCredit
                    ? h("div", { class: "dash-figure" },
                        h("span", { class: "dash-figure-label" }, t("dash.credit")),
                        h("strong", { class: "dash-figure-value num dash-neg" }, maskedMoney(creditDebt, hidden))
                    )
                    : null
            ),
            areaChart(trend),
            h("div", { class: "dash-axis" },
                trend.map(point => h("span", { class: "num" }, formatMMYY(point.month)))
            )
        ),
    );

    const needBackup = transactions.length >= 10 && daysSince(prefs.get("lastBackup")) > 30;
    const backupBanner = needBackup
        ? h(
            "section",
            { class: "banner", role: "note" },
            h("p", {}, t("home.backup_msg")),
            h("a", { class: "btn btn-secondary", href: "#more" }, t("home.backup_now"))
        )
        : null;

    return h(
        "div",
        { class: "page page-dash" },
        pageHeader(t("nav.overview")),
        backupBanner,
        heroCard,
        h("div", { class: "dash-grid" }, summaryCard, accountsCard, expensesCard, balanceCard)
    );
}
