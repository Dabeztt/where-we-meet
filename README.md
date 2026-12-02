# Where We Meet

Ứng dụng web 100% frontend giúp nhóm bạn (2–10 người, mặc định 4 người) ở các địa chỉ khác nhau tìm **điểm giữa theo mạng lưới đường đi thực tế** và gợi ý các quán cà phê, ăn uống, trà & đồ uống, pub/nhậu quanh khu vực đó.

## Tính năng chính

- **Quản lý 2–10 địa chỉ linh hoạt:** Tự động gợi ý địa chỉ tiếng Việt (TomTom Search v2), tự tìm tọa độ khi gõ tay, lấy vị trí GPS hiện tại, chấm trực tiếp lên bản đồ (reverse geocode) và có sẵn bộ dữ liệu mẫu TP.HCM / Hà Nội.
- **Tính điểm giữa theo đường đi thực tế:** Kết hợp tâm Minimax và lưới quét đường bộ qua **TomTom Matrix Routing v2** (tính đường một chiều, ưu tiên số km thực tế), hỗ trợ chuyển đổi sang đường chim bay và 3 phương tiện (Xe máy, Ô tô, Đi bộ).
- **Tìm và lọc quán quanh điểm giữa:** Truy vấn quán cà phê, ăn uống, trà sữa và pub qua **TomTom Search API v2**, lọc theo bán kính (`500m`, `1km`, `2km`, `3km`), sắp xếp theo khoảng cách tới tâm / tổng thời gian / độ đều, kèm nút **Chọn ngẫu nhiên**.
- **Bản đồ vector mượt và tuyến đường tĩnh:** Dùng **MapLibre GL** với bản đồ nền **OpenFreeMap Liberty** (nút gạt Sáng/Tối và góc nghiêng 3D), vẽ ghim quán bằng lớp WebGL, vẽ tuyến đường tĩnh hai lớp theo màu từng thành viên (chế độ xe máy né cao tốc) và mở nhanh quán trên Google Maps.
- **Chia sẻ nhóm không cần backend:** Mã hóa toàn bộ địa chỉ, bộ lọc và quán đang chọn vào URL (`?s=...`), sao chép tin nhắn tóm tắt hoặc xuất ảnh PNG dạng tờ ghi chú (`html-to-image`).

## Tech Stack

- **Core:** React 19, TypeScript, Vite 6
- **Map & Routing:** MapLibre GL (`OpenFreeMap Liberty` / `Carto Dark Matter`), TomTom Search API v2, TomTom Routing v1 & Matrix Routing v2 (dự phòng OSRM)
- **UI & Styling:** CSS thuần chuẩn **BEM** với Design Tokens (Cute Sketchbook UI), `roughjs`, `rough-notation`, `motion`, `lucide-react`, `html-to-image`
- **Testing:** Vitest

## Cấu trúc thư mục

```text
src/
├── components/
│   ├── ui/          # Sketch UI primitives (SketchCard, SketchButton, SketchInput, Modal...)
│   ├── layout/      # AppShell, TopBar
│   └── features/    # participants, filters, venues, map, share, settings
├── hooks/           # useParticipants, useAddressSearch, useMeetingSearch, useVenueShuffle
├── services/        # geocoding, routing, venuesTomTom
├── styles/          # tokens.css, reset.css, base.css
├── types/           # TypeScript definitions
└── utils/           # geo (Minimax, Haversine), fairness, shareUrl, presets, colors
```

## Cài đặt và chạy dự án

### 1. Cài đặt dependencies

```bash
npm install
```

### 2. Cấu hình TomTom API Key (miễn phí, không cần gắn thẻ)

1. Đăng ký tài khoản miễn phí tại [TomTom Developer Portal](https://developer.tomtom.com/user/me/apps) (2,500 lượt gọi/ngày).
2. Lấy API Key (đã bật **Search API** và **Routing API**).
3. Tạo file `.env.local` từ `.env.example` và dán key:

```env
VITE_TOMTOM_API_KEY=your_tomtom_api_key
```

*(Hoặc bạn có thể dán trực tiếp API Key vào nút **Cài đặt** ngay trên giao diện web.)*

### 3. Chạy môi trường phát triển

```bash
npm run dev
```

Mở trình duyệt tại `http://localhost:5173/`.

## Chia sẻ nhanh qua Cloudflare Quick Tunnel

Dự án đã cấu hình sẵn `allowedHosts: ['.trycloudflare.com']` trong `vite.config.ts`. Nếu máy đã cài `cloudflared`, mở 2 terminal:

```bash
# Terminal 1
npm run dev

# Terminal 2
npm run tunnel
```

## Các lệnh khác

```bash
npm test            # Chạy unit test (Vitest)
npm run build       # Kiểm tra TypeScript và build production
npm run preview     # Xem trước bản build production tại port 4173
npm run tunnel:preview # Mở Cloudflare Quick Tunnel cho bản preview
```
