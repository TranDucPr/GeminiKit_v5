/**
 * Module 10: GeminiKit.fix — Tìm & sửa lỗi sai trong câu
 * Cú pháp hỗ trợ:
 *   GeminiKit.fix(["She {go->went} to school yesterday.", "He {don't->doesn't} like tea."])
 *   GeminiKit.fix([["She {go->went} to school yesterday.", "Quá khứ đơn vì có 'yesterday'."]])
 *   GeminiKit.fix([["He {don't->doesn't} like tea.", ["don't", "doesn't", "didn't"], "He đi với doesn't."]])
 *   GeminiKit.fix([{ sentence: "She go to school.", wrong: "go", answer: "went", choices: [...], explain: "..." }])
 */
const runFix = (() => {
  function buildTokens(prefix, wrongText, suffix) {
    const tokens = [];
    const pushWords = (str) => {
      String(str || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .forEach((w) => tokens.push({ text: w, isTarget: false, punct: "" }));
    };

    pushWords(prefix);

    // Tách dấu câu dính ngay sau } (vd: "He is {good->better}.")
    let trailingPunct = "";
    let restSuffix = String(suffix || "");
    const punctMatch = restSuffix.match(/^([.,!?;:]+)/);
    if (punctMatch) {
      trailingPunct = punctMatch[1];
      restSuffix = restSuffix.slice(trailingPunct.length);
    }

    tokens.push({ text: wrongText, isTarget: true, punct: trailingPunct });
    pushWords(restSuffix);
    return tokens;
  }

  function parseInline(str) {
    const s = String(str || "");
    const m = s.match(/\{([^}]+?)\s*->\s*([^}]+?)\}/);
    if (!m) return null;
    const wrong = m[1].trim();
    const answer = m[2].trim();
    if (!wrong || !answer) return null;
    const prefix = s.slice(0, m.index);
    const suffix = s.slice(m.index + m[0].length);
    const tokens = buildTokens(prefix, wrong, suffix);
    const displaySentence = `${prefix}${wrong}${suffix}`.replace(/\s+/g, " ").trim();
    const fixedSentence = `${prefix}${answer.split(/\s*\/\s*/)[0].trim()}${suffix}`.replace(/\s+/g, " ").trim();
    return { tokens, wrong, answer, displaySentence, fixedSentence };
  }

  function parseExplicit(sentence, wrong, answer) {
    const s = String(sentence || "").trim();
    const w = String(wrong || "").trim();
    const a = String(answer || "").trim();
    if (!s || !w || !a) return null;
    const idx = s.toLowerCase().indexOf(w.toLowerCase());
    if (idx < 0) return null;
    const actualWrong = s.slice(idx, idx + w.length);
    const prefix = s.slice(0, idx);
    const suffix = s.slice(idx + w.length);
    const tokens = buildTokens(prefix, actualWrong, suffix);
    const fixedSentence = `${prefix}${a.split(/\s*\/\s*/)[0].trim()}${suffix}`.replace(/\s+/g, " ").trim();
    return { tokens, wrong: actualWrong, answer: a, displaySentence: s, fixedSentence };
  }

  function normalizeItems(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((item) => {
      if (typeof item === "string") {
        const parsed = parseInline(item);
        if (parsed) out.push({ ...parsed, choices: null, explain: "" });
      } else if (Array.isArray(item) && item.length >= 1) {
        const parsed = parseInline(item[0]);
        if (parsed) {
          const second = item[1];
          const choices = Array.isArray(second) ? second.map((c) => String(c).trim()).filter(Boolean) : null;
          const explain = typeof second === "string" ? second.trim() : item[2] ? String(item[2]).trim() : "";
          out.push({ ...parsed, choices, explain });
        }
      } else if (item && typeof item === "object") {
        const parsed =
          parseInline(item.sentence || item.text || item.q || "") ||
          parseExplicit(item.sentence || item.text || item.q, item.wrong || item.error, item.answer || item.fix || item.correct);
        if (parsed) {
          const rawChoices = item.choices || item.options;
          const choices = Array.isArray(rawChoices) && rawChoices.length
            ? rawChoices.map((c) => String(c).trim()).filter(Boolean)
            : null;
          out.push({
            ...parsed,
            choices,
            explain: item.explain || item.explanation ? String(item.explain || item.explanation).trim() : ""
          });
        }
      }
    });
    return out;
  }

  function primaryAnswer(ans) {
    return String(ans).split(/\s*\/\s*/)[0].trim();
  }

  return function fix(itemList, opts = {}) {
    GKCore.onReady(() => {
      const mount = GKCore.getMount(opts);
      const validList = normalizeItems(itemList);

      if (!validList.length) {
        GKCore.renderError(mount, "Danh sách bài tìm & sửa lỗi trống hoặc sai định dạng.");
        return;
      }

      const shouldShuffle = Boolean(opts.shuffle);
      const loose = opts.loose !== false;

      let queue = [];
      let idx = 0;
      let selectedTokenIdx = null;
      let selectedChoice = null;
      let typedValue = "";
      let checked = null;
      let results = [];
      let streak = 0;
      let qStart = 0;

      function start(items) {
        queue = shouldShuffle ? GKCore.shuffle(items) : items.slice();
        idx = 0;
        selectedTokenIdx = null;
        selectedChoice = null;
        typedValue = "";
        checked = null;
        results = [];
        streak = 0;
        qStart = performance.now();
        renderQuestion();
      }

      function checkAnswer(rawFix) {
        if (checked || selectedTokenIdx === null) return;
        const q = queue[idx];
        const chosenTok = q.tokens[selectedTokenIdx];
        const userFix = String(rawFix || "").trim();
        if (!userFix) return;

        const timeSec = Math.max(0.1, Number(((performance.now() - qStart) / 1000).toFixed(1)));
        const rightWord = Boolean(chosenTok && chosenTok.isTarget);
        const rightFix = GKCore.matchAnswer(userFix, q.answer, { loose });
        const ok = rightWord && rightFix;

        streak = ok ? streak + 1 : 0;
        checked = {
          ok,
          rightWord,
          chosenIdx: selectedTokenIdx,
          chosenText: chosenTok ? chosenTok.text : "",
          userFix,
          timeSec
        };

        results.push({
          item: q,
          prompt: q.displaySentence,
          wrong: q.wrong,
          answer: primaryAnswer(q.answer),
          chosenText: checked.chosenText,
          userFix,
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
        selectedTokenIdx = null;
        selectedChoice = null;
        typedValue = "";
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

        const sentenceHtml = q.tokens
          .map((tok, i) => {
            let cls = "gk-fix-word";
            let label = tok.text;

            if (checked) {
              if (tok.isTarget) {
                cls += " is-ok";
                label = primaryAnswer(q.answer);
              } else if (i === checked.chosenIdx) {
                cls += " is-err";
              }
            } else if (i === selectedTokenIdx) {
              cls += " is-selected";
            }

            const punctHtml = tok.punct ? `<span class="gk-fix-punct">${GKCore.esc(tok.punct)}</span>` : "";
            return `<span class="gk-fix-unit"><button type="button" class="${cls}" data-fix-idx="${i}" aria-pressed="${!checked && i === selectedTokenIdx}" ${checked ? "disabled" : ""}>${GKCore.esc(label)}</button>${punctHtml}</span>`;
          })
          .join(" ");

        let editorHtml = "";
        if (selectedTokenIdx !== null || checked) {
          if (isChoiceMode) {
            editorHtml = `
              <div class="gk-bank" role="group" aria-label="Chọn từ sửa đúng">
                ${q.choices
                  .map((c, i) => {
                    let cls = "gk-chip";
                    if (checked) {
                      if (GKCore.matchAnswer(c, q.answer, { loose })) cls += " is-ok";
                      else if (c === checked.userFix) cls += " is-err";
                    } else if (c === selectedChoice) {
                      cls += " is-selected";
                    }
                    return `<button type="button" class="${cls}" data-fix-choice="${i}" ${checked ? "disabled" : ""}>${GKCore.esc(c)}</button>`;
                  })
                  .join("")}
              </div>
            `;
          } else {
            const val = checked ? checked.userFix : typedValue;
            editorHtml = `
              <div class="gk-input-wrap">
                <label for="gk-fix-input" class="gk-visually-hidden">Nhập từ sửa đúng</label>
                <input
                  id="gk-fix-input"
                  class="gk-input ${checked ? (checked.ok ? "is-ok" : "is-err") : ""}"
                  type="text"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  value="${GKCore.esc(val)}"
                  ${checked ? "disabled" : ""}
                />
                <button id="gk-clear" class="gk-clear" type="button" aria-label="Xóa chữ đang gõ">×</button>
              </div>
            `;
          }
        }

        const btnCls = !checked
          ? "gk-btn gk-btn-green"
          : checked.ok
            ? "gk-btn gk-btn-ok"
            : "gk-btn gk-btn-red";
        const btnText = !checked ? "Kiểm tra" : idx === total - 1 ? "Kết quả" : "Tiếp tục";
        const primaryDisabled = !checked && (selectedTokenIdx === null || (isChoiceMode ? !selectedChoice : !typedValue.trim()));

        const fbHtml = checked
          ? `
            <div class="gk-fb ${checked.ok ? "is-ok" : "is-err"}" role="status">
              <div class="gk-fb-body">
                <div class="gk-fb-title">${checked.ok ? "Chính xác!" : "Chưa đúng"}</div>
                ${checked.ok ? "" : `<div class="gk-fb-ans">${GKCore.esc(q.wrong)} → <strong>${GKCore.esc(primaryAnswer(q.answer))}</strong></div>`}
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
                <div class="gk-fix-sentence" role="group" aria-label="Chọn từ sai trong câu">${sentenceHtml}</div>
              </div>

              ${editorHtml}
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

        mount.querySelectorAll("[data-fix-idx]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (checked) return;
            GKCore.SFX.tap();
            const i = Number(btn.getAttribute("data-fix-idx"));
            selectedTokenIdx = selectedTokenIdx === i ? null : i;
            renderQuestion();
          });
        });

        const primaryBtn = mount.querySelector("#gk-primary");

        if (isChoiceMode) {
          mount.querySelectorAll("[data-fix-choice]").forEach((btn) => {
            btn.addEventListener("click", () => {
              if (checked) return;
              GKCore.SFX.tap();
              const c = q.choices[Number(btn.getAttribute("data-fix-choice"))];
              selectedChoice = selectedChoice === c ? null : c;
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
          const input = mount.querySelector("#gk-fix-input");
          const clearBtn = mount.querySelector("#gk-clear");

          if (!checked && input) {
            const syncInput = () => {
              typedValue = input.value;
              if (clearBtn) clearBtn.style.display = input.value.length > 0 ? "flex" : "none";
              primaryBtn.disabled = selectedTokenIdx === null || input.value.trim().length === 0;
            };
            syncInput();
            input.focus();

            input.addEventListener("input", syncInput);
            if (clearBtn) {
              clearBtn.addEventListener("click", () => {
                GKCore.SFX.tap();
                input.value = "";
                syncInput();
                input.focus();
              });
            }
            primaryBtn.addEventListener("click", () => checkAnswer(input.value));
          } else if (checked) {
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
          `[GeminiKit · Fix] ${okCount}/${total} (${acc}%) | Tổng: ${GKCore.formatSec(totalSec)} | TB: ${GKCore.formatSec(avgSec)}/câu`,
          ...results.map((r) =>
            r.ok
              ? `✓ ${r.wrong} → ${r.answer} (${GKCore.formatSec(r.timeSec)})`
              : `✗ "${r.prompt}" → bạn chọn "${r.chosenText}" sửa "${r.userFix}" | Đúng: ${r.wrong} → ${r.answer} (${GKCore.formatSec(r.timeSec)})`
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
            subHtml: r.ok
              ? `<strong>${GKCore.esc(r.wrong)} → ${GKCore.esc(r.answer)}</strong>`
              : `Bạn sửa: <strong>${GKCore.esc(r.chosenText)} → ${GKCore.esc(r.userFix)}</strong> · Đúng: <strong>${GKCore.esc(r.wrong)} → ${GKCore.esc(r.answer)}</strong>`,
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

        if (isChoiceMode && !checked && selectedTokenIdx !== null) {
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
          if (!checked && selectedTokenIdx !== null) {
            if (isChoiceMode && selectedChoice) {
              e.preventDefault();
              checkAnswer(selectedChoice);
            } else if (!isChoiceMode) {
              const input = mount.querySelector("#gk-fix-input");
              if (input && input.value.trim().length > 0) {
                e.preventDefault();
                checkAnswer(input.value);
              }
            }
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
