import { h, svg, icon, money, formatCompact, formatMonthLabel, categoryStyle, bubble } from "../ui.js";
import { state, refresh } from "../state.js";
import { getMonthlySummary, getTrend, getYearlySummary } from "../statistics.js";
import { currentMonth } from "../utils.js";
import { t } from "../i18n.js";
import { pageHeader, sectionHead, monthSwitcher, emptyState } from "./components.js";

/* ================================================================
   Donut chart (tháng)
   ================================================================ */
function donutChart(summary) {
    const radius = 15.9155;
    const slices = [];
    let offset = 25;

    for (const item of summary.byCategory) {
        const percent = (item.total / summary.expense) * 100;
        const gap = summary.byCategory.length > 1 ? 0.7 : 0;
        const length = Math.max(percent - gap, 0.2);

        slices.push(svg("circle", {
            cx: 21, cy: 21, r: radius,
            fill: "none",
            stroke: categoryStyle(item.category).color,
            "stroke-width": 5.4,
            "stroke-dasharray": `${length} ${100 - length}`,
            "stroke-dashoffset": offset
        }));
        offset -= percent;
    }

    return h(
        "div",
        { class: "donut", role: "img", "aria-label": `${t("stats.total_expense")} ${money(summary.expense)}` },
        svg("svg",
            { viewBox: "0 0 42 42", "aria-hidden": "true" },
            svg("circle", { cx: 21, cy: 21, r: radius, fill: "none", class: "donut-track", "stroke-width": 5.4 }),
            ...slices
        ),
        h("div", { class: "donut-center" },
            h("span", { class: "donut-label" }, t("stats.total_expense")),
            h("strong", { class: "num" }, formatCompact(summary.expense))
        )
    );
}

/* ================================================================
   Trend chart (6 tháng hoặc 12 tháng)
   ================================================================ */
function trendChart(rows, { cols = 6 } = {}) {
    const max = Math.max(1, ...rows.flatMap(r => [r.income, r.expense]));
    const peak = Math.max(0, ...rows.flatMap(r => [r.income, r.expense]));
    const peakRow = peak > 0 ? rows.find(r => r.income === peak || r.expense === peak) : null;
    const peakType = peakRow && peakRow.income === peak ? "income" : "expense";
    const barHeight = value => (value > 0 ? `max(${(value / max) * 100}%, 4px)` : "0");
    const extraClass = cols === 12 ? " trend-12" : " trend-6";

    const chart = h(
        "div",
        { class: `trend${extraClass}`, role: "img", "aria-label": cols === 12 ? t("stats.monthly_compare") : t("stats.trend_title") },
        rows.map(row => {
            const monthLabel = formatMonthLabel(row.month);
            const incomeTitle = `${monthLabel} — ${t("home.income")}: ${money(row.income)}`;
            const expenseTitle = `${monthLabel} — ${t("home.expense")}: ${money(row.expense)}`;

            return h("div",
                {
                    class: "trend-col" + (row.month === state.month ? " is-current" : ""),
                    title: `${incomeTitle}; ${expenseTitle}`
                },
                h("div", {
                    class: `bars${cols === 6 ? " bar-pair" : ""}${cols === 6 && (row.income > 0) !== (row.expense > 0) ? " is-single" : ""}`
                },
                    row.income > 0
                        ? h("div", {
                            class: "bar-slot is-income",
                            style: { height: barHeight(row.income) }
                        },
                            h("span", {
                                class: `bar bar-income${peak > 0 && row.income === peak ? " bar-highlight" : ""}`,
                                title: incomeTitle,
                                "aria-label": incomeTitle
                            }),
                            h("span", { class: "bar-value is-income num", title: incomeTitle }, formatCompact(row.income))
                        )
                        : null,
                    row.expense > 0
                        ? h("div", {
                            class: "bar-slot is-expense",
                            style: { height: barHeight(row.expense) }
                        },
                            h("span", {
                                class: `bar bar-expense${peak > 0 && row.expense === peak ? " bar-highlight" : ""}`,
                                title: expenseTitle,
                                "aria-label": expenseTitle
                            }),
                            row === peakRow && peakType === "expense"
                                ? h("span", { class: "bar-value is-expense num", title: expenseTitle }, formatCompact(row.expense))
                                : null
                        )
                        : null
                ),
                h("span", { class: "trend-label" }, t("stats.month_prefix") + Number(row.month.slice(5))),
                cols === 12
                    ? h("span", { class: "trend-value num", title: expenseTitle }, formatCompact(row.expense))
                    : null
            );
        })
    );

    const scroller = h("div", { class: "trend-scroll" }, chart);
    requestAnimationFrame(() => {
        if (window.innerWidth <= 768) {
            scroller.scrollLeft = scroller.scrollWidth;
        }
    });

    return scroller;
}

/* ================================================================
   Yearly report
   ================================================================ */
async function renderYearlyView() {
    const year = state.statsYear ?? new Date().getFullYear();
    const ys = await getYearlySummary(year);

    const savingsRate = ys.income > 0 ? Math.round((ys.net / ys.income) * 100) : 0;
    const netColor = ys.net >= 0 ? "var(--income,#16a34a)" : "var(--expense,#dc2626)";

    // 3 KPI cards
    const kpiGrid = h("div", { class: "year-kpi" },
        h("div", { class: "year-kpi-card" },
            h("span", { class: "year-kpi-label" }, t("stats.yearly_income")),
            h("span", { class: "year-kpi-value amt-income num" }, money(ys.income))
        ),
        h("div", { class: "year-kpi-card" },
            h("span", { class: "year-kpi-label" }, t("stats.yearly_expense")),
            h("span", { class: "year-kpi-value amt-out num" }, money(ys.expense))
        ),
        h("div", { class: "year-kpi-card" },
            h("span", { class: "year-kpi-label" }, `${t("stats.savings")} (${savingsRate}%)`),
            h("span", { class: "year-kpi-value num", style: { color: netColor } }, money(ys.net, { sign: true }))
        )
    );

    // 12-month bar chart
    const chartPanel = h("section", { class: "panel" },
        sectionHead(t("stats.monthly_compare")),
        trendChart(ys.byMonth, { cols: 12 }),
        h("div", { class: "chart-key" },
            h("span", { class: "key" }, h("i", { class: "key-dot key-income" }), t("stats.income_key")),
            h("span", { class: "key" }, h("i", { class: "key-dot key-expense" }), t("home.expense"))
        )
    );

    // Category ranking
    const totalExpense = ys.byCategory.reduce((s, c) => s + c.total, 0) || 1;
    const catRanking = ys.byCategory.length === 0
        ? h("p", { class: "muted" }, t("stats.no_year_data"))
        : h("div", { class: "year-cat-table" },
            ys.byCategory.map(cat => {
                const pct = Math.round((cat.total / totalExpense) * 100);
                const color = categoryStyle(cat.category).color;
                return h("div", { class: "year-cat-row" },
                    bubble(cat.category),
                    h("div", { class: "year-cat-info" },
                        h("span", { class: "year-cat-name" }, cat.name),
                        h("div", { class: "year-cat-bar-wrap" },
                            h("div", { class: "year-cat-bar", style: { width: `${pct}%`, background: color } })
                        )
                    ),
                    h("span", { class: "year-cat-pct" }, `${pct}%`),
                    h("span", { class: "year-cat-amt num" }, money(cat.total))
                );
            })
        );

    const catPanel = h("section", { class: "panel" },
        sectionHead(t("stats.category_rank")),
        catRanking
    );

    return [kpiGrid, chartPanel, catPanel];
}

/* ================================================================
   Monthly report
   ================================================================ */
async function renderMonthlyView() {
    const [summary, trend] = await Promise.all([getMonthlySummary(state.month), getTrend(state.month, 6)]);

    const [year, monthNumber] = state.month.split("-").map(Number);
    const daysInMonth = new Date(year, monthNumber, 0).getDate();
    const daysCounted = state.month === currentMonth() ? new Date().getDate() : daysInMonth;
    const average = Math.round(summary.expense / daysCounted);
    const topDay = summary.byDay.reduce((best, day) => (day.expense > (best?.expense ?? 0) ? day : best), null);

    const netText = summary.net > 0 ? `+${formatCompact(summary.net)}` : formatCompact(summary.net);
    const overview = h("section", { class: "panel stats-overview" },
        monthSwitcher(),
        h("div", { class: "flow" },
            h("div", { class: "flow-item" },
                h("span", { class: "flow-label" }, t("home.income")),
                h("span", {
                    class: "flow-value amt-income num",
                    title: money(summary.income),
                    "aria-label": `${t("home.income")}: ${money(summary.income)}`
                }, formatCompact(summary.income))
            ),
            h("div", { class: "flow-item" },
                h("span", { class: "flow-label" }, t("home.expense")),
                h("span", {
                    class: "flow-value amt-out num",
                    title: money(summary.expense),
                    "aria-label": `${t("home.expense")}: ${money(summary.expense)}`
                }, formatCompact(summary.expense))
            )
        ),
        h("p", { class: "net stats-net" }, t("stats.remaining"),
            h("strong", {
                class: `num ${summary.net >= 0 ? "amt-income" : "amt-out"}`,
                title: money(summary.net, { sign: true }),
                "aria-label": money(summary.net, { sign: true })
            }, netText)
        )
    );

    const categoryPanel = h("section", { class: "panel" },
        sectionHead(t("stats.by_category")),
        summary.expense === 0
            ? emptyState({ iconName: "chart", title: t("stats.no_expense"), text: t("stats.chart_hint") })
            : h("div", { class: "category-stats" },
                donutChart(summary),
                h("ul", { class: "legend" },
                    summary.byCategory.map(item =>
                        h("li", { class: "legend-row" },
                            bubble(item.category),
                            h("span", { class: "legend-name" }, item.name),
                            h("span", { class: "legend-percent num" }, `${String(item.percent).replace(".", ",")}%`),
                            h("span", { class: "legend-amount num" }, money(item.total))
                        )
                    )
                )
            )
    );

    const insightPanel = summary.expense > 0
        ? h("section", { class: "panel insights" },
            h("div", { class: "insight-card" },
                h("p", { class: "hint" }, t("stats.daily_avg")),
                h("p", {
                    class: "insight-value num",
                    title: money(average),
                    "aria-label": `${t("stats.daily_avg")}: ${money(average)}`
                }, formatCompact(average))
            ),
            topDay
                ? h("div", { class: "insight-card" },
                    h("p", { class: "hint" }, t("stats.top_day", `${topDay.date.slice(8)}/${topDay.date.slice(5, 7)}`)),
                    h("p", {
                        class: "insight-value num",
                        title: money(topDay.expense),
                        "aria-label": `${t("stats.top_day", `${topDay.date.slice(8)}/${topDay.date.slice(5, 7)}`)}: ${money(topDay.expense)}`
                    }, formatCompact(topDay.expense))
                )
                : null
        )
        : null;

    const trendPanel = h("section", { class: "panel" },
        sectionHead(t("stats.trend_title")),
        trendChart(trend),
        h("div", { class: "chart-key" },
            h("span", { class: "key" }, h("i", { class: "key-dot key-income" }), t("stats.income_key")),
            h("span", { class: "key" }, h("i", { class: "key-dot key-expense" }), t("stats.expense_key"))
        )
    );

    return [overview, categoryPanel, insightPanel, trendPanel];
}

/* ================================================================
   Main render
   ================================================================ */
export async function renderStats() {
    if (!state.statsMode) state.statsMode = "monthly";
    if (!state.statsYear) state.statsYear = new Date().getFullYear();

    const isYearly = state.statsMode === "yearly";

    const modeBtns = [
        ["monthly", t("stats.monthly_mode")],
        ["yearly", t("stats.yearly_mode")]
    ].map(([mode, label]) =>
        h("button", {
            class: "stats-mode-btn",
            type: "button",
            "aria-pressed": String(state.statsMode === mode),
            onclick: () => {
                state.statsMode = mode;
                refresh();
            }
        }, label)
    );

    const modeSwitcher = h("div", { class: "stats-mode-switcher" }, ...modeBtns);

    let contentNodes;

    if (isYearly) {
        const yearLabel = h("span", { class: "year-nav-label" }, String(state.statsYear));
        const yearNav = h("div", { class: "year-nav" },
            h("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": String(state.statsYear - 1),
                onclick: () => { state.statsYear--; refresh(); }
            }, icon("chevronLeft")),
            yearLabel,
            h("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": String(state.statsYear + 1),
                onclick: () => { state.statsYear++; refresh(); }
            }, icon("chevronRight"))
        );

        const yearlyNodes = await renderYearlyView();
        contentNodes = [
            h("section", { class: "panel" }, modeSwitcher, yearNav),
            ...yearlyNodes
        ];
    } else {
        const monthlyNodes = await renderMonthlyView();
        contentNodes = [
            h("section", { class: "panel" }, modeSwitcher),
            ...monthlyNodes
        ];
    }

    return h("div", { class: "page stats-page" }, pageHeader(t("nav.stats")), ...contentNodes);
}
