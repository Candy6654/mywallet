import { formatVND, todayISO, toDateString } from "./utils.js";

/* ====================== Lưu tùy chọn giao diện ====================== */

export const prefs = {
    get(key, fallback = null) {
        try {
            const raw = localStorage.getItem("mywallet." + key);
            return raw === null ? fallback : JSON.parse(raw);
        } catch {
            return fallback;
        }
    },
    set(key, value) {
        try {
            localStorage.setItem("mywallet." + key, JSON.stringify(value));
        } catch {
            // Trình duyệt chặn lưu trữ: bỏ qua, ứng dụng vẫn chạy bình thường
        }
    }
};

export function applyTheme(theme) {
    const root = document.documentElement;

    if (theme === "light" || theme === "dark") root.dataset.theme = theme;
    else delete root.dataset.theme;
}

/* ====================== Tạo phần tử DOM an toàn ====================== */
// Mọi chữ do người dùng nhập đều đi qua createTextNode, không bao giờ dùng innerHTML (chống XSS).

const DIRECT_PROPS = new Set(["value", "checked", "disabled", "selected", "hidden"]);

function appendChildren(node, children) {
    for (const child of children.flat(Infinity)) {
        if (child === null || child === undefined || child === false) continue;

        node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
}

export function h(tag, props, ...children) {
    const node = document.createElement(tag);

    for (const [key, value] of Object.entries(props ?? {})) {
        if (value === undefined || value === null || value === false) continue;

        if (key === "class") {
            node.className = value;
        } else if (key === "style" && typeof value === "object") {
            for (const [name, v] of Object.entries(value)) node.style.setProperty(name, v);
        } else if (key.startsWith("on") && typeof value === "function") {
            node.addEventListener(key.slice(2), value);
        } else if (DIRECT_PROPS.has(key)) {
            node[key] = value;
        } else {
            node.setAttribute(key, value === true ? "" : String(value));
        }
    }

    appendChildren(node, children);

    return node;
}

const SVG_NS = "http://www.w3.org/2000/svg";

export function svg(tag, attrs = {}, ...children) {
    const node = document.createElementNS(SVG_NS, tag);

    for (const [key, value] of Object.entries(attrs)) {
        node.setAttribute(key, String(value));
    }

    appendChildren(node, children);

    return node;
}

const ICONS = {
    home: ["M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V11z"],
    list: ["M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"],
    chart: ["M5 21V11M12 21V4M19 21v-8"],
    target: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z"],
    plus: ["M12 5v14M5 12h14"],
    sliders: ["M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"],
    chevronLeft: ["M15 18l-6-6 6-6"],
    chevronRight: ["M9 18l6-6-6-6"],
    eye: ["M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z", "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z"],
    eyeOff: ["M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z", "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z", "M3 3l18 18"],
    download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"],
    upload: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"],
    search: ["M11 3a8 8 0 1 0 0 16a8 8 0 1 0 0-16z", "M21 21l-4.35-4.35"],
    x: ["M18 6L6 18M6 6l12 12"],
    trash: ["M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"],
    copy: ["M9 9h11v11H9z", "M5 15H4V4h11v1"],
    wallet: ["M3 7a2 2 0 0 1 2-2h13v4", "M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-1z", "M16 14h2"],
    check: ["M20 6L9 17l-5-5"]
};

export function icon(name, size = 22) {
    const node = svg("svg", {
        viewBox: "0 0 24 24",
        width: size,
        height: size,
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 1.9,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
        class: "icon"
    });

    for (const d of ICONS[name]) node.append(svg("path", { d }));

    return node;
}

/* ====================== Danh mục: biểu tượng & màu ====================== */

const CATEGORY_STYLE = {
    food: { emoji: "🍜", color: "#D9822B" },
    transport: { emoji: "🛵", color: "#2F7FC1" },
    shopping: { emoji: "🛍️", color: "#B5527A" },
    bills: { emoji: "💡", color: "#C9A227" },
    health: { emoji: "💊", color: "#2E9C7A" },
    education: { emoji: "📚", color: "#6B5CC2" },
    entertainment: { emoji: "🎬", color: "#CC4A33" },
    other_expense: { emoji: "🧾", color: "#7B8794" },
    salary: { emoji: "💼", color: "#1E8A57" },
    bonus: { emoji: "🎁", color: "#3C9AC7" },
    allowance: { emoji: "💝", color: "#B5527A" },
    other_income: { emoji: "✨", color: "#7B8794" },
    transfer: { emoji: "🔄", color: "#17566B" }
};

export function categoryStyle(id) {
    return CATEGORY_STYLE[id] ?? CATEGORY_STYLE.other_expense;
}

export function bubble(categoryId) {
    const style = categoryStyle(categoryId);

    return h("span", { class: "bubble", style: { "--c": style.color }, "aria-hidden": "true" }, style.emoji);
}

/* ====================== Định dạng hiển thị ====================== */

const numberFormatter = new Intl.NumberFormat("vi-VN");

export function formatNumber(value) {
    return numberFormatter.format(value);
}

// 1.250.000 -> "1,3tr"; 50.000 -> "50k"
export function formatCompact(value) {
    const abs = Math.abs(value);
    const sign = value < 0 ? "−" : "";
    const fmt = n => String(Math.round(n * 10) / 10).replace(".", ",");

    if (abs >= 1e9) return `${sign}${fmt(abs / 1e9)} tỷ`;
    if (abs >= 1e6) return `${sign}${fmt(abs / 1e6)}tr`;
    if (abs >= 1e3) return `${sign}${fmt(abs / 1e3)}k`;

    return `${sign}${abs}`;
}

export function money(value, { sign = false } = {}) {
    if (!sign) return formatVND(value);
    if (value > 0) return "+" + formatVND(value);
    if (value < 0) return "−" + formatVND(Math.abs(value));

    return formatVND(0);
}

export function maskedMoney(value, hidden, options) {
    return hidden ? "••••••• ₫" : money(value, options);
}

export function formatMonthLabel(month) {
    const [year, m] = month.split("-");

    return `Tháng ${Number(m)}/${year}`;
}

const WEEKDAYS = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

export function formatDayLabel(dateString) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    if (dateString === todayISO()) return "Hôm nay";
    if (dateString === toDateString(yesterday)) return "Hôm qua";

    const [y, m, d] = dateString.split("-").map(Number);
    const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()];

    return `${weekday}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

export function daysSince(isoString) {
    if (!isoString) return Infinity;

    return Math.floor((Date.now() - new Date(isoString).getTime()) / 86400000);
}

/* ====================== Ô nhập tiền ====================== */
// Hiển thị "50.000" khi gõ; gõ "50k" = 50.000, "2m" hoặc "2t" = 2.000.000 (tiện khi dùng bàn phím máy tính).

const MAX_AMOUNT = 9_999_999_999_999;

export function setMoney(input, value) {
    const amount = Math.max(0, Math.min(Math.floor(Number(value) || 0), MAX_AMOUNT));

    input.dataset.value = String(amount);
    input.value = amount ? formatNumber(amount) : "";
}

export function getMoney(input) {
    return Number(input.dataset.value || 0);
}

export function bindMoneyInput(input) {
    input.addEventListener("input", () => {
        const raw = input.value.trim().toLowerCase();
        let value = Number(raw.replace(/\D/g, "")) || 0;

        if (/\d\s*k$/.test(raw)) value *= 1000;
        else if (/\d\s*[mt]$/.test(raw)) value *= 1_000_000;

        if (value > MAX_AMOUNT) value = getMoney(input);

        setMoney(input, value);
    });
}

/* ====================== Thông báo nhanh (toast) ====================== */

export function toast(message, { action, type = "info", duration = 3500 } = {}) {
    const root = document.getElementById("toasts");
    const node = h("div", { class: `toast toast-${type}` }, h("span", { class: "toast-text" }, message));
    let timer;

    const remove = () => {
        clearTimeout(timer);
        node.remove();
    };

    if (action) {
        node.append(
            h("button", {
                class: "toast-action",
                type: "button",
                onclick: () => {
                    remove();
                    action.onClick();
                }
            }, action.label)
        );
    }

    root.append(node);
    timer = setTimeout(remove, duration);
}

/* ====================== Bảng trượt (bottom sheet) ====================== */

const sheetStack = [];

const FOCUSABLE = [
    "button:not([disabled])",
    "[href]",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])"
].join(",");

document.addEventListener("keydown", event => {
    const top = sheetStack.at(-1);

    if (!top) return;

    if (event.key === "Escape" && top.dismissible) {
        event.stopPropagation();
        top.close();
        return;
    }

    if (event.key === "Tab") {
        const items = [...top.panel.querySelectorAll(FOCUSABLE)];

        if (items.length === 0) {
            event.preventDefault();
            return;
        }

        const first = items[0];
        const last = items.at(-1);

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }
});

export function openSheet({ title, body, dismissible = true, className = "", onClose }) {
    const root = document.getElementById("sheet-root");
    const previouslyFocused = document.activeElement;
    const titleId = "sheet-title-" + Math.random().toString(36).slice(2, 8);
    let closed = false;

    const panel = h(
        "div",
        {
            class: `sheet ${className}`.trim(),
            role: "dialog",
            "aria-modal": "true",
            "aria-labelledby": titleId,
            tabindex: "-1"
        },
        h("div", { class: "sheet-grip", "aria-hidden": "true" }),
        h(
            "header",
            { class: "sheet-header" },
            h("h2", { id: titleId, class: "sheet-title" }, title),
            dismissible
                ? h("button", { class: "icon-btn", type: "button", "aria-label": "Đóng", onclick: () => api.close() }, icon("x"))
                : null
        ),
        h("div", { class: "sheet-body" }, body)
    );

    const backdrop = h("div", {
        class: "sheet-backdrop",
        onpointerdown: event => {
            if (event.target === backdrop && dismissible) api.close();
        }
    }, panel);

    const api = {
        panel,
        dismissible,
        close(result) {
            if (closed) return;
            closed = true;

            const index = sheetStack.indexOf(api);
            if (index >= 0) sheetStack.splice(index, 1);

            backdrop.classList.add("is-closing");
            setTimeout(() => backdrop.remove(), 160);

            if (sheetStack.length === 0) document.body.classList.remove("no-scroll");

            if (previouslyFocused?.isConnected) previouslyFocused.focus?.({ preventScroll: true });

            onClose?.(result);
        }
    };

    sheetStack.push(api);
    document.body.classList.add("no-scroll");
    root.append(backdrop);

    requestAnimationFrame(() => {
        const target = panel.querySelector("[data-autofocus]") ?? panel;
        target.focus({ preventScroll: true });
    });

    return api;
}

export function confirmDialog({ title, message, confirmText = "Đồng ý", cancelText = "Hủy", danger = false }) {
    return new Promise(resolve => {
        let answered = false;

        const answer = value => {
            if (answered) return;
            answered = true;
            resolve(value);
            sheet.close();
        };

        const sheet = openSheet({
            title,
            className: "sheet-small",
            onClose: () => answer(false),
            body: h(
                "div",
                {},
                h("p", { class: "muted confirm-text" }, message),
                h(
                    "div",
                    { class: "actions" },
                    h("button", { class: "btn btn-secondary", type: "button", onclick: () => answer(false) }, cancelText),
                    h("button", {
                        class: danger ? "btn btn-danger" : "btn",
                        type: "button",
                        "data-autofocus": "",
                        onclick: () => answer(true)
                    }, confirmText)
                )
            )
        });
    });
}
