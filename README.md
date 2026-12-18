# 💣 Mèo Nổ Online (Exploding Kittens Realtime Multiplayer)

Game bài **Mèo Nổ (Exploding Kittens)** phiên bản tiếng Việt đầy đủ 19 loại lá bài, chơi realtime **2–10 người** qua **Node.js + Socket.IO** (chống xem trộm bài qua F12), hỗ trợ Bot AI, hiệu ứng chia/đánh/cướp bài mượt mà trên cả **PC** và **Điện thoại**.

---

## ✨ Tính năng chính

- **Đầy đủ 19 loại lá bài:** `Exploding Kitten`, `Defuse`, `Nope/Yup`, `Attack (2x)`, `Personal Attack (3x)`, `Skip`, `Super Skip`, `Favor`, `Shuffle`, `See/Alter/Share the Future (3x)`, `Bury`, `Potluck` và 5 bộ mèo Combo `2x/3x`.
- **Multiplayer Realtime & Bảo mật:** Server nắm giữ toàn bộ bộ bài và tay bài đối thủ; mỗi người chơi chỉ nhận dữ liệu đã che giấu (`PlayerView`).
- **Tự kết nối lại khi F5 / mất mạng:** Phiên chơi được lưu theo tab (`sessionStorage`) + nút **Vào lại** 1 chạm qua `localStorage`.
- **Bot AI & Tùy chỉnh phòng:** Phòng tạo trống (chặn bắt đầu dưới 2 người), chủ phòng có thể `+ Thêm Bot`, bật/tắt `Nope`, chỉnh thời gian lượt (`15s / 30s / 45s / Vô hạn`), chơi lại ván mới ngay trong phòng cũ.
- **Tương tác trực quan & Giải trí:** Chọn bài trực tiếp trên quạt bài, mũi tên chọn mục tiêu kiểu comic, cướp bài úp theo thứ tự cho Combo 2x, âm thanh WebAudio tổng hợp và **Biểu cảm nhanh** trên bàn tròn.

---

## 🚀 Chạy thử trên máy (Local & Wi-Fi LAN)

Yêu cầu: **Node.js >= 20** (`npm install` trước khi chạy lần đầu).

### Cách 1: 1 lệnh duy nhất (Khuyên dùng)
```bash
npm run dev:all
```
Lệnh này khởi động đồng thời:
- **Backend Socket.IO:** `http://localhost:3001`
- **Frontend Vite (có proxy `/socket.io`):** `http://localhost:5173`

> **Chơi cùng bạn bè qua Wi-Fi LAN:** Mở `http://<IP-máy-bạn>:5173` trên điện thoại hoặc máy tính khác cùng mạng Wi-Fi — Vite tự động chuyển tiếp WebSocket về server backend.

### Cách 2: Chạy chế độ Production All-in-One
```bash
npm run build
npm start
```
Mở trực tiếp `http://localhost:3001` (Node server tự phục vụ cả giao diện `dist/` lẫn Socket.IO trên cùng 1 cổng).

### Kiểm tra chất lượng code & test tự động
```bash
npm run typecheck
npm test
```

---

## 🎨 Tự thay hình ảnh lá bài (Meme nhóm bạn), Avatar & Âm thanh

Toàn bộ tài nguyên hiển thị của game được tách gọn trong thư mục `public/` (~2.5 MB), bạn có thể thay trực tiếp bằng ảnh của mình mà **không cần sửa code logic**:

1. **Thay ảnh lá bài (`public/cards/`):**
   - Mặt sau lá bài: `public/cards/card_back.webp`
   - Mặt trước 19 loại bài (giữ đúng tên file `.webp` để game tự nhận):
     - `exploding_kitten_1..4.webp`, `defuse_1..10.webp`, `nope_1..4.webp`
     - `attack_1..4.webp`, `personal_attack_1..3.webp`, `skip_1..4.webp`, `super_skip_1..3.webp`
     - `favor_1..4.webp`, `shuffle_1..4.webp`, `see_the_future_1..4.webp`
     - `alter_the_future_now_1..3.webp`, `share_the_future_1..3.webp`, `bury_1..3.webp`, `potluck_1..3.webp`
     - `taco_cat_1..3.webp`, `hairy_potato_cat_1..3.webp`, `cattermelon_1..3.webp`, `beard_cat_1..3.webp`, `rainbow_ralphing_cat_1..3.webp`
   - Danh sách cấu hình biến thể và câu biểu cảm nhanh nằm tại `src/config/cardAssets.ts` (`QUICK_EMOTES`, `QUICK_REACTIONS`).

2. **Thay bộ 28 Avatar (`public/avatars/`):**
   - Thay các ảnh `avatar_01.webp` đến `avatar_28.webp` (nên dùng ảnh vuông/tròn nền trong suốt kích thước `160×160` px).

3. **Âm thanh (`src/utils/sound.ts`):**
   - Toàn bộ hiệu ứng âm thanh (rút bài, xào bài, Nope/Yup, nhịp tim, nổ bom, biểu cảm...) dùng Web Audio API nên không phụ thuộc file MP3 ngoài, có nút Tắt/Bật tiếng ở góc trên phải.

---

## 🌐 Đưa lên GitHub & Deploy miễn phí lên Internet

### Bước 1: Đẩy code lên GitHub
File `.gitignore` đã được cấu hình sẵn để bỏ qua `node_modules/`, `dist/` và thư mục ảnh gốc `card-f/` (~140 MB), chỉ giữ lại ảnh `.webp` tối ưu trong `public/`:
```bash
git init
git add .
git commit -m "Meo No Online - Ready for deployment"
git branch -M main
git remote add origin https://github.com/<ten-tai-khoan>/<ten-repo>.git
git push -u origin main
```

### Bước 2A: Deploy miễn phí All-in-One lên Render (Khuyên dùng — 1 dịch vụ duy nhất)
Project đã có sẵn file `render.yaml`:
1. Đăng nhập [Render.com](https://render.com) bằng tài khoản GitHub.
2. Chọn **New +** → **Blueprint** → chọn repository GitHub vừa đẩy lên.
3. Render tự đọc `render.yaml`:
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check:** `/health`
4. Bấm **Apply** và chờ ~2 phút là có ngay link `https://<ten-app>.onrender.com` để gửi bạn bè chơi online trên mọi thiết bị!

*(Tương tự với **Railway.app**: kết nối repo GitHub, Railway tự chạy `npm run build` và `npm start` qua biến `PORT`).*

### Bước 2B: Deploy tách Frontend lên Vercel / Netlify (tùy chọn)
Nếu muốn đặt Frontend trên **Vercel** (`vercel.json`) hoặc **Netlify** (`netlify.toml`):
1. Deploy phần Server lên **Render** hoặc **Railway** trước để lấy URL backend (VD: `https://meo-no-api.onrender.com`).
2. Ở phần Server trên Render/Railway, thêm biến môi trường:
   - `CORS_ORIGIN=https://<domain-vercel-cua-ban>.vercel.app`
3. Ở **Vercel** hoặc **Netlify**, thêm biến môi trường trước khi build:
   - `VITE_SERVER_URL=https://meo-no-api.onrender.com`
4. Deploy và truy cập domain Vercel/Netlify để chơi.
