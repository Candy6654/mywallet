import { h, icon, registerModalBack } from "../ui.js";

const GUIDE_FILTERS = [
    { id: "all", label: "Tất cả" },
    { id: "start", label: "Bắt đầu" },
    { id: "tx", label: "Giao dịch" },
    { id: "stats", label: "Lịch & Thống kê" },
    { id: "budget", label: "Ngân sách" },
    { id: "backup", label: "Sao lưu" }
];

const GUIDE_SECTIONS = [
    {
        id: "start",
        category: "start",
        iconName: "wallet",
        title: "1. Bắt đầu nhanh (Thiết lập ví & Số dư)",
        points: [
            {
                lead: "Nhập số dư ngay khi mở app:",
                text: "Ở lần đầu sử dụng, bạn chỉ cần nhập Số dư hiện có và bấm Tạo ví. Tên ví/tên hiển thị có thể để mặc định hoặc đổi lại bất cứ lúc nào trong Cài đặt."
            },
            {
                lead: "Quản lý nhiều ví độc lập:",
                text: "Vào mục Các tài khoản → + Thêm ví để tạo thêm ví Tiền mặt, Ngân hàng, Ví MoMo... Mỗi ví hoạt động tách biệt hoàn toàn với số dư riêng."
            }
        ]
    },
    {
        id: "tx",
        category: "tx",
        iconName: "catTransfer",
        title: "2. Ghi chép Thu – Chi & Chuyển tiền giữa các ví",
        points: [
            {
                lead: "Thêm giao dịch nhanh:",
                text: "Bấm nút + Thêm giao dịch để ghi nhận Chi tiêu (trừ tiền ví), Thu nhập (cộng tiền ví) hoặc Chuyển ví (chuyển tiền từ ví nguồn sang ví đích)."
            },
            {
                lead: "Lưu ý quan trọng về Chuyển ví:",
                text: "Giao dịch Chuyển ví chỉ điều chuyển số dư giữa hai ví của bạn, không bị tính nhầm vào tổng Thu nhập hay Chi tiêu trong tháng."
            },
            {
                lead: "Chỉnh sửa hoặc xóa giao dịch:",
                text: "Bấm trực tiếp vào bất kỳ giao dịch nào trong trang Giao dịch để sửa hoặc xóa. Hệ thống sẽ tự động hoàn lại đúng số dư cho ví tương ứng."
            }
        ]
    },
    {
        id: "stats",
        category: "stats",
        iconName: "calendar",
        title: "3. Tra cứu Lịch chi tiêu & Báo cáo Thống kê",
        points: [
            {
                lead: "Trang Lịch chi tiêu:",
                text: "Bấm vào tiêu đề tháng (ví dụ Tháng 11/2026) để mở bộ chọn nhanh Theo ngày / Theo tháng / Theo năm, hoặc bấm Hôm nay để quay về ngày hiện tại. Bấm vào từng ô ngày để xem chi tiết thu chi trong ngày đó."
            },
            {
                lead: "Trang Thống kê:",
                text: "Chuyển đổi linh hoạt giữa Báo cáo Tháng (biểu đồ tròn tỷ trọng danh mục, chi trung bình ngày, biểu đồ 6 tháng gần nhất) và Báo cáo Năm (tổng quan 12 tháng và tỷ lệ tiết kiệm)."
            }
        ]
    },
    {
        id: "budget",
        category: "budget",
        iconName: "target",
        title: "4. Kiểm soát chi tiêu với Ngân sách",
        points: [
            {
                lead: "Đặt hạn mức theo danh mục:",
                text: "Vào trang Ngân sách để thiết lập hạn mức chi tiêu tối đa hàng tháng cho từng danh mục như Ăn uống, Di chuyển, Giải trí, Học tập..."
            },
            {
                lead: "Theo dõi tiến độ chi tiêu:",
                text: "Quan sát thanh tiến độ phần trăm trực quan để kịp thời điều chỉnh mức chi tiêu trước khi chạm ngưỡng hoặc vượt ngân sách."
            }
        ]
    },
    {
        id: "backup",
        category: "backup",
        iconName: "shieldCheck",
        title: "5. Bảo vệ, Sao lưu dữ liệu & Cài đặt ra màn hình chính",
        points: [
            {
                lead: "Bảo mật 100% trên thiết bị:",
                text: "Toàn bộ dữ liệu tài chính của MyWallet được lưu riêng tư ngay trên trình duyệt thiết bị của bạn (localStorage / bộ nhớ cục bộ), không gửi lên máy chủ bên ngoài."
            },
            {
                lead: "Sao lưu & Khôi phục định kỳ:",
                text: "Vào Cài đặt → Sao lưu dữ liệu để tải tệp dự phòng (.json) định kỳ và dùng tính năng Khôi phục khi đổi điện thoại/máy tính hoặc trước khi xóa dữ liệu trình duyệt."
            },
            {
                lead: "Cài đặt ra màn hình chính:",
                text: "Chọn Thêm vào Màn hình chính (Add to Home Screen) trên trình duyệt điện thoại để dùng MyWallet như một ứng dụng độc lập mượt mà ngay cả khi mất mạng."
            }
        ]
    }
];

export function openUserGuide() {
    const existing = document.querySelector(".guide-backdrop");
    if (existing) return;

    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let activeFilter = "all";
    const openIds = new Set(["start"]);

    const filterRow = h("div", {
        class: "guide-filters",
        role: "group",
        "aria-label": "Lọc chủ đề hướng dẫn"
    });

    const filterButtons = GUIDE_FILTERS.map(filter => {
        const btn = h("button", {
            class: "guide-filter-pill",
            type: "button",
            "aria-pressed": String(filter.id === activeFilter),
            onclick: () => {
                activeFilter = filter.id;
                filterButtons.forEach((el, idx) => {
                    el.setAttribute("aria-pressed", String(GUIDE_FILTERS[idx].id === activeFilter));
                });
                if (activeFilter !== "all") {
                    for (const s of GUIDE_SECTIONS) {
                        if (s.category === activeFilter) openIds.add(s.id);
                    }
                }
                renderSections();
            }
        }, filter.label);
        return btn;
    });
    filterRow.append(...filterButtons);

    const bodyEl = h("div", { class: "guide-body" });

    function renderSections() {
        const filtered = activeFilter === "all"
            ? GUIDE_SECTIONS
            : GUIDE_SECTIONS.filter(section => section.category === activeFilter);

        bodyEl.replaceChildren();

        for (const section of filtered) {
            const isOpen = activeFilter !== "all" || openIds.has(section.id);
            const item = h("article", { class: `guide-item${isOpen ? " is-open" : ""}` });

            const content = h("div", { class: "guide-item-content" },
                h("ul", { class: "guide-points" },
                    section.points.map(point =>
                        h("li", { class: "guide-point" },
                            h("strong", {}, point.lead + " "),
                            point.text
                        )
                    )
                )
            );

            const trigger = h("button", {
                class: "guide-item-trigger",
                type: "button",
                "aria-expanded": String(isOpen),
                onclick: () => {
                    const nextOpen = !item.classList.contains("is-open");
                    item.classList.toggle("is-open", nextOpen);
                    trigger.setAttribute("aria-expanded", String(nextOpen));
                    if (nextOpen) openIds.add(section.id);
                    else openIds.delete(section.id);
                }
            },
                h("span", { class: "guide-item-icon", "aria-hidden": "true" }, icon(section.iconName, 18)),
                h("span", { class: "guide-item-title" }, section.title),
                h("span", { class: "guide-item-chevron", "aria-hidden": "true" }, icon("chevronDown", 18))
            );

            item.append(trigger, content);
            bodyEl.append(item);
        }
    }

    const closeBtnTop = h("button", {
        class: "guide-close-icon",
        type: "button",
        "aria-label": "Đóng hướng dẫn",
        onclick: () => close(false)
    }, icon("x", 18));

    const closeBtnFooter = h("button", {
        class: "guide-done-btn",
        type: "button",
        onclick: () => close(false)
    }, "Đã hiểu");

    const modal = h("section", {
        class: "guide-modal",
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "guide-modal-title"
    },
        h("header", { class: "guide-header" },
            h("div", { class: "guide-header-top" },
                h("div", { class: "guide-title-wrap" },
                    h("span", { class: "guide-title-badge", "aria-hidden": "true" }, icon("catEducation", 18)),
                    h("h2", { id: "guide-modal-title", class: "guide-title" }, "Hướng dẫn sử dụng MyWallet")
                ),
                closeBtnTop
            ),
            filterRow
        ),
        bodyEl,
        h("footer", { class: "guide-footer" },
            h("p", { class: "guide-footer-note" },
                icon("shieldCheck", 15),
                h("span", {}, "Dữ liệu lưu 100% riêng tư trên thiết bị của bạn.")
            ),
            closeBtnFooter
        )
    );

    const backdrop = h("div", {
        class: "guide-backdrop",
        onclick: event => {
            if (event.target === backdrop) close();
        }
    }, modal);

    let closed = false;
    const releaseBack = registerModalBack(fromPopState => close(fromPopState));

    function onKeyDown(event) {
        if (event.key === "Escape") {
            event.preventDefault();
            close(false);
        }
    }

    function close(fromPopState = false) {
        if (closed) return;
        closed = true;
        releaseBack(fromPopState);
        document.removeEventListener("keydown", onKeyDown);
        document.body.classList.remove("no-scroll");
        backdrop.remove();
        opener?.focus?.();
    }

    renderSections();
    document.body.classList.add("no-scroll");
    document.addEventListener("keydown", onKeyDown);
    document.body.append(backdrop);
    requestAnimationFrame(() => closeBtnTop.focus());
}

export function helpButton() {
    return h("button", {
        class: "header-action-btn",
        type: "button",
        "aria-label": "Hướng dẫn sử dụng MyWallet",
        title: "Hướng dẫn sử dụng",
        onclick: () => openUserGuide()
    }, "?");
}
