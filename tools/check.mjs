// Checks page files against CONTRACT.md. Usage: node guide/tools/check.mjs [id ...]
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
const root = new URL('..', import.meta.url);
const all = [...readFileSync(new URL('index.html', root), 'utf8').matchAll(/pages\/([a-z-]+)\.js/g)].map((m) => m[1]);
const ids = process.argv.slice(2).length ? process.argv.slice(2) : all;
let bad = 0;
for (const id of ids) {
  const file = new URL(`pages/${id}.js`, root);
  if (!existsSync(file)) { console.log(`MISSING ${id}`); bad++; continue; }
  const src = readFileSync(file, 'utf8');
  const errs = [];
  const need = (ok, msg) => { if (!ok) errs.push(msg); };
  let page;
  try { vm.runInNewContext(src, { Guide: { page: (p) => { page = p; } } }, { filename: `${id}.js` }); } catch (e) { errs.push(String(e)); }
  if (page) {
    need(page.id === id, `id is ${page.id}`);
    need(page.idea && page.idea.length <= 110, 'idea: one sentence, 110 characters or fewer');
    const lines = (page.walk?.code || '').replace(/^\n+|\s+$/g, '').split('\n');
    need(lines.length >= 8 && lines.length <= 34, `walk.code has ${lines.length} lines, want 8 to 34`);
    need(Math.max(...lines.map((l) => l.length)) <= 66, 'walk.code has a line over 66 characters');
    need(page.walk?.intro, 'walk.intro missing');
    const steps = page.walk?.steps || [];
    need(steps.length >= 4 && steps.length <= 7, `${steps.length} steps, want 4 to 7`);
    steps.forEach((s, i) => {
      need(s.title && s.title.length <= 34, `step ${i + 1} title missing or over 34 characters`);
      need(s.text && s.text.length <= 280, `step ${i + 1} text is ${s.text?.length} characters, max 280`);
      need(s.lines?.length && s.lines.every((n) => n >= 1 && n <= lines.length && lines[n - 1].trim()), `step ${i + 1} lines are missing, blank or out of range`);
      need(!s.state || (s.state.length <= 3 && s.state.every((r) => r.length >= 2 && typeof r[1] === 'string')), `step ${i + 1} state: up to 3 of [label, 'value', tone]`);
    });
    need(page.lab?.title && page.lab?.intro && typeof page.lab?.mount === 'function', 'lab needs title, intro and mount');
    need(page.compare?.length === 5, `${page.compare?.length} compare items, want 5`);
    (page.compare || []).forEach((c, i) => {
      need(c.title && c.title.length <= 28 && c.wrong && c.right && c.why, `compare ${i + 1} incomplete or title over 28 characters`);
      for (const k of ['wrong', 'right']) need(Math.max(...String(c[k]).split('\n').map((l) => l.length)) <= 54, `compare ${i + 1} ${k} has a line over 54 characters`);
    });
    need(page.quiz?.length === 3, 'want 3 quiz questions');
    (page.quiz || []).forEach((q, i) => need(q.q && q.why && q.options?.length === 3 && q.answer in q.options, `quiz ${i + 1} incomplete`));
    if (page.quiz?.length === 3) need(new Set(page.quiz.map((q) => q.answer)).size > 1, 'every quiz answer is in the same position');
  }
  const mount = String(page?.lab?.mount || '');
  need(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(|localStorage|document\.cookie/.test(mount), 'lab uses a banned API');
  need(!/#[0-9a-f]{3,8}\b['"]|rgba?\(|oklch\(|\.style\b|style:/i.test(mount), 'lab sets its own colours or styles');
  console.log(errs.length ? `FAIL ${id}\n  - ${errs.join('\n  - ')}` : `ok   ${id}`);
  bad += errs.length ? 1 : 0;
}
process.exit(bad ? 1 : 0);
