/**
 * Module 8: GeminiKit.checklist — Danh sách tự kiểm tra thành tựu / tiêu chí vấn đáp
 * Cú pháp hỗ trợ:
 *   GeminiKit.checklist(["Tiêu chí 1", "Tiêu chí 2"])
 *   GeminiKit.checklist([["Tiêu chí 1", "Ghi chú ngắn"], ["Tiêu chí 2"]])
 *   GeminiKit.checklist({ title: "Mục tiêu buổi học", items: [...] })
 */
const runChecklist = (() => {
  function normalizeInput(input, opts = {}) {
    let rawItems = [];
    let title = opts && opts.title ? String(opts.title).trim() : "";
    let target = opts && opts.target;
    let theme = opts && opts.theme;

    if (Array.isArray(input)) {
      rawItems = input;
    } else if (input && typeof input === "object") {
      rawItems = Array.isArray(input.items) ? input.items : [];
      if (input.title) title = String(input.title).trim();
      if (input.target) target = input.target;
      if (input.theme) theme = input.theme;
    }

    const items = [];
    rawItems.forEach((item, idx) => {
      if (typeof item === "string" && item.trim()) {
        items.push({ id: idx, text: item.trim(), note: "", checked: false });
      } else if (Array.isArray(item) && item.length >= 1 && String(item[0]).trim()) {
        items.push({
          id: idx,
          text: String(item[0]).trim(),
          note: item[1] ? String(item[1]).trim() : "",
          checked: Boolean(item[2])
        });
      } else if (item && typeof item === "object") {
        const text = String(item.text || item.label || item.title || "").trim();
        if (text) {
          items.push({
            id: idx,
            text,
            note: item.note || item.sub || item.desc ? String(item.note || item.sub || item.desc).trim() : "",
            checked: Boolean(item.checked || item.done)
          });
        }
      }
    });

    return { items, title, target, theme };
  }

  return function checklist(input, opts = {}) {
    const cfg = normalizeInput(input, opts);

    GKCore.onReady(() => {
      const mount = GKCore.getMount(cfg);

      if (!cfg.items.length) {
        GKCore.renderError(mount, "Danh sách checklist trống hoặc sai định dạng.");
        return;
      }

      const items = cfg.items.map((it) => ({ ...it }));
      const pack = opts && opts._pack ? opts._pack : null;
      let copyTimer = null;

      GKCore.registerCleanup(() => clearTimeout(copyTimer));

      function buildReportText() {
        const done = items.filter((it) => it.checked).length;
        const total = items.length;
        const pct = Math.round((done / total) * 100);
        const header = `[GeminiKit · Checklist]${cfg.title ? ` ${cfg.title} —` : ""} ${done}/${total} (${pct}%)`;
        const lines = items.map((it) => `${it.checked ? "✓" : "☐"} ${it.text}`);
        return [header, ...lines].join("\n");
      }

      function syncPackResult() {
        if (!pack || typeof pack.onResult !== "function") return;
        const done = items.filter((it) => it.checked).length;
        const total = items.length;
        const pct = Math.round((done / total) * 100);
        pack.onResult({ reportText: buildReportText(), summary: `${done}/${total} (${pct}%)` });
      }

      function toggleItem(id) {
        const target = items.find((it) => it.id === id);
        if (!target) return;
        target.checked = !target.checked;

        const doneCount = items.filter((it) => it.checked).length;
        if (target.checked) {
          if (doneCount === items.length) GKCore.SFX.finish();
          else GKCore.SFX.correct();
        } else {
          GKCore.SFX.tap();
        }
        syncPackResult();
        render();
      }

      function resetAll() {
        GKCore.SFX.tap();
        items.forEach((it) => { it.checked = false; });
        syncPackResult();
        render();
      }

      function render() {
        const total = items.length;
        const done = items.filter((it) => it.checked).length;
        const pct = Math.round((done / total) * 100);

        const listHtml = items
          .map(
            (it) => `
              <button
                type="button"
                role="checkbox"
                aria-checked="${it.checked}"
                class="gk-check-item ${it.checked ? "is-checked" : ""}"
                data-check-id="${it.id}"
              >
                <span class="gk-check-box" aria-hidden="true">${it.checked ? "✓" : ""}</span>
                <span class="gk-check-body">
                  <span class="gk-check-text">${GKCore.esc(it.text)}</span>
                  ${it.note ? `<span class="gk-check-note">${GKCore.esc(it.note)}</span>` : ""}
                </span>
              </button>
            `
          )
          .join("");

        const primaryHtml = pack
          ? `<button id="gk-cl-next" class="gk-btn gk-btn-green" type="button">${pack.isLast ? "Tổng kết" : "Tiếp tục"}</button>`
          : `<button id="gk-cl-copy" class="gk-btn gk-btn-green" type="button">Gửi nó cho Gemini</button>`;

        mount.innerHTML = `
          <div class="gk-card">
            ${GKCore.topBarHtml(pct, `${done}/${total}`)}

            <main class="gk-main">
              ${cfg.title ? `<h1 class="gk-section-title">${GKCore.esc(cfg.title)}</h1>` : ""}
              <div class="gk-checklist" role="group" aria-label="${GKCore.esc(cfg.title || "Checklist")}">
                ${listHtml}
              </div>
            </main>

            <footer class="gk-footer">
              <div class="gk-actions">
                <button id="gk-cl-reset" class="gk-btn gk-btn-neutral" type="button" ${done === 0 ? "disabled" : ""}>Đặt lại</button>
                ${primaryHtml}
              </div>
              <span id="gk-cl-status" class="gk-visually-hidden" role="status"></span>
            </footer>
          </div>
        `;

        GKCore.bindTopBar(mount);

        mount.querySelectorAll("[data-check-id]").forEach((btn) => {
          btn.addEventListener("click", () => toggleItem(Number(btn.getAttribute("data-check-id"))));
        });

        const resetBtn = mount.querySelector("#gk-cl-reset");
        if (resetBtn) resetBtn.addEventListener("click", resetAll);

        if (pack) {
          const nextBtn = mount.querySelector("#gk-cl-next");
          if (nextBtn) {
            nextBtn.addEventListener("click", () => {
              GKCore.SFX.tap();
              syncPackResult();
              if (pack.isLast) pack.onFinish();
              else pack.onNext();
            });
          }
        }

        const copyBtn = mount.querySelector("#gk-cl-copy");
        const statusEl = mount.querySelector("#gk-cl-status");
        let sending = false;
        if (copyBtn) {
          copyBtn.addEventListener("click", async () => {
            if (sending) return;
            sending = true;
            GKCore.SFX.tap();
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
