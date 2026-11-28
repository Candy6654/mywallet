import { h, svg, money, formatCompact, formatMonthLabel, categoryStyle, bubble } from "../ui.js";
import { state, refresh } from "../state.js";
import { getMonthlySummary, getTrend, getYearlySummary } from "../statistics.js";
import { currentMonth } from "../utils.js";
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
        { class: "donut", role: "img", "aria-label": `Tổng chi ${money(summary.expense)}` },
        svg("svg",
            { viewBox: "0 0 42 42", "aria-hidden": "true" },
            svg("circle", { cx: 21, cy: 21, r: radius, fill: "none", class: "donut-track", "stroke-width": 5.4 }),
            ...slices
        ),
        h("div", { class: "donut-center" },
            h("span", { class: "donut-label" }, "Tổng chi"),
            h("strong", { class: "num" }, formatCompact(summary.expense))
        )
    );
}

/* ================================================================
   Trend chart (6 tháng hoặc 12 tháng)
   ================================================================ */
function trendChart(rows, { cols = 6 } = {}) {
    const max = Math.max(1, ...rows.flatMap(r => [r.income, r.expense]));
    const barHeight = value => (value > 0 ? `max(${(value / max) * 100}%, 4px)` : "0");
    const extraClass = cols === 12 ? " trend-12" : "";

    return h(
        "div",
        { class: `trend${extraClass}`, role: "img", "aria-label": `Biểu đồ ${cols} tháng` },
        rows.map(row =>
            h("div",
                {
                    class: "trend-col" + (row.month === state.month ? " is-current" : ""),
                    title: `${formatMonthLabel(row.month)}: thu ${money(row.income)}, chi ${money(row.expense)}`
                },
                h("div", { class: "bars" },
                    h("span", { class: "bar bar-income", style: { height: barHeight(row.income) } }),
                    h("span", { class: "bar bar-expense", style: { height: barHeight(row.expense) } })
                ),
                h("span", { class: "trend-label" }, "T" + Number(row.month.slice(5))),
                h("span", { class: "trend-value num" }, formatCompact(row.expense))
            )
        )
    );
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
            h("span", { class: "year-kpi-label" }, "Tổng thu nhập"),
            h("span", { class: "year-kpi-value amt-income num" }, money(ys.income))
        ),
        h("div", { class: "year-kpi-card" },
            h("span", { class: "year-kpi-label" }, "Tổng chi tiêu"),
            h("span", { class: "year-kpi-value amt-out num" }, money(ys.expense))
        ),
        h("div", { class: "year-kpi-card" },
            h("span", { class: "year-kpi-label" }, `Tiết kiệm (${savingsRate}%)`),
            h("span", { class: "year-kpi-value num", style: { color: netColor } }, money(ys.net, { sign: true }))
        )
    );

    // 12-month bar chart
    const rows12 = ys.byMonth.map(m => ({ month: `${year}-${String(m.month).padStart(2, "0")}`, income: m.income, expense: m.expense }));
    const chartPanel = h("section", { class: "panel" },
        sectionHead("Biến động thu chi 12 tháng"),
        trendChart(rows12, { cols: 12 }),
        h("div", { class: "chart-key" },
            h("span", { class: "key" }, h("i", { class: "key-dot key-income" }), "Thu nhập"),
            h("span", { class: "key" }, h("i", { class: "key-dot key-expense" }), "Chi tiêu")
        )
    );

    // Category ranking
    const totalExpense = ys.byCategory.reduce((s, c) => s + c.total, 0) || 1;
    const catRanking = ys.byCategory.length === 0
        ? h("p", { class: "muted" }, "Chưa có khoản chi nào trong năm.")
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
        sectionHead("Tỷ trọng chi tiêu theo danh mục"),
        catRanking
    );

    return [kpiGrid, chartPanel, catPanel];
}

/* ================================================================
   Monthly report (giữ nguyên logic cũ)
   ================================================================ */
async function renderMonthlyView() {
    const [summary, trend] = await Promise.all([getMonthlySummary(state.month), getTrend(state.month, 6)]);

    const [year, monthNumber] = state.month.split("-").map(Number);
    const daysInMonth = new Date(year, monthNumber, 0).getDate();
    const daysCounted = state.month === currentMonth() ? new Date().getDate() : daysInMonth;
    const average = Math.round(summary.expense / daysCounted);
    const topDay = summary.byDay.reduce((best, day) => (day.expense > (best?.expense ?? 0) ? day : best), null);

    const overview = h("section", { class: "panel" },
        monthSwitcher(),
        h("div", { class: "flow" },
            h("div", { class: "flow-item" }, h("span", { class: "flow-label" }, "Thu nhập"), h("span", { class: "flow-value amt-income num" }, money(summary.income))),
            h("div", { class: "flow-item" }, h("span", { class: "flow-label" }, "Chi tiêu"), h("span", { class: "flow-value amt-out num" }, money(summary.expense)))
        ),
        h("p", { class: "net" }, "Còn lại trong tháng ",
            h("strong", { class: `num ${summary.net >= 0 ? "amt-income" : "amt-out"}` }, money(summary.net, { sign: true }))
        )
    );

    const categoryPanel = h("section", { class: "panel" },
        sectionHead("Chi tiêu theo danh mục"),
        summary.expense === 0
            ? emptyState({ iconName: "pieChart", title: "Chưa có khoản chi nào", text: "Biểu đồ sẽ hiện khi tháng này có chi tiêu." })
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
            h("div", {},
                h("p", { class: "hint" }, "Chi trung bình mỗi ngày"),
                h("p", { class: "insight-value num" }, money(average))
            ),
            topDay
                ? h("div", {},
                    h("p", { class: "hint" }, `Ngày chi nhiều nhất: ${topDay.date.slice(8)}/${topDay.date.slice(5, 7)}`),
                    h("p", { class: "insight-value num" }, money(topDay.expense))
                )
                : null
        )
        : null;

    const trendPanel = h("section", { class: "panel" },
        sectionHead("Thu và chi 6 tháng gần nhất"),
        trendChart(trend),
        h("div", { class: "chart-key" },
            h("span", { class: "key" }, h("i", { class: "key-dot key-income" }), "Thu nhập"),
            h("span", { class: "key" }, h("i", { class: "key-dot key-expense" }), "Chi tiêu (số ghi dưới tháng)")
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

    // Mode switcher
    const modeBtns = [
        ["monthly", "Báo cáo Tháng"],
        ["yearly", "Báo cáo Năm"]
    ].map(([mode, label]) => {
        const btn = h("button", {
            class: "stats-mode-btn",
            type: "button",
            "aria-pressed": String(state.statsMode === mode),
            onclick: () => {
                state.statsMode = mode;
                refresh();
            }
        }, label);
        return btn;
    });

    const modeSwitcher = h("div", { class: "stats-mode-switcher" }, ...modeBtns);

    let contentNodes;

    if (isYearly) {
        // Year picker nav
        const yearLabel = h("span", { class: "year-nav-label" }, String(state.statsYear));
        const yearNav = h("div", { class: "year-nav" },
            h("button", { class: "icon-btn", type: "button", "aria-label": "Năm trước",
                onclick: () => { state.statsYear--; refresh(); }
            }, h("span", {}, "‹")),
            yearLabel,
            h("button", { class: "icon-btn", type: "button", "aria-label": "Năm sau",
                onclick: () => { state.statsYear++; refresh(); }
            }, h("span", {}, "›"))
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

    return h("div", { class: "page" }, pageHeader("Thống kê"), ...contentNodes);
}
