/**
 * Module 5: GeminiKit.quiz — Trắc nghiệm nhiều đáp án (dùng cho tiếng Anh & mọi môn học)
 */
const runQuiz = (() => {
  function resolveAnswerIndex(options, rawAns) {
    if (typeof rawAns === "number" && rawAns >= 0 && rawAns < options.length) {
      return rawAns;
    }
    const target = GKCore.normAnswer(rawAns);
    const found = options.findIndex((opt) => GKCore.normAnswer(opt) === target);
    return found >= 0 ? found : 0;
  }

  function normalizeQuestions(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((item) => {
      if (Array.isArray(item) && item.length >= 3 && Array.isArray(item[1])) {
        const options = item[1].map((o) => String(o).trim()).filter(Boolean);
        if (options.length >= 2) {
          out.push({
            question: String(item[0]).trim(),
            options,
            answerIdx: resolveAnswerIndex(options, item[2]),
            explain: item[3] ? String(item[3]).trim() : "",
            tag: item[4] ? String(item[4]).trim() : ""
          });
        }
      } else if (item && typeof item === "object") {
        const q = String(item.q || item.question || item.prompt || "").trim();
        const rawOpts = item.options || item.choices || [];
        const options = Array.isArray(rawOpts) ? rawOpts.map((o) => String(o).trim()).filter(Boolean) : [];
        if (q && options.length >= 2) {
          const rawAns = item.answer !== undefined ? item.answer : item.correct;
          out.push({
            question: q,
            options,
            answerIdx: resolveAnswerIndex(options, rawAns),
            explain: item.explain || item.explanation ? String(item.explain || item.explanation).trim() : "",
            tag: item.tag ? String(item.tag).trim() : ""
          });
        }
      }
    });
    return out;
  }

  return function quiz(questionList, opts = {}) {
    GKCore.onReady(() => {
      const mount = GKCore.getMount(opts);
      const validList = normalizeQuestions(questionList);

      if (!validList.length) {
        GKCore.renderError(mount, "Danh sách câu hỏi trắc nghiệm trống hoặc sai định dạng.");
        return;
      }

      const shuffleQuestions = Boolean(opts.shuffle);
      const shuffleOptions = Boolean(opts.shuffleOptions);
      const instant = Boolean(opts.instant);

      let queue = [];
      let idx = 0;
      let selectedIdx = null;
      let checked = null;
      let results = [];
      let streak = 0;
      let qStart = 0;

      function prepareList(items) {
        const list = shuffleQuestions ? GKCore.shuffle(items) : items.slice();
        return list.map((item) => {
          if (!shuffleOptions) return { ...item, source: item };
          const pairs = item.options.map((text, i) => ({ text, isCorrect: i === item.answerIdx }));
          const mixed = GKCore.shuffle(pairs);
          return {
            ...item,
            options: mixed.map((p) => p.text),
            answerIdx: mixed.findIndex((p) => p.isCorrect),
            source: item
          };
        });
      }

      function start(items) {
        queue = prepareList(items);
        idx = 0;
        selectedIdx = null;
        checked = null;
        results = [];
        streak = 0;
        qStart = performance.now();
        renderQuestion();
      }

      function selectOption(optIdx) {
        if (checked) return;
        GKCore.SFX.tap();
        selectedIdx = optIdx;
        if (instant) {
          checkAnswer();
        } else {
          renderQuestion();
        }
      }

      function checkAnswer() {
        if (checked || selectedIdx === null) return;
        const q = queue[idx];
        const timeSec = Math.max(0.1, Number(((performance.now() - qStart) / 1000).toFixed(1)));
        const ok = selectedIdx === q.answerIdx;

        streak = ok ? streak + 1 : 0;
        checked = { ok, selectedIdx, timeSec };
        results.push({
          item: q.source || q,
          question: GKCore.stripGloss(q.question),
          userAns: q.options[selectedIdx],
          answer: q.options[q.answerIdx],
          ok,
          timeSec
        });

        if (ok) GKCore.SFX.correct();
        else GKCore.SFX.wrong();

        renderQuestion();
      }

      function nextQuestion() {
        GKCore.SFX.tap();
        idx++;
        selectedIdx = null;
        checked = null;
        if (idx >= queue.length) {
          GKCore.SFX.finish();
          showReport();
        } else {
          qStart = performance.now();
          renderQuestion();
        }
      }

      function renderQuestion() {
        const q = queue[idx];
        const total = queue.length;
        const doneCount = checked ? idx + 1 : idx;
        const pct = Math.round((doneCount / total) * 100);
        const streakHtml = streak >= 2 ? `<span class="gk-streak">🔥 ${streak}</span>` : "";

        const optionsHtml = q.options
          .map((opt, i) => {
            let cls = "gk-opt";
            if (checked) {
              if (i === q.answerIdx) cls += " is-ok";
              else if (i === checked.selectedIdx) cls += " is-err";
            } else if (i === selectedIdx) {
              cls += " is-selected";
            }
            return `
              <button
                type="button"
                class="${cls}"
                data-opt-idx="${i}"
                aria-pressed="${!checked && i === selectedIdx}"
                ${checked ? "disabled" : ""}
              >
                <span class="gk-opt-key" aria-hidden="true">${i + 1}</span>
                <span class="gk-opt-text">${GKCore.esc(opt)}</span>
              </button>
            `;
          })
          .join("");

        const btnCls = !checked
          ? "gk-btn gk-btn-green"
          : checked.ok
            ? "gk-btn gk-btn-green"
            : "gk-btn gk-btn-red";
        const btnText = !checked ? "Kiểm tra" : idx === total - 1 ? "Kết quả" : "Tiếp tục";

        const fbHtml = checked
          ? `
            <div class="gk-fb ${checked.ok ? "is-ok" : "is-err"}" role="status">
              <div class="gk-fb-body">
                <div class="gk-fb-title">${checked.ok ? "Chính xác!" : "Chưa đúng"}</div>
                ${checked.ok ? "" : `<div class="gk-fb-ans">Đáp án đúng: ${GKCore.esc(q.options[q.answerIdx])}</div>`}
                ${q.explain ? `<div class="gk-fb-explain">${GKCore.esc(q.explain)}</div>` : ""}
              </div>
            </div>
          `
          : "";

        mount.innerHTML = `
          <div class="gk-card">
            ${GKCore.topBarHtml(pct, `${idx + 1}/${total}`, streakHtml)}

            <main class="gk-main">
              <div class="gk-prompt-wrap">
                <h1 class="gk-prompt" style="font-size:clamp(20px,4.4vw,26px);">${GKCore.renderRichText(q.question, opts.gloss)}</h1>
              </div>

              <div class="gk-options" role="group" aria-label="Các lựa chọn trả lời">
                ${optionsHtml}
              </div>
            </main>

            <footer class="gk-footer">
              ${fbHtml}
              <div class="gk-actions">
                <button id="gk-primary" class="${btnCls}" type="button" ${!checked && selectedIdx === null ? "disabled" : ""}>
                  ${btnText}
                </button>
              </div>
            </footer>
          </div>
        `;

        GKCore.bindTopBar(mount);
        GKCore.bindGloss(mount);

        mount.querySelectorAll("[data-opt-idx]").forEach((btn) => {
          btn.addEventListener("click", () => selectOption(Number(btn.getAttribute("data-opt-idx"))));
        });

        const primaryBtn = mount.querySelector("#gk-primary");
        if (!checked) {
          primaryBtn.addEventListener("click", checkAnswer);
        } else {
          primaryBtn.addEventListener("click", nextQuestion);
          primaryBtn.focus();
        }
      }

      function showReport() {
        const total = results.length;
        const okCount = results.filter((r) => r.ok).length;
        const acc = Math.round((okCount / total) * 100);
        const totalSec = results.reduce((sum, r) => sum + r.timeSec, 0);
        const avgSec = totalSec / total;
        const wrongItems = results.filter((r) => !r.ok).map((r) => r.item);

        const reportText = [
          `[GeminiKit · Quiz] ${okCount}/${total} (${acc}%) | Tổng: ${GKCore.formatSec(totalSec)} | TB: ${GKCore.formatSec(avgSec)}/câu`,
          ...results.map((r) =>
            r.ok
              ? `✓ ${r.question} → ${r.userAns} (${GKCore.formatSec(r.timeSec)})`
              : `✗ ${r.question} → ${r.userAns} | Đáp án: ${r.answer} (${GKCore.formatSec(r.timeSec)})`
          )
        ].join("\n");

        GKCore.renderReport(mount, {
          title: `${total}/${total}`,
          stats: [
            { value: `${acc}%`, label: `${okCount}/${total} đúng`, cls: "is-green" },
            { value: GKCore.formatSec(totalSec), label: "Tổng giờ", cls: "is-blue" },
            { value: GKCore.formatSec(avgSec), label: "TB / câu" }
          ],
          rows: results.map((r) => ({
            ok: r.ok,
            prompt: r.question,
            subHtml: `<strong>${GKCore.esc(r.userAns)}</strong>${r.ok ? "" : ` · Đáp án: <strong>${GKCore.esc(r.answer)}</strong>`}`,
            pill: GKCore.formatSec(r.timeSec)
          })),
          reportText,
          onRetry: () => start(validList),
          onRetryWrong: wrongItems.length ? () => start(wrongItems) : null,
          retryWrongLabel: `Ôn ${wrongItems.length} câu sai`,
          pack: opts._pack
        });
      }

      GKCore.onKeydown((e) => {
        if (idx >= queue.length) return;
        const q = queue[idx];
        const num = Number(e.key);
        if (!checked && Number.isInteger(num) && num >= 1 && num <= q.options.length) {
          e.preventDefault();
          selectOption(num - 1);
        } else if (e.key === "Enter") {
          if (!checked && selectedIdx !== null) {
            e.preventDefault();
            checkAnswer();
          } else if (checked) {
            e.preventDefault();
            nextQuestion();
          }
        }
      });

      start(validList);
    });
  };
})();
