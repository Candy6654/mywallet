import { h, svg, icon, prefs, maskedMoney, daysSince, formatDashAmount } from "../ui.js";
import { refresh } from "../state.js";
import { getWallets, getAllBalances } from "../wallets.js";
import { getTransactions } from "../transactions.js";
import { t, tRaw, getLanguage } from "../i18n.js";
import { pageHeader } from "./components.js";
import { openWalletForm } from "./forms.js";
import { formatVND, toDateString, currentMonth, addMonths } from "../utils.js";

const GAUGE_GREEN = "#16A34A";
const GAUGE_RED = "#DC2626";
const GAUGE_TRACK = "#E2E8F0";
const AREA_BLUE = "#3B82F6";

function shownCompact(value, hidden) {
    return hidden ? "\u2022\u2022\u2022\u2022" : formatDashAmount(value);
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
    const base = wallets.reduce((sum, wallet) => sum + (Number(wallet.initialBalance) || 0), 0);
    const byMonth = new Map();

    for (const tx of transactions) {
        if (tx.type === "income") byMonth.set(tx.month, (byMonth.get(tx.month) ?? 0) + tx.amount);
        else if (tx.type === "expense") byMonth.set(tx.month, (byMonth.get(tx.month) ?? 0) - tx.amount);
    }

    const end = currentMonth();
    const start = addMonths(end, -7);
    let running = base;

    for (const [month, net] of byMonth) {
        if (month < start) running += net;
    }

    const points = [];

    for (let i = 0; i < 8; i++) {
        const month = addMonths(start, i);
        running += byMonth.get(month) ?? 0;
        points.push({ month, balance: running });
    }

    return points;
}

function halfGauge(income, expense) {
    const r = 36;
    const cx = 46;
    const cy = 46;
    const d = `M ${cx - r} ${cy} A ${r} ${r} 0 0 0 ${cx + r} ${cy}`;
    const total = income + expense;
    const gap = income > 0 && expense > 0 ? 3 : 0;
    const incomeShare = total ? (income / total) * 100 : 0;
    const expenseShare = total ? (expense / total) * 100 : 0;
    const incomeDraw = Math.max(0, incomeShare - gap / 2);
    const expenseDraw = Math.max(0, expenseShare - gap / 2);

    const arc = extra => svg("path", {
        d,
        fill: "none",
        pathLength: "100",
        "stroke-linecap": "round",
        "stroke-width": "9",
        ...extra
    });

    return svg(
        "svg",
        {
            viewBox: "0 0 92 54",
            class: "dash-gauge",
            role: "img",
            "aria-label": t("dash.gauge", formatVND(income), formatVND(expense))
        },
        arc({ stroke: GAUGE_TRACK }),
        incomeDraw > 0 ? arc({
            stroke: GAUGE_GREEN,
            "stroke-dasharray": `${incomeDraw} ${100 - incomeDraw}`
        }) : null,
        expenseDraw > 0 ? arc({
            stroke: GAUGE_RED,
            "stroke-dasharray": `${expenseDraw} ${100 - expenseDraw}`,
            "stroke-dashoffset": String(-(incomeDraw + gap))
        }) : null
    );
}

function metricRow(label, value, hidden, tone) {
    return h(
        "div",
        { class: "dash-metric" },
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
        h(
            "div",
            { class: "dash-gauge-row" },
            halfGauge(summary.income, summary.expense),
            h(
                "div",
                { class: "dash-metrics" },
                metricRow(t("dash.income"), summary.income, hidden, "dash-pos"),
                metricRow(t("dash.expense"), summary.expense, hidden, "dash-neg"),
                metricRow(t("dash.total"), summary.net, hidden, tone)
            )
        )
    );
}

function smoothLine(points) {
    if (points.length < 2) return `M ${points[0].x} ${points[0].y}`;

    let d = `M ${points[0].x} ${points[0].y}`;

    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i - 1] || points[i];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[i + 2] || p2;
        const c1x = p1.x + (p2.x - p0.x) / 6;
        const c1y = p1.y + (p2.y - p0.y) / 6;
        const c2x = p2.x - (p3.x - p1.x) / 6;
        const c2y = p2.y - (p3.y - p1.y) / 6;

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
    let min = Math.min(...values);
    let max = Math.max(...values);

    if (min === max) {
        min -= 1;
        max += 1;
    }

    const span = max - min;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;
    const coords = points.map((point, index) => ({
        x: padX + (index / (points.length - 1)) * innerW,
        y: padTop + (1 - (point.balance - min) / span) * innerH
    }));
    const line = smoothLine(coords);
    const first = coords[0];
    const last = coords[coords.length - 1];
    const baseY = height - 1;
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
                svg("stop", { offset: "0%", "stop-color": "#93C5FD", "stop-opacity": "0.85" }),
                svg("stop", { offset: "100%", "stop-color": "#93C5FD", "stop-opacity": "0.05" })
            )
        ),
        svg("path", { d: area, fill: "url(#dash-balance-fill)" }),
        svg("path", {
            d: line,
            fill: "none",
            stroke: AREA_BLUE,
            "stroke-width": "2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "vector-effect": "non-scaling-stroke"
        })
    );
}

function card(title, iconName, body, extra) {
    return h(
        "section",
        { class: "dash-card" },
        h("div", { class: "dash-card-head" },
            h("h2", { class: "dash-card-title" }, icon(iconName, 18), title),
            extra
        ),
        body
    );
}

export async function renderHome() {
    const [wallets, balances, transactions] = await Promise.all([
        getWallets(),
        getAllBalances(),
        getTransactions()
    ]);

    const hidden = prefs.get("hideBalance", false);
    const now = currentMonth();
    const previous = addMonths(now, -1);
    const thisMonth = summarizeMonth(transactions, now);
    const lastMonth = summarizeMonth(transactions, previous);
    const lastUsed = lastUsedByWallet(transactions);
    const days = last7Days(transactions);
    const trend = balanceTrend(wallets, transactions);
    const maxExpense = Math.max(...days.map(day => day.expense), 0);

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

    const eye = h("button", {
        class: "icon-btn dash-eye",
        type: "button",
        "aria-label": hidden ? t("home.show_balance") : t("home.hide_balance"),
        onclick: () => {
            prefs.set("hideBalance", !hidden);
            refresh();
        }
    }, icon(hidden ? "eyeOff" : "eye", 18));

    const summaryCard = card(
        t("dash.summary"),
        "chart",
        h(
            "div",
            { class: "dash-compare" },
            summaryColumn(now, thisMonth, hidden),
            summaryColumn(previous, lastMonth, hidden)
        )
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
                    h("span", { class: "dash-account-name" }, wallet.name),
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
        h("div", { class: "dash-bars", role: "img", "aria-label": t("dash.expenses_7d") },
            days.map(day => {
                const height = maxExpense > 0 && day.expense > 0
                    ? Math.max(8, Math.round((day.expense / maxExpense) * 100))
                    : 0;

                return h("div", { class: "dash-bar-col" },
                    h("span", {
                        class: `dash-bar-val num ${day.expense > 0 ? "dash-neg" : "dash-zero"}`,
                        title: hidden ? undefined : formatVND(day.expense)
                    }, shownCompact(day.expense, hidden)),
                    h("div", { class: "dash-bar-track" },
                        h("div", {
                            class: "dash-bar",
                            style: { height: `${height}%` }
                        })
                    ),
                    h("span", { class: "dash-bar-date num" }, day.label)
                );
            })
        )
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
        eye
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
        h("div", { class: "dash-grid" }, summaryCard, accountsCard, expensesCard, balanceCard)
    );
}
