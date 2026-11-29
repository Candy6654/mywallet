import { openDatabase } from "./database.js";
import { getWallets } from "./wallets.js";
import { h, icon, toast, prefs, applyAppearance, DEFAULT_APPEARANCE } from "./ui.js";
import { state, setRefreshHandler } from "./state.js";
import { t } from "./i18n.js";
import { setLanguage } from "./i18n.js";
import { renderHome } from "./views/home.js";
import { renderHistory } from "./views/history.js";
import { renderStats } from "./views/stats.js";
import { renderBudgets } from "./views/budgets.js";
import { renderMore } from "./views/more.js";
import { renderCalendar } from "./views/calendar.js";
import { openTransactionForm, openWalletForm } from "./views/forms.js";

function getViews() {
    return {
        home:     { label: t("nav.overview"),      icon: "home",     render: renderHome },
        history:  { label: t("nav.transactions"),   icon: "list",     render: renderHistory },
        calendar: { label: t("nav.calendar"),       icon: "calendar", render: renderCalendar },
        stats:    { label: t("nav.stats"),           icon: "chart",    render: renderStats },
        budgets:  { label: t("nav.budgets"),         icon: "target",   render: renderBudgets },
        more:     { label: t("nav.settings"),        icon: "settings", render: renderMore }
    };
}

const main = document.getElementById("view");
let renderToken = 0;

/* ---------- Điều hướng ---------- */

function navLink(name, className) {
    const views = getViews();
    const view = views[name];

    return h("a", { class: className, href: "#" + name, "data-view": name }, icon(view.icon, 22), h("span", {}, view.label));
}

function addButton(className, label) {
    return h("button", { class: className, type: "button", "aria-label": t("f.add_tx"), onclick: () => openTransactionForm() }, icon("plus", 26), label);
}

function buildNavigation() {
    document.getElementById("side-nav").replaceChildren(
        addButton("btn side-add", t("f.add_tx")),
        ...["home", "history", "calendar", "stats", "budgets", "more"].map(name => navLink(name, "side-link"))
    );

    document.getElementById("tab-nav").replaceChildren(
        navLink("home", "tab"),
        navLink("history", "tab"),
        h("div", { class: "tab-slot" }, addButton("tab-fab", null)),
        navLink("calendar", "tab"),
        navLink("stats", "tab")
    );
}

function updateNavigation() {
    for (const link of document.querySelectorAll("[data-view]")) {
        if (link.dataset.view === state.view) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
}

/* ---------- Vẽ màn hình ---------- */

function errorPage(error) {
    return h(
        "div",
        { class: "page" },
        h("div", { class: "empty" },
            h("div", { class: "empty-icon", "aria-hidden": "true" }, icon("x", 40)),
            h("p", { class: "empty-title" }, t("error_title")),
            h("p", { class: "muted" }, error.message),
            h("button", { class: "btn", type: "button", onclick: () => location.reload() }, t("reload")))
    );
}

async function renderView({ resetScroll = false } = {}) {
    const token = ++renderToken;
    const views = getViews();
    const view = views[state.view];
    let page;

    try {
        page = await view.render();
    } catch (error) {
        console.error(error);
        page = errorPage(error);
    }

    if (token !== renderToken) return;

    main.replaceChildren(page);
    updateNavigation();
    document.title = `${view.label} - MyWallet`;

    if (resetScroll) {
        window.scrollTo(0, 0);
        main.focus({ preventScroll: true });
    }
}

function onRouteChange() {
    const name = location.hash.slice(1);
    const views = getViews();

    state.view = views[name] ? name : "home";

    return renderView({ resetScroll: true });
}

/* ---------- Service worker và cập nhật ---------- */

function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;

    navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadController && !reloading) {
            reloading = true;
            location.reload();
        }
    });

    navigator.serviceWorker.register("./service-worker.js").then(registration => {
        registration.addEventListener("updatefound", () => {
            const worker = registration.installing;

            worker.addEventListener("statechange", () => {
                if (worker.state === "installed" && navigator.serviceWorker.controller) {
                    toast(t("update_msg"), {
                        duration: 30000,
                        action: { label: t("update_btn"), onClick: () => worker.postMessage("SKIP_WAITING") }
                    });
                }
            });
        });
    }).catch(error => console.warn("Không đăng ký được service worker:", error));
}

/* ---------- Khởi động ---------- */

async function start() {
    // Khôi phục ngôn ngữ đã chọn
    const savedLang = prefs.get("lang", "vi");
    setLanguage(savedLang);

    applyAppearance(prefs.get("appearance", DEFAULT_APPEARANCE));

    try {
        await openDatabase();
    } catch (error) {
        main.replaceChildren(
            h("div", { class: "page" },
                h("div", { class: "empty" },
                    h("div", { class: "empty-icon", "aria-hidden": "true" }, icon("x", 40)),
                    h("p", { class: "empty-title" }, t("db_err")),
                    h("p", { class: "muted" }, t("db_err_desc"))))
        );
        console.error(error);
        return;
    }

    navigator.storage?.persist?.();

    window.addEventListener("beforeinstallprompt", event => {
        event.preventDefault();
        state.installPrompt = event;

        if (state.view === "more") renderView();
    });

    buildNavigation();
    setRefreshHandler(() => renderView());
    window.addEventListener("hashchange", onRouteChange);

    await onRouteChange();

    if ((await getWallets()).length === 0) openWalletForm(null, { first: true });

    registerServiceWorker();
}

// Export để more.js có thể rebuild navigation khi đổi ngôn ngữ
export function rebuildUI() {
    buildNavigation();
    renderView();
}

start();
