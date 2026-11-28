import { h, icon, toast, prefs, applyTheme, confirmDialog, maskedMoney } from "../ui.js";
import { state, refresh } from "../state.js";
import { getWallets, getAllBalances, getWalletIconInfo } from "../wallets.js";
import { downloadBackup, readBackupFile, validateBackup, importData } from "../backup.js";
import { pageHeader, sectionHead } from "./components.js";
import { openWalletForm } from "./forms.js";
import { walletVisual } from "./wallet-visual.js";
import { t, setLanguage, getLanguage } from "../i18n.js";

const LANGS = [
    ["vi", "Tiếng Việt"],
    ["en", "English"]
];

async function restoreFromFile(file) {
    try {
        const data = await readBackupFile(file);

        validateBackup(data);

        const ok = await confirmDialog({
            title: t("set.restore_title"),
            message: t("set.restore_msg", data.wallets.length, data.transactions.length, data.budgets.length),
            confirmText: t("set.restore_btn"),
            danger: true
        });

        if (!ok) return;

        await importData(data);
        await refresh();
        toast(t("set.restored"));
    } catch (error) {
        toast(error.message, { type: "error", duration: 6000 });
    }
}

function formatBackupDate(iso) {
    if (!iso) return t("set.never_backup");

    const d = new Date(iso);
    const formatted = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;

    return t("set.last_backup", formatted);
}

export async function renderMore() {
    const [wallets, balances] = await Promise.all([getWallets(), getAllBalances()]);
    const currentTheme = prefs.get("theme", "auto");
    const currentLang = getLanguage();

    const THEMES = [
        ["auto", t("set.theme_auto")],
        ["light", t("set.theme_light")],
        ["dark", t("set.theme_dark")]
    ];

    // ---- Ví ----
    const walletPanel = h(
        "section",
        { class: "panel" },
        sectionHead(t("set.wallets")),
        h(
            "ul",
            { class: "plain-list" },
            wallets.map(w =>
                h(
                    "li",
                    {},
                    h("button", { class: "list-row", type: "button", onclick: () => openWalletForm(w) },
                        walletVisual(w),
                        h("span", { class: "list-main wallet-list-main" },
                            h("span", { class: "list-title" }, w.name),
                            h("span", { class: "wallet-list-type" }, t(getWalletIconInfo(w).labelKey))
                        ),
                        h("span", { class: "list-end num" }, maskedMoney(balances.get(w.id) ?? 0, false)),
                        icon("chevronRight", 18))
                )
            )
        ),
        h("button", { class: "btn btn-ghost btn-icon", type: "button", onclick: () => openWalletForm() }, icon("plus", 18), t("home.add_wallet"))
    );

    // ---- Sao lưu ----
    const fileInput = h("input", {
        class: "sr-only",
        type: "file",
        accept: ".json,application/json",
        id: "restore-file",
        tabindex: "-1",
        onchange: event => {
            const file = event.target.files[0];

            event.target.value = "";
            if (file) restoreFromFile(file);
        }
    });

    const backupPanel = h(
        "section",
        { class: "panel" },
        sectionHead(t("set.backup")),
        h("p", { class: "muted" }, t("set.backup_desc")),
        h("p", { class: "hint" }, formatBackupDate(prefs.get("lastBackup"))),
        h(
            "div",
            { class: "actions actions-wrap" },
            h("button", {
                class: "btn btn-icon",
                type: "button",
                onclick: async () => {
                    try {
                        await downloadBackup();
                        prefs.set("lastBackup", new Date().toISOString());
                        toast(t("set.downloaded"));
                        refresh();
                    } catch (error) {
                        toast(t("set.download_err") + error.message, { type: "error" });
                    }
                }
            }, icon("download", 18), t("set.download")),
            h("button", { class: "btn btn-secondary btn-icon", type: "button", onclick: () => fileInput.click() }, icon("upload", 18), t("set.restore"))
        ),
        fileInput
    );

    // ---- Giao diện ----
    const themeButtons = THEMES.map(([value, label]) =>
        h("button", {
            class: "seg-btn",
            type: "button",
            "aria-pressed": String(currentTheme === value),
            onclick: () => {
                prefs.set("theme", value);
                applyTheme(value);
                themeButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(THEMES[i][0] === value)));
            }
        }, label)
    );

    const appearancePanel = h(
        "section",
        { class: "panel" },
        sectionHead(t("set.theme")),
        h("div", { class: "segmented", role: "group", "aria-label": t("set.theme") }, themeButtons)
    );

    // ---- Ngôn ngữ ----
    const langButtons = LANGS.map(([value, label]) =>
        h("button", {
            class: "seg-btn",
            type: "button",
            "aria-pressed": String(currentLang === value),
            onclick: () => {
                setLanguage(value);
                prefs.set("lang", value);
                langButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(LANGS[i][0] === value)));
                import("../app.js").then(m => {
                    if (typeof m.rebuildUI === "function") m.rebuildUI();
                    else refresh();
                }).catch(() => refresh());
            }
        }, label)
    );

    const langPanel = h(
        "section",
        { class: "panel" },
        sectionHead(t("set.language")),
        h("div", { class: "segmented", role: "group", "aria-label": t("set.language") }, langButtons)
    );

    // ---- Cài đặt PWA ----
    const installPanel = state.installPrompt
        ? h(
            "section",
            { class: "panel" },
            sectionHead(t("set.install")),
            h("p", { class: "muted" }, t("set.install_desc")),
            h("button", {
                class: "btn btn-icon",
                type: "button",
                onclick: async () => {
                    state.installPrompt.prompt();
                    await state.installPrompt.userChoice;
                    state.installPrompt = null;
                    refresh();
                }
            }, icon("download", 18), t("set.install_btn"))
        )
        : h(
            "section",
            { class: "panel" },
            sectionHead(t("set.install_alt")),
            h("p", { class: "muted" }, t("set.install_alt_desc"))
        );

    return h(
        "div",
        { class: "page" },
        pageHeader(t("nav.settings"), { showSettings: false }),
        walletPanel,
        backupPanel,
        appearancePanel,
        langPanel,
        installPanel
    );
}
