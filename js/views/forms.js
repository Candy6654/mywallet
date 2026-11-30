import {
    h, icon, bubble, toast, prefs, openSheet, confirmDialog,
    bindMoneyInput, getMoney, setMoney, categoryStyle
} from "../ui.js";
import { refresh, state } from "../state.js";
import { STORES, saveItem } from "../database.js";
import { todayISO, toDateString } from "../utils.js";
import {
    getWallets, getWalletTransactions, addWallet, updateWallet, removeWallet,
    WALLET_ICON_OPTIONS, getWalletIconInfo, walletIconFromName
} from "../wallets.js";
import { CATEGORIES, MAX_TRANSACTION_AMOUNT, getCategoryName, addTransaction, updateTransaction, removeTransaction } from "../transactions.js";
import { getBudgets, setBudget, removeBudget } from "../budgets.js";
import { t } from "../i18n.js";
import { walletVisual } from "./wallet-visual.js";

/* ---------- Thành phần dùng chung trong form ---------- */

// Tiền mệnh giá theo màu thật của tờ polymer Việt Nam, bấm để cộng nhanh vào số tiền
const DENOMINATIONS = [
    { value: 5000, color: "#408A56" },
    { value: 10000, color: "#9A8434" },
    { value: 20000, color: "#3B6EA8" },
    { value: 50000, color: "#C65A8C" },
    { value: 100000, color: "#4C9A59" },
    { value: 200000, color: "#C0583D" },
    { value: 500000, color: "#2B8FB0" }
];

function denominationChips(input) {
    return h(
        "div",
        { class: "notes", role: "group", "aria-label": "Cộng nhanh theo mệnh giá" },
        h("button", {
            class: "note note-zeros",
            type: "button",
            title: "Thêm ba số 0 (nhân 1.000)",
            onclick: () => setMoney(input, getMoney(input) * 1000)
        }, "000"),
        DENOMINATIONS.map(({ value, color }) =>
            h("button", {
                class: "note",
                type: "button",
                style: { "--note": color },
                "aria-label": `Cộng ${value.toLocaleString("vi-VN")} đồng`,
                onclick: () => setMoney(input, getMoney(input) + value)
            }, `+${value / 1000}k`)
        )
    );
}

function categoryGrid({ list, selected, onSelect, takenIds = [] }) {
    const box = h("div", { class: "cat-grid", role: "group", "aria-label": "Danh mục" });

    const paint = (items, current) => {
        box.replaceChildren(
            ...items.map(c =>
                h(
                    "button",
                    {
                        class: "cat",
                        type: "button",
                        "aria-pressed": String(c.id === current),
                        disabled: takenIds.includes(c.id),
                        onclick: () => {
                            onSelect(c.id);
                            paint(items, c.id);
                        }
                    },
                    bubble(c.id),
                    h("span", { class: "cat-name" }, getCategoryName(c.id))
                )
            )
        );
    };

    paint(list, selected);

    return { el: box, repaint: paint };
}

function field(label, control, { id, hint } = {}) {
    return h(
        "div",
        { class: "field" },
        h("label", { for: id }, label),
        control,
        hint ? h("p", { class: "hint" }, hint) : null
    );
}

function errorBox() {
    const box = h("p", { class: "form-error", role: "alert", hidden: true });

    return {
        el: box,
        show(message) {
            box.textContent = message;
            box.hidden = !message;
        }
    };
}

/* ---------- Form giao dịch ---------- */

export async function openTransactionForm(existing = null, { initialType = "expense" } = {}) {
    const wallets = await getWallets();

    if (wallets.length === 0) return openWalletForm(null, { first: true });

    const lastWallet = prefs.get("lastWallet");
    const form = {
        type: existing?.type ?? initialType,
        category: existing?.category ?? null
    };
    let busy = false;

    const TYPES = [
        ["expense", "Chi tiêu"],
        ["income", "Thu nhập"],
        ["transfer", "Chuyển tiền"]
    ];

    const segButtons = TYPES.map(([type, label]) =>
        h("button", {
            class: "seg-btn",
            type: "button",
            "data-type": type,
            disabled: type === "transfer" && wallets.length < 2,
            title: type === "transfer" && wallets.length < 2 ? "Cần ít nhất 2 ví để chuyển tiền" : null,
            onclick: () => setType(type)
        }, label)
    );

    // Số tiền
    const amountInput = h("input", {
        id: "f-amount",
        class: "amount-input num",
        type: "text",
        inputmode: "numeric",
        autocomplete: "off",
        placeholder: "0",
        "aria-label": "Số tiền (đồng)",
        "data-autofocus": ""
    });
    bindMoneyInput(amountInput);
    setMoney(amountInput, existing?.amount ?? 0);

    const amountField = h(
        "div",
        { class: "amount-block" },
        h("div", { class: "amount-wrap" }, amountInput, h("span", { class: "amount-suffix" }, "₫")),
        denominationChips(amountInput)
    );

    // Danh mục
    const cats = categoryGrid({
        list: CATEGORIES[form.type] ?? [],
        selected: form.category,
        onSelect: id => { form.category = id; }
    });
    const catField = h("div", { class: "field" }, h("span", { class: "label" }, "Danh mục"), cats.el);

    // Ví
    const walletOptions = list => list.map(w => h("option", { value: w.id }, w.name));
    const fromSelect = h("select", { id: "f-wallet", onchange: () => fillToSelect() }, walletOptions(wallets));
    fromSelect.value = existing?.walletId ?? (wallets.some(w => w.id === lastWallet) ? lastWallet : wallets[0].id);

    const toSelect = h("select", { id: "f-to" });
    const fromLabel = h("label", { for: "f-wallet" }, "Ví");

    const fromField = h("div", { class: "field" }, fromLabel, fromSelect);
    const toField = h("div", { class: "field", hidden: true }, h("label", { for: "f-to" }, "Đến ví"), toSelect);

    function fillToSelect() {
        const options = wallets.filter(w => w.id !== fromSelect.value);
        const keep = toSelect.value || existing?.toWalletId;

        toSelect.replaceChildren(...walletOptions(options));
        toSelect.value = options.some(w => w.id === keep) ? keep : (options[0]?.id ?? "");
    }

    // Ngày
    const dateInput = h("input", { id: "f-date", type: "date", value: existing?.date ?? todayISO() });
    const setDate = date => { dateInput.value = date; };
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const dateField = h(
        "div",
        { class: "field" },
        h("label", { for: "f-date" }, "Ngày"),
        h(
            "div",
            { class: "date-row" },
            dateInput,
            h("button", { class: "chip", type: "button", onclick: () => setDate(todayISO()) }, "Hôm nay"),
            h("button", { class: "chip", type: "button", onclick: () => setDate(toDateString(yesterday)) }, "Hôm qua")
        )
    );

    // Ghi chú
    const noteInput = h("input", {
        id: "f-note",
        type: "text",
        maxlength: "200",
        autocomplete: "off",
        placeholder: "Ví dụ: Cơm trưa với team",
        value: existing?.note ?? ""
    });

    const error = errorBox();

    const primaryButton = h("button", { class: "btn", type: "submit" }, existing ? "Lưu thay đổi" : "Lưu giao dịch");
    const actions = h("div", { class: "actions" }, primaryButton);

    if (existing) {
        actions.append(
            h("button", { class: "btn btn-danger btn-icon", type: "button", onclick: removeCurrent }, icon("trash", 18), "Xóa")
        );
    } else {
        actions.prepend(
            h("button", { class: "btn btn-secondary", type: "button", onclick: () => submit(true) }, "Lưu và thêm tiếp")
        );
    }

    const root = h(
        "form",
        {
            class: "tx-form",
            novalidate: true,
            onsubmit: event => {
                event.preventDefault();
                submit(false);
            }
        },
        h("div", { class: "segmented", role: "group", "aria-label": "Loại giao dịch" }, segButtons),
        amountField,
        catField,
        h("div", { class: "field-row" }, fromField, toField),
        dateField,
        field("Ghi chú", noteInput, { id: "f-note" }),
        error.el,
        actions
    );

    function setType(type) {
        form.type = type;
        root.dataset.type = type;

        for (const button of segButtons) {
            button.setAttribute("aria-pressed", String(button.dataset.type === type));
        }

        const isTransfer = type === "transfer";

        catField.hidden = isTransfer;
        toField.hidden = !isTransfer;
        fromLabel.textContent = isTransfer ? "Từ ví" : "Ví";

        if (isTransfer) {
            fillToSelect();
        } else {
            if (!CATEGORIES[type].some(c => c.id === form.category)) form.category = null;
            cats.repaint(CATEGORIES[type], form.category);
        }
    }

    async function submit(addAnother) {
        if (busy) return;

        error.show("");

        const amount = getMoney(amountInput);

        if (!amount) {
            error.show("Hãy nhập số tiền lớn hơn 0.");
            amountInput.focus();
            return;
        }

        if (amount > MAX_TRANSACTION_AMOUNT) {
            error.show("Số tiền giao dịch tối đa là 100 tỷ đồng.");
            amountInput.focus();
            return;
        }

        if (form.type !== "transfer" && !form.category) {
            error.show("Hãy chọn danh mục cho giao dịch.");
            cats.el.scrollIntoView?.({ block: "center", behavior: "smooth" });
            return;
        }

        const data = {
            type: form.type,
            amount,
            walletId: fromSelect.value,
            toWalletId: form.type === "transfer" ? toSelect.value : undefined,
            category: form.type === "transfer" ? undefined : form.category,
            date: dateInput.value,
            note: noteInput.value
        };

        busy = true;

        try {
            if (existing) await updateTransaction(existing.id, data);
            else await addTransaction(data);
        } catch (err) {
            error.show(err.message);
            busy = false;
            return;
        }

        busy = false;
        prefs.set("lastWallet", data.walletId);
        await refresh();

        if (addAnother) {
            setMoney(amountInput, 0);
            noteInput.value = "";
            toast("Đã lưu giao dịch");
            amountInput.focus();
        } else {
            sheet.close();
            toast(existing ? "Đã cập nhật giao dịch" : "Đã lưu giao dịch");
        }
    }

    async function removeCurrent() {
        if (busy) return;

        busy = true;
        try {
            await removeTransaction(existing.id);
        } catch (err) {
            error.show(err.message);
            busy = false;
            return;
        }

        sheet.close();
        await refresh();

        toast("Đã xóa giao dịch", {
            duration: 6000,
            action: {
                label: "Hoàn tác",
                onClick: async () => {
                    try {
                        await saveItem(STORES.TRANSACTIONS, existing);
                        await refresh();
                    } catch (err) {
                        toast(err.message, { type: "error" });
                    }
                }
            }
        });
    }

    const sheet = openSheet({
        title: existing ? "Sửa giao dịch" : "Thêm giao dịch",
        body: root,
        className: "sheet-transaction"
    });

    setType(form.type);

    if (existing?.type === "transfer") toSelect.value = existing.toWalletId;
}

/* ---------- Form ví ---------- */

function confirmWalletTransactionRemoval(wallet, transactions, otherWallets) {
    return new Promise(resolve => {
        let answered = false;
        let dialog;
        let selectedAction = "move";
        let moveCard;
        let deleteCard;
        const target = h(
            "select",
            {
                id: "w-delete-target",
                onclick: () => selectAction("move"),
                onchange: () => selectAction("move")
            },
            otherWallets.map(otherWallet => h("option", { value: otherWallet.id }, otherWallet.name))
        );
        const transferHint = transactions.some(transaction => transaction.type === "transfer")
            ? h("p", { class: "hint wallet-delete-transfer-hint" }, t("w.move_hint", "[Chuyển từ ví đã xóa]"))
            : null;

        const answer = choice => {
            if (answered) return;
            answered = true;
            resolve(choice);
            dialog.close();
        };

        const cancelButton = h("button", {
            class: "btn wallet-delete-cancel",
            type: "button",
            onclick: () => answer(null)
        }, t("cancel"));
        const confirmButton = h("button", {
            class: "btn wallet-delete-submit",
            type: "button",
            "aria-live": "polite",
            onclick: () => answer(selectedAction === "move"
                ? { action: "move", targetWalletId: target.value }
                : { action: "delete" })
        }, t("w.move_button"));

        function selectAction(action) {
            selectedAction = action;
            moveCard?.classList.toggle("is-selected", action === "move");
            deleteCard?.classList.toggle("is-selected", action === "delete");
            moveRadio.checked = action === "move";
            deleteRadio.checked = action === "delete";
            confirmButton.textContent = t(action === "move" ? "w.move_button" : "w.delete_button");
            confirmButton.classList.toggle("is-danger", action === "delete");
        }

        const moveRadio = h("input", {
            class: "wallet-delete-radio",
            type: "radio",
            id: "w-delete-action-move",
            name: "wallet-delete-action",
            value: "move",
            checked: true,
            onchange: () => selectAction("move")
        });
        const deleteRadio = h("input", {
            class: "wallet-delete-radio",
            type: "radio",
            id: "w-delete-action-delete",
            name: "wallet-delete-action",
            value: "delete",
            onchange: () => selectAction("delete")
        });
        moveCard = h(
            "div",
            {
                class: "wallet-delete-option is-selected",
                "data-action": "move",
                onclick: event => {
                    if (!event.target.closest("select")) selectAction("move");
                }
            },
            h("div", { class: "wallet-delete-option-main" },
                moveRadio,
                h("div", { class: "wallet-delete-option-copy" },
                    h("label", { class: "wallet-delete-option-title", for: "w-delete-action-move" }, t("w.move_all_tx"))
                )
            ),
            h("div", { class: "wallet-delete-option-control" }, field(t("w.move_target"), target, { id: "w-delete-target" })),
            transferHint
        );
        deleteCard = h(
            "div",
            {
                class: "wallet-delete-option",
                "data-action": "delete",
                onclick: event => {
                    if (!event.target.closest("select")) selectAction("delete");
                }
            },
            h("div", { class: "wallet-delete-option-main" },
                deleteRadio,
                h("div", { class: "wallet-delete-option-copy" },
                    h("label", { class: "wallet-delete-option-title", for: "w-delete-action-delete" }, t("w.del_all_tx")),
                    h("p", { class: "wallet-delete-option-warning" }, t("w.del_warning"))
                )
            )
        );

        dialog = openSheet({
            title: t("w.del_title", wallet.name),
            className: "wallet-delete-sheet",
            onClose: () => {
                if (answered) return;
                answered = true;
                resolve(null);
            },
            body: h(
                "div",
                { class: "wallet-delete-dialog" },
                h("div", { class: "wallet-delete-summary" },
                    h("p", { class: "muted" }, t("w.del_tx_message", wallet.name)),
                    h("span", { class: "wallet-delete-count" }, t("w.del_tx_count", transactions.length))
                ),
                h("div", {
                    class: "wallet-delete-options",
                    role: "radiogroup",
                    "aria-label": t("w.del_tx_message", wallet.name)
                }, moveCard, deleteCard),
                h("div", { class: "wallet-delete-actions" }, cancelButton, confirmButton)
            )
        });
    });
}

export function openWalletForm(wallet = null, { first = false } = {}) {
    const nameInput = h("input", {
        id: "w-name",
        type: "text",
        maxlength: "50",
        autocomplete: "off",
        placeholder: "Ví dụ: Tiền mặt",
        value: wallet?.name ?? (first ? "Tiền mặt" : ""),
        ...(first ? {} : { "data-autofocus": "" })
    });

    let selectedIcon = wallet
        ? getWalletIconInfo(wallet).id
        : walletIconFromName(nameInput.value);
    let iconExplicit = Boolean(wallet?.icon);

    function updateAutoWalletIcon() {
        if (!iconExplicit) selectedIcon = walletIconFromName(nameInput.value);
        paintWalletIconOptions();
    }

    function selectWalletIcon(id) {
        selectedIcon = id;
        iconExplicit = true;
        paintWalletIconOptions();
    }

    const walletIconButtons = WALLET_ICON_OPTIONS.map(option =>
        h("button", {
            class: "wallet-icon-option",
            type: "button",
            "aria-pressed": String(option.id === selectedIcon),
            onclick: () => selectWalletIcon(option.id)
        },
        walletVisual({ icon: option.id }, "wallet-icon-option-visual"),
        h("span", { class: "wallet-icon-option-label" }, t(option.optionLabelKey ?? option.labelKey)))
    );

    function paintWalletIconOptions() {
        walletIconButtons.forEach((button, index) => {
            button.setAttribute("aria-pressed", String(WALLET_ICON_OPTIONS[index].id === selectedIcon));
        });
    }

    nameInput.addEventListener("input", updateAutoWalletIcon);

    const iconPicker = h(
        "div",
        { class: "field" },
        h("span", { class: "label" }, t("wallet.choose_icon")),
        h("div", { class: "wallet-icon-picker", role: "group", "aria-label": t("wallet.choose_icon") }, walletIconButtons)
    );

    const balanceInput = h("input", {
        id: "w-balance",
        class: "num",
        type: "text",
        inputmode: "numeric",
        autocomplete: "off",
        placeholder: "0",
        ...(first ? { "data-autofocus": "", autofocus: true } : {})
    });
    bindMoneyInput(balanceInput);
    if (first) {
        balanceInput.dataset.value = "0";
        balanceInput.value = "";
    } else {
        setMoney(balanceInput, wallet?.initialBalance ?? 0);
    }

    const error = errorBox();
    let busy = false;
    let removing = false;

    const suggestions = wallet
        ? null
        : h(
            "div",
            { class: "chips", role: "group", "aria-label": "Gợi ý tên ví" },
            ["Tiền mặt", "Ngân hàng", "Ví MoMo", "Tiết kiệm"].map(name =>
                h("button", {
                    class: "chip",
                    type: "button",
                    onclick: () => {
                        nameInput.value = name;
                        nameInput.focus();
                        updateAutoWalletIcon();
                    }
                }, name)
            )
        );

    const actions = h("div", { class: "actions" }, h("button", { class: "btn", type: "submit" }, wallet ? "Lưu thay đổi" : "Tạo ví"));

    if (wallet) {
        const removeButton = h("button", {
            class: "btn btn-danger btn-icon",
            type: "button",
            onclick: removeCurrent
        }, icon("trash", 18), "Xóa ví");
        actions.append(removeButton);

        async function removeCurrent() {
            if (removing) return;
            removing = true;
            removeButton.disabled = true;
            error.show("");

            let result;
            let choice;

            try {
                const wallets = await getWallets();

                if (wallets.length <= 1) throw new Error(t("w.del_last"));

                const transactions = await getWalletTransactions(wallet.id);

                if (transactions.length === 0) {
                    const confirmed = await confirmDialog({
                        title: t("w.del_title", wallet.name),
                        message: t("w.del_empty_confirm", wallet.name),
                        confirmText: t("w.delete"),
                        danger: true
                    });

                    if (!confirmed) return;
                } else {
                    choice = await confirmWalletTransactionRemoval(
                        wallet,
                        transactions,
                        wallets.filter(otherWallet => otherWallet.id !== wallet.id)
                    );

                    if (!choice) return;
                }

                result = await removeWallet(wallet.id, {
                    transactionAction: choice?.action,
                    targetWalletId: choice?.targetWalletId,
                    expectedTransactionIds: transactions.map(transaction => transaction.id)
                });
            } catch (err) {
                error.show(err.message);
                return;
            } finally {
                removing = false;
                removeButton.disabled = false;
            }

            if (state.filters.walletId === wallet.id) state.filters.walletId = "";
            sheet.close();
            await refresh();

            const message = choice?.action === "move"
                ? t("w.moved", result.transactionCount)
                : result.transactionCount > 0
                    ? t("w.deleted_tx", result.transactionCount)
                    : t("w.deleted");
            toast(message);
        }
    }

    const nameField = field("Tên ví", nameInput, { id: "w-name" });
    const balanceField = field(
        wallet ? "Số dư ban đầu" : "Số dư hiện có",
        h("div", { class: "amount-wrap amount-wrap-sm" }, balanceInput, h("span", { class: "amount-suffix" }, "₫")),
        {
            id: "w-balance",
            hint: wallet
                ? "Số dư hiện tại = số dư ban đầu + các giao dịch. Đổi số này sẽ làm đổi số dư hiện tại."
                : "Số tiền đang có trong ví lúc này."
        }
    );

    const root = h(
        "form",
        {
            class: "wallet-form",
            novalidate: true,
            onsubmit: async event => {
                event.preventDefault();

                if (busy) return;

                busy = true;
                error.show("");

                try {
                    const walletName = first && !nameInput.value.trim() ? "Tiền mặt" : nameInput.value;
                    const walletIcon = first && !iconExplicit && !nameInput.value.trim() ? "cash" : selectedIcon;

                    if (wallet) await updateWallet(wallet.id, {
                        name: nameInput.value,
                        initialBalance: getMoney(balanceInput),
                        icon: selectedIcon
                    });
                    else await addWallet(walletName, getMoney(balanceInput), walletIcon);
                } catch (err) {
                    error.show(err.message);
                    busy = false;
                    return;
                }

                if (!wallet) {
                    nameInput.value = "";
                    setMoney(balanceInput, 0);
                    iconExplicit = false;
                    updateAutoWalletIcon();
                }

                busy = false;
                sheet.close();
                await refresh();
                toast(wallet ? "Đã cập nhật ví" : "Đã tạo ví");
            }
        },
        first
            ? h("p", { class: "muted" }, "Ví là nơi bạn giữ tiền: tiền mặt, tài khoản ngân hàng, ví điện tử. Bạn có thể thêm ví khác bất cứ lúc nào.")
            : null,
        first ? balanceField : nameField,
        first ? nameField : null,
        suggestions,
        iconPicker,
        first ? null : balanceField,
        error.el,
        actions
    );

    const sheet = openSheet({
        title: first ? "Tạo ví đầu tiên" : wallet ? "Sửa ví" : "Thêm ví",
        body: root,
        dismissible: !first
    });

    if (first) {
        requestAnimationFrame(() => balanceInput.focus());
    }

    return sheet;
}

/* ---------- Form ngân sách ---------- */

export async function openBudgetForm({ month, category = null }) {
    const budgets = await getBudgets(month);
    const existing = category ? budgets.find(b => b.category === category) : null;
    const taken = budgets.map(b => b.category);

    if (!existing && CATEGORIES.expense.every(c => taken.includes(c.id))) {
        toast("Mọi danh mục đã có ngân sách trong tháng này");
        return;
    }

    let selected = existing?.category ?? CATEGORIES.expense.find(c => !taken.includes(c.id)).id;
    let busy = false;

    const limitInput = h("input", {
        id: "b-limit",
        class: "amount-input num",
        type: "text",
        inputmode: "numeric",
        autocomplete: "off",
        placeholder: "0",
        "aria-label": "Hạn mức (đồng)",
        "data-autofocus": ""
    });
    bindMoneyInput(limitInput);
    setMoney(limitInput, existing?.limit ?? 0);

    const grid = categoryGrid({
        list: CATEGORIES.expense,
        selected,
        takenIds: existing ? CATEGORIES.expense.filter(c => c.id !== existing.category).map(c => c.id) : taken,
        onSelect: id => { selected = id; }
    });

    const error = errorBox();
    const actions = h("div", { class: "actions" }, h("button", { class: "btn", type: "submit" }, "Lưu ngân sách"));

    if (existing) {
        actions.append(
            h("button", { class: "btn btn-danger btn-icon", type: "button", onclick: removeCurrent }, icon("trash", 18), "Xóa")
        );
    }

    const root = h(
        "form",
        {
            class: "budget-form",
            novalidate: true,
            onsubmit: async event => {
                event.preventDefault();

                if (busy) return;

                busy = true;
                error.show("");

                try {
                    await setBudget(month, selected, getMoney(limitInput));
                } catch (err) {
                    error.show(err.message);
                    busy = false;
                    return;
                }

                busy = false;
                sheet.close();
                await refresh();
                toast("Đã lưu ngân sách");
            }
        },
        h("div", { class: "field" }, h("span", { class: "label" }, "Danh mục"), grid.el),
        h(
            "div",
            { class: "field" },
            h("label", { for: "b-limit" }, "Hạn mức chi trong tháng"),
            h(
                "div",
                { class: "amount-block" },
                h("div", { class: "amount-wrap" }, limitInput, h("span", { class: "amount-suffix" }, "₫")),
                denominationChips(limitInput)
            )
        ),
        error.el,
        actions
    );

    async function removeCurrent() {
        try {
            await removeBudget(month, existing.category);
        } catch (err) {
            error.show(err.message);
            return;
        }

        sheet.close();
        await refresh();
        toast("Đã xóa ngân sách");
    }

    const sheet = openSheet({
        title: existing ? "Sửa ngân sách" : "Đặt ngân sách",
        body: root
    });
}
