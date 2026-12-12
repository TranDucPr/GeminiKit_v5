/**
 * Module 3: GeminiKit.scramble — Ghép từ thành câu kiểu Duolingo (Word Bank)
 */
const runScramble = (() => {
  function splitWords(sentence) {
    return String(sentence || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  }

  function shuffleDifferent(tokens) {
    if (tokens.length <= 1) return tokens.slice();
    const original = tokens.map((t) => t.text).join(" ");
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate = GKCore.shuffle(tokens);
      if (candidate.map((t) => t.text).join(" ") !== original) return candidate;
    }
    return tokens.slice().reverse();
  }

  function normalizeItems(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((item) => {
      if (typeof item === "string" && item.trim()) {
        const answer = item.trim();
        out.push({
          prompt: "Sắp xếp các từ thành câu hoàn chỉnh",
          answer,
          words: splitWords(answer),
          distractors: [],
          explain: ""
        });
      } else if (Array.isArray(item) && item.length >= 2) {
        const prompt = String(item[0]).trim();
        const answer = String(item[1]).trim();
        const distractors = Array.isArray(item[2])
          ? item[2].map((w) => String(w).trim()).filter(Boolean)
          : [];
        const explain = typeof item[2] === "string" ? item[2].trim() : item[3] ? String(item[3]).trim() : "";
        if (answer) {
          out.push({
            prompt: prompt || "Sắp xếp thành câu đúng",
            answer,
            words: splitWords(answer),
            distractors,
            explain
          });
        }
      } else if (item && typeof item === "object") {
        const answer = String(item.answer || item.target || item.sentence || "").trim();
        const words = Array.isArray(item.words) && item.words.length ? item.words.map(String) : splitWords(answer);
        if (answer && words.length) {
          out.push({
            prompt: String(item.prompt || item.vi || item.hint || "Sắp xếp thành câu đúng").trim(),
            answer,
            words,
            distractors: Array.isArray(item.distractors) ? item.distractors.map(String) : [],
            explain: item.explain || item.explanation ? String(item.explain || item.explanation).trim() : ""
          });
        }
      }
    });
    return out;
  }

  return function scramble(itemList, opts = {}) {
    GKCore.onReady(() => {
      const mount = GKCore.getMount(opts);
      const validList = normalizeItems(itemList);

      if (!validList.length) {
        GKCore.renderError(mount, "Danh sách câu ghép từ trống hoặc sai định dạng.");
        return;
      }

      const shouldShuffle = opts.shuffle !== false;
      const ttsLang = opts.lang || "en-US";
      const loose = opts.loose !== false;

      let queue = [];
      let idx = 0;
      let bank = [];
      let pickedIds = [];
      let checked = null;
      let results = [];
      let streak = 0;
      let qStart = 0;

      function prepareQuestion() {
        const q = queue[idx];
        const rawTokens = [...q.words, ...q.distractors].map((text, i) => ({
          id: i,
          text
        }));
        bank = shuffleDifferent(rawTokens);
        pickedIds = [];
        checked = null;
        qStart = performance.now();
        renderQuestion();
      }

      function start(items) {
        queue = shouldShuffle ? GKCore.shuffle(items) : items.slice();
        idx = 0;
        results = [];
        streak = 0;
        prepareQuestion();
      }

      function pickToken(id) {
        if (checked || pickedIds.includes(id)) return;
        GKCore.SFX.tap();
        pickedIds.push(id);
        renderQuestion();
      }

      function removeToken(id) {
        if (checked) return;
        GKCore.SFX.tap();
        pickedIds = pickedIds.filter((x) => x !== id);
        renderQuestion();
      }

      function checkAnswer() {
        if (checked || !pickedIds.length) return;
        const q = queue[idx];
        const byId = new Map(bank.map((t) => [t.id, t.text]));
        const userAns = pickedIds.map((id) => byId.get(id)).join(" ").trim();
        const timeSec = Math.max(0.1, Number(((performance.now() - qStart) / 1000).toFixed(1)));
        const ok = GKCore.matchAnswer(userAns, q.answer, { loose });

        streak = ok ? streak + 1 : 0;
        checked = { ok, userAns, timeSec };
        results.push({ item: q, prompt: GKCore.stripGloss(q.prompt), answer: q.answer, userAns, ok, timeSec });

        if (ok) GKCore.SFX.correct();
        else GKCore.SFX.wrong();

        renderQuestion();
      }

      function nextQuestion() {
        GKCore.SFX.tap();
        GKCore.TTS.stop();
        idx++;
        if (idx >= queue.length) {
          GKCore.SFX.finish();
          showReport();
        } else {
          prepareQuestion();
        }
      }

      function renderQuestion() {
        const q = queue[idx];
        const total = queue.length;
        const doneCount = checked ? idx + 1 : idx;
        const pct = Math.round((doneCount / total) * 100);
        const byId = new Map(bank.map((t) => [t.id, t]));
        const streakHtml = streak >= 2 ? `<span class="gk-streak">🔥 ${streak}</span>` : "";

        const trayCls = checked ? (checked.ok ? "gk-tray is-ok" : "gk-tray is-err") : "gk-tray";
        const chipState = checked ? (checked.ok ? "is-ok" : "is-err") : "is-selected";

        const trayHtml = pickedIds.length
          ? pickedIds
              .map((id) => {
                const tok = byId.get(id);
                return `<button type="button" class="gk-chip ${chipState}" data-remove-id="${id}" ${checked ? "disabled" : ""}>${GKCore.esc(tok.text)}</button>`;
              })
              .join("")
          : "";

        const bankHtml = bank
          .map((tok) => {
            const used = pickedIds.includes(tok.id);
            return `<button type="button" class="gk-chip ${used ? "is-used" : ""}" data-pick-id="${tok.id}" ${used || checked ? "disabled" : ""} ${used ? 'aria-hidden="true" tabindex="-1"' : ""}>${GKCore.esc(tok.text)}</button>`;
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
                <div class="gk-fb-title">${checked.ok ? "Chuẩn xác!" : "Chưa đúng rồi"}</div>
                ${checked.ok ? "" : `<div class="gk-fb-ans">${GKCore.esc(q.answer)}</div>`}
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
                <h1 class="gk-prompt">${GKCore.renderRichText(q.prompt, opts.gloss)}</h1>
              </div>

              <div class="${trayCls}" aria-label="Câu bạn đang ghép">${trayHtml}</div>

              <div class="gk-bank" aria-label="Ngân hàng từ">${bankHtml}</div>
            </main>

            <footer class="gk-footer">
              ${fbHtml}
              <div class="gk-actions">
                ${
                  !checked && pickedIds.length
                    ? `<button id="gk-reset-tray" class="gk-btn gk-btn-neutral" style="flex:0 0 auto;min-width:96px;" type="button">Xóa</button>`
                    : ""
                }
                <button id="gk-primary" class="${btnCls}" type="button" ${!checked && !pickedIds.length ? "disabled" : ""}>
                  ${btnText}
                </button>
              </div>
            </footer>
          </div>
        `;

        GKCore.bindTopBar(mount);
        GKCore.bindGloss(mount);

        mount.querySelectorAll("[data-pick-id]").forEach((btn) => {
          btn.addEventListener("click", () => pickToken(Number(btn.getAttribute("data-pick-id"))));
        });
        mount.querySelectorAll("[data-remove-id]").forEach((btn) => {
          btn.addEventListener("click", () => removeToken(Number(btn.getAttribute("data-remove-id"))));
        });

        const clearBtn = mount.querySelector("#gk-reset-tray");
        if (clearBtn) {
          clearBtn.addEventListener("click", () => {
            GKCore.SFX.tap();
            pickedIds = [];
            renderQuestion();
          });
        }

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
          `[GeminiKit · Scramble] ${okCount}/${total} (${acc}%) | Tổng: ${GKCore.formatSec(totalSec)} | TB: ${GKCore.formatSec(avgSec)}/câu`,
          ...results.map((r) =>
            r.ok
              ? `✓ ${r.prompt} → ${r.userAns} (${GKCore.formatSec(r.timeSec)})`
              : `✗ ${r.prompt} → ${r.userAns} | Đáp án: ${r.answer} (${GKCore.formatSec(r.timeSec)})`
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
            prompt: r.prompt,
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
        if (e.key === "Backspace" && !checked && pickedIds.length) {
          e.preventDefault();
          GKCore.SFX.tap();
          pickedIds.pop();
          renderQuestion();
        } else if (e.key === "Enter") {
          if (!checked && pickedIds.length) {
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
