/**
 * GeminiKit Bridge — Content Script chạy trên gemini.google.com
 * Nhận postMessage từ GeminiKit trong Gemini Canvas iframe rồi tự điền & gửi vào ô chat Gemini.
 */
(() => {
  "use strict";

  let lastSentAt = 0;

  function showToast(message, isError = false) {
    const existing = document.getElementById("gk-bridge-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "gk-bridge-toast";
    toast.setAttribute("role", "status");
    toast.textContent = message;
    toast.style.cssText = [
      "position:fixed",
      "bottom:24px",
      "right:24px",
      "z-index:2147483647",
      "padding:10px 16px",
      "border-radius:12px",
      "font-family:system-ui,-apple-system,sans-serif",
      "font-size:14px",
      "font-weight:700",
      "color:#fff",
      `background:${isError ? "#EA2B2B" : "#46A302"}`,
      "box-shadow:0 6px 20px rgba(0,0,0,0.28)",
      "transition:opacity 0.25s ease",
      "pointer-events:none"
    ].join(";");

    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => toast.remove(), 260);
    }, 2000);
  }

  function findChatInput() {
    const selectors = [
      'rich-textarea .ql-editor[contenteditable="true"]',
      'div.ql-editor[contenteditable="true"]',
      'div[role="textbox"][contenteditable="true"]',
      'textarea[aria-label]',
      "textarea"
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  function findSendButton() {
    const selectors = [
      'button.send-button:not([disabled])',
      'button[data-test-id="send-button"]:not([disabled])',
      'button[aria-label*="Send" i]:not([disabled])',
      'button[aria-label*="Gửi" i]:not([disabled])'
    ];
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn && btn.offsetParent !== null && btn.getAttribute("aria-disabled") !== "true") {
        return btn;
      }
    }
    return null;
  }

  function fillInput(el, text) {
    el.focus();

    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      el.value = text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }

    // ContentEditable / Quill editor trên Gemini Web
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);

    const inserted = document.execCommand && document.execCommand("insertText", false, text);
    if (!inserted) {
      el.innerHTML = "";
      text.split("\n").forEach((line) => {
        const p = document.createElement("p");
        p.textContent = line || "\u200B";
        el.appendChild(p);
      });
    }
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
  }

  async function waitAndSend(inputEl) {
    for (let i = 0; i < 15; i++) {
      const btn = findSendButton();
      if (btn) {
        btn.click();
        return true;
      }
      await new Promise((r) => setTimeout(r, 100));
    }

    // Fallback: nhấn Enter nếu không thấy nút gửi
    inputEl.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true })
    );
    return true;
  }

  function replyAck(source, id, ok) {
    if (!source || !id) return;
    try {
      source.postMessage({ source: "geminikit-bridge", type: "GK_SENT", id, ok }, "*");
    } catch (_) {}
  }

  window.addEventListener("message", async (event) => {
    const data = event.data;
    if (!data || data.source !== "geminikit" || data.type !== "GK_SEND_REPORT") return;
    if (typeof data.text !== "string" || !data.text.trim()) return;

    const now = Date.now();
    if (now - lastSentAt < 1000) return;
    lastSentAt = now;

    const inputEl = findChatInput();
    if (!inputEl) {
      replyAck(event.source, data.id, false);
      showToast("Không tìm thấy ô chat Gemini (kết quả đã được sao chép).", true);
      return;
    }

    try {
      fillInput(inputEl, data.text);
      await new Promise((r) => setTimeout(r, 120));
      await waitAndSend(inputEl);
      replyAck(event.source, data.id, true);
      showToast("Đã gửi kết quả cho Gemini!");
    } catch (_) {
      replyAck(event.source, data.id, false);
      showToast("Lỗi tự gửi — kết quả vẫn đã được sao chép.", true);
    }
  });
})();
