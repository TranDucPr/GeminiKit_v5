# GeminiKit

**Bộ mini-app học tập phong cách Duolingo dành cho Gemini Canvas — gọi nhanh qua GitHub CDN chỉ với vài dòng mã.**

Gemini Canvas rất tiện nhưng nếu để Gemini tự code lại giao diện flashcard hay quiz từ đầu ở mỗi cuộc trò chuyện thì vừa chậm, vừa dài, giao diện lại thiếu đồng nhất. **GeminiKit** gom sẵn toàn bộ giao diện 3D nút bấm kiểu Duolingo, giao diện Sáng/Tối đồng bộ Gemini Web, âm thanh phản hồi và màn hình tổng kết thời gian vào **1 file duy nhất `geminikit.js`**.

> Tương thích ngược hoàn toàn với tên cũ: `EngKit` là bí danh (alias) trực tiếp của `GeminiKit`.

---

## Các mini-app có sẵn

| Hàm | Chức năng | Điểm nổi bật |
| --- | --- | --- |
| `GeminiKit.vocab(list, opts)` | Trả bài từ vựng (gõ đáp án) | Đảo chiều EN ↔ VI, chấp nhận nhiều đáp án (`a / b`), IPA, đo thời gian trong báo cáo |
| `GeminiKit.flashcard(list, opts)` | Thẻ ghi nhớ 3D | Lật thẻ 3D mượt mà, tự chấm Nhớ / Chưa nhớ, ôn riêng thẻ quên |
| `GeminiKit.scramble(list, opts)` | Ghép từ thành câu | Word Bank kiểu Duolingo, hỗ trợ từ gây nhiễu (distractors), phím `Backspace` gỡ từ |
| `GeminiKit.match(list, opts)` | Nối cặp từ – nghĩa | Chia đợt thông minh (mặc định 5 cặp/đợt), đếm lỗi & tốc độ trung bình |
| `GeminiKit.quiz(list, opts)` | Trắc nghiệm nhiều đáp án | Phím tắt `1–4`, hỗ trợ giải thích đáp án, dùng cho tiếng Anh lẫn mọi môn học |
| `GeminiKit.fill(list, opts)` | Điền vào chỗ trống | Hỗ trợ cả chế độ chọn chip lẫn tự gõ, cú pháp siêu ngắn `"She {went} home."` |
| `GeminiKit.fix(list, opts)` | Tìm & sửa lỗi sai | Chạm đúng từ sai trong câu rồi gõ hoặc chọn từ sửa, cú pháp `"She {go->went} home."` |
| `GeminiKit.timer(cfg)` | Đồng hồ đếm ngược & bấm giờ | Đếm ngược (`"15m"`, `"90s"`, `"05:00"`) hoặc bấm giờ đếm xuôi (`GeminiKit.timer()`), kèm tên & đề bài |
| `GeminiKit.checklist(items, opts)` | Checklist thành tựu | Tick chọn các tiêu chí/mục tiêu đã đạt, tiến độ trực quan, sao chép gửi lại Gemini |
| `GeminiKit.shortAnswer(q, opts)` | Vấn đáp câu trả lời ngắn | Hỗ trợ 1 hoặc nhiều câu hỏi mở, gõ câu trả lời và sao chép gửi Gemini chấm |
| `GeminiKit.pack(steps, opts)` | Combo nhiều bài trong 1 Canvas | Thanh chuyển tab gọn (VD: `1. Flashcard` → `2. Nối cặp` → `3. Trả bài`) |

Mọi mini-app đều có sẵn:
- **Giao diện Sáng / Tối tự động** đồng bộ với thiết bị và màu nền Gemini Web (`#131314`).
- **Âm thanh Duolingo** (tải MP3 + tự động dự phòng bằng Web Audio API khi offline).
- **Nút "Sao chép" báo cáo cuối bài** để dán ngược vào chat Gemini nhờ AI chấm điểm và tạo bài ôn tiếp theo.
- **Nút "Ôn câu sai"** để luyện lại ngay những từ/câu vừa làm nhầm.

---

## Gọi nhanh trong Gemini Canvas

Luôn tải từ `cdn.jsdelivr.net` (không dùng `github.io` vì Gemini Canvas chặn theo CSP) và gọi qua `onload="start()"` để đảm bảo thư viện luôn tải xong trước khi chạy:

```html
<script>
  function start() {
    GeminiKit.vocab([
      ["confident", "tự tin", "/ˈkɒn.fɪ.dənt/"],
      ["anxious", "lo âu", "/ˈæŋk.ʃəs/"],
      ["energetic", "tràn đầy năng lượng"]
    ]);
  }
</script>
<script src="https://cdn.jsdelivr.net/gh/TranDucPr/GeminiKit@main/geminikit.js" onload="start()"></script>
```

### Cú pháp nhanh cho từng mini-app

```js
// 1. Vocab — Trả bài từ vựng
GeminiKit.vocab(
  [["confident", "tự tin", "/ˈkɒn.fɪ.dənt/"], ["anxious", "lo âu"]],
  { dir: "mix" } // "mix" | "en-vi" | "vi-en"
);

// 2. Flashcard — Thẻ ghi nhớ 3D
GeminiKit.flashcard([
  ["resilient", "kiên cường", "/rɪˈzɪl.jənt/", "She stayed resilient.", "IELTS"],
  ["eloquent", "hùng biện", "/ˈel.ə.kwənt/", "He gave an eloquent speech."]
]);

// 3. Scramble — Ghép từ thành câu
GeminiKit.scramble([
  ["Tôi đang học tiếng Anh mỗi ngày.", "I am learning English every day.", ["learns", "tomorrow"]],
  ["Cô ấy đã đi Hà Nội tuần trước.", "She went to Hanoi last week.", ["go"]]
]);

// 4. Match — Nối cặp
GeminiKit.match(
  [["confident", "tự tin"], ["anxious", "lo âu"], ["resilient", "kiên cường"], ["pragmatic", "thực tế"]],
  { batchSize: 5 }
);

// 5. Quiz — Trắc nghiệm
GeminiKit.quiz([
  ["By the time we arrived, the movie ___ started.", ["has", "had", "was", "have"], 1, "Quá khứ hoàn thành: had + V3."],
  ["Đồng nghĩa với 'ubiquitous'?", ["Hiếm gặp", "Có mặt khắp nơi", "Tạm thời"], 1]
]);

// 6. Fill — Điền chỗ trống
GeminiKit.fill([
  ["She ___ to London yesterday.", "went", ["go", "goes", "went", "going"], "Quá khứ đơn."],
  "He is very {confident} before the interview."
]);

// 7. Pack — Combo nhiều bước trong 1 Canvas
const words = [["resilient", "kiên cường"], ["eloquent", "hùng biện"], ["pragmatic", "thực tế"]];
GeminiKit.pack([
  { label: "1. Flashcard", type: "flashcard", data: words },
  { label: "2. Nối cặp", type: "match", data: words },
  { label: "3. Trả bài", type: "vocab", data: words }
]);
```

---

## Cấu trúc thư mục

```text
GeminiKit/
├── geminikit.js          # File gộp sẵn dùng trực tiếp qua jsDelivr CDN
├── index.html            # Trang Demo dùng thử cả 6 mini-app + tạo mã Canvas & Gem Prompt
├── GEMINI_PROMPT.md      # Prompt mẫu dán vào Gemini Gem Instructions
├── README.md             # Tài liệu & hướng dẫn triển khai GitHub
├── scripts/
│   └── build.mjs         # Script gộp src/ -> geminikit.js (không cần npm install)
└── src/
    ├── core.js           # Lõi chung: Theme, SFX, TTS, CSS 3D, TopBar, Report
    ├── index.js          # API công khai, Pack và alias EngKit
    └── modules/
        ├── vocab.js      # Module 1: Trả bài từ vựng
        ├── flashcard.js  # Module 2: Lật thẻ 3D
        ├── scramble.js   # Module 3: Ghép từ thành câu
        ├── match.js      # Module 4: Nối cặp
        ├── quiz.js       # Module 5: Trắc nghiệm
        └── fill.js       # Module 6: Điền chỗ trống
```

---

## Hướng dẫn đưa lên GitHub & gọi nhanh qua jsDelivr

### Bước 1: Tạo repository trên GitHub
1. Đăng nhập GitHub và tạo một repo **Public** mới tên là `GeminiKit` (không cần khởi tạo sẵn README).

### Bước 2: Push mã nguồn từ thư mục dự án
Mở Terminal ngay tại thư mục dự án và chạy:

```bash
git init
git add src scripts geminikit.js index.html GEMINI_PROMPT.md README.md
git commit -m "feat: initial GeminiKit v1.0.0 with 6 mini-apps"
git branch -M main
git remote add origin https://github.com/TranDucPr/GeminiKit.git
git push -u origin main
```

*(Thay `TranDucPr` bằng tên tài khoản GitHub của bạn nếu khác.)*

### Bước 3: Dùng link CDN trong Gemini Canvas
Ngay sau khi push thành công, jsDelivr sẽ tự động phát hành file qua link:

```text
https://cdn.jsdelivr.net/gh/TranDucPr/GeminiKit@main/geminikit.js
```

> **Mẹo cập nhật không bị dính cache CDN:**
> - Khi phát hành bản mới, hãy tạo git tag (ví dụ `git tag v1.0.0 && git push origin v1.0.0`) và trỏ link sang `@v1.0.0` để tải siêu nhanh và ổn định.
> - Nếu dùng `@main` và vừa push bản sửa mới, bạn có thể xóa cache ngay lập tức bằng cách mở URL:
>   `https://purge.jsdelivr.net/gh/TranDucPr/GeminiKit@main/geminikit.js`

### Bước 4: (Tùy chọn) Bật trang Demo online bằng GitHub Pages
1. Vào repo trên GitHub → **Settings** → **Pages**.
2. Ở mục **Source**, chọn **Deploy from a branch** → nhánh `main` → thư mục `/ (root)` → bấm **Save**.
3. Sau khoảng 1 phút, trang Demo sẽ mở được tại `https://tranducpr.github.io/GeminiKit/`.

### Bước 5: Tạo Gemini Gem cá nhân
Mở file [GEMINI_PROMPT.md](./GEMINI_PROMPT.md), sao chép prompt mẫu và dán vào **Gemini → Gem manager → New Gem → Instructions**. Từ đó bạn chỉ cần nhắn nội dung muốn học, Gemini sẽ tự mở Canvas và gọi `GeminiKit` trong vài giây.

---

## Chỉnh sửa & Build lại

Dự án không dùng bất kỳ thư viện ngoài nào (`0 dependencies`). Sau khi chỉnh sửa file trong `src/`, chỉ cần chạy:

```bash
node scripts/build.mjs
```

Lệnh sẽ tự động gộp toàn bộ module vào `geminikit.js` và kiểm tra lỗi cú pháp bằng `node --check`.
