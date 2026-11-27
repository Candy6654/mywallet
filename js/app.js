import { openDatabase } from "./database.js";
import { getWallets } from "./wallets.js";
import { h, icon, toast, prefs, applyTheme } from "./ui.js";
import { state, setRefreshHandler } from "./state.js";
import { renderHome } from "./views/home.js";
import { renderHistory } from "./views/history.js";
import { renderStats } from "./views/stats.js";
import { renderBudgets } from "./views/budgets.js";
import { renderMore } from "./views/more.js";
import { openTransactionForm, openWalletForm } from "./views/forms.js";

const VIEWS = {
    home: { label: "Tổng quan", icon: "home", render: renderHome },
    history: { label: "Giao dịch", icon: "list", render: renderHistory },
    stats: { label: "Thống kê", icon: "chart", render: renderStats },
    budgets: { label: "Ngân sách", icon: "target", render: renderBudgets },
    more: { label: "Ví và cài đặt", icon: "sliders", render: renderMore }
};

const main = document.getElementById("view");
let renderToken = 0;

/* ---------- Điều hướng ---------- */

function navLink(name, className) {
    const view = VIEWS[name];

    return h("a", { class: className, href: "#" + name, "data-view": name }, icon(view.icon, 22), h("span", {}, view.label));
}

function addButton(className, label) {
    return h("button", { class: className, type: "button", "aria-label": "Thêm giao dịch", onclick: () => openTransactionForm() }, icon("plus", 26), label);
}

function buildNavigation() {
    document.getElementById("side-nav").replaceChildren(
        addButton("btn side-add", "Thêm giao dịch"),
        ...["home", "history", "stats", "budgets", "more"].map(name => navLink(name, "side-link"))
    );

    document.getElementById("tab-nav").replaceChildren(
        navLink("home", "tab"),
        navLink("history", "tab"),
        h("div", { class: "tab-slot" }, addButton("tab-fab", null)),
        navLink("stats", "tab"),
        navLink("budgets", "tab")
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
            h("div", { class: "empty-emoji", "aria-hidden": "true" }, "⚠️"),
            h("p", { class: "empty-title" }, "Không hiển thị được màn hình này"),
            h("p", { class: "muted" }, error.message),
            h("button", { class: "btn", type: "button", onclick: () => location.reload() }, "Tải lại trang"))
    );
}

async function renderView({ resetScroll = false } = {}) {
    const token = ++renderToken;
    const view = VIEWS[state.view];
    let page;

    try {
        page = await view.render();
    } catch (error) {
        console.error(error);
        page = errorPage(error);
    }

    if (token !== renderToken) return; // đã có lần vẽ mới hơn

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

    state.view = VIEWS[name] ? name : "home";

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
                    toast("Đã có phiên bản mới của MyWallet", {
                        duration: 30000,
                        action: { label: "Cập nhật", onClick: () => worker.postMessage("SKIP_WAITING") }
                    });
                }
            });
        });
    }).catch(error => console.warn("Không đăng ký được service worker:", error));
}

/* ---------- Khởi động ---------- */

async function start() {
    applyTheme(prefs.get("theme", "auto"));

    try {
        await openDatabase();
    } catch (error) {
        main.replaceChildren(
            h("div", { class: "page" },
                h("div", { class: "empty" },
                    h("div", { class: "empty-emoji", "aria-hidden": "true" }, "🔒"),
                    h("p", { class: "empty-title" }, "Không mở được nơi lưu dữ liệu"),
                    h("p", { class: "muted" }, "Trình duyệt đang chặn lưu trữ, thường do chế độ riêng tư. Hãy mở MyWallet trong cửa sổ thường rồi thử lại.")))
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

start();
