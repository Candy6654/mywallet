import { h, icon, toast, prefs, applyTheme, confirmDialog, maskedMoney } from "../ui.js";
import { state, refresh } from "../state.js";
import { getWallets, getAllBalances } from "../wallets.js";
import { downloadBackup, readBackupFile, validateBackup, importData } from "../backup.js";
import { pageHeader, sectionHead } from "./components.js";
import { openWalletForm } from "./forms.js";
import { setLanguage, getLanguage } from "../i18n.js";

const THEMES = [
    ["auto", "Theo thiết bị"],
    ["light", "Sáng"],
    ["dark", "Tối"]
];

const LANGS = [
    ["vi", "Tiếng Việt"],
    ["en", "English"]
];

async function restoreFromFile(file) {
    try {
        const data = await readBackupFile(file);

        validateBackup(data);

        const ok = await confirmDialog({
            title: "Khôi phục từ file sao lưu?",
            message: `Toàn bộ dữ liệu hiện tại sẽ được thay bằng nội dung file (${data.wallets.length} ví, ${data.transactions.length} giao dịch, ${data.budgets.length} ngân sách). Hãy tải bản sao lưu hiện tại trước nếu bạn muốn giữ lại.`,
            confirmText: "Khôi phục",
            danger: true
        });

        if (!ok) return;

        await importData(data);
        await refresh();
        toast("Đã khôi phục dữ liệu");
    } catch (error) {
        toast(error.message, { type: "error", duration: 6000 });
    }
}

function formatBackupDate(iso) {
    if (!iso) return "Bạn chưa sao lưu lần nào.";

    const d = new Date(iso);

    return `Sao lưu gần nhất: ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export async function renderMore() {
    const [wallets, balances] = await Promise.all([getWallets(), getAllBalances()]);
    const currentTheme = prefs.get("theme", "auto");
    const currentLang = getLanguage();

    // ---- Ví ----
    const walletPanel = h(
        "section",
        { class: "panel" },
        sectionHead("Ví"),
        h(
            "ul",
            { class: "plain-list" },
            wallets.map(w =>
                h(
                    "li",
                    {},
                    h("button", { class: "list-row", type: "button", onclick: () => openWalletForm(w) },
                        h("span", { class: "list-main" }, h("span", { class: "list-title" }, w.name)),
                        h("span", { class: "list-end num" }, maskedMoney(balances.get(w.id) ?? 0, false)),
                        icon("chevronRight", 18))
                )
            )
        ),
        h("button", { class: "btn btn-ghost btn-icon", type: "button", onclick: () => openWalletForm() }, icon("plus", 18), "Thêm ví")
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
        sectionHead("Sao lưu và khôi phục"),
        h("p", { class: "muted" }, "Dữ liệu được lưu ngay trên thiết bị này và không gửi đi đâu. Hãy tải bản sao lưu định kỳ để không bị mất khi đổi máy hoặc xóa dữ liệu trình duyệt."),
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
                        toast("Đã tải file sao lưu");
                        refresh();
                    } catch (error) {
                        toast("Không tạo được file sao lưu: " + error.message, { type: "error" });
                    }
                }
            }, icon("download", 18), "Tải file sao lưu"),
            h("button", { class: "btn btn-secondary btn-icon", type: "button", onclick: () => fileInput.click() }, icon("upload", 18), "Khôi phục từ file")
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
        sectionHead("Giao diện"),
        h("div", { class: "segmented", role: "group", "aria-label": "Chọn giao diện" }, themeButtons)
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
                // Rebuild toàn bộ UI để áp dụng ngôn ngữ mới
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
        sectionHead("Ngôn ngữ / Language"),
        h("div", { class: "segmented", role: "group", "aria-label": "Chọn ngôn ngữ" }, langButtons)
    );

    // ---- Cài đặt PWA ----
    const installPanel = state.installPrompt
        ? h(
            "section",
            { class: "panel" },
            sectionHead("Cài đặt ứng dụng"),
            h("p", { class: "muted" }, "Cài MyWallet lên màn hình chính để mở nhanh và dùng khi không có mạng."),
            h("button", {
                class: "btn btn-icon",
                type: "button",
                onclick: async () => {
                    state.installPrompt.prompt();
                    await state.installPrompt.userChoice;
                    state.installPrompt = null;
                    refresh();
                }
            }, icon("download", 18), "Cài đặt ứng dụng")
        )
        : h(
            "section",
            { class: "panel" },
            sectionHead("Dùng như ứng dụng"),
            h("p", { class: "muted" }, "Trên iPhone: bấm nút Chia sẻ rồi chọn (Thêm vào Màn hình chính). Trên Android và máy tính: chọn \"Cài đặt ứng dụng\" trong menu của trình duyệt.")
        );

    return h("div", { class: "page" }, pageHeader("Ví và cài đặt", { showSettings: false }), walletPanel, backupPanel, appearancePanel, langPanel, installPanel);
}
