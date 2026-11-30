import { h, icon, bubble, money, formatCompact, categoryStyle } from "../ui.js";
import { state, refresh } from "../state.js";
import { getWallets } from "../wallets.js";
import { getTransactions, getCategoryName } from "../transactions.js";
import { addMonths, currentMonth, todayISO } from "../utils.js";
import { t, tRaw } from "../i18n.js";
import { openTransactionForm } from "./forms.js";
import { helpButton } from "./guide.js";

function calendarMonthSwitcher() {
    const go = delta => {
        state.month = addMonths(state.month, delta);
        refresh();
    };

    const [year, m] = state.month.split("-").map(Number);
    let pickerYear = year;
    let outsideHandler;
    let keyHandler;

    const monthGrid = h("div", {
        class: "cal-month-picker-grid",
        role: "group",
        "aria-label": t("cal.picker_label")
    });
    const yearLabel = h("strong", { class: "cal-picker-year" }, String(pickerYear));
    const picker = h("div", {
        class: "cal-month-picker",
        role: "dialog",
        "aria-label": t("cal.picker_label"),
        hidden: true
    });

    function renderMonths() {
        yearLabel.textContent = String(pickerYear);
        monthGrid.replaceChildren(
            ...Array.from({ length: 12 }, (_, index) => {
                const month = index + 1;
                const isCurrent = pickerYear === year && month === m;

                return h("button", {
                    class: `cal-month-option${isCurrent ? " is-current" : ""}`,
                    type: "button",
                    "aria-pressed": String(isCurrent),
                    onclick: () => {
                        state.month = `${pickerYear}-${String(month).padStart(2, "0")}`;
                        closePicker();
                        refresh();
                    }
                }, t("cal.month_short", month));
            })
        );
    }

    function closePicker(restoreFocus = false) {
        if (picker.hidden) return;

        picker.hidden = true;
        monthButton.setAttribute("aria-expanded", "false");
        document.removeEventListener("pointerdown", outsideHandler);
        document.removeEventListener("keydown", keyHandler);
        window.removeEventListener("hashchange", closeForNavigation);

        if (restoreFocus) monthButton.focus({ preventScroll: true });
    }

    function closeForNavigation() {
        closePicker();
    }

    function openPicker() {
        if (!picker.hidden) {
            closePicker();
            return;
        }

        pickerYear = Number(state.month.slice(0, 4));
        renderMonths();
        picker.hidden = false;
        monthButton.setAttribute("aria-expanded", "true");
        outsideHandler = event => {
            if (!switcher.contains(event.target)) closePicker();
        };
        keyHandler = event => {
            if (event.key === "Escape") {
                event.stopPropagation();
                closePicker(true);
            }
        };
        document.addEventListener("pointerdown", outsideHandler);
        document.addEventListener("keydown", keyHandler);
        window.addEventListener("hashchange", closeForNavigation);
    }

    const monthButton = h("button", {
        class: "month-label",
        type: "button",
        title: t("go_current"),
        "aria-expanded": "false",
        "aria-haspopup": "dialog",
        onclick: openPicker
    },
        h("span", { class: "cal-month-label-text" }, t("month_label", m, year)),
        h("span", { class: "cal-picker-caret", "aria-hidden": "true" })
    );
    const todayButton = h("button", {
        class: "cal-picker-today",
        type: "button",
        onclick: () => {
            state.month = currentMonth();
            closePicker();
            refresh();
        }
    }, t("today"));

    const pickerHeader = h("div", { class: "cal-month-picker-header" },
        h("button", {
            class: "cal-year-step",
            type: "button",
            "aria-label": t("cal.prev_year"),
            onclick: () => { pickerYear--; renderMonths(); }
        }, icon("chevronLeft", 18)),
        yearLabel,
        h("button", {
            class: "cal-year-step",
            type: "button",
            "aria-label": t("cal.next_year"),
            onclick: () => { pickerYear++; renderMonths(); }
        }, icon("chevronRight", 18)),
        todayButton
    );
    picker.append(pickerHeader, monthGrid);
    renderMonths();

    const switcher = h(
        "div",
        { class: "month-switcher cal-month-switcher" },
        h("button", { class: "icon-btn", type: "button", "aria-label": t("prev_month"), onclick: () => go(-1) }, icon("chevronLeft")),
        monthButton,
        h("button", { class: "icon-btn", type: "button", "aria-label": t("next_month"), onclick: () => go(1) }, icon("chevronRight")),
        picker
    );

    return switcher;
}

export async function renderCalendar() {
    const [year, monthNum] = state.month.split("-").map(Number);
    const transactions = await getTransactions({ month: state.month });
    const wallets = await getWallets();
    const walletMap = new Map(wallets.map(w => [w.id, w]));

    // Tính tổng chi tiêu theo ngày
    const dailyExpense = new Map();
    const dailyTx = new Map();

    for (const t of transactions) {
        if (t.type === "transfer") continue;
        if (!dailyTx.has(t.date)) dailyTx.set(t.date, []);
        dailyTx.get(t.date).push(t);

        if (t.type === "expense") {
            dailyExpense.set(t.date, (dailyExpense.get(t.date) ?? 0) + t.amount);
        }
    }

    const maxExpense = Math.max(1, ...dailyExpense.values());

    // Tạo lưới lịch
    const firstDay = new Date(year, monthNum - 1, 1);
    const daysInMonth = new Date(year, monthNum, 0).getDate();
    const prevMonthDays = new Date(year, monthNum - 1, 0).getDate();
    // Thứ 2 = 0, Chủ nhật = 6
    let startOffset = firstDay.getDay() - 1;
    if (startOffset < 0) startOffset = 6;

    const todayStr = todayISO();
    const defaultDate = state.month === currentMonth() ? todayStr : `${year}-${String(monthNum).padStart(2, "0")}-01`;
    const detailBox = h("div", { class: "cal-detail" });

    function showDayDetail(dateStr) {
        const txList = dailyTx.get(dateStr) ?? [];
        const dayNum = dateStr.split("-")[2];
        const monthLabel = dateStr.split("-")[1];

        if (txList.length === 0) {
            detailBox.replaceChildren(
                h("div", { class: "panel cal-empty" },
                    h("p", { class: "muted" }, t("cal.no_tx")))
            );
            return;
        }

        const totalExpense = dailyExpense.get(dateStr) ?? 0;

        detailBox.replaceChildren(
            h("section", { class: "panel" },
                h("div", { class: "section-head" },
                    h("h3", { class: "section-title" }, t("cal.detail_title", `${dayNum}/${monthLabel}`)),
                    totalExpense > 0
                        ? h("span", { class: "cal-day-total num amt-out" }, money(totalExpense))
                        : null
                ),
                h("div", { class: "tx-list" },
                    txList.map(tx => {
                        const isTransfer = tx.type === "transfer";
                        const title = isTransfer ? t("cat.transfer") : getCategoryName(tx.category);
                        const amountText = tx.type === "income"
                            ? money(tx.amount, { sign: true })
                            : tx.type === "expense"
                                ? money(-tx.amount, { sign: true })
                                : money(tx.amount);
                        const fromName = walletMap.get(tx.walletId)?.name ?? t("tx.deleted_wallet");

                        return h(
                            "button",
                            { class: "tx-row", type: "button", onclick: () => openTransactionForm(tx) },
                            bubble(isTransfer ? "transfer" : tx.category),
                            h("span", { class: "tx-main" },
                                h("span", { class: "tx-title" }, title),
                                h("span", { class: "tx-sub" },
                                    h("span", { class: "pill" }, fromName),
                                    tx.note ? h("span", { class: "tx-note" }, tx.note) : null
                                )
                            ),
                            h("span", { class: `tx-amount amt-${tx.type} num` }, amountText)
                        );
                    })
                )
            )
        );
    }

    // Header: tên các ngày trong tuần
    const weekdayNames = tRaw("weekdays_short");
    const weekdayHeader = h(
        "div",
        { class: "cal-weekdays" },
        weekdayNames.map(name => h("span", { class: "cal-wday" }, name))
    );

    // Các ô ngày
    const cells = [];

    // Ô ngày tháng trước để lấp đầy đầu tuần
    for (let i = startOffset - 1; i >= 0; i--) {
        cells.push(
            h("div", { class: "cal-cell cal-out-month", "aria-hidden": "true" },
                h("span", { class: "cal-day-num" }, String(prevMonthDays - i)),
                h("span", { class: "cal-day-amount cal-day-amount-empty" }, "")
            )
        );
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(monthNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const expense = dailyExpense.get(dateStr) ?? 0;
        const hasTx = dailyTx.has(dateStr);
        const isToday = dateStr === todayStr;
        const isDefault = dateStr === defaultDate;

        // Mức chi tiêu: low / mid / high
        let level = "";
        if (expense > 0) {
            const ratio = expense / maxExpense;
            level = ratio > 0.6 ? "cal-high" : ratio > 0.25 ? "cal-mid" : "cal-low";
        }

        const cell = h(
            "button",
            {
                class: `cal-cell ${level} ${isToday ? "cal-today" : ""} ${isDefault ? "cal-active" : ""} ${hasTx ? "cal-has-tx" : ""}`.trim(),
                type: "button",
                onclick: () => {
                    for (const c of grid.querySelectorAll(".cal-active")) c.classList.remove("cal-active");
                    cell.classList.add("cal-active");
                    showDayDetail(dateStr);
                }
            },
            h("span", { class: "cal-day-num" }, String(day)),
            expense > 0
                ? h("span", { class: "cal-day-amount num" }, formatCompact(-expense))
                : h("span", { class: "cal-day-amount cal-day-amount-empty", "aria-hidden": "true" }, "")
        );

        cells.push(cell);
    }

    // Ô ngày tháng sau để lấp đầy cuối tuần thành hình chữ nhật hoàn chỉnh
    const remainder = cells.length % 7;
    const trailingCount = remainder === 0 ? 0 : 7 - remainder;
    for (let nextDay = 1; nextDay <= trailingCount; nextDay++) {
        cells.push(
            h("div", { class: "cal-cell cal-out-month", "aria-hidden": "true" },
                h("span", { class: "cal-day-num" }, String(nextDay)),
                h("span", { class: "cal-day-amount cal-day-amount-empty" }, "")
            )
        );
    }

    const grid = h("div", { class: "cal-grid" }, ...cells);
    const board = h("div", { class: "cal-board" }, weekdayHeader, grid);

    showDayDetail(defaultDate);

    return h(
        "div",
        { class: "page page-calendar" },
        h("header", { class: "page-header cal-page-header" },
            h("div", { class: "cal-heading" },
                h("span", { class: "cal-mascot", "aria-hidden": "true" }),
                h("div", { class: "cal-heading-copy" },
                    h("h1", { class: "page-title" }, t("cal.title")),
                    h("p", { class: "cal-subtitle" }, t("cal.subtitle"))
                )
            ),
            h("div", { class: "page-header-actions" },
                helpButton(),
                h("a", { class: "icon-btn cal-settings", href: "#more", "aria-label": t("nav.settings") }, icon("settings"))
            )
        ),
        h("section", { class: "panel" },
            calendarMonthSwitcher(),
            board
        ),
        detailBox
    );
}
