/**
 * Module 9: GeminiKit.shortAnswer — Vấn đáp 1 hoặc nhiều câu trả lời ngắn
 * Cú pháp hỗ trợ:
 *   GeminiKit.shortAnswer("Câu hỏi ngắn?")
 *   GeminiKit.shortAnswer(["Câu hỏi 1?", "Câu hỏi 2?"])
 *   GeminiKit.shortAnswer([["Câu hỏi 1?", "Gợi ý ngắn"], ["Câu hỏi 2?"]])
 *   GeminiKit.shortAnswer({ title: "Vấn đáp nhanh", questions: [...] })
 */
const runShortAnswer = (() => {
  function normalizeInput(input, opts = {}) {
    let rawQuestions = [];
    let title = opts && opts.title ? String(opts.title).trim() : "";
    let target = opts && opts.target;
    let theme = opts && opts.theme;

    if (typeof input === "string" && input.trim()) {
      rawQuestions = [input.trim()];
    } else if (Array.isArray(input)) {
      rawQuestions = input;
    } else if (input && typeof input === "object") {
      const list = input.questions || input.items || (input.question ? [input.question] : []);
      rawQuestions = Array.isArray(list) ? list : [];
      if (input.title) title = String(input.title).trim();
      if (input.target) target = input.target;
      if (input.theme) theme = input.theme;
    }

    const questions = [];
    rawQuestions.forEach((item, idx) => {
      if (typeof item === "string" && item.trim()) {
        questions.push({ id: idx, q: item.trim(), hint: "", value: "" });
      } else if (Array.isArray(item) && item.length >= 1 && String(item[0]).trim()) {
        questions.push({
          id: idx,
          q: String(item[0]).trim(),
          hint: item[1] ? String(item[1]).trim() : "",
          value: ""
        });
      } else if (item && typeof item === "object") {
        const q = String(item.q || item.question || item.prompt || "").trim();
        if (q) {
          questions.push({
            id: idx,
            q,
            hint: item.hint || item.note ? String(item.hint || item.note).trim() : "",
            value: ""
          });
        }
      }
    });

    return { questions, title, target, theme };
  }

  return function shortAnswer(input, opts = {}) {
    const cfg = normalizeInput(input, opts);

    GKCore.onReady(() => {
      const mount = GKCore.getMount(cfg);

      if (!cfg.questions.length) {
        GKCore.renderError(mount, "Danh sách câu hỏi trả lời ngắn trống hoặc sai định dạng.");
        return;
      }

      const items = cfg.questions.map((it) => ({ ...it }));
      const pack = opts && opts._pack ? opts._pack : null;
      const startedAt = performance.now();
      let copyTimer = null;

      GKCore.registerCleanup(() => clearTimeout(copyTimer));

      function buildReportText() {
        const elapsedSec = Math.max(0.1, Number(((performance.now() - startedAt) / 1000).toFixed(1)));
        const answered = items.filter((it) => it.value.trim().length > 0).length;
        const header = `[GeminiKit · Short Answer]${cfg.title ? ` ${cfg.title} —` : ""} ${answered}/${items.length} | Thời gian: ${GKCore.formatSec(elapsedSec)}`;
        const lines = items.map((it, i) => {
          const ans = it.value.trim() || "(chưa trả lời)";
          return items.length === 1
            ? `Q: ${it.q}\nA: ${ans}`
            : `${i + 1}. ${it.q}\n→ ${ans}`;
        });
        return [header, ...lines].join("\n");
      }

      function syncPackResult() {
        if (!pack || typeof pack.onResult !== "function") return;
        const answered = items.filter((it) => it.value.trim().length > 0).length;
        if (answered > 0) {
          pack.onResult({ reportText: buildReportText(), summary: `${answered}/${items.length} câu` });
        }
      }

      function syncProgress() {
        const total = items.length;
        const answered = items.filter((it) => it.value.trim().length > 0).length;
        const pct = Math.round((answered / total) * 100);

        const fillEl = mount.querySelector(".gk-fill");
        if (fillEl) fillEl.style.width = `${pct}%`;

        const barEl = mount.querySelector(".gk-bar");
        if (barEl) barEl.setAttribute("aria-valuenow", String(pct));

        const countEl = mount.querySelector(".gk-count");
        if (countEl) countEl.textContent = `${answered}/${total}`;

        const copyBtn = mount.querySelector("#gk-sa-copy");
        if (copyBtn) copyBtn.disabled = answered === 0;

        const nextBtn = mount.querySelector("#gk-sa-next");
        if (nextBtn) nextBtn.disabled = answered === 0;

        const clearBtn = mount.querySelector("#gk-sa-clear");
        if (clearBtn) clearBtn.disabled = answered === 0;

        items.forEach((it) => {
          const card = mount.querySelector(`[data-sa-card="${it.id}"]`);
          if (card) card.classList.toggle("is-filled", it.value.trim().length > 0);
        });

        syncPackResult();
      }

      function render() {
        const total = items.length;
        const answered = items.filter((it) => it.value.trim().length > 0).length;
        const pct = Math.round((answered / total) * 100);
        const isSingle = total === 1;

        const cardsHtml = items
          .map(
            (it, i) => `
              <div class="gk-sa-card ${it.value.trim() ? "is-filled" : ""}" data-sa-card="${it.id}">
                <label for="gk-sa-input-${it.id}" class="gk-sa-label">
                  ${isSingle ? "" : `<span class="gk-sa-num" aria-hidden="true">${i + 1}</span>`}
                  <span class="gk-sa-q">${GKCore.esc(it.q)}</span>
                </label>
                ${it.hint ? `<div class="gk-sa-hint">${GKCore.esc(it.hint)}</div>` : ""}
                <textarea
                  id="gk-sa-input-${it.id}"
                  class="gk-textarea"
                  rows="${isSingle ? 4 : 2}"
                  data-sa-id="${it.id}"
                >${GKCore.esc(it.value)}</textarea>
              </div>
            `
          )
          .join("");

        const primaryHtml = pack
          ? `<button id="gk-sa-next" class="gk-btn gk-btn-green" type="button" ${answered === 0 ? "disabled" : ""}>${pack.isLast ? "Tổng kết" : "Tiếp tục"}</button>`
          : `<button id="gk-sa-copy" class="gk-btn gk-btn-green" type="button" ${answered === 0 ? "disabled" : ""}>Gửi nó cho Gemini</button>`;

        mount.innerHTML = `
          <div class="gk-card">
            ${GKCore.topBarHtml(pct, `${answered}/${total}`)}

            <main class="gk-main">
              ${cfg.title ? `<h1 class="gk-section-title">${GKCore.esc(cfg.title)}</h1>` : ""}
              <div class="gk-sa-list">${cardsHtml}</div>
            </main>

            <footer class="gk-footer">
              <div class="gk-actions">
                <button id="gk-sa-clear" class="gk-btn gk-btn-neutral" type="button" ${answered === 0 ? "disabled" : ""}>Xóa hết</button>
                ${primaryHtml}
              </div>
              <span id="gk-sa-status" class="gk-visually-hidden" role="status"></span>
            </footer>
          </div>
        `;

        GKCore.bindTopBar(mount);

        const areas = mount.querySelectorAll("[data-sa-id]");
        areas.forEach((ta) => {
          ta.addEventListener("input", () => {
            const id = Number(ta.getAttribute("data-sa-id"));
            const item = items.find((it) => it.id === id);
            if (item) item.value = ta.value;
            syncProgress();
          });
        });

        if (areas[0]) areas[0].focus();

        const clearBtn = mount.querySelector("#gk-sa-clear");
        if (clearBtn) {
          clearBtn.addEventListener("click", () => {
            GKCore.SFX.tap();
            items.forEach((it) => { it.value = ""; });
            render();
          });
        }

        if (pack) {
          const nextBtn = mount.querySelector("#gk-sa-next");
          if (nextBtn) {
            nextBtn.addEventListener("click", () => {
              GKCore.SFX.tap();
              syncPackResult();
              if (pack.isLast) pack.onFinish();
              else pack.onNext();
            });
          }
        }

        const copyBtn = mount.querySelector("#gk-sa-copy");
        const statusEl = mount.querySelector("#gk-sa-status");
        let sending = false;
        if (copyBtn) {
          copyBtn.addEventListener("click", async () => {
            if (sending) return;
            sending = true;
            GKCore.SFX.finish();
            clearTimeout(copyTimer);
            copyBtn.textContent = "Đang gửi...";
            const res = await GKCore.sendReport(buildReportText());
            const label = res.sent ? "Đã gửi!" : res.copied ? "Đã chép!" : "Lỗi gửi";
            copyBtn.textContent = label;
            if (statusEl) statusEl.textContent = label;
            copyTimer = setTimeout(() => {
              copyBtn.textContent = "Gửi nó cho Gemini";
              if (statusEl) statusEl.textContent = "";
              sending = false;
            }, 1600);
          });
        }
      }

      render();
    });
  };
})();
