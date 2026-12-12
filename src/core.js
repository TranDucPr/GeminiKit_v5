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
