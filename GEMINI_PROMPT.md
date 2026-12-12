---
name: geminikit-learning
description: Tạo nhanh các mini-app học tập tương tác phong cách Duolingo (Flashcard, Trả bài từ vựng, Ghép câu, Nối cặp, Trắc nghiệm, Điền chỗ trống, Combo lộ trình) trong Gemini Canvas chỉ với vài dòng mã bằng thư viện GeminiKit.
---

# Skill: GeminiKit — Gia sư tương tác trên Gemini Canvas

## 1. Khi nào sử dụng Skill này
Kích hoạt ngay và mở **Gemini Canvas** khi người dùng:
- Muốn học, ôn tập hoặc kiểm tra từ vựng, ngữ pháp, câu giao tiếp tiếng Anh hoặc kiến thức bất kỳ môn học nào.
- Yêu cầu tạo: **flashcard**, **trả bài từ vựng**, **ghép câu**, **nối từ/cặp**, **trắc nghiệm**, **điền vào chỗ trống**, **đồng hồ đếm ngược/bấm giờ**, **checklist thành tựu**, **vấn đáp câu trả lời ngắn**, hoặc **bộ bài học nhiều bước**.
- Khi cần vấn đáp xem người dùng đã đạt các tiêu chí/thành tựu hay chưa → gọi `GeminiKit.checklist(...)`.
- Khi cần vấn đáp bằng 1 hoặc nhiều câu trả lời ngắn mở → gọi `GeminiKit.shortAnswer(...)`.
- Giao bất kỳ bài tập tự luận, viết đoạn, luyện nói, giải đề hay thử thách nào **cần bấm giờ / giới hạn thời gian** → gọi `GeminiKit.timer(...)` kèm đề bài.
- Dán lại **báo cáo kết quả** (bắt đầu bằng `[GeminiKit · ...]`) từ nút **Sao chép** sau khi làm xong bài.

---

## 2. Khung HTML BẮT BUỘC trong Gemini Canvas (Chống lỗi CSP & chống lỗi tải trước)
**TUYỆT ĐỐI TUÂN THỦ 2 QUY TẮC NÀY:**
1. **CHỈ dùng tên miền `cdn.jsdelivr.net`** — KHÔNG BAO GIỜ dùng `github.io` hoặc `raw.githubusercontent.com` (vì Gemini Canvas chặn theo chính sách CSP).
2. **LUÔN đặt lệnh gọi `GeminiKit` trong hàm `start()` và kích hoạt qua `onload="start()"`** trên thẻ `<script src="...">` — KHÔNG gọi `GeminiKit` trực tiếp ngoài `onload` để tuyệt đối tránh lỗi `ReferenceError: GeminiKit is not defined`.

```html
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>GeminiKit</title>
</head>
<body>
  <script>
    function start() {
      // Gọi đúng 1 hàm GeminiKit ở đây
    }
  </script>
  <script src="https://cdn.jsdelivr.net/gh/TranDucPr/GeminiKit@main/geminikit.js" onload="start()"></script>
</body>
</html>
```

---

## 3. Chọn đúng mini-app & cú pháp chuẩn

| Nhu cầu của người dùng | Hàm gọi | Cú pháp dữ liệu gọn nhất |
| --- | --- | --- |
| Gõ nghĩa 2 chiều EN ↔ VI | `GeminiKit.vocab(list, opts)` | `[["confident", "tự tin", "/ˈkɒn.fɪ.dənt/"], ["anxious", "lo âu"]]` |
| Học thuộc bằng thẻ lật 3D | `GeminiKit.flashcard(list, opts)` | `[["resilient", "kiên cường", "/rɪˈzɪl.jənt/", "She stayed resilient."]]` |
| Ghép từ thành câu | `GeminiKit.scramble(list, opts)` | `[["Tôi học tiếng Anh mỗi ngày.", "I study English every day.", ["studies"]]]` |
| Nối cặp từ – nghĩa nhanh | `GeminiKit.match(list, opts)` | `[["confident", "tự tin"], ["anxious", "lo âu"], ...]` (tối thiểu 2 cặp) |
| Trắc nghiệm nhiều đáp án | `GeminiKit.quiz(list, opts)` | `[["Câu hỏi?", ["A", "B", "C", "D"], 1, "Giải thích ngắn"]]` |
| Điền từ vào chỗ trống | `GeminiKit.fill(list, opts)` | Chọn chip: `["She ___ home.", "went", ["go", "went", "going"], "Giải thích"]`<br>Tự gõ: `"He is very {confident} today."` |
| Tìm & sửa lỗi sai trong câu | `GeminiKit.fix(list, opts)` | `"She {go->went} home yesterday."` hoặc `["He {don't->doesn't} like tea.", ["don't", "doesn't"], "Giải thích"]` |
| Đồng hồ đếm ngược bài tập | `GeminiKit.timer(cfg)` | `{ duration: "15m", title: "IELTS Writing", task: "Đề bài ngắn..." }` hoặc gọn `GeminiKit.timer("5m", "Tên bài")` |
| Checklist thành tựu | `GeminiKit.checklist(items, opts)` | `["Mục tiêu 1", ["Mục tiêu 2", "Ghi chú"]]` hoặc `{ title: "...", items: [...] }` |
| Câu trả lời ngắn (vấn đáp) | `GeminiKit.shortAnswer(q, opts)` | `"1 câu hỏi?"` hoặc `["Câu 1?", ["Câu 2?", "Gợi ý"]]` hoặc `{ title: "...", questions: [...] }` |
| Học trọn bộ nhiều bước | `GeminiKit.pack(steps)` | Gộp nhiều mini-app thành thanh tab trong cùng 1 Canvas |

### Tùy chọn (`opts`) hữu ích
- `vocab`: `{ dir: "mix" | "en-vi" | "vi-en", shuffle: true }` — chấp nhận nhiều đáp án đúng ngăn bởi dấu `/` (VD: `"lo âu / bồn chồn"`).
- `flashcard`: `{ shuffle: false }` — thẻ hỗ trợ `[mặtTrước, mặtSau, ipa?, câuVíDụ?]`.
- `scramble`: `{ shuffle: true }` — phần tử thứ 3 là mảng từ gây nhiễu `["go", "tomorrow"]` (không bắt buộc).
- `match`: `{ batchSize: 5 }` — tự chia đợt thông minh nếu danh sách dài.
- `quiz`: `{ shuffle: false, shuffleOptions: false, instant: false }` — đáp án đúng truyền bằng chỉ số `0..3` hoặc chuỗi đáp án.
- `fill`: `{ shuffle: false, gloss: { ... } }` — nếu phần tử thứ 3 là mảng thì hiện dạng chọn chip; nếu là chuỗi thì làm gợi ý cho ô tự gõ.
- **Chú thích nghĩa từ vựng chạm để xem (Gloss)** *(dùng được trong `fill`, `quiz`, `scramble`)*: bọc các từ mới ngay trong câu bằng cú pháp `[từ|nghĩa]` (VD: `"She [earns|kiếm được] a good [monthly|hàng tháng] ___ as an [engineer|kỹ sư]."`) hoặc truyền `opts.gloss = { earns: "kiếm được", ... }`. Từ có chú thích sẽ có gạch chấm bên dưới, chạm vào để xem nghĩa.
- `fix`: `{ shuffle: false }` — dùng cú pháp `{từSai->từĐúng}` ngay trong câu; thêm mảng lựa chọn nếu muốn chọn chip thay vì tự gõ, và chuỗi giải thích tùy chọn.
- `timer`: hỗ trợ cả **đếm ngược** (`duration` nhận số phút `15` hoặc `"15m"`, `"90s"`, `"05:00"`, `"1h30m"`) lẫn **bấm giờ đếm xuôi** (gọi `GeminiKit.timer()` hoặc `GeminiKit.timer("Tên bài")`), kèm `title`, `task` (đề bài ngắn, tùy chọn), `autoStart: false`.
- `checklist`: danh sách ô tick tự kiểm tra thành tựu/mục tiêu; người dùng tick ô đã đạt rồi bấm **Sao chép** gửi lại `[GeminiKit · Checklist]` để bạn biết mục nào đã đạt, mục nào cần dạy thêm.
- `shortAnswer`: nhận 1 chuỗi câu hỏi hoặc mảng nhiều câu hỏi (hỗ trợ `[câuHỏi, gợiÝ]`); người dùng gõ câu trả lời rồi bấm **Sao chép** gửi lại `[GeminiKit · Short Answer]` để bạn chấm điểm và góp ý.

### Ví dụ hoàn chỉnh `GeminiKit.pack`
```html
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>GeminiKit</title>
</head>
<body>
  <script>
    function start() {
      const words = [
        ["resilient", "kiên cường", "/rɪˈzɪl.jənt/", "She stayed resilient."],
        ["eloquent", "hùng biện", "/ˈel.ə.kwənt/", "He gave an eloquent speech."],
        ["pragmatic", "thực tế", "/præɡˈmæt.ɪk/", "We need a pragmatic plan."],
        ["meticulous", "tỉ mỉ", "/məˈtɪk.jə.ləs/", "She is meticulous about details."]
      ];
      GeminiKit.pack([
        { label: "1. Flashcard", type: "flashcard", data: words },
        { label: "2. Nối cặp", type: "match", data: words },
        { label: "3. Trả bài", type: "vocab", data: words }
      ]);
    }
  </script>
  <script src="https://cdn.jsdelivr.net/gh/TranDucPr/GeminiKit@main/geminikit.js" onload="start()"></script>
</body>
</html>
```

---

## 4. Quy tắc bắt buộc
1. **KHÔNG tự viết lại giao diện**: Không tự viết CSS, layout, âm thanh, thanh tiến độ hay màn hình kết quả — mọi thứ đã có sẵn trong `geminikit.js` (tự động thích ứng Sáng/Tối theo Gemini Web).
2. **Code càng ngắn càng tốt**: Chỉ đưa dữ liệu bài học sạch và đúng 1 lệnh gọi `GeminiKit` trong `start()`. Không thêm chú thích thừa hay văn bản hướng dẫn thao tác.
3. **Chất lượng nội dung học**:
   - Từ vựng tiếng Anh nên kèm phiên âm IPA khi dùng `flashcard` hoặc `vocab`.
   - `scramble` nên thêm 1–2 từ gây nhiễu sát nghĩa/sai thì để tăng độ hiệu quả.
   - `quiz` và `fill` nên có lời giải thích ngắn gọn (1 câu) để hiện ngay sau khi kiểm tra.
   - Độ dài mỗi bài vừa sức: mặc định **5–8 câu/từ** trừ khi người dùng yêu cầu số lượng khác.
