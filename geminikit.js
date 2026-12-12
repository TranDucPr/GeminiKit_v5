/*!
 * GeminiKit v1.0.0 (alias: EngKit)
 * Bộ mini-app học tập phong cách Duolingo dành cho Gemini Canvas
 * Modules: vocab · flashcard · scramble · match · quiz · fill · timer · checklist · shortAnswer · fix · pack
 * Auto-generated from src/ via: node scripts/build.mjs
 */
(function (global) {
  "use strict";

  /* ==================== src/core.js ==================== */
  /**
   * GeminiKit Core — Hệ thống lõi dùng chung cho mọi mini-app
   * - Giao diện Sáng/Tối tự động theo thiết bị & Gemini Web (hỗ trợ color-scheme)
   * - Bộ âm thanh Duolingo MP3 (jsDelivr) + dự phòng Web Audio API
   * - Đọc phát âm tiếng Anh qua Web Speech API (hỗ trợ tốc độ thường & chậm)
   * - Bộ CSS Duolingo Tactile 3D hợp nhất (màu đơn sắc, zero gradient, tôn trọng reduced-motion)
   * - Báo cáo cuối bài có đo thời gian, sao chép nhanh & ôn lại câu sai
   */

  const GKCore = (() => {
    const STYLE_ID = "gk-core-style";
    const THEME_STORAGE_KEY = "gk-color-scheme";
    let cleanups = [];
    let config = {
      soundBase: "https://cdn.jsdelivr.net/gh/TranDucPr/vocab-quiz-v2@main/Duolingo%20Sound/",
      ttsLang: "en-US"
    };

    const PALETTES = [
      {
        name: "green",
        light: { main: "#58CC02", hover: "#61E002", lip: "#46A302", soft: "#D7FFB8", text: "#3B8A00" },
        dark:  { main: "#58CC02", hover: "#65DB0B", lip: "#3D8F00", soft: "#1B3314", text: "#7AE82A" }
      },
      {
        name: "blue",
        light: { main: "#1CB0F6", hover: "#2BB8FA", lip: "#1899D6", soft: "#DDF4FF", text: "#0F7FB5" },
        dark:  { main: "#1CB0F6", hover: "#38BDF8", lip: "#1482B8", soft: "#162B36", text: "#6AD0FF" }
      },
      {
        name: "purple",
        light: { main: "#9B51E0", hover: "#AA66EB", lip: "#7B37BA", soft: "#F3E8FF", text: "#7B37BA" },
        dark:  { main: "#B56BFF", hover: "#C385FF", lip: "#853CC7", soft: "#2B1E38", text: "#D9A8FF" }
      },
      {
        name: "orange",
        light: { main: "#FF9600", hover: "#FFA31F", lip: "#CC7800", soft: "#FFF1D6", text: "#B86800" },
        dark:  { main: "#FF9600", hover: "#FFA726", lip: "#C77400", soft: "#362510", text: "#FFC066" }
      },
      {
        name: "pink",
        light: { main: "#F43F75", hover: "#FF5789", lip: "#C92658", soft: "#FFE4EC", text: "#C92658" },
        dark:  { main: "#F44E82", hover: "#FF6696", lip: "#BE2B5B", soft: "#381B26", text: "#FF8DB0" }
      },
      {
        name: "teal",
        light: { main: "#00B8A9", hover: "#05CCBC", lip: "#008F83", soft: "#D8FAF6", text: "#007A70" },
        dark:  { main: "#14C8B8", hover: "#24DAC9", lip: "#0D968A", soft: "#13302E", text: "#5EEAD4" }
      }
    ];

    const ACTIVE_PALETTE = PALETTES[Math.floor(Math.random() * PALETTES.length)];

    function applyAccent(el) {
      if (!el || !el.style || !el.style.setProperty) return;
      const mode = Theme.isDark() ? "dark" : "light";
      const p = ACTIVE_PALETTE[mode];
      el.style.setProperty("--gk-accent", p.main);
      el.style.setProperty("--gk-accent-hover", p.hover);
      el.style.setProperty("--gk-accent-lip", p.lip);
      el.style.setProperty("--gk-accent-soft", p.soft);
      el.style.setProperty("--gk-accent-text", p.text);
    }

    function setConfig(partial) {
      if (partial && typeof partial === "object") {
        config = { ...config, ...partial };
        SFX.reload();
      }
    }

    /* =====================================================================
     * 1. BỘ ÂM THANH DUOLINGO (MP3 jsDelivr + Web Audio API fallback)
     * ===================================================================== */
    const SFX = (() => {
      let muted = false;
      let pool = {};
      let audioCtx = null;

      function getCtx() {
        if (typeof window === "undefined") return null;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        if (!audioCtx) {
          try {
            audioCtx = new Ctx();
          } catch (_) {
            return null;
          }
        }
        if (audioCtx.state === "suspended") {
          audioCtx.resume().catch(() => {});
        }
        return audioCtx;
      }

      function synthTone(notes) {
        const ctx = getCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        notes.forEach(([freq, start, dur, type = "sine", vol = 0.12]) => {
          try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, now + start);
            gain.gain.setValueAtTime(0.001, now + start);
            gain.gain.exponentialRampToValueAtTime(vol, now + start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + start);
            osc.stop(now + start + dur + 0.02);
          } catch (_) {}
        });
      }

      const FALLBACK = {
        correct: () => synthTone([[523.25, 0, 0.11, "triangle", 0.14], [659.25, 0.09, 0.18, "triangle", 0.15]]),
        wrong: () => synthTone([[260, 0, 0.12, "sawtooth", 0.08], [195, 0.1, 0.2, "sawtooth", 0.08]]),
        finish: () => synthTone([
          [523.25, 0, 0.12, "triangle", 0.13],
          [659.25, 0.1, 0.12, "triangle", 0.13],
          [783.99, 0.2, 0.14, "triangle", 0.14],
          [1046.5, 0.32, 0.28, "triangle", 0.16]
        ]),
        tap: () => synthTone([[440, 0, 0.045, "sine", 0.05]]),
        flip: () => synthTone([[360, 0, 0.05, "sine", 0.06], [480, 0.03, 0.06, "sine", 0.05]])
      };

      function reload() {
        pool = {};
        if (typeof Audio === "undefined") return;
        const base = config.soundBase || "";
        if (!base) return;
        const files = {
          correct: base + "duolingo-correct.mp3",
          wrong: base + "duolingo-wrong.mp3",
          finish: base + "duolingo-end-of-lesson.mp3"
        };
        Object.keys(files).forEach((key) => {
          try {
            const audio = new Audio(files[key]);
            audio.preload = "auto";
            pool[key] = audio;
          } catch (_) {}
        });
      }

      reload();

      function play(key) {
        if (muted) return;
        const audio = pool[key];
        if (audio && audio.readyState >= 2) {
          try {
            audio.currentTime = 0;
            const p = audio.play();
            if (p && typeof p.catch === "function") {
              p.catch(() => FALLBACK[key] && FALLBACK[key]());
            }
            return;
          } catch (_) {}
        }
        if (audio) {
          try {
            audio.currentTime = 0;
            const p = audio.play();
            if (p && typeof p.catch === "function") {
              p.catch(() => FALLBACK[key] && FALLBACK[key]());
            }
            return;
          } catch (_) {}
        }
        if (FALLBACK[key]) FALLBACK[key]();
      }

      return {
        get muted() {
          return muted;
        },
        setMuted(val) {
          muted = Boolean(val);
          return muted;
        },
        toggle() {
          muted = !muted;
          return muted;
        },
        reload,
        tap() {
          if (!muted) FALLBACK.tap();
        },
        flip() {
          if (!muted) FALLBACK.flip();
        },
        correct() {
          play("correct");
        },
        wrong() {
          play("wrong");
        },
        finish() {
          play("finish");
        }
      };
    })();

    /* =====================================================================
     * 2. ĐỌC PHÁT ÂM (Web Speech API — hỗ trợ đọc bình thường & đọc chậm)
     * ===================================================================== */
    const TTS = (() => {
      function supported() {
        return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
      }

      function pickVoice(lang) {
        if (!supported()) return null;
        const voices = window.speechSynthesis.getVoices() || [];
        if (!voices.length) return null;
        const target = String(lang || config.ttsLang || "en-US").toLowerCase();
        const short = target.split("-")[0];
        return (
          voices.find((v) => v.lang.toLowerCase() === target && /google|samantha|natural|neural/i.test(v.name)) ||
          voices.find((v) => v.lang.toLowerCase() === target) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(short)) ||
          null
        );
      }

      function stop() {
        if (!supported()) return;
        try {
          window.speechSynthesis.cancel();
        } catch (_) {}
      }

      function speak(text, opts = {}) {
        if (!supported() || !text) return false;
        const clean = String(text).trim();
        if (!clean) return false;
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(clean);
          const lang = typeof opts === "string" ? opts : opts.lang || config.ttsLang || "en-US";
          utter.lang = lang;
          utter.rate = typeof opts === "object" && opts.slow ? 0.72 : (typeof opts === "object" && opts.rate) || 0.96;
          const voice = pickVoice(lang);
          if (voice) utter.voice = voice;
          window.speechSynthesis.speak(utter);
          return true;
        } catch (_) {
          return false;
        }
      }

      return { supported, speak, stop };
    })();

    /* =====================================================================
     * 3. QUẢN LÝ GIAO DIỆN SÁNG / TỐI THÍCH ỨNG (color-scheme + Gemini Dark)
     * ===================================================================== */
    const Theme = (() => {
      let override = null; // null = theo hệ thống/Gemini, "dark" | "light"

      try {
        const saved = window.localStorage && window.localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === "dark" || saved === "light") override = saved;
      } catch (_) {}

      function systemIsDark() {
        return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      }

      function isDark() {
        if (override === "dark") return true;
        if (override === "light") return false;
        return systemIsDark();
      }

      function syncMeta() {
        if (typeof document === "undefined" || !document.head) return;
        let meta = document.querySelector('meta[name="color-scheme"]');
        if (!meta) {
          meta = document.createElement("meta");
          meta.name = "color-scheme";
          document.head.appendChild(meta);
        }
        meta.content = override || "light dark";
      }

      function apply(root) {
        syncMeta();
        const theme = isDark() ? "dark" : "light";
        if (document.documentElement) {
          document.documentElement.setAttribute("data-gk-theme", theme);
          document.documentElement.style.colorScheme = override || "light dark";
        }
        document.querySelectorAll(".gk-root").forEach((el) => {
          el.setAttribute("data-theme", theme);
          applyAccent(el);
        });
        if (root) {
          root.setAttribute("data-theme", theme);
          applyAccent(root);
        }
        try {
          window.dispatchEvent(new CustomEvent("gk:themechange", { detail: { theme } }));
        } catch (_) {}
      }

      function set(mode, root) {
        if (mode === "dark" || mode === "light") {
          override = mode;
          try {
            window.localStorage && window.localStorage.setItem(THEME_STORAGE_KEY, mode);
          } catch (_) {}
        } else {
          override = null;
          try {
            window.localStorage && window.localStorage.removeItem(THEME_STORAGE_KEY);
          } catch (_) {}
        }
        apply(root);
        return isDark() ? "dark" : "light";
      }

      function toggle(root) {
        const target = isDark() ? "light" : "dark";
        const sys = systemIsDark() ? "dark" : "light";
        if (target === sys) {
          return set("system", root);
        }
        return set(target, root);
      }

      if (typeof window !== "undefined" && window.matchMedia) {
        const mq = window.matchMedia("(prefers-color-scheme: dark)");
        const onChange = () => {
          if (!override) {
            apply();
            const btn = document.querySelector("#gk-theme");
            if (btn) btn.innerHTML = isDark() ? ICONS.sun : ICONS.moon;
          }
        };
        if (mq.addEventListener) mq.addEventListener("change", onChange);
        else if (mq.addListener) mq.addListener(onChange);
      }

      return { isDark, apply, set, toggle };
    })();

    /* =====================================================================
     * 4. TIỆN ÍCH CHUNG
     * ===================================================================== */
    function onReady(fn) {
      if (typeof document === "undefined") return;
      if (document.readyState === "loading" || !document.body) {
        document.addEventListener("DOMContentLoaded", fn, { once: true });
      } else {
        fn();
      }
    }

    function ensureMeta() {
      if (!document.querySelector('meta[name="viewport"]')) {
        const meta = document.createElement("meta");
        meta.name = "viewport";
        meta.content = "width=device-width, initial-scale=1.0";
        document.head.appendChild(meta);
      }
      if (!document.querySelector('meta[name="color-scheme"]')) {
        const meta = document.createElement("meta");
        meta.name = "color-scheme";
        meta.content = "light dark";
        document.head.appendChild(meta);
      }
    }

    function loadFonts() {
      const href = "https://fonts.googleapis.com/css2?family=Nunito:wght@600;700;800;900&display=swap";
      if (!document.querySelector(`link[href="${href}"]`)) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        document.head.appendChild(link);
      }
    }

    function esc(str) {
      return String(str == null ? "" : str).replace(/[&<>"']/g, (ch) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[ch]);
    }

    function shuffle(arr) {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    function normAnswer(str, loose = false) {
      let s = String(str == null ? "" : str)
        .normalize("NFC")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      if (loose) {
        s = s.replace(/[.,!?;:'"“”‘’()]/g, "").replace(/\s+/g, " ").trim();
      }
      return s;
    }

    function matchAnswer(userRaw, expected, opts = {}) {
      const loose = Boolean(opts.loose);
      const u = normAnswer(userRaw, loose);
      if (!u) return false;
      const candidates = Array.isArray(expected)
        ? expected
        : String(expected)
            .split(/\s*\/\s*/)
            .filter(Boolean);
      return candidates.some((c) => normAnswer(c, loose) === u);
    }

    function formatSec(sec) {
      const val = Number(sec) || 0;
      if (val >= 60) {
        const m = Math.floor(val / 60);
        const s = (val % 60).toFixed(1).replace(/\.0$/, "");
        return `${m}p${s}s`;
      }
      return `${val.toFixed(1)}s`;
    }

    function isImeEnter(e) {
      return Boolean(e.isComposing || e.keyCode === 229);
    }

    function legacyCopy(text) {
      const previousFocus = document.activeElement;
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;inset-block-start:0;opacity:0;pointer-events:none;";
      document.body.appendChild(ta);
      ta.select();
      try {
        return document.execCommand("copy");
      } catch (_) {
        return false;
      } finally {
        ta.remove();
        if (previousFocus && typeof previousFocus.focus === "function") {
          previousFocus.focus({ preventScroll: true });
        }
      }
    }

    async function copyText(text) {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (_) {}
      }
      return legacyCopy(text);
    }

    function registerCleanup(fn) {
      if (typeof fn === "function") cleanups.push(fn);
    }

    function runCleanups() {
      TTS.stop();
      while (cleanups.length) {
        const fn = cleanups.pop();
        try {
          fn();
        } catch (_) {}
      }
    }

    function onKeydown(handler) {
      document.addEventListener("keydown", handler);
      registerCleanup(() => document.removeEventListener("keydown", handler));
    }

    function wrapReport(body) {
      const clean = String(body || "").trim();
      return [
        "Đây là kết quả làm bài của tôi",
        "---",
        clean,
        "---",
        "Bạn xem chúng ta nên làm gì tiếp theo nhỉ"
      ].join("\n");
    }

    let pendingBridgeAcks = new Map();
    let bridgeListening = false;

    function ensureBridgeListener() {
      if (bridgeListening || typeof window === "undefined" || !window.addEventListener) return;
      bridgeListening = true;
      window.addEventListener("message", (event) => {
        const data = event && event.data;
        if (!data || data.source !== "geminikit-bridge" || data.type !== "GK_SENT") return;
        const resolve = pendingBridgeAcks.get(data.id);
        if (resolve) {
          pendingBridgeAcks.delete(data.id);
          resolve(Boolean(data.ok));
        }
      });
    }

    async function sendReport(body) {
      ensureBridgeListener();
      const wrapped = wrapReport(body);
      const id = `gk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const bridgePromise = new Promise((resolve) => {
        let posted = false;
        try {
          const payload = { source: "geminikit", type: "GK_SEND_REPORT", id, text: wrapped };
          if (typeof window !== "undefined") {
            const target = window.top && window.top !== window ? window.top : window.parent !== window ? window.parent : null;
            if (target) {
              pendingBridgeAcks.set(id, resolve);
              target.postMessage(payload, "*");
              posted = true;
            }
          }
        } catch (_) {}

        if (!posted) {
          resolve(false);
          return;
        }
        setTimeout(() => {
          if (pendingBridgeAcks.has(id)) {
            pendingBridgeAcks.delete(id);
            resolve(false);
          }
        }, 900);
      });

      const [sentByBridge, copied] = await Promise.all([bridgePromise, copyText(wrapped)]);
      return { sent: sentByBridge, copied, ok: sentByBridge || copied };
    }

    function stripGloss(str) {
      return String(str == null ? "" : str).replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$1");
    }

    function escapeRegex(s) {
      return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function renderRichText(str, glossMap) {
      const raw = String(str == null ? "" : str);
      const parts = [];
      const inlineRe = /\[([^\]|]+)\|([^\]]+)\]/g;
      let last = 0;
      let m;

      const pushPlain = (chunk) => {
        if (!chunk) return;
        if (glossMap && typeof glossMap === "object") {
          const keys = Object.keys(glossMap)
            .filter((k) => k && glossMap[k])
            .sort((a, b) => b.length - a.length);
          if (keys.length) {
            const re = new RegExp(`\\b(${keys.map(escapeRegex).join("|")})\\b`, "gi");
            let subLast = 0;
            let sm;
            while ((sm = re.exec(chunk))) {
              if (sm.index > subLast) parts.push(esc(chunk.slice(subLast, sm.index)));
              const matched = sm[1];
              const foundKey = keys.find((k) => k.toLowerCase() === matched.toLowerCase());
              const meaning = foundKey ? glossMap[foundKey] : "";
              parts.push(glossSpanHtml(matched, meaning));
              subLast = sm.index + matched.length;
            }
            if (subLast < chunk.length) parts.push(esc(chunk.slice(subLast)));
            return;
          }
        }
        parts.push(esc(chunk));
      };

      while ((m = inlineRe.exec(raw))) {
        pushPlain(raw.slice(last, m.index));
        parts.push(glossSpanHtml(m[1].trim(), m[2].trim()));
        last = m.index + m[0].length;
      }
      pushPlain(raw.slice(last));
      return parts.join("");
    }

    function glossSpanHtml(word, meaning) {
      return `<span class="gk-gloss-wrap"><button type="button" class="gk-gloss-btn" data-gk-gloss="1" aria-expanded="false">${esc(word)}</button><span class="gk-gloss-pop" role="tooltip">${esc(meaning)}</span></span>`;
    }

    function bindGloss(mount) {
      const buttons = mount.querySelectorAll("[data-gk-gloss]");
      if (!buttons.length) return;

      function closeAll(except) {
        buttons.forEach((btn) => {
          if (btn === except) return;
          btn.classList.remove("is-open");
          btn.setAttribute("aria-expanded", "false");
          const pop = btn.nextElementSibling;
          if (pop) pop.classList.remove("is-open");
        });
      }

      buttons.forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const willOpen = !btn.classList.contains("is-open");
          closeAll(willOpen ? btn : null);
          btn.classList.toggle("is-open", willOpen);
          btn.setAttribute("aria-expanded", String(willOpen));
          const pop = btn.nextElementSibling;
          if (pop) pop.classList.toggle("is-open", willOpen);
          SFX.tap();
        });
      });

      const onDocClick = () => closeAll(null);
      document.addEventListener("click", onDocClick);
      registerCleanup(() => document.removeEventListener("click", onDocClick));
    }

    function looksEnglish(text) {
      const s = String(text || "").trim();
      if (!s) return false;
      return /^[A-Za-z0-9\s.,!?;:'"’\-/()]+$/.test(s);
    }

    /* =====================================================================
     * 5. ICONS (SVG tối giản, trang trí ẩn khỏi screen reader)
     * ===================================================================== */
    const ICONS = {
      soundOn: `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`,
      soundOff: `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`,
      sun: `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>`,
      moon: `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`,
      speak: `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`,
      slow: `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 15"></polyline></svg>`,
      flip: `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>`,
      copy: `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`
    };

    /* =====================================================================
     * 6. CSS HỆ THỐNG (Duolingo Tactile 3D + Adaptive Dark Mode — Zero Gradient)
     * ===================================================================== */
    function injectStyles() {
      if (document.getElementById(STYLE_ID)) return;

      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `
        :root {
          color-scheme: light dark;
        }

        .gk-visually-hidden:where(:not(:focus-within, :active)) {
          position: absolute !important;
          clip-path: inset(50%) !important;
          overflow: hidden !important;
          width: 1px !important;
          height: 1px !important;
          margin: -1px !important;
          padding: 0 !important;
          border: 0 !important;
          white-space: nowrap !important;
        }

        .gk-root {
          /* Light Theme */
          --gk-bg: #F7F8FA;
          --gk-surface: #FFFFFF;
          --gk-surface-sub: #F2F4F7;
          --gk-border: #E5E5E5;
          --gk-border-focus: #B5B5BD;
          --gk-border-lip: #D4D4D8;
          --gk-text: #1F2937;
          --gk-muted: #6B7280;

          --gk-green: #58CC02;
          --gk-green-hover: #61E002;
          --gk-green-lip: #46A302;
          --gk-green-soft: #D7FFB8;
          --gk-green-text: #3B8A00;

          --gk-red: #FF4B4B;
          --gk-red-hover: #FF5E5E;
          --gk-red-lip: #EA2B2B;
          --gk-red-soft: #FFDFE0;
          --gk-red-text: #D92323;

          --gk-blue: #1CB0F6;
          --gk-blue-hover: #2BB8FA;
          --gk-blue-lip: #1899D6;
          --gk-blue-soft: #DDF4FF;
          --gk-blue-text: #0F7FB5;

          --gk-amber: #FF9600;
          --gk-amber-lip: #CC7800;
          --gk-amber-soft: #FFF1D6;
          --gk-amber-text: #B86800;

          --gk-purple: #CE82FF;
          --gk-purple-lip: #A55CD9;
          --gk-purple-soft: #F4E6FF;
          --gk-purple-text: #8B3EC2;

          --gk-neutral: #E5E7EB;
          --gk-neutral-hover: #ECEEF2;
          --gk-neutral-lip: #C4C8CE;

          --gk-accent: #58CC02;
          --gk-accent-hover: #61E002;
          --gk-accent-lip: #46A302;
          --gk-accent-soft: #D7FFB8;
          --gk-accent-text: #3B8A00;

          --gk-track: #E5E5E5;
          --gk-highlight: rgba(255, 255, 255, 0.25);

          font-family: "Nunito", system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
          background-color: var(--gk-bg);
          color: var(--gk-text);
          min-height: 100dvh;
          width: 100%;
          margin: 0;
          padding: 0;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          align-items: center;
          transition: background-color 0.2s ease, color 0.2s ease;
          -webkit-font-smoothing: antialiased;
        }

        .gk-root *, .gk-root *::before, .gk-root *::after {
          box-sizing: border-box;
        }

        /* Dark Theme — đồng bộ màu nền Gemini Web */
        .gk-root[data-theme="dark"] {
          --gk-bg: #131314;
          --gk-surface: #1E1F20;
          --gk-surface-sub: #282A2C;
          --gk-border: #333537;
          --gk-border-focus: #5F6368;
          --gk-border-lip: #0D0E0F;
          --gk-text: #E3E3E3;
          --gk-muted: #9AA0A6;

          --gk-green: #58CC02;
          --gk-green-hover: #65DB0B;
          --gk-green-lip: #3D8F00;
          --gk-green-soft: #1B3314;
          --gk-green-text: #7AE82A;

          --gk-red: #FF4B4B;
          --gk-red-hover: #FF6161;
          --gk-red-lip: #C92323;
          --gk-red-soft: #381A1C;
          --gk-red-text: #FF7B7B;

          --gk-blue: #49C0F8;
          --gk-blue-hover: #63CBFA;
          --gk-blue-lip: #1899D6;
          --gk-blue-soft: #162B36;
          --gk-blue-text: #6AD0FF;

          --gk-amber: #FFAA2B;
          --gk-amber-lip: #C77A08;
          --gk-amber-soft: #362712;
          --gk-amber-text: #FFC266;

          --gk-purple: #CE82FF;
          --gk-purple-lip: #9649C7;
          --gk-purple-soft: #2D1F38;
          --gk-purple-text: #DCA4FF;

          --gk-neutral: #3A3D40;
          --gk-neutral-hover: #464A4E;
          --gk-neutral-lip: #252729;

          --gk-track: #2E3134;
          --gk-highlight: rgba(255, 255, 255, 0.2);
        }

        .gk-root.gk-embedded {
          min-height: 100%;
        }

        .gk-root :where(button, input, textarea, [tabindex]):focus,
        .gk-root :where(button, input, textarea, [tabindex]):focus-visible {
          outline: none;
        }

        /* Container card */
        .gk-card {
          width: 100%;
          max-width: 640px;
          margin: auto 0;
          background-color: transparent;
          padding: 20px 24px 24px;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .gk-root.gk-embedded {
          min-height: auto;
        }

        .gk-root.gk-embedded .gk-card {
          margin: 0;
        }

        .gk-main {
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 14px;
        }

        .gk-footer {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        /* Top bar */
        .gk-top {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .gk-bar {
          flex: 1;
          height: 14px;
          background-color: var(--gk-track);
          border-radius: 999px;
          overflow: hidden;
          position: relative;
        }

        .gk-fill {
          height: 100%;
          background-color: var(--gk-accent);
          border-radius: 999px;
          position: relative;
          transition: width 0.3s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .gk-fill::after {
          content: "";
          position: absolute;
          top: 3px;
          left: 8px;
          right: 8px;
          height: 3px;
          border-radius: 999px;
          background-color: var(--gk-highlight);
        }

        .gk-count {
          font-size: 14px;
          font-weight: 800;
          color: var(--gk-muted);
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }

        .gk-streak {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 10px;
          border-radius: 999px;
          background-color: var(--gk-amber-soft);
          color: var(--gk-amber-text);
          font-size: 12px;
          font-weight: 900;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }

        .gk-icon-btn {
          min-width: 36px;
          min-height: 36px;
          padding: 0 8px;
          border-radius: 12px;
          border: 2px solid var(--gk-border);
          background-color: var(--gk-surface);
          color: var(--gk-muted);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          font-family: inherit;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          flex-shrink: 0;
          box-shadow: 0 2px 0 var(--gk-border);
          transition: transform 0.08s ease, box-shadow 0.08s ease, color 0.15s ease, border-color 0.15s ease;
        }

        .gk-icon-btn:hover {
          color: var(--gk-text);
          border-color: var(--gk-border-focus);
        }

        .gk-icon-btn:active {
          transform: translateY(2px);
          box-shadow: 0 0 0 var(--gk-border);
        }

        .gk-icon-btn.is-muted {
          opacity: 0.55;
        }

        .gk-icon-btn.is-blue {
          background-color: var(--gk-blue-soft);
          border-color: var(--gk-blue);
          color: var(--gk-blue-text);
          box-shadow: 0 2px 0 var(--gk-blue-lip);
        }

        .gk-icon-btn.is-blue:active {
          box-shadow: 0 0 0 var(--gk-blue-lip);
        }

        /* Badge / Pill */
        .gk-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 12px;
          border-radius: 999px;
          background-color: var(--gk-blue-soft);
          color: var(--gk-blue-text);
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.04em;
          text-transform: uppercase;
        }

        .gk-badge.is-amber {
          background-color: var(--gk-amber-soft);
          color: var(--gk-amber-text);
        }

        .gk-badge.is-purple {
          background-color: var(--gk-purple-soft);
          color: var(--gk-purple-text);
        }

        .gk-badge.is-green {
          background-color: var(--gk-green-soft);
          color: var(--gk-green-text);
        }

        /* Prompt Box */
        .gk-prompt-wrap {
          background-color: var(--gk-surface);
          border: 2px solid var(--gk-border);
          border-radius: 20px;
          padding: 32px 24px;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
        }

        .gk-prompt {
          margin: 0;
          font-size: clamp(24px, 5.5vw, 34px);
          font-weight: 900;
          line-height: 1.3;
          color: var(--gk-text);
          word-break: break-word;
        }

        .gk-subtext {
          margin: 0;
          font-size: 15px;
          font-weight: 700;
          color: var(--gk-muted);
          line-height: 1.45;
        }

        .gk-tts-row {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-top: 4px;
        }

        /* Text Input */
        .gk-input-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }

        .gk-input {
          width: 100%;
          height: 58px;
          padding: 0 46px 0 18px;
          font-family: inherit;
          font-size: 18px;
          font-weight: 700;
          color: var(--gk-text);
          background-color: var(--gk-surface);
          border: 2px solid var(--gk-border);
          border-radius: 16px;
          outline: none;
          transition: border-color 0.15s ease, background-color 0.15s ease;
        }

        .gk-input:focus {
          border-color: var(--gk-border-focus);
        }

        .gk-input.is-ok {
          border-color: var(--gk-green);
          background-color: var(--gk-green-soft);
          color: var(--gk-green-text);
        }

        .gk-input.is-err {
          border-color: var(--gk-red);
          background-color: var(--gk-red-soft);
          color: var(--gk-red-text);
        }

        .gk-clear {
          position: absolute;
          right: 12px;
          width: 28px;
          height: 28px;
          border: none;
          border-radius: 50%;
          background-color: var(--gk-surface-sub);
          color: var(--gk-muted);
          font-size: 18px;
          font-weight: 800;
          line-height: 1;
          cursor: pointer;
          display: none;
          align-items: center;
          justify-content: center;
          padding: 0;
        }

        .gk-clear:hover {
          color: var(--gk-text);
        }

        /* Feedback Banner */
        .gk-fb {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px 16px;
          border-radius: 16px;
        }

        .gk-fb.is-ok {
          background-color: var(--gk-green-soft);
          color: var(--gk-green-text);
        }

        .gk-fb.is-err {
          background-color: var(--gk-red-soft);
          color: var(--gk-red-text);
        }

        .gk-fb-body {
          min-width: 0;
          flex: 1;
        }

        .gk-fb-title {
          font-size: 16px;
          font-weight: 900;
          line-height: 1.25;
        }

        .gk-fb-ans {
          margin-top: 3px;
          font-size: 15px;
          font-weight: 700;
          color: var(--gk-text);
          word-break: break-word;
        }

        .gk-fb-explain {
          margin-top: 4px;
          font-size: 13px;
          font-weight: 700;
          color: var(--gk-muted);
          line-height: 1.4;
        }

        .gk-fb-right {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .gk-time-pill {
          flex-shrink: 0;
          padding: 4px 10px;
          border-radius: 10px;
          background-color: var(--gk-surface);
          border: 1.5px solid var(--gk-border);
          color: var(--gk-muted);
          font-size: 12px;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
        }

        /* Duolingo 3D Tactile Buttons */
        .gk-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .gk-btn {
          flex: 1;
          min-height: 50px;
          padding: 10px 18px;
          border-radius: 16px;
          border: 2px solid transparent;
          font-family: inherit;
          font-size: 15px;
          font-weight: 900;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          user-select: none;
          -webkit-tap-highlight-color: transparent;
          transition: transform 0.08s ease, box-shadow 0.08s ease, background-color 0.15s ease, opacity 0.15s ease;
        }

        .gk-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
          box-shadow: none !important;
          transform: translateY(2px);
        }

        .gk-btn-green {
          background-color: var(--gk-accent);
          color: #FFFFFF;
          box-shadow: 0 4px 0 var(--gk-accent-lip);
        }

        .gk-btn-green:hover:not(:disabled) {
          background-color: var(--gk-accent-hover);
        }

        .gk-btn-green:active:not(:disabled) {
          transform: translateY(4px);
          box-shadow: 0 0 0 var(--gk-accent-lip);
        }

        .gk-btn-ok {
          background-color: var(--gk-green);
          color: #FFFFFF;
          box-shadow: 0 4px 0 var(--gk-green-lip);
        }

        .gk-btn-ok:hover:not(:disabled) {
          background-color: var(--gk-green-hover);
        }

        .gk-btn-ok:active:not(:disabled) {
          transform: translateY(4px);
          box-shadow: 0 0 0 var(--gk-green-lip);
        }

        .gk-btn-red {
          background-color: var(--gk-red);
          color: #FFFFFF;
          box-shadow: 0 4px 0 var(--gk-red-lip);
        }

        .gk-btn-red:hover:not(:disabled) {
          background-color: var(--gk-red-hover);
        }

        .gk-btn-red:active:not(:disabled) {
          transform: translateY(4px);
          box-shadow: 0 0 0 var(--gk-red-lip);
        }

        .gk-btn-blue {
          background-color: var(--gk-blue);
          color: #FFFFFF;
          box-shadow: 0 4px 0 var(--gk-blue-lip);
        }

        .gk-btn-blue:hover:not(:disabled) {
          background-color: var(--gk-blue-hover);
        }

        .gk-btn-blue:active:not(:disabled) {
          transform: translateY(4px);
          box-shadow: 0 0 0 var(--gk-blue-lip);
        }

        .gk-btn-neutral {
          background-color: var(--gk-neutral);
          color: var(--gk-text);
          box-shadow: 0 4px 0 var(--gk-neutral-lip);
        }

        .gk-btn-neutral:hover:not(:disabled) {
          background-color: var(--gk-neutral-hover);
        }

        .gk-btn-neutral:active:not(:disabled) {
          transform: translateY(4px);
          box-shadow: 0 0 0 var(--gk-neutral-lip);
        }

        /* ===========================================================
         * MODULE: FLASHCARD (3D Flip)
         * =========================================================== */
        .gk-fc-stage {
          perspective: 1100px;
          width: 100%;
        }

        .gk-fc-card {
          position: relative;
          display: grid;
          width: 100%;
          min-height: 230px;
          border: none;
          padding: 0;
          background: transparent;
          cursor: pointer;
          text-align: center;
          font-family: inherit;
          transform-style: preserve-3d;
          transition: transform 0.2s ease;
        }

        @media (prefers-reduced-motion: no-preference) {
          .gk-fc-card {
            transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
          }
          .gk-fc-card.is-flipped {
            transform: rotateY(180deg);
          }
        }

        .gk-fc-face {
          grid-area: 1 / 1;
          position: relative;
          min-height: 230px;
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
          background-color: var(--gk-surface);
          border: 2px solid var(--gk-border);
          border-radius: 22px;
          box-shadow: 0 5px 0 var(--gk-border-lip);
          padding: 32px 24px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 12px;
        }

        .gk-fc-back {
          transform: rotateY(180deg);
          border-color: var(--gk-accent);
          box-shadow: 0 5px 0 var(--gk-accent-lip);
        }

        @media (prefers-reduced-motion: reduce) {
          .gk-fc-card.is-flipped {
            transform: none;
          }
          .gk-fc-back {
            transform: none;
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.15s ease;
          }
          .gk-fc-card.is-flipped .gk-fc-front {
            opacity: 0;
            pointer-events: none;
          }
          .gk-fc-card.is-flipped .gk-fc-back {
            opacity: 1;
            pointer-events: auto;
          }
        }

        .gk-fc-hint {
          position: absolute;
          bottom: 14px;
          font-size: 12px;
          font-weight: 800;
          color: var(--gk-muted);
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }

        .gk-fc-ipa {
          font-size: 16px;
          font-weight: 700;
          color: var(--gk-accent-text);
        }

        .gk-fc-example {
          margin: 4px 0 0;
          padding: 10px 14px;
          border-radius: 12px;
          background-color: var(--gk-surface-sub);
          color: var(--gk-text);
          font-size: 14px;
          font-weight: 700;
          line-height: 1.45;
          max-width: 100%;
        }

        .gk-fc-controls {
          display: flex;
          justify-content: center;
          gap: 8px;
        }

        /* ===========================================================
         * MODULE: SCRAMBLE (Word Bank + Answer Tray)
         * =========================================================== */
        .gk-tray {
          min-height: 76px;
          padding: 12px;
          border-radius: 18px;
          border: 2px dashed var(--gk-border-focus);
          background-color: var(--gk-surface);
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          align-content: flex-start;
          gap: 8px;
        }

        .gk-tray.is-ok {
          border-style: solid;
          border-color: var(--gk-green);
          background-color: var(--gk-green-soft);
        }

        .gk-tray.is-err {
          border-style: solid;
          border-color: var(--gk-red);
          background-color: var(--gk-red-soft);
        }

        .gk-tray-placeholder {
          width: 100%;
          text-align: center;
          font-size: 14px;
          font-weight: 700;
          color: var(--gk-muted);
          padding: 12px 0;
        }

        .gk-bank {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 8px;
          padding: 6px 0;
        }

        .gk-chip {
          min-height: 44px;
          padding: 8px 16px;
          border-radius: 14px;
          border: 2px solid var(--gk-border);
          background-color: var(--gk-surface);
          color: var(--gk-text);
          font-family: inherit;
          font-size: 16px;
          font-weight: 800;
          cursor: pointer;
          box-shadow: 0 3px 0 var(--gk-border-lip);
          user-select: none;
          transition: transform 0.08s ease, box-shadow 0.08s ease, border-color 0.15s ease, background-color 0.15s ease;
        }

        .gk-chip:hover:not(:disabled) {
          border-color: var(--gk-accent);
        }

        .gk-chip:active:not(:disabled) {
          transform: translateY(3px);
          box-shadow: 0 0 0 var(--gk-border-lip);
        }

        .gk-chip.is-used {
          background-color: var(--gk-surface-sub);
          border-color: var(--gk-border);
          color: transparent;
          box-shadow: none;
          cursor: default;
          pointer-events: none;
        }

        .gk-chip.is-selected {
          background-color: var(--gk-accent-soft);
          border-color: var(--gk-accent);
          color: var(--gk-accent-text);
          box-shadow: 0 3px 0 var(--gk-accent-lip);
        }

        .gk-chip.is-ok {
          background-color: var(--gk-green-soft);
          border-color: var(--gk-green);
          color: var(--gk-green-text);
          box-shadow: 0 3px 0 var(--gk-green-lip);
        }

        .gk-chip.is-err {
          background-color: var(--gk-red-soft);
          border-color: var(--gk-red);
          color: var(--gk-red-text);
          box-shadow: 0 3px 0 var(--gk-red-lip);
        }

        /* ===========================================================
         * MODULE: MATCH (Duolingo 2-Column Pair Grid)
         * =========================================================== */
        .gk-match-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }

        .gk-match-col {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .gk-tile {
          width: 100%;
          min-height: 58px;
          padding: 12px 14px;
          border-radius: 16px;
          border: 2px solid var(--gk-border);
          background-color: var(--gk-surface);
          color: var(--gk-text);
          font-family: inherit;
          font-size: 16px;
          font-weight: 800;
          line-height: 1.3;
          text-align: center;
          cursor: pointer;
          box-shadow: 0 3px 0 var(--gk-border-lip);
          transition: transform 0.08s ease, box-shadow 0.08s ease, border-color 0.15s ease, background-color 0.15s ease, opacity 0.2s ease;
          word-break: break-word;
        }

        .gk-tile:hover:not(:disabled) {
          border-color: var(--gk-border-focus);
          background-color: var(--gk-surface-sub);
        }

        .gk-tile:active:not(:disabled) {
          transform: translateY(3px);
          box-shadow: 0 0 0 var(--gk-border-lip);
        }

        .gk-tile.is-selected {
          background-color: var(--gk-accent-soft);
          border-color: var(--gk-accent);
          color: var(--gk-accent-text);
          box-shadow: 0 3px 0 var(--gk-accent-lip);
        }

        .gk-tile.is-matched {
          background-color: var(--gk-green-soft);
          border-color: var(--gk-green);
          color: var(--gk-green-text);
          box-shadow: none;
          opacity: 0.42;
          cursor: default;
          transform: translateY(2px);
        }

        .gk-tile.is-wrong {
          background-color: var(--gk-red-soft);
          border-color: var(--gk-red);
          color: var(--gk-red-text);
          box-shadow: 0 3px 0 var(--gk-red-lip);
        }

        @media (prefers-reduced-motion: no-preference) {
          .gk-tile.is-wrong {
            animation: gk-shake 0.34s ease;
          }
        }

        @keyframes gk-shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          45% { transform: translateX(6px); }
          70% { transform: translateX(-4px); }
        }

        /* ===========================================================
         * MODULE: QUIZ (Multiple Choice 4 Options)
         * =========================================================== */
        .gk-options {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .gk-opt {
          width: 100%;
          min-height: 54px;
          padding: 12px 16px;
          border-radius: 16px;
          border: 2px solid var(--gk-border);
          background-color: var(--gk-surface);
          color: var(--gk-text);
          font-family: inherit;
          font-size: 16px;
          font-weight: 800;
          text-align: left;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 12px;
          box-shadow: 0 3px 0 var(--gk-border-lip);
          transition: transform 0.08s ease, box-shadow 0.08s ease, border-color 0.15s ease, background-color 0.15s ease;
        }

        .gk-opt:hover:not(:disabled) {
          border-color: var(--gk-border-focus);
          background-color: var(--gk-surface-sub);
        }

        .gk-opt:active:not(:disabled) {
          transform: translateY(3px);
          box-shadow: 0 0 0 var(--gk-border-lip);
        }

        .gk-opt-key {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: 2px solid var(--gk-border);
          color: var(--gk-muted);
          font-size: 13px;
          font-weight: 900;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .gk-opt-text {
          flex: 1;
          line-height: 1.35;
          word-break: break-word;
        }

        .gk-opt.is-selected {
          background-color: var(--gk-accent-soft);
          border-color: var(--gk-accent);
          color: var(--gk-accent-text);
          box-shadow: 0 3px 0 var(--gk-accent-lip);
        }

        .gk-opt.is-selected .gk-opt-key {
          border-color: var(--gk-accent);
          color: var(--gk-accent-text);
        }

        .gk-opt.is-ok {
          background-color: var(--gk-green-soft);
          border-color: var(--gk-green);
          color: var(--gk-green-text);
          box-shadow: 0 3px 0 var(--gk-green-lip);
        }

        .gk-opt.is-ok .gk-opt-key {
          border-color: var(--gk-green);
          background-color: var(--gk-green);
          color: #FFFFFF;
        }

        .gk-opt.is-err {
          background-color: var(--gk-red-soft);
          border-color: var(--gk-red);
          color: var(--gk-red-text);
          box-shadow: 0 3px 0 var(--gk-red-lip);
        }

        .gk-opt.is-err .gk-opt-key {
          border-color: var(--gk-red);
          background-color: var(--gk-red);
          color: #FFFFFF;
        }

        /* ===========================================================
         * MODULE: FILL-IN-THE-BLANK
         * =========================================================== */
        .gk-sentence {
          margin: 0;
          font-size: clamp(20px, 4.5vw, 26px);
          font-weight: 800;
          line-height: 1.55;
          color: var(--gk-text);
          word-break: break-word;
        }

        .gk-blank {
          display: inline-block;
          min-width: 84px;
          padding: 2px 12px;
          margin: 0 4px;
          border-radius: 10px;
          border-bottom: 3px solid var(--gk-accent);
          background-color: var(--gk-accent-soft);
          color: var(--gk-accent-text);
          font-weight: 900;
          text-align: center;
          vertical-align: baseline;
        }

        .gk-blank.is-empty {
          color: var(--gk-muted);
          border-bottom-color: var(--gk-border-focus);
          background-color: var(--gk-surface-sub);
        }

        .gk-blank.is-ok {
          border-bottom-color: var(--gk-green);
          background-color: var(--gk-green-soft);
          color: var(--gk-green-text);
        }

        .gk-blank.is-err {
          border-bottom-color: var(--gk-red);
          background-color: var(--gk-red-soft);
          color: var(--gk-red-text);
        }

        /* ===========================================================
         * MODULE: TIMER (Countdown)
         * =========================================================== */
        .gk-timer-title {
          margin: 0;
          font-size: clamp(18px, 4vw, 22px);
          font-weight: 800;
          color: var(--gk-muted);
          line-height: 1.35;
        }

        .gk-timer-clock {
          font-size: clamp(52px, 14vw, 80px);
          font-weight: 900;
          line-height: 1.05;
          letter-spacing: 0.02em;
          font-variant-numeric: tabular-nums;
          color: var(--gk-text);
          padding: 8px 0;
        }

        .gk-timer-clock.is-warn {
          color: var(--gk-amber-text);
        }

        .gk-timer-clock.is-done {
          color: var(--gk-red-text);
        }

        .gk-timer-task {
          margin: 4px 0 0;
          padding: 12px 16px;
          border-radius: 14px;
          background-color: var(--gk-surface-sub);
          color: var(--gk-text);
          font-size: 15px;
          font-weight: 700;
          line-height: 1.5;
          max-width: 100%;
          text-align: left;
        }

        /* ===========================================================
         * MODULE: CHECKLIST & SHORT-ANSWER
         * =========================================================== */
        .gk-section-title {
          margin: 0;
          font-size: clamp(19px, 4.2vw, 24px);
          font-weight: 900;
          color: var(--gk-text);
          line-height: 1.3;
        }

        .gk-checklist {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .gk-check-item {
          width: 100%;
          min-height: 54px;
          padding: 13px 16px;
          border-radius: 16px;
          border: 2px solid var(--gk-border);
          background-color: var(--gk-surface);
          color: var(--gk-text);
          font-family: inherit;
          text-align: left;
          cursor: pointer;
          display: flex;
          align-items: flex-start;
          gap: 12px;
          box-shadow: 0 3px 0 var(--gk-border-lip);
          transition: transform 0.08s ease, box-shadow 0.08s ease, border-color 0.15s ease, background-color 0.15s ease;
        }

        .gk-check-item:hover {
          border-color: var(--gk-border-focus);
          background-color: var(--gk-surface-sub);
        }

        .gk-check-item:active {
          transform: translateY(3px);
          box-shadow: 0 0 0 var(--gk-border-lip);
        }

        .gk-check-item.is-checked {
          background-color: var(--gk-accent-soft);
          border-color: var(--gk-accent);
          box-shadow: 0 3px 0 var(--gk-accent-lip);
        }

        .gk-check-item.is-checked:active {
          box-shadow: 0 0 0 var(--gk-accent-lip);
        }

        .gk-check-box {
          width: 26px;
          height: 26px;
          border-radius: 8px;
          border: 2px solid var(--gk-border-focus);
          background-color: var(--gk-surface);
          color: #FFFFFF;
          font-size: 15px;
          font-weight: 900;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          margin-top: 1px;
          transition: background-color 0.15s ease, border-color 0.15s ease;
        }

        .gk-check-item.is-checked .gk-check-box {
          background-color: var(--gk-accent);
          border-color: var(--gk-accent);
        }

        .gk-check-body {
          display: flex;
          flex-direction: column;
          gap: 3px;
          min-width: 0;
          flex: 1;
        }

        .gk-check-text {
          font-size: 16px;
          font-weight: 800;
          line-height: 1.35;
          color: var(--gk-text);
          word-break: break-word;
        }

        .gk-check-item.is-checked .gk-check-text {
          color: var(--gk-accent-text);
        }

        .gk-check-note {
          font-size: 13px;
          font-weight: 700;
          color: var(--gk-muted);
          line-height: 1.4;
        }

        .gk-sa-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .gk-sa-card {
          background-color: var(--gk-surface);
          border: 2px solid var(--gk-border);
          border-radius: 18px;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .gk-sa-label {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          cursor: pointer;
        }

        .gk-sa-num {
          width: 26px;
          height: 26px;
          border-radius: 8px;
          background-color: var(--gk-surface-sub);
          border: 2px solid var(--gk-border);
          color: var(--gk-muted);
          font-size: 13px;
          font-weight: 900;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          margin-top: 1px;
        }

        .gk-sa-card.is-filled .gk-sa-num {
          background-color: var(--gk-accent);
          border-color: var(--gk-accent);
          color: #FFFFFF;
        }

        .gk-sa-q {
          font-size: 16px;
          font-weight: 800;
          line-height: 1.4;
          color: var(--gk-text);
          word-break: break-word;
        }

        .gk-sa-hint {
          font-size: 13px;
          font-weight: 700;
          color: var(--gk-muted);
          line-height: 1.4;
        }

        .gk-textarea {
          width: 100%;
          padding: 12px 14px;
          font-family: inherit;
          font-size: 15px;
          font-weight: 700;
          line-height: 1.5;
          color: var(--gk-text);
          background-color: var(--gk-surface-sub);
          border: 2px solid var(--gk-border);
          border-radius: 14px;
          outline: none;
          resize: vertical;
          min-height: 68px;
          transition: border-color 0.15s ease, background-color 0.15s ease;
        }

        .gk-textarea:focus {
          border-color: var(--gk-border-focus);
          background-color: var(--gk-surface);
        }

        /* ===========================================================
         * MODULE: FIX (Spot & Fix Error in Sentence)
         * =========================================================== */
        .gk-fix-sentence {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          align-items: baseline;
          gap: 8px 6px;
          line-height: 1.5;
        }

        .gk-fix-unit {
          display: inline-flex;
          align-items: baseline;
        }

        .gk-fix-word {
          padding: 6px 12px;
          border-radius: 12px;
          border: 2px solid transparent;
          background-color: var(--gk-surface-sub);
          color: var(--gk-text);
          font-family: inherit;
          font-size: clamp(18px, 4.2vw, 22px);
          font-weight: 800;
          cursor: pointer;
          transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.08s ease;
        }

        .gk-fix-word:hover:not(:disabled) {
          border-color: var(--gk-border-focus);
        }

        .gk-fix-word:active:not(:disabled) {
          transform: translateY(2px);
        }

        .gk-fix-word.is-selected {
          background-color: var(--gk-accent-soft);
          border-color: var(--gk-accent);
          color: var(--gk-accent-text);
        }

        .gk-fix-word.is-ok {
          background-color: var(--gk-green-soft);
          border-color: var(--gk-green);
          color: var(--gk-green-text);
        }

        .gk-fix-word.is-err {
          background-color: var(--gk-red-soft);
          border-color: var(--gk-red);
          color: var(--gk-red-text);
          text-decoration: line-through;
        }

        .gk-fix-punct {
          font-size: clamp(18px, 4.2vw, 22px);
          font-weight: 800;
          color: var(--gk-text);
          margin-left: 2px;
        }

        /* ===========================================================
         * INLINE GLOSS (Tap-to-peek word meaning)
         * =========================================================== */
        .gk-gloss-wrap {
          position: relative;
          display: inline;
        }

        .gk-gloss-btn {
          display: inline;
          padding: 0 1px 1px;
          margin: 0;
          border: none;
          border-bottom: 2.5px dotted var(--gk-border-focus);
          border-radius: 2px;
          background: transparent;
          color: inherit;
          font: inherit;
          line-height: inherit;
          cursor: pointer;
          transition: color 0.14s ease, border-color 0.14s ease;
        }

        .gk-gloss-btn:hover,
        .gk-gloss-btn.is-open {
          color: var(--gk-accent-text);
          border-bottom-color: var(--gk-accent);
        }

        .gk-gloss-pop {
          position: absolute;
          left: 50%;
          bottom: calc(100% + 10px);
          transform: translateX(-50%) translateY(4px);
          width: max-content;
          max-width: 240px;
          padding: 7px 12px;
          border-radius: 12px;
          border: 2px solid var(--gk-border);
          background-color: var(--gk-surface);
          color: var(--gk-text);
          font-size: 14px;
          font-weight: 800;
          line-height: 1.35;
          text-align: center;
          white-space: normal;
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
          opacity: 0;
          pointer-events: none;
          z-index: 40;
          transition: opacity 0.15s ease, transform 0.15s ease;
        }

        .gk-gloss-pop::after {
          content: "";
          position: absolute;
          top: 100%;
          left: 50%;
          transform: translateX(-50%);
          border: 6px solid transparent;
          border-top-color: var(--gk-border);
        }

        .gk-gloss-pop.is-open {
          opacity: 1;
          transform: translateX(-50%) translateY(0);
        }

        /* ===========================================================
         * PACK (Multi-App Lesson Tabs)
         * =========================================================== */
        .gk-pack-shell {
          width: 100%;
          max-width: 640px;
          margin: auto 0;
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .gk-pack-nav {
          width: 100%;
          padding: 16px 24px 0;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
        }

        .gk-pack-tab {
          min-height: 36px;
          padding: 6px 14px;
          border-radius: 12px;
          border: 2px solid var(--gk-border);
          background-color: var(--gk-surface);
          color: var(--gk-muted);
          font-family: inherit;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
          box-shadow: 0 2px 0 var(--gk-border);
          transition: transform 0.08s ease, box-shadow 0.08s ease, border-color 0.15s ease, color 0.15s ease;
        }

        .gk-pack-tab:hover {
          color: var(--gk-text);
          border-color: var(--gk-border-focus);
        }

        .gk-pack-tab.is-active {
          background-color: var(--gk-accent-soft);
          border-color: var(--gk-accent);
          color: var(--gk-accent-text);
          box-shadow: 0 2px 0 var(--gk-accent-lip);
        }

        .gk-pack-tab.is-done:not(.is-active) {
          background-color: var(--gk-green-soft);
          border-color: var(--gk-green);
          color: var(--gk-green-text);
          box-shadow: 0 2px 0 var(--gk-green-lip);
        }

        .gk-pack-summary-pre {
          margin: 4px 0 0;
          font-family: inherit;
          font-size: 13px;
          font-weight: 600;
          color: var(--gk-muted);
          white-space: pre-wrap;
          word-break: break-word;
          line-height: 1.5;
        }

        .gk-pack-stage {
          width: 100%;
          display: flex;
          justify-content: center;
        }

        /* ===========================================================
         * REPORT SCREEN
         * =========================================================== */
        .gk-stats {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
        }

        .gk-stat {
          background-color: var(--gk-surface-sub);
          border: 2px solid var(--gk-border);
          border-radius: 16px;
          padding: 12px 8px;
          text-align: center;
        }

        .gk-stat-val {
          font-size: 20px;
          font-weight: 900;
          font-variant-numeric: tabular-nums;
          line-height: 1.2;
        }

        .gk-stat-val.is-green { color: var(--gk-green-text); }
        .gk-stat-val.is-blue { color: var(--gk-blue-text); }
        .gk-stat-val.is-amber { color: var(--gk-amber-text); }

        .gk-stat-lbl {
          margin-top: 4px;
          font-size: 11px;
          font-weight: 800;
          color: var(--gk-muted);
          text-transform: uppercase;
          letter-spacing: 0.03em;
        }

        .gk-list {
          max-height: min(400px, calc(100dvh - 280px));
          min-height: 140px;
          overflow-y: auto;
          border: 2px solid var(--gk-border);
          border-radius: 16px;
          background-color: var(--gk-surface);
        }

        .gk-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 12px 14px;
          border-bottom: 1.5px solid var(--gk-border);
        }

        .gk-row:last-child {
          border-bottom: none;
        }

        .gk-row-left {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          min-width: 0;
          flex: 1;
        }

        .gk-dot {
          width: 24px;
          height: 24px;
          border-radius: 8px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 13px;
          font-weight: 900;
          flex-shrink: 0;
          margin-top: 1px;
        }

        .gk-dot.is-ok {
          background-color: var(--gk-green-soft);
          color: var(--gk-green-text);
        }

        .gk-dot.is-err {
          background-color: var(--gk-red-soft);
          color: var(--gk-red-text);
        }

        .gk-row-info {
          min-width: 0;
          flex: 1;
        }

        .gk-row-prompt {
          font-size: 15px;
          font-weight: 800;
          color: var(--gk-text);
          word-break: break-word;
        }

        .gk-row-sub {
          margin-top: 2px;
          font-size: 13px;
          font-weight: 600;
          color: var(--gk-muted);
          word-break: break-word;
        }

        .gk-row-sub strong {
          color: var(--gk-text);
        }

        .gk-error {
          padding: 16px;
          border-radius: 16px;
          background-color: var(--gk-red-soft);
          color: var(--gk-red-text);
          font-weight: 800;
          text-align: center;
        }

        @media (max-width: 520px) {
          .gk-card {
            padding: 14px 16px 18px;
          }
          .gk-prompt-wrap {
            padding: 24px 16px;
          }
          .gk-actions {
            flex-wrap: wrap;
          }
          .gk-btn {
            min-width: 120px;
          }
        }
      `;
      document.head.appendChild(style);
    }

    /* =====================================================================
     * 7. MOUNT & GIAO DIỆN DÙNG CHUNG (TopBar, Report, Error)
     * ===================================================================== */
    function getMount(opts = {}) {
      ensureMeta();
      loadFonts();
      injectStyles();
      runCleanups();

      let mount = opts.target
        ? typeof opts.target === "string"
          ? document.querySelector(opts.target)
          : opts.target
        : null;

      const isEmbedded = Boolean(mount);

      if (!mount) {
        document.body.style.margin = "0";
        mount = document.getElementById("gk-root") || document.getElementById("ek-root");
        if (!mount) {
          mount = document.createElement("div");
          mount.id = "gk-root";
          document.body.appendChild(mount);
        }
      }

      mount.className = isEmbedded ? "gk-root gk-embedded" : "gk-root";
      if (opts.theme === "dark" || opts.theme === "light") {
        Theme.set(opts.theme, mount);
      } else {
        Theme.apply(mount);
      }
      return mount;
    }

    function renderError(mount, message) {
      mount.innerHTML = `<div class="gk-card"><div class="gk-main"><div class="gk-error" role="alert">${esc(message)}</div></div></div>`;
    }

    function topBarHtml(progressPct, countText, extraHtml = "") {
      const clamped = Math.max(0, Math.min(100, Number(progressPct) || 0));
      return `
        <header class="gk-top">
          <div class="gk-bar" role="progressbar" aria-valuenow="${clamped}" aria-valuemin="0" aria-valuemax="100" aria-label="Tiến độ bài học">
            <div class="gk-fill" style="width:${clamped}%"></div>
          </div>
          ${extraHtml}
          ${countText ? `<span class="gk-count">${esc(countText)}</span>` : ""}
        </header>
      `;
    }

    function bindTopBar() {}

    function ttsButtonsHtml(text, lang) {
      if (!TTS.supported() || !text) return "";
      const safeText = esc(text);
      const safeLang = esc(lang || config.ttsLang || "en-US");
      return `
        <div class="gk-tts-row">
          <button type="button" class="gk-icon-btn is-blue" data-gk-speak="${safeText}" data-gk-lang="${safeLang}" aria-label="Nghe phát âm">
            ${ICONS.speak}
          </button>
          <button type="button" class="gk-icon-btn" data-gk-speak="${safeText}" data-gk-lang="${safeLang}" data-gk-slow="1" aria-label="Nghe đọc chậm">
            ${ICONS.slow}<span>0.7x</span>
          </button>
        </div>
      `;
    }

    function bindTtsButtons(mount) {
      mount.querySelectorAll("[data-gk-speak]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          TTS.speak(btn.getAttribute("data-gk-speak"), {
            lang: btn.getAttribute("data-gk-lang") || config.ttsLang,
            slow: btn.getAttribute("data-gk-slow") === "1"
          });
        });
      });
    }

    /**
     * Màn hình tổng kết dùng chung cho mọi module
     */
    function renderReport(mount, cfg) {
      const {
        title = "Kết quả",
        stats = [],
        rows = [],
        reportText = "",
        onRetry,
        onRetryWrong,
        retryLabel = "Làm lại",
        retryWrongLabel = "Ôn câu sai",
        pack = null
      } = cfg;

      if (pack && typeof pack.onResult === "function") {
        pack.onResult({
          reportText,
          summary: stats[0] ? `${stats[0].value}${stats[0].label ? ` (${stats[0].label})` : ""}` : ""
        });
      }

      const statsHtml = stats
        .map(
          (s) => `
            <div class="gk-stat">
              <div class="gk-stat-val ${s.cls || ""}">${esc(s.value)}</div>
              <div class="gk-stat-lbl">${esc(s.label)}</div>
            </div>
          `
        )
        .join("");

      const rowsHtml = rows
        .map(
          (r) => `
            <div class="gk-row">
              <div class="gk-row-left">
                <span class="gk-dot ${r.ok ? "is-ok" : "is-err"}" aria-hidden="true">${r.ok ? "✓" : "✗"}</span>
                <div class="gk-row-info">
                  <div class="gk-row-prompt">${esc(r.prompt)}</div>
                  <div class="gk-row-sub">${r.subHtml || ""}</div>
                </div>
              </div>
              ${r.pill ? `<span class="gk-time-pill">${esc(r.pill)}</span>` : ""}
            </div>
          `
        )
        .join("");

      const hasWrongBtn = typeof onRetryWrong === "function";

      const footerActionsHtml = pack
        ? `
            <button id="gk-retry" class="gk-btn gk-btn-neutral" type="button">${esc(retryLabel)}</button>
            ${hasWrongBtn ? `<button id="gk-retry-wrong" class="gk-btn gk-btn-blue" type="button">${esc(retryWrongLabel)}</button>` : ""}
            <button id="gk-pack-next" class="gk-btn gk-btn-green" type="button">${pack.isLast ? "Tổng kết" : "Tiếp tục"}</button>
          `
        : `
            <button id="gk-retry" class="gk-btn gk-btn-neutral" type="button">${esc(retryLabel)}</button>
            ${hasWrongBtn ? `<button id="gk-retry-wrong" class="gk-btn gk-btn-blue" type="button">${esc(retryWrongLabel)}</button>` : ""}
            <button id="gk-copy" class="gk-btn gk-btn-green" type="button">Gửi nó cho Gemini</button>
          `;

      mount.innerHTML = `
        <div class="gk-card">
          ${topBarHtml(100, title)}

          <main class="gk-main">
            <div class="gk-stats">${statsHtml}</div>
            <div class="gk-list" role="region" aria-label="Chi tiết kết quả">${rowsHtml}</div>
          </main>

          <footer class="gk-footer">
            <div class="gk-actions">${footerActionsHtml}</div>
            <span id="gk-copy-status" class="gk-visually-hidden" role="status"></span>
          </footer>
        </div>
      `;

      bindTopBar(mount);

      const copyBtn = mount.querySelector("#gk-copy");
      const copyStatus = mount.querySelector("#gk-copy-status");
      let copyTimer = null;
      let sending = false;

      if (copyBtn) {
        copyBtn.addEventListener("click", async () => {
          if (sending) return;
          sending = true;
          SFX.tap();
          clearTimeout(copyTimer);
          copyBtn.textContent = "Đang gửi...";
          const res = await sendReport(reportText);
          const label = res.sent ? "Đã gửi!" : res.copied ? "Đã chép!" : "Lỗi gửi";
          copyBtn.textContent = label;
          if (copyStatus) copyStatus.textContent = label;
          copyTimer = setTimeout(() => {
            copyBtn.textContent = "Gửi nó cho Gemini";
            if (copyStatus) copyStatus.textContent = "";
            sending = false;
          }, 1600);
        });
      }

      if (pack) {
        const nextBtn = mount.querySelector("#gk-pack-next");
        if (nextBtn) {
          nextBtn.addEventListener("click", () => {
            SFX.tap();
            if (pack.isLast) pack.onFinish();
            else pack.onNext();
          });
        }
      }

      if (hasWrongBtn) {
        const rwBtn = mount.querySelector("#gk-retry-wrong");
        if (rwBtn) {
          rwBtn.addEventListener("click", () => {
            SFX.tap();
            onRetryWrong();
          });
        }
      }

      const retryBtn = mount.querySelector("#gk-retry");
      if (retryBtn && typeof onRetry === "function") {
        retryBtn.addEventListener("click", () => {
          SFX.tap();
          onRetry();
        });
      }
    }

    return {
      SFX,
      TTS,
      Theme,
      ICONS,
      setConfig,
      onReady,
      esc,
      shuffle,
      normAnswer,
      matchAnswer,
      formatSec,
      isImeEnter,
      copyText,
      wrapReport,
      sendReport,
      stripGloss,
      renderRichText,
      bindGloss,
      looksEnglish,
      registerCleanup,
      onKeydown,
      getMount,
      renderError,
      topBarHtml,
      bindTopBar,
      ttsButtonsHtml,
      bindTtsButtons,
      renderReport
    };
  })();

  /* ==================== src/modules/vocab.js ==================== */
  /**
   * Module 1: GeminiKit.vocab — Trả bài từ vựng (EN ↔ VI, gõ đáp án, phát âm, chấm thời gian)
   */
  const runVocab = (() => {
    function normalizeItems(rawList) {
      if (!Array.isArray(rawList)) return [];
      const out = [];
      rawList.forEach((item) => {
        if (Array.isArray(item) && item.length >= 2) {
          out.push({
            word: String(item[0]).trim(),
            meaning: String(item[1]).trim(),
            ipa: item[2] ? String(item[2]).trim() : "",
            accept: null
          });
        } else if (item && typeof item === "object") {
          const word = String(item.word || item.en || item.front || "").trim();
          const meaning = String(item.meaning || item.vi || item.back || "").trim();
          if (word && meaning) {
            out.push({
              word,
              meaning,
              ipa: item.ipa || item.phonetic ? String(item.ipa || item.phonetic).trim() : "",
              accept: Array.isArray(item.accept) ? item.accept : null
            });
          }
        }
      });
      return out;
    }

    return function vocab(vocabList, opts = {}) {
      GKCore.onReady(() => {
        const mount = GKCore.getMount(opts);
        const validList = normalizeItems(vocabList);

        if (!validList.length) {
          GKCore.renderError(mount, "Danh sách từ vựng trống hoặc sai định dạng.");
          return;
        }

        const dirMode = opts.dir || "mix"; // "mix" | "en-vi" | "vi-en"
        const shouldShuffle = opts.shuffle !== false;
        const ttsLang = opts.lang || "en-US";
        const loose = opts.loose !== false;

        let activeItems = validList;
        let queue = [];
        let idx = 0;
        let results = [];
        let checked = null;
        let streak = 0;
        let qStart = 0;

        function buildQueue(items) {
          const mapped = [];
          items.forEach((item) => {
            const enToVi = {
              item,
              dir: "EN → VI",
              prompt: item.word,
              answer: item.meaning,
              accept: item.accept || item.meaning,
              ipa: item.ipa,
              speakText: item.word,
              speakOnPrompt: true
            };
            const viToEn = {
              item,
              dir: "VI → EN",
              prompt: item.meaning,
              answer: item.word,
              accept: item.accept || item.word,
              ipa: item.ipa,
              speakText: item.word,
              speakOnPrompt: false
            };

            if (dirMode === "en-vi") {
              mapped.push(enToVi);
            } else if (dirMode === "vi-en") {
              mapped.push(viToEn);
            } else {
              // Mặc định: 2 câu hỏi cho mỗi từ (1 mặt trước EN→VI, 1 mặt sau VI→EN)
              mapped.push(enToVi, viToEn);
            }
          });

          if (!shouldShuffle) return mapped;
          const mixed = GKCore.shuffle(mapped);
          // Tránh 2 mặt của cùng 1 từ đứng liền kề nhau khi có từ 2 từ trở lên
          for (let i = 1; i < mixed.length; i++) {
            if (mixed[i].item === mixed[i - 1].item) {
              const swapIdx = mixed.findIndex((q, j) => j > i && q.item !== mixed[i - 1].item);
              if (swapIdx !== -1) {
                [mixed[i], mixed[swapIdx]] = [mixed[swapIdx], mixed[i]];
              }
            }
          }
          return mixed;
        }

        function start(items) {
          activeItems = items;
          queue = buildQueue(items);
          idx = 0;
          results = [];
          checked = null;
          streak = 0;
          qStart = performance.now();
          renderQuestion();
        }

        function checkAnswer(rawVal) {
          if (checked) return;
          const q = queue[idx];
          const userAns = String(rawVal || "").trim();
          const timeSec = Math.max(0.1, Number(((performance.now() - qStart) / 1000).toFixed(1)));
          const ok = GKCore.matchAnswer(userAns, q.accept, { loose });

          streak = ok ? streak + 1 : 0;
          checked = { ok, userAns, timeSec };
          results.push({
            item: q.item,
            prompt: q.prompt,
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

          const inputCls = checked
            ? checked.ok
              ? "gk-input is-ok"
              : "gk-input is-err"
            : "gk-input";
          const btnCls = !checked
            ? "gk-btn gk-btn-green"
            : checked.ok
              ? "gk-btn gk-btn-green"
              : "gk-btn gk-btn-red";
          const btnText = !checked ? "Kiểm tra" : idx === total - 1 ? "Kết quả" : "Tiếp tục";
          const streakHtml = streak >= 2 ? `<span class="gk-streak">🔥 ${streak}</span>` : "";

          const fbHtml = checked
            ? `
              <div class="gk-fb ${checked.ok ? "is-ok" : "is-err"}" role="status">
                <div class="gk-fb-body">
                  <div class="gk-fb-title">${checked.ok ? "Chính xác!" : "Chưa đúng"}</div>
                  ${checked.ok ? "" : `<div class="gk-fb-ans">${GKCore.esc(q.answer)}</div>`}
                </div>
              </div>
            `
            : "";

          mount.innerHTML = `
            <div class="gk-card">
              ${GKCore.topBarHtml(pct, `${idx + 1}/${total}`, streakHtml)}

              <main class="gk-main">
                <div class="gk-prompt-wrap">
                  <h1 class="gk-prompt"${q.speakOnPrompt ? ` lang="en"` : ""}>${GKCore.esc(q.prompt)}</h1>
                  ${q.speakOnPrompt && q.ipa ? `<div class="gk-fc-ipa">${GKCore.esc(q.ipa)}</div>` : ""}
                </div>

                <div class="gk-input-wrap">
                  <label for="gk-vocab-input" class="gk-visually-hidden">Nhập đáp án của bạn</label>
                  <input
                    id="gk-vocab-input"
                    class="${inputCls}"
                    type="text"
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                    value="${checked ? GKCore.esc(checked.userAns) : ""}"
                    ${checked ? "disabled" : ""}
                  />
                  <button id="gk-clear" class="gk-clear" type="button" aria-label="Xóa chữ đang gõ">×</button>
                </div>
              </main>

              <footer class="gk-footer">
                ${fbHtml}
                <div class="gk-actions">
                  <button id="gk-primary" class="${btnCls}" type="button" ${!checked ? "disabled" : ""}>
                    ${btnText}
                  </button>
                </div>
              </footer>
            </div>
          `;

          GKCore.bindTopBar(mount);

          const input = mount.querySelector("#gk-vocab-input");
          const clearBtn = mount.querySelector("#gk-clear");
          const primaryBtn = mount.querySelector("#gk-primary");

          if (!checked) {
            const syncInput = () => {
              const hasText = input.value.trim().length > 0;
              clearBtn.style.display = input.value.length > 0 ? "flex" : "none";
              primaryBtn.disabled = !hasText;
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

        function showReport() {
          const total = results.length;
          const okCount = results.filter((r) => r.ok).length;
          const acc = Math.round((okCount / total) * 100);
          const totalSec = results.reduce((sum, r) => sum + r.timeSec, 0);
          const avgSec = totalSec / total;
          const wrongItems = [...new Set(results.filter((r) => !r.ok).map((r) => r.item))];

          const reportText = [
            `[GeminiKit · Vocab] ${okCount}/${total} (${acc}%) | Tổng: ${GKCore.formatSec(totalSec)} | TB: ${GKCore.formatSec(avgSec)}/câu`,
            ...results.map((r) =>
              r.ok
                ? `✓ ${r.prompt} → ${r.userAns} (${GKCore.formatSec(r.timeSec)})`
                : `✗ ${r.prompt} → ${r.userAns || "(trống)"} | Đáp án: ${r.answer} (${GKCore.formatSec(r.timeSec)})`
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
              subHtml: `<strong>${GKCore.esc(r.userAns || "—")}</strong>${r.ok ? "" : ` · Đáp án: <strong>${GKCore.esc(r.answer)}</strong>`}`,
              pill: GKCore.formatSec(r.timeSec)
            })),
            reportText,
            onRetry: () => start(validList),
            onRetryWrong: wrongItems.length ? () => start(wrongItems) : null,
            retryWrongLabel: `Ôn ${wrongItems.length} từ sai`,
            pack: opts._pack
          });
        }

        GKCore.onKeydown((e) => {
          if (e.key !== "Enter" || idx >= queue.length) return;
          if (GKCore.isImeEnter(e)) return;
          if (!checked) {
            const input = mount.querySelector("#gk-vocab-input");
            if (input && input.value.trim().length > 0) {
              e.preventDefault();
              checkAnswer(input.value);
            }
          } else {
            e.preventDefault();
            nextQuestion();
          }
        });

        start(activeItems);
      });
    };
  })();

  /* ==================== src/modules/flashcard.js ==================== */
  /**
   * Module 2: GeminiKit.flashcard — Thẻ ghi nhớ lật 3D, tự đánh giá Nhớ/Chưa nhớ, phát âm TTS
   */
  const runFlashcard = (() => {
    function normalizeCards(rawList) {
      if (!Array.isArray(rawList)) return [];
      const out = [];
      rawList.forEach((item) => {
        if (Array.isArray(item) && item.length >= 2) {
          out.push({
            front: String(item[0]).trim(),
            back: String(item[1]).trim(),
            ipa: item[2] ? String(item[2]).trim() : "",
            example: item[3] ? String(item[3]).trim() : "",
            tag: item[4] ? String(item[4]).trim() : ""
          });
        } else if (item && typeof item === "object") {
          const front = String(item.front || item.word || item.q || item.term || "").trim();
          const back = String(item.back || item.meaning || item.a || item.definition || "").trim();
          if (front && back) {
            out.push({
              front,
              back,
              ipa: item.ipa || item.phonetic ? String(item.ipa || item.phonetic).trim() : "",
              example: item.example ? String(item.example).trim() : "",
              tag: item.tag ? String(item.tag).trim() : ""
            });
          }
        }
      });
      return out;
    }

    return function flashcard(cardList, opts = {}) {
      GKCore.onReady(() => {
        const mount = GKCore.getMount(opts);
        const allCards = normalizeCards(cardList);

        if (!allCards.length) {
          GKCore.renderError(mount, "Danh sách flashcard trống hoặc sai định dạng.");
          return;
        }

        const shouldShuffle = Boolean(opts.shuffle);
        const ttsLang = opts.lang || "en-US";
        const autoSpeak = Boolean(opts.autoSpeak);

        let deck = [];
        let idx = 0;
        let flipped = false;
        let results = [];
        let cardStart = 0;

        function start(cards) {
          deck = shouldShuffle ? GKCore.shuffle(cards) : cards.slice();
          idx = 0;
          flipped = false;
          results = [];
          cardStart = performance.now();
          renderCard();
        }

        function toggleFlip() {
          GKCore.SFX.flip();
          flipped = !flipped;
          const cardBtn = mount.querySelector("#gk-fc-card");
          const actions = mount.querySelector("#gk-fc-actions");
          if (cardBtn) {
            cardBtn.classList.toggle("is-flipped", flipped);
            cardBtn.setAttribute("aria-pressed", String(flipped));
          }
          if (actions) {
            renderFooterActions();
          }
        }

        function grade(knew) {
          const card = deck[idx];
          const timeSec = Math.max(0.1, Number(((performance.now() - cardStart) / 1000).toFixed(1)));
          results.push({ card, knew, timeSec });
          if (knew) GKCore.SFX.correct();
          else GKCore.SFX.wrong();

          GKCore.TTS.stop();
          idx++;
          flipped = false;

          if (idx >= deck.length) {
            GKCore.SFX.finish();
            showReport();
          } else {
            cardStart = performance.now();
            renderCard();
          }
        }

        function renderFooterActions() {
          const actions = mount.querySelector("#gk-fc-actions");
          if (!actions) return;

          if (!flipped) {
            actions.innerHTML = `
              <button id="gk-fc-flip-btn" class="gk-btn gk-btn-green" type="button">Lật thẻ</button>
            `;
            actions.querySelector("#gk-fc-flip-btn").addEventListener("click", toggleFlip);
          } else {
            actions.innerHTML = `
              <button id="gk-fc-miss" class="gk-btn gk-btn-red" type="button">Chưa nhớ</button>
              <button id="gk-fc-know" class="gk-btn gk-btn-ok" type="button">Đã nhớ</button>
            `;
            actions.querySelector("#gk-fc-miss").addEventListener("click", () => grade(false));
            actions.querySelector("#gk-fc-know").addEventListener("click", () => grade(true));
          }
        }

        function renderCard() {
          const card = deck[idx];
          const total = deck.length;
          const pct = Math.round((idx / total) * 100);
          const frontIsEn = GKCore.looksEnglish(card.front);

          mount.innerHTML = `
            <div class="gk-card">
              ${GKCore.topBarHtml(pct, `${idx + 1}/${total}`)}

              <main class="gk-main">
                <div class="gk-fc-stage">
                  <button
                    id="gk-fc-card"
                    type="button"
                    class="gk-fc-card ${flipped ? "is-flipped" : ""}"
                    aria-pressed="${flipped}"
                    aria-label="Lật thẻ flashcard"
                  >
                    <span class="gk-fc-face gk-fc-front">
                      <span class="gk-prompt"${frontIsEn ? ` lang="en"` : ""}>${GKCore.esc(card.front)}</span>
                      ${card.ipa ? `<span class="gk-fc-ipa">${GKCore.esc(card.ipa)}</span>` : ""}
                    </span>

                    <span class="gk-fc-face gk-fc-back">
                      <span class="gk-prompt">${GKCore.esc(card.back)}</span>
                      ${card.example ? `<span class="gk-fc-example">${GKCore.esc(card.example)}</span>` : ""}
                    </span>
                  </button>
                </div>
              </main>

              <footer class="gk-footer">
                <div id="gk-fc-actions" class="gk-actions"></div>
              </footer>
            </div>
          `;

          GKCore.bindTopBar(mount);

          mount.querySelector("#gk-fc-card").addEventListener("click", toggleFlip);
          renderFooterActions();
        }

        function showReport() {
          const total = results.length;
          const knowCount = results.filter((r) => r.knew).length;
          const rate = Math.round((knowCount / total) * 100);
          const totalSec = results.reduce((sum, r) => sum + r.timeSec, 0);
          const missedCards = results.filter((r) => !r.knew).map((r) => r.card);

          const reportText = [
            `[GeminiKit · Flashcard] Đã nhớ: ${knowCount}/${total} (${rate}%) | Tổng: ${GKCore.formatSec(totalSec)}`,
            ...results.map((r) =>
              r.knew
                ? `✓ ${r.card.front} — ${r.card.back}`
                : `✗ [Cần ôn] ${r.card.front} — ${r.card.back}`
            )
          ].join("\n");

          GKCore.renderReport(mount, {
            title: `${total}/${total}`,
            stats: [
              { value: `${rate}%`, label: `${knowCount}/${total} đã nhớ`, cls: "is-green" },
              { value: `${missedCards.length}`, label: "Cần ôn lại", cls: missedCards.length ? "is-amber" : "is-green" },
              { value: GKCore.formatSec(totalSec), label: "Tổng giờ", cls: "is-blue" }
            ],
            rows: results.map((r) => ({
              ok: r.knew,
              prompt: r.card.front,
              subHtml: `<strong>${GKCore.esc(r.card.back)}</strong>${r.card.ipa ? ` · ${GKCore.esc(r.card.ipa)}` : ""}`,
              pill: r.knew ? "Đã nhớ" : "Cần ôn"
            })),
            reportText,
            onRetry: () => start(allCards),
            onRetryWrong: missedCards.length ? () => start(missedCards) : null,
            retryWrongLabel: `Ôn ${missedCards.length} thẻ quên`,
            retryLabel: "Học lại hết",
            pack: opts._pack
          });
        }

        GKCore.onKeydown((e) => {
          if (idx >= deck.length) return;
          const tag = e.target && e.target.tagName;
          if (tag === "INPUT" || tag === "TEXTAREA") return;

          if (e.code === "Space" || e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            toggleFlip();
          } else if (flipped && (e.key === "1" || e.key === "ArrowLeft")) {
            e.preventDefault();
            grade(false);
          } else if (flipped && (e.key === "2" || e.key === "ArrowRight" || e.key === "Enter")) {
            e.preventDefault();
            grade(true);
          }
        });

        start(allCards);
      });
    };
  })();

  /* ==================== src/modules/scramble.js ==================== */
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

  /* ==================== src/modules/match.js ==================== */
  /**
   * Module 4: GeminiKit.match — Nối cặp từ – nghĩa kiểu Duolingo Match
   */
  const runMatch = (() => {
    function normalizePairs(rawList) {
      if (!Array.isArray(rawList)) return [];
      const out = [];
      rawList.forEach((item, idx) => {
        if (Array.isArray(item) && item.length >= 2) {
          out.push({
            id: idx,
            left: String(item[0]).trim(),
            right: String(item[1]).trim()
          });
        } else if (item && typeof item === "object") {
          const left = String(item.left || item.word || item.front || item.en || "").trim();
          const right = String(item.right || item.meaning || item.back || item.vi || "").trim();
          if (left && right) out.push({ id: idx, left, right });
        }
      });
      return out;
    }

    function splitBatches(items, batchSize) {
      const size = Math.max(2, Number(batchSize) || 5);
      const batches = [];
      for (let i = 0; i < items.length; i += size) {
        batches.push(items.slice(i, i + size));
      }
      // Tránh đợt cuối chỉ còn đúng 1 cặp lẻ nếu đợt trước đủ lớn
      if (batches.length >= 2 && batches[batches.length - 1].length === 1 && batches[batches.length - 2].length >= 3) {
        const moved = batches[batches.length - 2].pop();
        batches[batches.length - 1].unshift(moved);
      }
      return batches;
    }

    return function match(pairList, opts = {}) {
      GKCore.onReady(() => {
        const mount = GKCore.getMount(opts);
        const validPairs = normalizePairs(pairList);

        if (validPairs.length < 2) {
          GKCore.renderError(mount, "Cần ít nhất 2 cặp từ để chơi nối cặp.");
          return;
        }

        const batchSize = Math.max(2, Number(opts.batchSize) || 5);
        const speakOnTap = Boolean(opts.speak);
        const ttsLang = opts.lang || "en-US";

        let activePairs = [];
        let batches = [];
        let batchIdx = 0;
        let leftCols = [];
        let rightCols = [];
        let matchedIds = new Set();
        let selected = { left: null, right: null };
        let wrongPair = null;
        let wrongTimer = null;
        let nextRoundTimer = null;
        let totalMatched = 0;
        let mistakes = 0;
        let pairMistakes = new Map();
        let streak = 0;
        let gameStart = 0;

        GKCore.registerCleanup(() => {
          clearTimeout(wrongTimer);
          clearTimeout(nextRoundTimer);
        });

        function setupBatch() {
          const current = batches[batchIdx];
          leftCols = GKCore.shuffle(current);
          rightCols = GKCore.shuffle(current);
          matchedIds = new Set();
          selected = { left: null, right: null };
          wrongPair = null;
          renderBoard();
        }

        function start(pairs) {
          clearTimeout(wrongTimer);
          clearTimeout(nextRoundTimer);
          activePairs = GKCore.shuffle(pairs);
          batches = splitBatches(activePairs, batchSize);
          batchIdx = 0;
          totalMatched = 0;
          mistakes = 0;
          streak = 0;
          pairMistakes = new Map(activePairs.map((p) => [p.id, 0]));
          gameStart = performance.now();
          setupBatch();
        }

        function selectTile(side, id) {
          if (matchedIds.has(id)) return;
          if (wrongPair) {
            clearTimeout(wrongTimer);
            wrongPair = null;
          }

          if (selected[side] === id) {
            GKCore.SFX.tap();
            selected[side] = null;
            renderBoard();
            return;
          }

          selected[side] = id;

          if (speakOnTap && side === "left") {
            const item = leftCols.find((p) => p.id === id);
            if (item && GKCore.looksEnglish(item.left)) {
              GKCore.TTS.speak(item.left, { lang: ttsLang });
            }
          }

          if (selected.left === null || selected.right === null) {
            GKCore.SFX.tap();
            renderBoard();
            return;
          }

          const lId = selected.left;
          const rId = selected.right;

          if (lId === rId) {
            GKCore.SFX.correct();
            matchedIds.add(lId);
            totalMatched++;
            streak++;
            selected = { left: null, right: null };
            renderBoard();

            if (matchedIds.size === batches[batchIdx].length) {
              nextRoundTimer = setTimeout(() => {
                batchIdx++;
                if (batchIdx >= batches.length) {
                  GKCore.SFX.finish();
                  showReport();
                } else {
                  setupBatch();
                }
              }, 380);
            }
          } else {
            GKCore.SFX.wrong();
            mistakes++;
            streak = 0;
            pairMistakes.set(lId, (pairMistakes.get(lId) || 0) + 1);
            pairMistakes.set(rId, (pairMistakes.get(rId) || 0) + 1);
            wrongPair = { left: lId, right: rId };
            selected = { left: null, right: null };
            renderBoard();

            wrongTimer = setTimeout(() => {
              wrongPair = null;
              renderBoard();
            }, 420);
          }
        }

        function tileClass(side, id) {
          if (matchedIds.has(id)) return "gk-tile is-matched";
          if (wrongPair && wrongPair[side] === id) return "gk-tile is-wrong";
          if (selected[side] === id) return "gk-tile is-selected";
          return "gk-tile";
        }

        function renderBoard() {
          const total = activePairs.length;
          const pct = Math.round((totalMatched / total) * 100);
          const streakHtml = streak >= 3 ? `<span class="gk-streak">🔥 ${streak}</span>` : "";
          const roundText = batches.length > 1 ? ` · Đợt ${batchIdx + 1}/${batches.length}` : "";

          const leftHtml = leftCols
            .map(
              (p) => `
                <button
                  type="button"
                  class="${tileClass("left", p.id)}"
                  data-side="left"
                  data-id="${p.id}"
                  aria-pressed="${selected.left === p.id}"
                  ${matchedIds.has(p.id) ? "disabled" : ""}
                >${GKCore.esc(p.left)}</button>
              `
            )
            .join("");

          const rightHtml = rightCols
            .map(
              (p) => `
                <button
                  type="button"
                  class="${tileClass("right", p.id)}"
                  data-side="right"
                  data-id="${p.id}"
                  aria-pressed="${selected.right === p.id}"
                  ${matchedIds.has(p.id) ? "disabled" : ""}
                >${GKCore.esc(p.right)}</button>
              `
            )
            .join("");

          mount.innerHTML = `
            <div class="gk-card">
              ${GKCore.topBarHtml(pct, `${totalMatched}/${total}`, streakHtml)}

              <main class="gk-main">
                <div class="gk-match-grid">
                  <div class="gk-match-col" role="group" aria-label="Cột trái">${leftHtml}</div>
                  <div class="gk-match-col" role="group" aria-label="Cột phải">${rightHtml}</div>
                </div>
              </main>
            </div>
          `;

          GKCore.bindTopBar(mount);
          mount.querySelectorAll(".gk-tile").forEach((btn) => {
            btn.addEventListener("click", () => {
              selectTile(btn.getAttribute("data-side"), Number(btn.getAttribute("data-id")));
            });
          });
        }

        function showReport() {
          const total = activePairs.length;
          const totalSec = Math.max(0.1, Number(((performance.now() - gameStart) / 1000).toFixed(1)));
          const avgSec = totalSec / total;
          const attempts = total + mistakes;
          const acc = Math.round((total / attempts) * 100);
          const trickyPairs = activePairs.filter((p) => (pairMistakes.get(p.id) || 0) > 0);

          const reportText = [
            `[GeminiKit · Match] ${total} cặp | Chính xác: ${acc}% (${mistakes} lỗi) | Tổng: ${GKCore.formatSec(totalSec)} | TB: ${GKCore.formatSec(avgSec)}/cặp`,
            ...activePairs.map((p) => {
              const err = pairMistakes.get(p.id) || 0;
              return err ? `✗ ${p.left} ↔ ${p.right} (nhầm ${err} lần)` : `✓ ${p.left} ↔ ${p.right}`;
            })
          ].join("\n");

          GKCore.renderReport(mount, {
            title: `${total}/${total}`,
            stats: [
              { value: `${acc}%`, label: `${mistakes} lỗi nhầm`, cls: "is-green" },
              { value: GKCore.formatSec(totalSec), label: "Tổng giờ", cls: "is-blue" },
              { value: GKCore.formatSec(avgSec), label: "TB / cặp" }
            ],
            rows: activePairs.map((p) => {
              const err = pairMistakes.get(p.id) || 0;
              return {
                ok: err === 0,
                prompt: p.left,
                subHtml: `<strong>${GKCore.esc(p.right)}</strong>`,
                pill: err === 0 ? "Chuẩn" : `Nhầm ${err}`
              };
            }),
            reportText,
            onRetry: () => start(validPairs),
            onRetryWrong: trickyPairs.length >= 2 ? () => start(trickyPairs) : null,
            retryWrongLabel: `Ôn ${trickyPairs.length} cặp nhầm`,
            pack: opts._pack
          });
        }

        start(validPairs);
      });
    };
  })();

  /* ==================== src/modules/quiz.js ==================== */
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

  /* ==================== src/modules/fill.js ==================== */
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

  /* ==================== src/modules/timer.js ==================== */
  /**
   * Module 7: GeminiKit.timer — Đồng hồ đếm ngược & bấm giờ tối giản
   * Cú pháp hỗ trợ:
   *   GeminiKit.timer(15)                              // Đếm ngược 15 phút
   *   GeminiKit.timer("15m", "IELTS Writing Task 1")   // Đếm ngược "15m", "90s", "05:00", "1h30m"
   *   GeminiKit.timer()                                // Bấm giờ đếm xuôi từ 00:00
   *   GeminiKit.timer("Luyện nói Part 2")              // Bấm giờ đếm xuôi kèm tiêu đề
   *   GeminiKit.timer({ duration: "10m", title: "...", task: "...", autoStart: false })
   */
  const runTimer = (() => {
    function parseDurationSec(input, unit) {
      if (typeof input === "number" && Number.isFinite(input) && input > 0) {
        return unit === "s" ? Math.round(input) : Math.round(input * 60);
      }
      const raw = String(input || "").trim().toLowerCase();
      if (!raw) return 0;

      if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(raw)) {
        const parts = raw.split(":").map(Number);
        if (parts.length === 2) return parts[0] * 60 + parts[1];
        return parts[0] * 3600 + parts[1] * 60 + parts[2];
      }

      const matches = [...raw.matchAll(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|g|giờ|m|min|mins|p|phút|s|sec|secs|giây)/g)];
      if (matches.length) {
        let total = 0;
        matches.forEach((m) => {
          const val = Number(m[1]);
          const u = m[2];
          if (u.startsWith("h") || u === "g" || u === "giờ") total += val * 3600;
          else if (u.startsWith("m") || u === "p" || u === "phút") total += val * 60;
          else total += val;
        });
        return Math.round(total);
      }

      const num = Number(raw);
      if (Number.isFinite(num) && num > 0) {
        return unit === "s" ? Math.round(num) : Math.round(num * 60);
      }
      return 0;
    }

    function formatClock(sec, isCountdown) {
      const s = Math.max(0, isCountdown ? Math.ceil(sec) : Math.floor(sec));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const r = s % 60;
      const pad = (n) => String(n).padStart(2, "0");
      return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
    }

    function normalizeInput(input, titleOrOpts, maybeOpts) {
      let cfg = {};
      if (input && typeof input === "object" && !Array.isArray(input)) {
        const extra = typeof titleOrOpts === "object" && titleOrOpts !== null ? titleOrOpts : {};
        cfg = { ...extra, ...input, target: input.target || extra.target };
      } else if (input === undefined || input === null || input === "") {
        const extra = typeof titleOrOpts === "object" && titleOrOpts !== null ? titleOrOpts : {};
        cfg = { ...extra, mode: "stopwatch" };
      } else {
        const opts = typeof titleOrOpts === "object" && titleOrOpts !== null ? titleOrOpts : (maybeOpts || {});
        const parsed = parseDurationSec(input, opts.unit);
        if (parsed > 0) {
          cfg = {
            ...opts,
            duration: input,
            title: typeof titleOrOpts === "string" ? titleOrOpts : opts.title || ""
          };
        } else {
          // Nếu truyền chuỗi không phải thời gian -> hiểu là tiêu đề ở chế độ bấm giờ
          cfg = {
            ...opts,
            mode: "stopwatch",
            title: String(input).trim()
          };
        }
      }

      const totalSec =
        cfg.mode === "stopwatch"
          ? 0
          : cfg.seconds != null
            ? Math.round(Number(cfg.seconds))
            : cfg.minutes != null
              ? Math.round(Number(cfg.minutes) * 60)
              : parseDurationSec(cfg.duration != null ? cfg.duration : cfg.time, cfg.unit);

      const isCountdown = cfg.mode !== "stopwatch" && totalSec > 0;

      return {
        isCountdown,
        totalSec: isCountdown ? totalSec : 0,
        title: String(cfg.title || "").trim(),
        task: String(cfg.task || cfg.prompt || cfg.desc || "").trim(),
        autoStart: Boolean(cfg.autoStart),
        target: cfg.target,
        theme: cfg.theme
      };
    }

    return function timer(input, titleOrOpts, maybeOpts) {
      const cfg = normalizeInput(input, titleOrOpts, maybeOpts);

      GKCore.onReady(() => {
        const mount = GKCore.getMount(cfg);

        const isCountdown = cfg.isCountdown;
        const totalSec = cfg.totalSec;

        let valueSec = isCountdown ? totalSec : 0; // remaining (countdown) hoặc elapsed (stopwatch)
        let status = "idle"; // "idle" | "running" | "paused" | "done"
        let anchorTime = 0;
        let intervalId = null;
        let warnPlayed = false;

        function clearTick() {
          if (intervalId !== null) {
            clearInterval(intervalId);
            intervalId = null;
          }
        }

        GKCore.registerCleanup(clearTick);

        function getCurrentSec() {
          if (status !== "running") return valueSec;
          if (isCountdown) {
            return Math.max(0, (anchorTime - performance.now()) / 1000);
          }
          return Math.max(0, (performance.now() - anchorTime) / 1000);
        }

        function startTick() {
          clearTick();
          if (status === "done") {
            valueSec = isCountdown ? totalSec : 0;
            warnPlayed = false;
          }
          status = "running";
          anchorTime = isCountdown
            ? performance.now() + valueSec * 1000
            : performance.now() - valueSec * 1000;
          render();

          intervalId = setInterval(() => {
            const cur = getCurrentSec();
            valueSec = cur;
            updateClockDom();

            if (isCountdown) {
              if (!warnPlayed && cur > 0 && cur <= Math.min(10, totalSec * 0.2)) {
                warnPlayed = true;
                GKCore.SFX.tap();
              }
              if (cur <= 0) {
                clearTick();
                valueSec = 0;
                status = "done";
                GKCore.SFX.finish();
                render();
              }
            }
          }, 200);
        }

        function pauseTick() {
          if (status !== "running") return;
          valueSec = getCurrentSec();
          clearTick();
          status = "paused";
          GKCore.SFX.tap();
          render();
        }

        function resetTimer() {
          clearTick();
          valueSec = isCountdown ? totalSec : 0;
          status = "idle";
          warnPlayed = false;
          GKCore.SFX.tap();
          render();
        }

        function getProgressPct(cur) {
          if (!isCountdown) return status === "running" ? 100 : cur > 0 ? 100 : 0;
          const elapsed = Math.max(0, totalSec - cur);
          return Math.min(100, Math.round((elapsed / totalSec) * 100));
        }

        function updateClockDom() {
          const cur = getCurrentSec();
          const pct = getProgressPct(cur);
          const isWarn = isCountdown && cur > 0 && cur <= Math.min(30, totalSec * 0.2);
          const isDone = isCountdown && cur <= 0;

          const clockEl = mount.querySelector("#gk-timer-clock");
          if (clockEl) {
            clockEl.textContent = formatClock(cur, isCountdown);
            clockEl.classList.toggle("is-warn", isWarn);
            clockEl.classList.toggle("is-done", isDone);
          }

          const fillEl = mount.querySelector(".gk-fill");
          if (fillEl) fillEl.style.width = `${pct}%`;

          const barEl = mount.querySelector(".gk-bar");
          if (barEl) barEl.setAttribute("aria-valuenow", String(pct));

          const countEl = mount.querySelector(".gk-count");
          if (countEl && isCountdown) countEl.textContent = `${pct}%`;
        }

        function render() {
          const cur = getCurrentSec();
          const pct = getProgressPct(cur);
          const isWarn = isCountdown && cur > 0 && cur <= Math.min(30, totalSec * 0.2);
          const isDone = status === "done" || (isCountdown && cur <= 0);
          const countLabel = isCountdown ? `${pct}%` : "";

          let actionsHtml = "";
          if (status === "idle") {
            actionsHtml = `<button id="gk-t-start" class="gk-btn gk-btn-green" type="button">Bắt đầu</button>`;
          } else if (status === "running") {
            actionsHtml = `
              <button id="gk-t-reset" class="gk-btn gk-btn-neutral" type="button">Đặt lại</button>
              <button id="gk-t-pause" class="gk-btn gk-btn-blue" type="button">Tạm dừng</button>
            `;
          } else if (status === "paused") {
            actionsHtml = `
              <button id="gk-t-reset" class="gk-btn gk-btn-neutral" type="button">Đặt lại</button>
              <button id="gk-t-start" class="gk-btn gk-btn-green" type="button">Tiếp tục</button>
            `;
          } else if (status === "done") {
            actionsHtml = `<button id="gk-t-reset" class="gk-btn gk-btn-green" type="button">Đặt lại</button>`;
          }

          mount.innerHTML = `
            <div class="gk-card">
              ${GKCore.topBarHtml(pct, countLabel)}

              <main class="gk-main">
                <div class="gk-prompt-wrap">
                  ${cfg.title ? `<h1 class="gk-timer-title">${GKCore.esc(cfg.title)}</h1>` : ""}
                  <div id="gk-timer-clock" class="gk-timer-clock ${isWarn ? "is-warn" : ""} ${isDone ? "is-done" : ""}" aria-live="off">${formatClock(cur, isCountdown)}</div>
                  ${cfg.task ? `<p class="gk-timer-task">${GKCore.esc(cfg.task)}</p>` : ""}
                </div>
              </main>

              <footer class="gk-footer">
                <div class="gk-actions">${actionsHtml}</div>
              </footer>
            </div>
          `;

          GKCore.bindTopBar(mount);

          const startBtn = mount.querySelector("#gk-t-start");
          const pauseBtn = mount.querySelector("#gk-t-pause");
          const resetBtn = mount.querySelector("#gk-t-reset");

          if (startBtn) startBtn.addEventListener("click", () => { GKCore.SFX.tap(); startTick(); });
          if (pauseBtn) pauseBtn.addEventListener("click", pauseTick);
          if (resetBtn) resetBtn.addEventListener("click", resetTimer);
        }

        GKCore.onKeydown((e) => {
          const tag = e.target && e.target.tagName;
          if (tag === "INPUT" || tag === "TEXTAREA") return;

          if (e.code === "Space") {
            e.preventDefault();
            if (status === "running") pauseTick();
            else if (status === "done") resetTimer();
            else {
              GKCore.SFX.tap();
              startTick();
            }
          } else if (e.key === "r" || e.key === "R") {
            e.preventDefault();
            resetTimer();
          }
        });

        if (cfg.autoStart) startTick();
        else render();
      });
    };
  })();

  /* ==================== src/modules/checklist.js ==================== */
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

  /* ==================== src/modules/short-answer.js ==================== */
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

  /* ==================== src/modules/fix.js ==================== */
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

  /* ==================== src/index.js ==================== */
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
})(typeof window !== "undefined" ? window : globalThis);
