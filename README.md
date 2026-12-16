# Sensora Bus: slide trình chiếu trên trình duyệt

Bộ slide về cảm biến ảo (virtual sensing) cho khoang xe buýt: 9 trang chính và 5 trang dự phòng, chạy trong trình duyệt, không cần cài đặt gì khi trình bày.
Chữ trên slide bằng tiếng Anh. File này hướng dẫn bằng tiếng Việt.

## Mở trên máy của mình

1. Mở cửa sổ dòng lệnh (Terminal) trong thư mục này.
2. Gõ: `python3 -m http.server 8000`
3. Mở trình duyệt, vào `http://localhost:8000`

Nên mở bằng cách này thay vì bấm đúp vào `index.html`: khi bấm đúp, phần ghi chú người nói sẽ không hiện.
Sau khi trang đã tải xong, có thể ngắt mạng: mọi thứ (chữ, hình, video, phông chữ) nằm sẵn trong thư mục.

## Phím khi trình bày

| Phím | Việc |
|---|---|
| → , Space, PageDown | Bước tiếp (hiện dần nội dung, rồi sang slide sau) |
| ← , PageUp | Lùi một bước |
| Home / End | Về slide 01 / tới slide 09 |
| F | Toàn màn hình |
| N | Bật hoặc tắt ghi chú người nói |
| T | Mục lục (cả 5 slide dự phòng) |
| S | Mở cửa sổ người trình bày (ghi chú, đồng hồ, slide kế tiếp), tự đồng bộ với cửa sổ chính |
| P | In hoặc lưu PDF |
| Esc | Đóng bảng đang mở |

Bút bấm trình chiếu (clicker) gửi PageDown/PageUp nên dùng được ngay.
Đồng hồ tự chạy khi mở slide 02, chuyển màu cam lúc 10:00 và đỏ lúc 11:00. Nút ở góc trên bên phải để dừng hoặc đặt lại.
Hết slide 09 là hết bài nói: bấm tiếp sẽ dừng lại và hiện nút "Backup slides".
Mở thẳng một slide bằng đường dẫn, ví dụ `index.html#slide-05`.
Mã QR trên slide 01 và slide 07 mở bản demo xe buýt trực tuyến.

## Sửa nội dung

- Chữ trên slide: trong `index.html`, mỗi slide là một khối `<section class="slide" id="slide-NN">`.
- Ghi chú người nói: `content/SCRIPT_EN.md` (mỗi slide bắt đầu bằng `## NN Tên`).
- Thời gian mục tiêu từng slide: `content/data.json`, mục `targetSeconds`.
- Số liệu: `content/data.json`. Nếu đổi một số ở đây, hãy đổi cả trong `index.html`; bài kiểm tra sẽ báo nếu hai nơi lệch nhau.
- Kiểu dáng: `css/deck.css`. Điều khiển: `js/deck.js`. Phần tương tác từng slide: `js/interactions.js`.

## Làm lại file PDF

`python3 scripts/build_pdf.py` tạo `Sensora-Bus-deck.pdf`: mỗi slide một trang, mọi phần hiện dần đều hiện, video thay bằng ảnh đại diện.
Cần Google Chrome hoặc Chromium trên máy.

## Kiểm tra tự động (chỉ khi phát triển)

```
npm install
npx playwright install chromium
node scripts/test_deck.mjs
```

Bài kiểm tra chạy ở 4 cỡ màn hình (1600×900, 1366×768, 1920×1080, 390×844), kiểm tra lỗi, đường dẫn từng slide, chữ bị tràn hoặc chồng lên nhau, số liệu, video, các phím. Ảnh chụp nằm trong thư mục `screenshots/` (không đưa lên mạng).
Để kiểm tra bản đã đăng: `node scripts/test_deck.mjs https://…/`

## Đưa lên GitHub Pages

Mỗi lần đẩy (push) lên nhánh `main`, GitHub Actions tự chép các file cần thiết và cập nhật trang.
Lưu ý: trang GitHub Pages thường **ai có đường dẫn cũng xem được**. Các ghi chú riêng, file hướng dẫn và `content/SLIDES.md` đã nằm trong `.gitignore` nên không bị đưa lên.
