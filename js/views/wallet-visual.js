import { h, icon } from "../ui.js";
import { getWalletIconInfo } from "../wallets.js";

export function walletVisual(wallet, extraClass = "") {
    const info = getWalletIconInfo(wallet);
    const className = ["wallet-visual", `wallet-visual--${info.id}`, extraClass]
        .filter(Boolean)
        .join(" ");
    const graphic = info.id === "momo"
        ? h("span", { class: "wallet-visual-wordmark" }, "MoMo")
        : icon(info.icon, 20);

    return h("span", { class: className, "aria-hidden": "true" }, graphic);
}
