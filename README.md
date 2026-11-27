# MyWallet - Ứng dụng Quản lý Tài chính Cá nhân

MyWallet là ứng dụng web Progressive Web App (PWA) hiện đại giúp bạn ghi chép thu chi, quản lý số dư các ví, đặt ngân sách theo danh mục và xem báo cáo thống kê trực quan. Ứng dụng chạy hoàn toàn trên thiết bị (Offline-first) nhờ IndexedDB, bảo mật tối đa và không gửi dữ liệu ra bên ngoài.

## Cấu trúc thư mục dự án

```text
MyWallet/
├── index.html                   # Giao diện chính (Shell, Sidebar, Tabbar, Sheet & Toast)
├── manifest.json                # Cấu hình PWA (standalone, theme #17566B)
├── service-worker.js            # Cache offline (mywallet-v1) cho toàn bộ tài nguyên
├── README.md                    # Hướng dẫn và tài liệu dự án
├── css/
│   └── style.css                # Toàn bộ CSS giao diện sổ kế toán hiện đại (Light / Dark)
├── icons/                       # Bộ biểu tượng ứng dụng PWA
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── icon-maskable-512.png
│   └── apple-touch-icon.png
└── js/
    ├── app.js                   # Điều hướng (routing), khởi động và đăng ký service worker
    ├── ui.js                    # Thư viện UI nhỏ gọn (DOM builder h(), icon, bubble, modal sheet, toast)
    ├── state.js                 # Quản lý trạng thái chia sẻ giữa các màn hình (view, month, filters)
    ├── utils.js                 # Tiện ích ngày tháng, định dạng VNĐ, UID, xác thực dữ liệu
    ├── database.js              # Tầng IndexedDB (MyWalletDB: wallets, transactions, budgets)
    ├── wallets.js               # Nghiệp vụ quản lý ví & tính toán số dư tức thì
    ├── transactions.js          # Nghiệp vụ thu / chi / chuyển tiền & danh mục
    ├── budgets.js               # Nghiệp vụ đặt ngân sách & theo dõi tiến độ chi tiêu
    ├── statistics.js            # Thống kê tổng hợp & biểu đồ xu hướng 6 tháng
    ├── backup.js                # Xuất / nhập dữ liệu sao lưu JSON
    └── views/                   # Các màn hình giao diện
        ├── components.js        # Thành phần dùng chung (header, month switcher, transaction row)
        ├── forms.js             # Form thêm/sửa giao dịch, form ví, form ngân sách
        ├── home.js              # Màn hình Tổng quan
        ├── history.js           # Màn hình Lịch sử giao dịch (có bộ lọc & tìm kiếm)
        ├── stats.js             # Màn hình Thống kê (Biểu đồ Donut & Cột xu hướng)
        ├── budgets.js           # Màn hình Ngân sách (Thanh tiến độ, cảnh báo hạn mức)
        └── more.js              # Màn hình Ví, Sao lưu & Cài đặt giao diện
```

## Cách chạy ứng dụng

Do ứng dụng sử dụng chuẩn **ES Modules** (`type="module"`) và **Service Worker (PWA)**, bạn cần mở qua một máy chủ HTTP cục bộ thay vì mở trực tiếp file `index.html`:

1. **Dùng VS Code**: Nhấp chuột phải vào `index.html` chọn **Open with Live Server**.
2. **Dùng Node.js**: Chạy lệnh `npx serve .` tại thư mục `MyWallet`.
3. **Dùng Python**: Chạy lệnh `python -m http.server 3000` và truy cập `http://localhost:3000`.

## Hướng dẫn triển khai lên Netlify (Không lo lỗi 404 & PWA đầy đủ)

Dự án đã có sẵn 2 tệp cấu hình chuyên dụng cho Netlify:
- `_redirects` & `netlify.toml`: Chống lỗi "Page not found" (404) khi điều hướng/tải lại trang, và cấu hình chuẩn Cache-Control cho Service Worker và Web Manifest.

### Cách 1: Triển khai nhanh bằng Netlify Drop (Kéo & Thả)
1. Truy cập [app.netlify.com/drop](https://app.netlify.com/drop) và đăng nhập.
2. Kéo toàn bộ **thư mục `MyWallet`** (chứa trực tiếp `index.html`, `manifest.json`, `netlify.toml`) và thả vào vùng tải lên.
3. Netlify sẽ cấp ngay một đường link HTTPS có thể cài đặt PWA trên điện thoại.

### Cách 2: Triển khai qua Git (GitHub / GitLab)
- Nếu bạn đẩy cả thư mục cha lên Git: Trong mục cấu hình **Build settings** trên Netlify, đặt:
  - **Base directory**: `MyWallet`
  - **Publish directory**: `MyWallet` (hoặc để trống nếu Base đã là `MyWallet`)
- Nếu bạn đẩy riêng thư mục `MyWallet` làm gốc repository:
  - **Publish directory**: `.` (thư mục gốc).
