/**
 * Module 6: GeminiKit.fill — Điền từ vào chỗ trống (Cloze: gõ từ hoặc chọn chip)
 * Hỗ trợ 3 cú pháp siêu gọn:
 *   1. "She {went} to London yesterday."
 *   2. ["She ___ to London yesterday.", "went", "go — quá khứ đơn"]
 *   3. ["She ___ to London yesterday.", "went", ["go", "goes", "went", "going"], "Thì quá khứ đơn"]
 */
const runFill = (() => {
  function parseInlineBraces(str) {
    const m = String(str).match(/\{([^}]+)\}/);
    if (!m) return null;
    return {
      sentence: String(str).replace(/\{[^}]+\}/, "___"),
      answer: m[1].trim()
    };
  }

  function normalizeItems(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((item) => {
      if (typeof item === "string") {
        const parsed = parseInlineBraces(item);
        if (parsed && parsed.answer) {
          out.push({
            sentence: parsed.sentence,
            answer: parsed.answer,
            choices: null,
            hint: "",
            explain: ""
          });
        }
      } else if (Array.isArray(item) && item.length === 1 && typeof item[0] === "string") {
        const parsed = parseInlineBraces(item[0]);
        if (parsed && parsed.answer) {
          out.push({
            sentence: parsed.sentence,
            answer: parsed.answer,
            choices: null,
            hint: "",
            explain: ""
          });
        }
      } else if (Array.isArray(item) && item.length >= 2) {
        let sentence = String(item[0]).trim();
        let answer = String(item[1]).trim();
        const third = item[2];
        const choices = Array.isArray(third) ? third.map((c) => String(c).trim()).filter(Boolean) : null;
        const hint = typeof third === "string" ? third.trim() : "";
        const explain = item[3] ? String(item[3]).trim() : "";
        if (!/_{2,}/.test(sentence)) {
          const parsed = parseInlineBraces(sentence);
          if (parsed) {
            sentence = parsed.sentence;
            if (!answer) answer = parsed.answer;
          } else {
            sentence = sentence + " ___";
          }
        }
        if (sentence && answer) {
          out.push({ sentence, answer, choices, hint, explain });
        }
      } else if (item && typeof item === "object") {
        let sentence = String(item.sentence || item.q || item.text || "").trim();
        let answer = String(item.answer || item.a || "").trim();
        if (!/_{2,}/.test(sentence)) {
          const parsed = parseInlineBraces(sentence);
          if (parsed) {
            sentence = parsed.sentence;
            if (!answer) answer = parsed.answer;
          }
        }
        const rawChoices = item.choices || item.options;
        const choices = Array.isArray(rawChoices) && rawChoices.length
          ? rawChoices.map((c) => String(c).trim()).filter(Boolean)
          : null;
        if (sentence && answer) {
          out.push({
            sentence,
            answer,
            choices,
            hint: item.hint ? String(item.hint).trim() : "",
            explain: item.explain || item.explanation ? String(item.explain || item.explanation).trim() : "",
            gloss: item.gloss && typeof item.gloss === "object" ? item.gloss : null
          });
        }
      }
    });
    return out;
  }

  function primaryAnswer(answer) {
    return String(answer).split(/\s*\/\s*/)[0].trim();
  }

  function formatSentenceHtml(sentence, fillText, stateCls, glossMap) {
    const safeFill = fillText ? GKCore.esc(fillText) : "______";
    const blankCls = `gk-blank ${fillText ? "" : "is-empty"} ${stateCls || ""}`.trim();
    const parts = sentence.split(/_{2,}/);
    if (parts.length < 2) {
      return `${GKCore.renderRichText(sentence, glossMap)} <span class="${blankCls}" id="gk-blank-preview">${safeFill}</span>`;
    }
    return `${GKCore.renderRichText(parts[0], glossMap)}<span class="${blankCls}" id="gk-blank-preview">${safeFill}</span>${GKCore.renderRichText(parts.slice(1).join("___"), glossMap)}`;
  }

  return function fill(itemList, opts = {}) {
    GKCore.onReady(() => {
      const mount = GKCore.getMount(opts);
      const validList = normalizeItems(itemList);

      if (!validList.length) {
        GKCore.renderError(mount, "Danh sách bài điền từ trống hoặc sai định dạng.");
        return;
      }

      const shouldShuffle = Boolean(opts.shuffle);
      const ttsLang = opts.lang || "en-US";
      const loose = opts.loose !== false;

      let queue = [];
      let idx = 0;
      let selectedChoice = null;
      let checked = null;
      let results = [];
      let streak = 0;
      let qStart = 0;

      function start(items) {
        queue = shouldShuffle ? GKCore.shuffle(items) : items.slice();
        idx = 0;
        selectedChoice = null;
        checked = null;
        results = [];
        streak = 0;
        qStart = performance.now();
        renderQuestion();
      }

      function checkAnswer(rawVal) {
        if (checked) return;
        const q = queue[idx];
        const userAns = String(rawVal || "").trim();
        if (!userAns) return;
        const timeSec = Math.max(0.1, Number(((performance.now() - qStart) / 1000).toFixed(1)));
        const ok = GKCore.matchAnswer(userAns, q.answer, { loose });

        streak = ok ? streak + 1 : 0;
        checked = { ok, userAns, timeSec };
        results.push({
          item: q,
          prompt: GKCore.stripGloss(q.sentence),
          answer: q.answer,
          userAns,
          ok,
          timeSec
        });

        if (ok) GKCore.SFX.correct();
        else GKCore.SFX.wrong();

        renderQuestion();
      }

      function nextQuestion() {
        GKCore.SFX.tap();
        GKCore.TTS.stop();
        idx++;
        selectedChoice = null;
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
        const isChoiceMode = Boolean(q.choices && q.choices.length);

        const blankState = checked ? (checked.ok ? "is-ok" : "is-err") : "";
        const blankValue = checked ? checked.userAns : isChoiceMode ? selectedChoice || "" : "";
        const fullSentence = q.sentence.replace(/_{2,}/, primaryAnswer(q.answer));

        const inputAreaHtml = isChoiceMode
          ? `
            <div class="gk-bank" role="group" aria-label="Chọn từ điền vào chỗ trống">
              ${q.choices
                .map((c, i) => {
                  let cls = "gk-chip";
                  if (checked) {
                    if (GKCore.matchAnswer(c, q.answer, { loose })) cls += " is-ok";
                    else if (c === checked.userAns) cls += " is-err";
                  } else if (c === selectedChoice) {
                    cls += " is-selected";
                  }
                  return `<button type="button" class="${cls}" data-fill-choice="${i}" ${checked ? "disabled" : ""}>${GKCore.esc(c)}</button>`;
                })
                .join("")}
            </div>
          `
          : `
            <div class="gk-input-wrap">
              <label for="gk-fill-input" class="gk-visually-hidden">Nhập từ điền vào chỗ trống</label>
              <input
                id="gk-fill-input"
                class="gk-input ${checked ? (checked.ok ? "is-ok" : "is-err") : ""}"
                type="text"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                value="${checked ? GKCore.esc(checked.userAns) : ""}"
                ${checked ? "disabled" : ""}
              />
              <button id="gk-clear" class="gk-clear" type="button" aria-label="Xóa chữ đang gõ">×</button>
            </div>
          `;

        const btnCls = !checked
          ? "gk-btn gk-btn-green"
          : checked.ok
            ? "gk-btn gk-btn-green"
            : "gk-btn gk-btn-red";
        const btnText = !checked ? "Kiểm tra" : idx === total - 1 ? "Kết quả" : "Tiếp tục";
        const primaryDisabled = !checked && (isChoiceMode ? !selectedChoice : true);

        const fbHtml = checked
          ? `
            <div class="gk-fb ${checked.ok ? "is-ok" : "is-err"}" role="status">
              <div class="gk-fb-body">
                <div class="gk-fb-title">${checked.ok ? "Chính xác!" : "Chưa đúng"}</div>
                ${checked.ok ? "" : `<div class="gk-fb-ans">Đáp án: ${GKCore.esc(q.answer)}</div>`}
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
                <p class="gk-sentence">${formatSentenceHtml(q.sentence, blankValue, blankState, q.gloss || opts.gloss)}</p>
                ${q.hint ? `<p class="gk-subtext">${GKCore.esc(q.hint)}</p>` : ""}
              </div>

              ${inputAreaHtml}
            </main>

            <footer class="gk-footer">
              ${fbHtml}
              <div class="gk-actions">
                <button id="gk-primary" class="${btnCls}" type="button" ${primaryDisabled ? "disabled" : ""}>
                  ${btnText}
                </button>
              </div>
            </footer>
          </div>
        `;

        GKCore.bindTopBar(mount);
        GKCore.bindGloss(mount);

        const primaryBtn = mount.querySelector("#gk-primary");
        const blankEl = mount.querySelector("#gk-blank-preview");

        if (isChoiceMode) {
          mount.querySelectorAll("[data-fill-choice]").forEach((btn) => {
            btn.addEventListener("click", () => {
              if (checked) return;
              GKCore.SFX.tap();
              const choice = q.choices[Number(btn.getAttribute("data-fill-choice"))];
              selectedChoice = selectedChoice === choice ? null : choice;
              renderQuestion();
            });
          });
          if (!checked) {
            primaryBtn.addEventListener("click", () => checkAnswer(selectedChoice));
          } else {
            primaryBtn.addEventListener("click", nextQuestion);
            primaryBtn.focus();
          }
        } else {
          const input = mount.querySelector("#gk-fill-input");
          const clearBtn = mount.querySelector("#gk-clear");

          if (!checked) {
            const syncInput = () => {
              const trimmed = input.value.trim();
              clearBtn.style.display = input.value.length > 0 ? "flex" : "none";
              primaryBtn.disabled = trimmed.length === 0;
              if (blankEl) {
                blankEl.textContent = trimmed || "______";
                blankEl.classList.toggle("is-empty", trimmed.length === 0);
              }
            };
            syncInput();
            input.focus();

            input.addEventListener("input", syncInput);
            clearBtn.addEventListener("click", () => {
              GKCore.SFX.tap();
              input.value = "";
              syncInput();
              input.focus();
            });
            primaryBtn.addEventListener("click", () => checkAnswer(input.value));
          } else {
            primaryBtn.addEventListener("click", nextQuestion);
            primaryBtn.focus();
          }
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
          `[GeminiKit · Fill] ${okCount}/${total} (${acc}%) | Tổng: ${GKCore.formatSec(totalSec)} | TB: ${GKCore.formatSec(avgSec)}/câu`,
          ...results.map((r) =>
            r.ok
              ? `✓ ${r.prompt.replace(/_{2,}/, `[${r.userAns}]`)} (${GKCore.formatSec(r.timeSec)})`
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
        const q = queue[idx];
        const isChoiceMode = Boolean(q.choices && q.choices.length);

        if (isChoiceMode && !checked) {
          const num = Number(e.key);
          if (Number.isInteger(num) && num >= 1 && num <= q.choices.length) {
            e.preventDefault();
            GKCore.SFX.tap();
            selectedChoice = q.choices[num - 1];
            renderQuestion();
            return;
          }
        }

        if (e.key === "Enter") {
          if (GKCore.isImeEnter(e)) return;
          if (!checked) {
            if (isChoiceMode && selectedChoice) {
              e.preventDefault();
              checkAnswer(selectedChoice);
            } else if (!isChoiceMode) {
              const input = mount.querySelector("#gk-fill-input");
              if (input && input.value.trim().length > 0) {
                e.preventDefault();
                checkAnswer(input.value);
              }
            }
          } else {
            e.preventDefault();
            nextQuestion();
          }
        }
      });

      start(validList);
    });
  };
})();
