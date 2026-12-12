/**
 * GeminiKit Entrypoint — Xuất API công khai + Pack đa mini-app (tổng hợp kết quả cuối cùng) + Alias EngKit
 */
const MODULES = {
  vocab: runVocab,
  flashcard: runFlashcard,
  scramble: runScramble,
  match: runMatch,
  quiz: runQuiz,
  fill: runFill,
  timer: runTimer,
  checklist: runChecklist,
  shortAnswer: runShortAnswer,
  "short-answer": runShortAnswer,
  fix: runFix
};

function runPack(steps, opts = {}) {
  GKCore.onReady(() => {
    const outer = GKCore.getMount(opts);

    if (!Array.isArray(steps) || !steps.length) {
      GKCore.renderError(outer, "Danh sách bài học trong pack trống.");
      return;
    }

    const validSteps = steps.filter((s) => s && typeof MODULES[s.type] === "function");
    if (!validSteps.length) {
      GKCore.renderError(outer, "Không tìm thấy mini-app hợp lệ trong pack.");
      return;
    }

    let current = 0; // 0..validSteps.length-1 hoặc validSteps.length = màn hình Tổng kết
    const summaryIdx = validSteps.length;
    const resultsByStep = new Array(validSteps.length).fill(null);
    let packStart = performance.now();
    let copyTimer = null;

    outer.innerHTML = `
      <div class="gk-pack-shell">
        <nav class="gk-pack-nav" aria-label="Chuyển đổi bài tập">
          ${validSteps
            .map(
              (s, i) => `
                <button
                  type="button"
                  class="gk-pack-tab ${i === 0 ? "is-active" : ""}"
                  data-pack-idx="${i}"
                  aria-current="${i === 0 ? "page" : "false"}"
                >${GKCore.esc(s.label || `${i + 1}. ${s.type}`)}</button>
              `
            )
            .join("")}
          <button
            type="button"
            class="gk-pack-tab"
            data-pack-idx="${summaryIdx}"
            aria-current="false"
          >Tổng kết</button>
        </nav>
        <div class="gk-pack-stage">
          <div id="gk-pack-mount" style="width:100%;"></div>
        </div>
      </div>
    `;

    const stageMount = outer.querySelector("#gk-pack-mount");
    const tabBtns = outer.querySelectorAll("[data-pack-idx]");

    function refreshTabs() {
      tabBtns.forEach((btn) => {
        const idx = Number(btn.getAttribute("data-pack-idx"));
        const active = idx === current;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-current", active ? "page" : "false");
        if (idx < validSteps.length) {
          const done = Boolean(resultsByStep[idx]);
          btn.classList.toggle("is-done", done);
          const baseLabel = validSteps[idx].label || `${idx + 1}. ${validSteps[idx].type}`;
          btn.textContent = done ? `✓ ${baseLabel}` : baseLabel;
        }
      });
    }

    function openSummary() {
      current = summaryIdx;
      refreshTabs();
      clearTimeout(copyTimer);

      const mount = GKCore.getMount({ target: stageMount });
      const reportableSteps = validSteps
        .map((s, i) => ({ step: s, idx: i, res: resultsByStep[i] }))
        .filter((x) => x.step.type !== "timer");

      const doneList = reportableSteps.filter((x) => Boolean(x.res));
      const totalSteps = reportableSteps.length || validSteps.length;
      const doneCount = doneList.length;
      const pct = Math.round((doneCount / totalSteps) * 100);
      const totalSec = Math.max(0.1, Number(((performance.now() - packStart) / 1000).toFixed(1)));

      const combinedText = [
        `[GeminiKit · Pack] Hoàn thành ${doneCount}/${totalSteps} phần (${pct}%) | Tổng: ${GKCore.formatSec(totalSec)}`,
        ...reportableSteps.map((x) => {
          const label = x.step.label || `${x.idx + 1}. ${x.step.type}`;
          if (!x.res) return `\n--- ${label} ---\n(chưa hoàn thành)`;
          return `\n--- ${label} ---\n${x.res.reportText}`;
        })
      ].join("\n");

      const rowsHtml = reportableSteps
        .map((x) => {
          const label = x.step.label || `${x.idx + 1}. ${x.step.type}`;
          const ok = Boolean(x.res);
          const detail = ok
            ? `<pre class="gk-pack-summary-pre">${GKCore.esc(x.res.reportText)}</pre>`
            : `<div class="gk-row-sub">Chưa hoàn thành</div>`;
          return `
            <div class="gk-row" style="align-items:flex-start;">
              <div class="gk-row-left">
                <span class="gk-dot ${ok ? "is-ok" : "is-err"}" aria-hidden="true">${ok ? "✓" : "○"}</span>
                <div class="gk-row-info">
                  <div class="gk-row-prompt">${GKCore.esc(label)}</div>
                  ${detail}
                </div>
              </div>
            </div>
          `;
        })
        .join("");

      mount.innerHTML = `
        <div class="gk-card">
          ${GKCore.topBarHtml(pct, `${doneCount}/${totalSteps}`)}

          <main class="gk-main">
            <div class="gk-stats">
              <div class="gk-stat">
                <div class="gk-stat-val is-green">${pct}%</div>
                <div class="gk-stat-lbl">${doneCount}/${totalSteps} phần</div>
              </div>
              <div class="gk-stat">
                <div class="gk-stat-val is-blue">${GKCore.formatSec(totalSec)}</div>
                <div class="gk-stat-lbl">Tổng giờ</div>
              </div>
              <div class="gk-stat">
                <div class="gk-stat-val">${totalSteps}</div>
                <div class="gk-stat-lbl">Bài tập</div>
              </div>
            </div>

            <div class="gk-list" role="region" aria-label="Tổng kết toàn bộ bài học">${rowsHtml}</div>
          </main>

          <footer class="gk-footer">
            <div class="gk-actions">
              <button id="gk-pack-restart" class="gk-btn gk-btn-neutral" type="button">Làm lại</button>
              <button id="gk-pack-copy" class="gk-btn gk-btn-green" type="button" ${doneCount === 0 ? "disabled" : ""}>Gửi nó cho Gemini</button>
            </div>
            <span id="gk-pack-copy-status" class="gk-visually-hidden" role="status"></span>
          </footer>
        </div>
      `;

      const copyBtn = mount.querySelector("#gk-pack-copy");
      const statusEl = mount.querySelector("#gk-pack-copy-status");
      let sending = false;
      if (copyBtn) {
        copyBtn.addEventListener("click", async () => {
          if (sending) return;
          sending = true;
          GKCore.SFX.tap();
          clearTimeout(copyTimer);
          copyBtn.textContent = "Đang gửi...";
          const res = await GKCore.sendReport(combinedText);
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

      const restartBtn = mount.querySelector("#gk-pack-restart");
      if (restartBtn) {
        restartBtn.addEventListener("click", () => {
          GKCore.SFX.tap();
          resultsByStep.fill(null);
          packStart = performance.now();
          openTab(0);
        });
      }
    }

    function openTab(i) {
      if (i >= validSteps.length) {
        openSummary();
        return;
      }
      current = i;
      refreshTabs();
      const step = validSteps[current];
      const packCtx = {
        index: current,
        total: validSteps.length,
        isLast: current === validSteps.length - 1,
        onResult: (res) => {
          resultsByStep[i] = res;
          refreshTabs();
        },
        onNext: () => openTab(i + 1),
        onFinish: () => openSummary()
      };
      MODULES[step.type](step.data, { ...(step.opts || {}), target: stageMount, _pack: packCtx });
    }

    tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        GKCore.SFX.tap();
        openTab(Number(btn.getAttribute("data-pack-idx")));
      });
    });

    openTab(0);
  });
}

const GeminiKit = {
  version: "1.0.0",
  vocab: runVocab,
  flashcard: runFlashcard,
  scramble: runScramble,
  match: runMatch,
  quiz: runQuiz,
  fill: runFill,
  timer: runTimer,
  checklist: runChecklist,
  shortAnswer: runShortAnswer,
  "short-answer": runShortAnswer,
  fix: runFix,
  pack: runPack,
  config: GKCore.setConfig,
  setTheme: (mode) => GKCore.Theme.set(mode),
  setMuted: (muted) => GKCore.SFX.setMuted(muted),
  speak: (text, opts) => GKCore.TTS.speak(text, opts)
};

global.GeminiKit = GeminiKit;
global.EngKit = GeminiKit;
