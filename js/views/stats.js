import { h, svg, money, formatCompact, formatMonthLabel, categoryStyle, bubble } from "../ui.js";
import { state } from "../state.js";
import { getMonthlySummary, getTrend } from "../statistics.js";
import { currentMonth } from "../utils.js";
import { pageHeader, sectionHead, monthSwitcher, emptyState } from "./components.js";

function donutChart(summary) {
    const radius = 15.9155; // chu vi = 100, nên độ dài cung chính là số phần trăm
    const slices = [];
    let offset = 25; // bắt đầu từ vị trí 12 giờ

    for (const item of summary.byCategory) {
        const percent = (item.total / summary.expense) * 100;
        const gap = summary.byCategory.length > 1 ? 0.7 : 0;
        const length = Math.max(percent - gap, 0.2);

        slices.push(svg("circle", {
            cx: 21,
            cy: 21,
            r: radius,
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
        svg(
            "svg",
            { viewBox: "0 0 42 42", "aria-hidden": "true" },
            svg("circle", { cx: 21, cy: 21, r: radius, fill: "none", class: "donut-track", "stroke-width": 5.4 }),
            ...slices
        ),
        h("div", { class: "donut-center" }, h("span", { class: "donut-label" }, "Tổng chi"), h("strong", { class: "num" }, formatCompact(summary.expense)))
    );
}

function trendChart(rows) {
    const max = Math.max(1, ...rows.flatMap(r => [r.income, r.expense]));
    const barHeight = value => (value > 0 ? `max(${(value / max) * 100}%, 4px)` : "0");

    return h(
        "div",
        { class: "trend", role: "img", "aria-label": "Biểu đồ thu và chi của 6 tháng gần nhất" },
        rows.map(row =>
            h(
                "div",
                { class: "trend-col" + (row.month === state.month ? " is-current" : ""), title: `${formatMonthLabel(row.month)}: thu ${money(row.income)}, chi ${money(row.expense)}` },
                h(
                    "div",
                    { class: "bars" },
                    h("span", { class: "bar bar-income", style: { height: barHeight(row.income) } }),
                    h("span", { class: "bar bar-expense", style: { height: barHeight(row.expense) } })
                ),
                h("span", { class: "trend-label" }, "T" + Number(row.month.slice(5))),
                h("span", { class: "trend-value num" }, formatCompact(row.expense))
            )
        )
    );
}

export async function renderStats() {
    const [summary, trend] = await Promise.all([getMonthlySummary(state.month), getTrend(state.month, 6)]);

    const [year, monthNumber] = state.month.split("-").map(Number);
    const daysInMonth = new Date(year, monthNumber, 0).getDate();
    const daysCounted = state.month === currentMonth() ? new Date().getDate() : daysInMonth;
    const average = Math.round(summary.expense / daysCounted);
    const topDay = summary.byDay.reduce((best, day) => (day.expense > (best?.expense ?? 0) ? day : best), null);

    const overview = h(
        "section",
        { class: "panel" },
        monthSwitcher(),
        h(
            "div",
            { class: "flow" },
            h("div", { class: "flow-item" }, h("span", { class: "flow-label" }, "Thu nhập"), h("span", { class: "flow-value amt-income num" }, money(summary.income))),
            h("div", { class: "flow-item" }, h("span", { class: "flow-label" }, "Chi tiêu"), h("span", { class: "flow-value amt-out num" }, money(summary.expense)))
        ),
        h(
            "p",
            { class: "net" },
            "Còn lại trong tháng ",
            h("strong", { class: `num ${summary.net >= 0 ? "amt-income" : "amt-out"}` }, money(summary.net, { sign: true }))
        )
    );

    const categoryPanel = h(
        "section",
        { class: "panel" },
        sectionHead("Chi tiêu theo danh mục"),
        summary.expense === 0
            ? emptyState({ emoji: "📊", title: "Chưa có khoản chi nào", text: "Biểu đồ sẽ hiện khi tháng này có chi tiêu." })
            : h(
                "div",
                { class: "category-stats" },
                donutChart(summary),
                h(
                    "ul",
                    { class: "legend" },
                    summary.byCategory.map(item =>
                        h(
                            "li",
                            { class: "legend-row" },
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
        ? h(
            "section",
            { class: "panel insights" },
            h("div", {}, h("p", { class: "hint" }, "Chi trung bình mỗi ngày"), h("p", { class: "insight-value num" }, money(average))),
            topDay
                ? h("div", {}, h("p", { class: "hint" }, `Ngày chi nhiều nhất: ${topDay.date.slice(8)}/${topDay.date.slice(5, 7)}`), h("p", { class: "insight-value num" }, money(topDay.expense)))
                : null
        )
        : null;

    const trendPanel = h(
        "section",
        { class: "panel" },
        sectionHead("Thu và chi 6 tháng gần nhất"),
        trendChart(trend),
        h(
            "div",
            { class: "chart-key" },
            h("span", { class: "key" }, h("i", { class: "key-dot key-income" }), "Thu nhập"),
            h("span", { class: "key" }, h("i", { class: "key-dot key-expense" }), "Chi tiêu (số ghi dưới tháng)")
        )
    );

    return h("div", { class: "page" }, pageHeader("Thống kê"), overview, categoryPanel, insightPanel, trendPanel);
}
