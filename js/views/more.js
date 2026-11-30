import { h, icon, toast, prefs, applyAppearance, normalizeAppearance, DEFAULT_APPEARANCE, confirmDialog, maskedMoney } from "../ui.js";
import { state, refresh } from "../state.js";
import { getWalletSnapshot, getWalletIconInfo } from "../wallets.js";
import { downloadBackup, readBackupFile, validateBackup, importData } from "../backup.js";
import { pageHeader, sectionHead } from "./components.js";
import { openWalletForm } from "./forms.js";
import { openUserGuide } from "./guide.js";
import { walletVisual } from "./wallet-visual.js";
import { t, setLanguage, getLanguage } from "../i18n.js";

const LANGS = [
    ["vi", "Tiếng Việt"],
    ["en", "English"]
];

const APPEARANCE_PRESETS = [
    { key: "forest", primary: "#163828", accent: "#A3E635", background: "#F3F6F3" },
    { key: "blue", primary: "#173B63", accent: "#38BDF8", background: "#F1F7FC" },
    { key: "purple", primary: "#4C3478", accent: "#C4B5FD", background: "#F7F4FC" },
    { key: "orange", primary: "#773B16", accent: "#FDBA74", background: "#FFF7ED" },
    { key: "pink", primary: "#713C58", accent: "#F4B8D1", background: "#FFF5F8" }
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
    if (typeof iso !== "string" || !iso) return t("set.never_backup");

    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return t("set.never_backup");
    const formatted = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;

    return t("set.last_backup", formatted);
}

export async function renderMore() {
    const { wallets, balances } = await getWalletSnapshot();
    let appearance = normalizeAppearance(prefs.get("appearance", DEFAULT_APPEARANCE));
    const currentLang = getLanguage();

    // ---- Hướng dẫn sử dụng ----
    const guidePanel = h(
        "section",
        { class: "panel guide-settings-panel" },
        h("button", {
            class: "guide-entry-btn",
            type: "button",
            onclick: () => openUserGuide()
        },
            h("span", { class: "guide-entry-icon", "aria-hidden": "true" }, icon("catEducation", 20)),
            h("span", { class: "guide-entry-copy" },
                h("span", { class: "guide-entry-title" }, "Hướng dẫn sử dụng MyWallet"),
                h("span", { class: "guide-entry-desc" }, "Xem cách quản lý ví, ghi chép thu chi và sao lưu dữ liệu")
            ),
            h("span", { class: "guide-entry-arrow", "aria-hidden": "true" }, icon("chevronRight", 18))
        )
    );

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
    const appearanceButtons = [
        ["default", t("set.theme_default")],
        ["custom", t("set.theme_custom")]
    ].map(([value, label]) =>
        h("button", {
            class: "seg-btn",
            type: "button",
            "aria-pressed": String(appearance.mode === value),
            onclick: () => {
                appearance = value === "default"
                    ? { ...DEFAULT_APPEARANCE }
                    : { ...appearance, mode: "custom" };
                appearance = applyAppearance(appearance);
                prefs.set("appearance", appearance);
                appearanceButtons.forEach((button, i) => button.setAttribute("aria-pressed", String((i === 0 ? "default" : "custom") === appearance.mode)));
                customizer.hidden = appearance.mode !== "custom";
                syncAppearanceControls();
            }
        }, label)
    );

    const colorFields = [
        ["primary", "set.primary_color"],
        ["accent", "set.accent_color"],
        ["background", "set.background_color"]
    ];
    const colorInputs = {};
    const syncAppearanceControls = () => {
        colorFields.forEach(([key]) => { colorInputs[key].value = appearance[key]; });
        presetButtons.forEach((button, i) => {
            const preset = APPEARANCE_PRESETS[i];
            button.setAttribute("aria-pressed", String(preset.primary === appearance.primary && preset.accent === appearance.accent && preset.background === appearance.background));
        });
    };
    const presetButtons = APPEARANCE_PRESETS.map(preset =>
        h("button", {
            class: "appearance-preset",
            type: "button",
            "aria-pressed": "false",
            onclick: () => {
                appearance = applyAppearance({ ...preset, mode: "custom" });
                prefs.set("appearance", appearance);
                appearanceButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === 1)));
                customizer.hidden = false;
                syncAppearanceControls();
            }
        },
            h("span", { class: "appearance-preset-swatches", "aria-hidden": "true" },
                h("i", { style: { background: preset.primary } }),
                h("i", { style: { background: preset.accent } }),
                h("i", { style: { background: preset.background } })
            ),
            t(`set.palette_${preset.key}`)
        )
    );
    const colorControls = h("div", { class: "appearance-color-controls" },
        colorFields.map(([key, labelKey]) => {
            colorInputs[key] = h("input", {
                id: `appearance-${key}`,
                type: "color",
                value: appearance[key],
                "aria-label": t(labelKey),
                oninput: event => {
                    appearance = applyAppearance({ ...appearance, mode: "custom", [key]: event.target.value });
                    prefs.set("appearance", appearance);
                    appearanceButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === 1)));
                    customizer.hidden = false;
                    syncAppearanceControls();
                }
            });
            return h("label", { class: "appearance-color-field", for: `appearance-${key}` },
                h("span", {}, t(labelKey)), colorInputs[key]);
        })
    );
    const customizer = h("div", { class: "appearance-customizer", hidden: appearance.mode !== "custom" },
        h("div", { class: "appearance-preset-grid", role: "group", "aria-label": t("set.palettes") }, ...presetButtons),
        colorControls,
        h("button", {
            class: "btn btn-ghost appearance-reset",
            type: "button",
            onclick: () => {
                appearance = applyAppearance(DEFAULT_APPEARANCE);
                prefs.set("appearance", appearance);
                appearanceButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === 0)));
                customizer.hidden = true;
                syncAppearanceControls();
            }
        }, t("set.appearance_reset"))
    );
    syncAppearanceControls();

    const appearancePanel = h(
        "section",
        { class: "panel" },
        sectionHead(t("set.theme")),
        h("div", { class: "segmented", role: "group", "aria-label": t("set.theme") }, appearanceButtons),
        customizer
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
        guidePanel,
        walletPanel,
        backupPanel,
        appearancePanel,
        langPanel,
        installPanel
    );
}
