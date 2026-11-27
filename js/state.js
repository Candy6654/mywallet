import { currentMonth } from "./utils.js";

// Trạng thái dùng chung giữa các màn hình
export const state = {
    view: "home",
    month: currentMonth(),
    filters: { type: "", walletId: "", keyword: "" },
    installPrompt: null
};

let refreshHandler = async () => {};

export function setRefreshHandler(handler) {
    refreshHandler = handler;
}

// Vẽ lại màn hình hiện tại (sau khi dữ liệu thay đổi)
export function refresh() {
    return refreshHandler();
}

export function navigate(view) {
    location.hash = "#" + view;
}
