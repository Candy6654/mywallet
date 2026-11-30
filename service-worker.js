// Mỗi lần phát hành bản mới (sửa bất kỳ file nào bên dưới) hãy đổi số phiên bản: v1 -> v2 -> v3...
const CACHE_NAME = "mywallet-v30";

// File BẮT BUỘC có: thiếu 1 file thì cài đặt thất bại (đảm bảo app luôn đủ file để chạy offline)
const CORE_FILES = [
    "./",
    "./index.html",
    "./manifest.json",
    "./css/style.css",
    "./assets/images/icon_meo.jpg",
    "./js/app.js",
    "./js/ui.js",
    "./js/state.js",
    "./js/utils.js",
    "./js/database.js",
    "./js/wallets.js",
    "./js/transactions.js",
    "./js/budgets.js",
    "./js/statistics.js",
    "./js/backup.js",
    "./js/views/home.js",
    "./js/views/history.js",
    "./js/views/stats.js",
    "./js/views/budgets.js",
    "./js/views/more.js",
    "./js/views/components.js",
    "./js/views/forms.js",
    "./js/views/wallet-visual.js",
    "./js/i18n.js",
    "./js/views/calendar.js",
    "./js/views/guide.js"
];

// File TÙY CHỌN (icon...): thiếu cũng không làm hỏng việc cài đặt
const OPTIONAL_FILES = [
    "./icons/icon-192.png",
    "./icons/icon-512.png",
    "./icons/icon-maskable-512.png",
    "./icons/5f5764c2-13d0-46aa-8300-543bd67e057b.webp",
    "./icons/apple-touch-icon.png",
    "./assets/icons/icon-192.png",
    "./assets/icons/icon-512.png"
];

self.addEventListener("install", event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);

        // cache: "reload" để luôn lấy bản mới nhất từ máy chủ, không lấy từ cache HTTP của trình duyệt
        await cache.addAll(CORE_FILES.map(url => new Request(url, { cache: "reload" })));

        await Promise.allSettled(OPTIONAL_FILES.map(url => cache.add(url)));
        // Không gọi skipWaiting() ở đây: bản mới sẽ chờ người dùng đồng ý cập nhật
        // (tránh trường hợp tab đang chạy module cũ nhưng lại nhận module mới).
    })());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(
            keys
                .filter(key => key.startsWith("mywallet-") && key !== CACHE_NAME)
                .map(key => caches.delete(key))
        );
        await self.clients.claim();
    })());
});

// app.js gửi tin nhắn này khi người dùng bấm "Cập nhật"
self.addEventListener("message", event => {
    if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", event => {
    const request = event.request;

    if (request.method !== "GET") return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);

        // ignoreSearch: "/?source=pwa" vẫn khớp với "./"
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;

        try {
            const response = await fetch(request);

            if (response.ok && response.type === "basic") {
                event.waitUntil(cache.put(request, response.clone()));
            }

            return response;
        } catch (error) {
            // Đang offline và file chưa có trong cache
            if (request.mode === "navigate") {
                const fallback = await cache.match("./index.html");
                if (fallback) return fallback;
            }

            return Response.error();
        }
    })());
});
