import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const privacy = await readFile(new URL("../privacy.html", import.meta.url), "utf8");

test("homepage has Georgian metadata and production canonical URL", () => {
  assert.match(html, /<html lang="ka">/);
  assert.match(html, /<meta name="viewport"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/lumora-story-studio-26\.gelashvilir32\.workers\.dev\/">/);
});

test("mobile navigation remains visible and horizontally scrollable", () => {\n  assert.match(html, /@media\\(max-width:800px\\)[^}]*header\\{padding:12px 16px;display:block\\}/);\n  assert.match(html, /nav\\{display:flex;gap:12px;overflow-x:auto/);\n  assert.match(html, /nav a\\{display:inline-block;flex:0 0 auto/);\n});\n\ntest("homepage connects story and image generation to Worker APIs", () => {
  assert.match(html, /fetch\('\/api\/generate-story'/);
  assert.match(html, /fetch\('\/api\/generate-image'/);
  assert.match(html, /function saveProject\([^]*story:String\(story\|\|''\)/);
});

test("project backup includes full saved projects and characters", () => {
  assert.match(html, /function exportBackup\(\)\{downloadJSON\(\{app:'LUMORA',version:1,projects:/);
  assert.match(html, /characters:JSON\.parse\(localStorage\.getItem\('lumoraCharacters'/);
});

test("privacy page explains local storage and Cloudflare AI processing", () => {
  assert.match(privacy, /localStorage/);
  assert.match(privacy, /IndexedDB/);
  assert.match(privacy, /Cloudflare Workers AI/);
  assert.match(privacy, /საკონტაქტო ინფორმაცია/);
});

test("latest generated story is auto-saved and restored after reload", () => {
  assert.match(html, /localStorage\.setItem\('lumoraLastStory'/);
  assert.match(html, /localStorage\.getItem\('lumoraLastStory'/);
  assert.match(html, /function renderLastStory\(last\)/);
  assert.match(html, /შენი ისტორია AI-მ შექმნა და ავტომატურად შეინახა ამ ბრაუზერში/);
});

test("sitemap lists the homepage and privacy notice", async () => {
  const sitemap = await readFile(new URL("../sitemap.xml", import.meta.url), "utf8");
  assert.match(sitemap, /https:\/\/lumora-story-studio-26\.gelashvilir32\.workers\.dev\//);
  assert.match(sitemap, /privacy\.html/);
});
