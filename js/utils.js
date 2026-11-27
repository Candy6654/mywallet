// Các hàm tiện ích dùng chung. Quy ước dữ liệu:
//  - Tiền: số nguyên VNĐ (không dùng số thập phân)
//  - Ngày: chuỗi "YYYY-MM-DD" theo GIỜ ĐỊA PHƯƠNG
//  - Tháng: chuỗi "YYYY-MM"

export function uid() {
    if (globalThis.crypto?.randomUUID) return crypto.randomUUID();

    return "id-" + Date.now().toString(36) + "-" +
        Math.random().toString(36).slice(2, 10);
}

export function toDateString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");

    return `${y}-${m}-${d}`;
}

// Không dùng new Date().toISOString().slice(0, 10): hàm đó trả về ngày theo UTC,
// nên ở Việt Nam (UTC+7) trước 7 giờ sáng sẽ bị lệch sang ngày hôm qua.
export function todayISO() {
    return toDateString(new Date());
}

export function currentMonth() {
    return todayISO().slice(0, 7);
}

export function monthOf(dateString) {
    return dateString.slice(0, 7);
}

export function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [y, m, d] = value.split("-").map(Number);
    const date = new Date(y, m - 1, d);

    return date.getFullYear() === y &&
        date.getMonth() === m - 1 &&
        date.getDate() === d;
}

export function isValidMonth(value) {
    return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function addMonths(month, delta) {
    const [y, m] = month.split("-").map(Number);
    const date = new Date(y, m - 1 + delta, 1);

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function isPositiveInt(value) {
    return Number.isSafeInteger(value) && value > 0;
}

// "50.000", "50,000", "50000", "50.000đ" -> 50000. Chuỗi có phần thập phân ("50.5") -> NaN.
export function parseAmount(input) {
    if (typeof input === "number") return input;

    const text = String(input)
        .trim()
        .replace(/(₫|đ|vnd)$/i, "")
        .trim();

    if (/^\d+$/.test(text) || /^\d{1,3}([.,\s]\d{3})+$/.test(text)) {
        return Number(text.replace(/[.,\s]/g, ""));
    }

    return NaN;
}

const vndFormatter = new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND"
});

export function formatVND(amount) {
    return vndFormatter.format(amount);
}
