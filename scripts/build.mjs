#!/usr/bin/env node
/**
 * Zero-dependency bundler cho GeminiKit
 * Gộp các module từ src/ thành 1 file duy nhất geminikit.js sẵn sàng dùng qua jsDelivr / GitHub
 * Chạy: node scripts/build.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const orderedFiles = [
  "src/core.js",
  "src/modules/vocab.js",
  "src/modules/flashcard.js",
  "src/modules/scramble.js",
  "src/modules/match.js",
  "src/modules/quiz.js",
  "src/modules/fill.js",
  "src/modules/timer.js",
  "src/modules/checklist.js",
  "src/modules/short-answer.js",
  "src/modules/fix.js",
  "src/index.js"
];

const chunks = orderedFiles.map((relPath) => {
  const fullPath = path.join(rootDir, relPath);
  const content = fs.readFileSync(fullPath, "utf8").trim();
  const indented = content
    .split("\n")
    .map((line) => (line.length ? "  " + line : ""))
    .join("\n");
  return `  /* ==================== ${relPath} ==================== */\n${indented}`;
});

const banner = `/*!
 * GeminiKit v1.0.0 (alias: EngKit)
 * Bộ mini-app học tập phong cách Duolingo dành cho Gemini Canvas
 * Modules: vocab · flashcard · scramble · match · quiz · fill · timer · checklist · shortAnswer · fix · pack
 * Auto-generated from src/ via: node scripts/build.mjs
 */`;

const bundle = `${banner}
(function (global) {
  "use strict";

${chunks.join("\n\n")}
})(typeof window !== "undefined" ? window : globalThis);
`;

const outPath = path.join(rootDir, "geminikit.js");
fs.writeFileSync(outPath, bundle, "utf8");

// Kiểm tra cú pháp JS bằng node --check
execFileSync(process.execPath, ["--check", outPath], { stdio: "inherit" });

const sizeKb = (Buffer.byteLength(bundle, "utf8") / 1024).toFixed(1);
console.log(`Built geminikit.js (${sizeKb} KB) from ${orderedFiles.length} source files.`);
