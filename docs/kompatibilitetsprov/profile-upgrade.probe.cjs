const { chromium } = require("playwright"); const fs = require("fs");
const URL = "http://localhost:4399/";
const readRow = (p) => p.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open("storybook-ai"); r.onsuccess = () => { const q = r.result.transaction("books").objectStore("books").getAll(); q.onsuccess = () => { const v = r.result.version; r.result.close(); res({ v, rows: q.result }); }; }; r.onerror = () => rej(r.error); }));
const bodyText = async (p) => (await p.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 600);
async function newCtx(b) { const c = await b.newContext(); const p = await c.newPage(); p.on("dialog", d => { console.log("  DIALOG:", d.message().slice(0,120)); d.accept(); }); await p.addInitScript(() => localStorage.setItem("storybook-ai.theme","light")); return p; }
async function importFile(p, file) { await p.locator('input[type="file"]').first().setInputFiles(file); await p.waitForTimeout(1500); }
(async () => {
  const b = await chromium.launch();
  // --- Profile A: old app, make a real book and a pre-upgrade backup
  const A = await newCtx(b); await A.goto(URL); await A.waitForTimeout(1200);
  await A.getByRole("textbox",{name:"Start a new manuscript"}).fill("Probe book"); await A.getByRole("textbox",{name:"Start a new manuscript"}).press("Enter"); await A.waitForTimeout(1500);
  const { v, rows } = await readRow(A); const book = rows[0];
  console.log("A: IDB version", v, "rows", rows.length);
  const mk = (format, extra) => JSON.stringify({ kind: "kaampi-write-manuscript-backup", format, exportedAt: new Date().toISOString(), note: "synthetic", book: { ...book, ...extra } });
  const kind = require("fs").readFileSync("/tmp/oldwrite/src/core/manuscriptBackup.ts","utf8").match(/MANUSCRIPT_BACKUP_KIND\s*=\s*"([^"]+)"/)[1];
  const mk2 = (format, extra) => JSON.stringify({ kind, format, exportedAt: new Date().toISOString(), note: "synthetic", book: { ...book, ...extra } });
  fs.writeFileSync("/tmp/probe/pre.json", mk2(2, {}));
  const pages = { pages: [{ id: "pg1", title: "The Order", html: "<p>x</p>" }] };
  fs.writeFileSync("/tmp/probe/future-f3.json", mk2(3, pages));
  fs.writeFileSync("/tmp/probe/future-f2.json", mk2(2, pages));
  // --- Simulate upgraded profile: higher IDB version
  await A.evaluate(() => new Promise((res, rej) => { const c = indexedDB.open("storybook-ai"); c.onsuccess = () => { const n = c.result.version + 1; c.result.close(); const r = indexedDB.open("storybook-ai", n); r.onupgradeneeded = () => r.result.createObjectStore("pages", { keyPath: "id" }); r.onsuccess = () => { r.result.close(); res(); }; r.onerror = () => rej(r.error); }; }));
  const errs = []; A.on("console", m => { if (m.type()==="error") errs.push(m.text().slice(0,160)); }); A.on("pageerror", e => errs.push("pageerror: " + String(e).slice(0,160)));
  await A.reload(); await A.waitForTimeout(2500);
  console.log("\nUPGRADED PROFILE, OLD APP, SHELF TEXT:", await bodyText(A));
  await A.screenshot({ path: "/tmp/probe/upgraded-shelf.png" });
  await A.getByRole("textbox",{name:"Start a new manuscript"}).fill("Second").catch(()=>{}); await A.getByRole("textbox",{name:"Start a new manuscript"}).press("Enter").catch(()=>{}); await A.waitForTimeout(1500);
  console.log("AFTER TRYING TO CREATE A BOOK:", await bodyText(A)); await A.screenshot({ path: "/tmp/probe/upgraded-create.png" });
  await importFile(A, "/tmp/probe/pre.json"); console.log("AFTER IMPORT IN UPGRADED PROFILE:", await bodyText(A));
  console.log("ERRORS:", [...new Set(errs)].join(" || "));
  // --- Profile B: clean old profile restores the pre-upgrade backup
  const B = await newCtx(b); await B.goto(URL); await B.waitForTimeout(1200);
  await importFile(B, "/tmp/probe/pre.json"); const rb = await readRow(B);
  console.log("\nB: CLEAN PROFILE RESTORE pre-upgrade backup -> rows:", rb.rows.length, rb.rows[0]?.title);
  await importFile(B, "/tmp/probe/future-f3.json"); console.log("B: IMPORT format 3 with pages ->", await bodyText(B));
  const rb3 = await readRow(B); console.log("B: rows after f3 import:", rb3.rows.length, "has pages:", "pages" in rb3.rows[0]);
  await importFile(B, "/tmp/probe/future-f2.json"); const rb2 = await readRow(B);
  console.log("B: IMPORT format 2 with pages (control, NO format bump) -> rows:", rb2.rows.length, "has pages:", "pages" in rb2.rows[0], "|", await bodyText(B));
  await b.close();
})();
