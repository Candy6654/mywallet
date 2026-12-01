import { formatVND, todayISO, toDateString } from "./utils.js";
import { t, tRaw, getLanguage } from "./i18n.js";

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
            // Trình duyệt chặn lưu trữ: bỏ qua
        }
    }
};

export const DEFAULT_APPEARANCE = Object.freeze({
    mode: "default",
    primary: "#163828",
    accent: "#A3E635",
    background: "#F3F6F3"
});

export function normalizeAppearance(appearance = {}) {
    if (!appearance || typeof appearance !== "object") appearance = {};
    if (appearance.mode !== "custom") return { ...DEFAULT_APPEARANCE };
    const color = (value, fallback) => /^#[\da-f]{6}$/i.test(value ?? "") ? value.toUpperCase() : fallback;
    return {
        mode: "custom",
        primary: color(appearance.primary, DEFAULT_APPEARANCE.primary),
        accent: color(appearance.accent, DEFAULT_APPEARANCE.accent),
        background: color(appearance.background, DEFAULT_APPEARANCE.background)
    };
}

function contrastText(hex) {
    const channels = hex.slice(1).match(/.{2}/g).map(value => parseInt(value, 16) / 255);
    const luminance = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
        .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
    return luminance < 0.179 ? "#FFFFFF" : "#142E20";
}

export function applyAppearance(value) {
    const root = document.documentElement;
    const appearance = normalizeAppearance(value);

    root.style.setProperty("--primary-color", appearance.primary);
    root.style.setProperty("--accent-color", appearance.accent);
    root.style.setProperty("--bg-color", appearance.background);
    root.style.setProperty("--focus", appearance.primary);
    root.style.setProperty("--primary-ink", contrastText(appearance.primary));
    root.style.setProperty("--selected-ink", contrastText(appearance.accent));
    root.style.setProperty("--control-text", contrastText(appearance.primary));
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = appearance.background;
    return appearance;
}

/* ====================== Tạo phần tử DOM an toàn ====================== */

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

/* ====================== Hệ thống icon SVG (Lucide style) ====================== */

const ICONS = {
    home:         ["M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V11z"],
    list:         ["M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"],
    chart:        ["M5 21V11M12 21V4M19 21v-8"],
    target:       ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z"],
    settings:     ["M12.22 2h-.44a2 2 0 0 0-1.98 1.72l-.15 1.05a2 2 0 0 1-1 1.51l-.93.54a2 2 0 0 1-1.8.12l-.96-.42a2 2 0 0 0-2.55.73l-.22.38a2 2 0 0 0 .57 2.61l.81.64a2 2 0 0 1 .75 1.67v1.08a2 2 0 0 1-.75 1.67l-.81.64a2 2 0 0 0-.57 2.61l.22.38a2 2 0 0 0 2.55.73l.96-.42a2 2 0 0 1 1.8.12l.93.54a2 2 0 0 1 1 1.51l.15 1.05A2 2 0 0 0 11.78 22h.44a2 2 0 0 0 1.98-1.72l.15-1.05a2 2 0 0 1 1-1.51l.93-.54a2 2 0 0 1 1.8-.12l.96.42a2 2 0 0 0 2.55-.73l.22-.38a2 2 0 0 0-.57-2.61l-.81-.64a2 2 0 0 1-.75-1.67v-1.08a2 2 0 0 1 .75-1.67l.81-.64a2 2 0 0 0 .57-2.61l-.22-.38a2 2 0 0 0-2.55-.73l-.96.42a2 2 0 0 1-1.8-.12l-.93-.54a2 2 0 0 1-1-1.51l-.15-1.05A2 2 0 0 0 12.22 2z", "M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z"],
    plus:         ["M12 5v14M5 12h14"],
    chevronLeft:  ["M15 18l-6-6 6-6"],
    chevronRight: ["M9 18l6-6-6-6"],
    chevronDown:  ["M6 9l6 6 6-6"],
    help:         ["M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z", "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3", "M12 17h.01"],
    shieldCheck:  ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z", "M9 12l2 2 4-4"],
    eye:          ["M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z", "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z"],
    eyeOff:       ["M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z", "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z", "M3 3l18 18"],
    download:     ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"],
    upload:       ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"],
    search:       ["M11 3a8 8 0 1 0 0 16a8 8 0 1 0 0-16z", "M21 21l-4.35-4.35"],
    x:            ["M18 6L6 18M6 6l12 12"],
    trash:        ["M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"],
    copy:         ["M9 9h11v11H9z", "M5 15H4V4h11v1"],
    wallet:       ["M3 7a2 2 0 0 1 2-2h13v4", "M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-1z", "M16 14h2"],
    banknote:     ["M3 6h18v12H3z", "M7 10a2 2 0 1 0 0 4a2 2 0 0 0 0-4z", "M17 10h.01M17 14h.01"],
    landmark:     ["M3 10h18M5 10v9M9 10v9M15 10v9M19 10v9M3 19h18M2 10l10-7 10 7"],
    creditCard:   ["M2 6h20v12H2z", "M2 10h20", "M6 15h.01"],
    piggyBank:    ["M19 5l2-2", "M17 8h.01", "M4 10V7a2 2 0 0 1 2-2h9a5 5 0 0 1 5 5v4a4 4 0 0 1-4 4h-1v3h-3v-3H9v3H6v-4a5 5 0 0 1-2-4v-1H2v-3h2z"],
    users:        ["M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M10 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8z", "M20 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"],
    trendingUp:   ["M3 17l6-6 4 4 8-8", "M14 7h7v7"],
    trendingDown: ["M3 7l6 6 4-4 8 8", "M14 17h7v-7"],
    check:        ["M20 6L9 17l-5-5"],
    calendar:     ["M19 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z", "M16 2v4M8 2v4M3 10h18"],
    bars:         ["M4 20V10M10 20V4M16 20v-7M22 20H2"],
    trend:        ["M3 17l6-6 4 4 8-8", "M14 7h7v7"],

    // ---- Icon danh mục (Lucide-style, nét mảnh) ----
    catFood:        ["M18 8h1a4 4 0 0 1 0 8h-1", "M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z", "M6 1v3", "M10 1v3", "M14 1v3"],
    catTransport:   ["M19 17h2l.64-2.54c.17-.68.09-1.4-.22-2.03L19.2 8.5A2.98 2.98 0 0 0 16.6 7H7.4a2.98 2.98 0 0 0-2.6 1.5L2.58 12.43c-.31.63-.39 1.35-.22 2.03L3 17h2", "M14 17H10", "M6.5 17a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z", "M17.5 17a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"],
    catShopping:    ["M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z", "M3 6h18", "M16 10a4 4 0 0 1-8 0"],
    catBills:       ["M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z", "M13 2v7h7", "M8 13h8", "M8 17h8", "M8 9h2"],
    catHealth:      ["M19.5 14c1.4-1.4 2.5-3.1 2.5-5.3A5.2 5.2 0 0 0 16.8 3c-1.5 0-2.9.6-4.8 2.2C10.1 3.6 8.7 3 7.2 3A5.2 5.2 0 0 0 2 8.7c0 2.2 1.1 3.9 2.5 5.3L12 21.5z"],
    catEducation:   ["M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z", "M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"],
    catEntertain:   ["M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z", "M10 8l6 4-6 4V8z"],
    catOther:       ["M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z", "M7 7h.01"],
    catSalary:      ["M20 7H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z", "M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"],
    catBonus:       ["M20 12v10H4V12", "M2 7h20v5H2z", "M12 22V7", "M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z", "M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"],
    catAllowance:   ["M19.5 14c1.4-1.4 2.5-3.1 2.5-5.3A5.2 5.2 0 0 0 16.8 3c-1.5 0-2.9.6-4.8 2.2C10.1 3.6 8.7 3 7.2 3A5.2 5.2 0 0 0 2 8.7c0 2.2 1.1 3.9 2.5 5.3L12 21.5z"],
    catIncome:      ["M22 12h-4l-3 9L9 3l-3 9H2"],
    catTransfer:    ["M17 1l4 4-4 4", "M3 11V9a4 4 0 0 1 4-4h14", "M7 23l-4-4 4-4", "M21 13v2a4 4 0 0 1-4 4H3"]
};

export function icon(name, size = 22) {
    const paths = ICONS[name];

    if (!paths) return document.createTextNode("");

    const node = svg("svg", {
        viewBox: "0 0 24 24",
        width: size,
        height: size,
        fill: "none",
        stroke: "currentColor",
        "stroke-width": name === "settings" ? 2 : 1.75,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
        class: "icon"
    });

    for (const d of paths) node.append(svg("path", { d }));

    return node;
}

/* ====================== Danh mục: icon SVG & màu ====================== */

const CATEGORY_STYLE = {
    food:            { icon: "catFood",      color: "#D9822B" },
    transport:       { icon: "catTransport",  color: "#2F7FC1" },
    shopping:        { icon: "catShopping",   color: "#B5527A" },
    bills:           { icon: "catBills",      color: "#C9A227" },
    health:          { icon: "catHealth",     color: "#2E9C7A" },
    education:       { icon: "catEducation",  color: "#6B5CC2" },
    entertainment:   { icon: "catEntertain",  color: "#CC4A33" },
    other_expense:   { icon: "catOther",      color: "#7B8794" },
    salary:          { icon: "catSalary",     color: "#1E8A57" },
    bonus:           { icon: "catBonus",      color: "#3C9AC7" },
    allowance:       { icon: "catAllowance",  color: "#B5527A" },
    other_income:    { icon: "catIncome",     color: "#7B8794" },
    transfer:        { icon: "catTransfer",   color: "#183D2A" }
};

export function categoryStyle(id) {
    return CATEGORY_STYLE[id] ?? CATEGORY_STYLE.other_expense;
}

export function bubble(categoryId) {
    const style = categoryStyle(categoryId);

    return h("span", { class: "bubble", style: { "--c": style.color }, "aria-hidden": "true" },
        icon(style.icon, 20)
    );
}

/* ====================== Định dạng hiển thị ====================== */

const numberFormatter = new Intl.NumberFormat("vi-VN");

export function formatNumber(value) {
    return numberFormatter.format(value);
}

const compactNumber = {
    vi: new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }),
    en: new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 })
};

export function formatCompactMoney(value) {
    const rounded = Math.round(Number(value) || 0);
    const sign = rounded < 0 ? "\u2212" : "";
    const abs = Math.abs(rounded);
    const language = getLanguage();
    const formatter = compactNumber[language] ?? compactNumber.vi;

    if (abs >= 1_000_000_000) {
        const unit = language === "en" ? "B" : "t\u1ef7";

        return `${sign}${formatter.format(abs / 1_000_000_000)} ${unit}`;
    }

    if (abs >= 1_000_000) {
        const unit = language === "en" ? "M" : "tr";

        return `${sign}${formatter.format(abs / 1_000_000)} ${unit}`;
    }

    if (abs >= 999_950) return `${sign}${formatter.format(abs)}`;
    if (abs >= 1_000) return `${sign}${formatter.format(abs / 1_000)}k`;

    return `${sign}${formatter.format(abs)}`;
}

export function formatCompact(value) {
    return formatCompactMoney(value);
}

export function formatDashAmount(value) {
    return formatCompactMoney(value);
}

export function money(value, { sign = false } = {}) {
    if (!sign) return formatVND(value);
    if (value > 0) return "+" + formatVND(value);
    if (value < 0) return "\u2212" + formatVND(Math.abs(value));

    return formatVND(0);
}

export function maskedMoney(value, hidden, options) {
    return hidden ? "\u2022\u2022\u2022\u2022\u2022\u2022\u2022 \u20ab" : money(value, options);
}

export function formatMonthLabel(month) {
    const [year, m] = month.split("-");

    return t("month_label", Number(m), year);
}

const WEEKDAYS_FALLBACK = ["Ch\u1ee7 nh\u1eadt", "Th\u1ee9 hai", "Th\u1ee9 ba", "Th\u1ee9 t\u01b0", "Th\u1ee9 n\u0103m", "Th\u1ee9 s\u00e1u", "Th\u1ee9 b\u1ea3y"];

export function formatDayLabel(dateString) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    if (dateString === todayISO()) return t("today");
    if (dateString === toDateString(yesterday)) return t("yesterday");

    const [y, m, d] = dateString.split("-").map(Number);
    const weekdays = tRaw("weekdays") ?? WEEKDAYS_FALLBACK;
    const weekday = weekdays[new Date(y, m - 1, d).getDay()];

    return `${weekday}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

export function daysSince(isoString) {
    if (typeof isoString !== "string" || !isoString) return Infinity;

    const timestamp = Date.parse(isoString);
    if (!Number.isFinite(timestamp)) return Infinity;

    return Math.floor((Date.now() - timestamp) / 86400000);
}

/* ====================== Ô nhập tiền ====================== */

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
        if (raw.includes("-")) {
            setMoney(input, getMoney(input));
            return;
        }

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

const modalBackStack = [];
let handlingPopState = false;

window.addEventListener("popstate", () => {
    if (handlingPopState || modalBackStack.length === 0) return;

    handlingPopState = true;
    const topClose = modalBackStack.pop();
    try {
        topClose?.(true);
    } finally {
        handlingPopState = false;
    }

    if (modalBackStack.length > 0 && !history.state?.modalOpen) {
        history.pushState({ ...(history.state || {}), modalOpen: true }, "");
    }
});

export function registerModalBack(closeFn) {
    modalBackStack.push(closeFn);

    if (!history.state?.modalOpen) {
        history.pushState({ ...(history.state || {}), modalOpen: true }, "");
    }

    let cleaned = false;

    return (fromPopState = false) => {
        if (cleaned) return;
        cleaned = true;

        const idx = modalBackStack.indexOf(closeFn);
        if (idx >= 0) modalBackStack.splice(idx, 1);

        if (!fromPopState && modalBackStack.length === 0 && history.state?.modalOpen) {
            history.back();
        }
    };
}

export function openSheet({ title, body, dismissible = true, className = "", onClose }) {
    const root = document.getElementById("sheet-root");
    const previouslyFocused = document.activeElement;
    const titleId = "sheet-title-" + Math.random().toString(36).slice(2, 8);
    let closed = false;
    let releaseBack = null;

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
                ? h("button", { class: "icon-btn", type: "button", "aria-label": t("close"), onclick: () => api.close() }, icon("x"))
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
        close(result, { fromPopState = false } = {}) {
            if (closed) return;
            closed = true;

            const index = sheetStack.indexOf(api);
            if (index >= 0) sheetStack.splice(index, 1);

            releaseBack?.(fromPopState);

            backdrop.classList.add("is-closing");
            setTimeout(() => backdrop.remove(), 160);

            if (sheetStack.length === 0) document.body.classList.remove("no-scroll");

            if (previouslyFocused?.isConnected) previouslyFocused.focus?.({ preventScroll: true });

            onClose?.(result);
        }
    };

    if (dismissible) {
        releaseBack = registerModalBack(fromPopState => api.close(undefined, { fromPopState }));
    }

    sheetStack.push(api);
    document.body.classList.add("no-scroll");
    root.append(backdrop);

    requestAnimationFrame(() => {
        const target = panel.querySelector("[data-autofocus]") ?? panel;
        target.focus({ preventScroll: true });
    });

    return api;
}

export function confirmDialog({ title, message, confirmText = t("confirm"), cancelText = t("cancel"), danger = false }) {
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
