// Checks the Python versions against PYTHON.md. Usage: node guide/tools/check-python.mjs [id ...]
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
const root = new URL('..', import.meta.url);
const all = [...readFileSync(new URL('index.html', root), 'utf8').matchAll(/python\/([a-z-]+)\.js/g)].map((m) => m[1]);
const ids = process.argv.slice(2).length ? process.argv.slice(2) : all;
const load = (path, sandbox) => vm.runInNewContext(readFileSync(new URL(path, root), 'utf8'), sandbox, { filename: path });
const parse = (samples) => JSON.parse(spawnSync('python3', ['-I', '-c', `
import ast, json, sys, warnings
warnings.simplefilter("error")
out = []
for name, code in json.load(sys.stdin):
    try: compile(code, name, "exec", ast.PyCF_ALLOW_TOP_LEVEL_AWAIT, dont_inherit=True)
    except Exception as e: out.append(f"{name}: {e}")
print(json.dumps(out))`], { input: JSON.stringify(samples), encoding: 'utf8' }).stdout);
let bad = 0;
for (const id of ids) {
  if (!existsSync(new URL(`python/${id}.js`, root))) { console.log(`MISSING ${id}`); bad++; continue; }
  const errs = [];
  const need = (ok, msg) => { if (!ok) errs.push(msg); };
  let py;
  let page;
  try {
    load(`pages/${id}.js`, { Guide: { page: (p) => { page = p; } } });
    load(`python/${id}.js`, { Guide: { python: (name, v) => { need(name === id, `registered as ${name}`); py = v; } } });
  } catch (e) { errs.push(String(e)); }
  if (py) {
    const samples = [];
    const code = (name, text, width) => {
      const clean = String(text).replace(/^\n+|\s+$/g, '');
      samples.push([name, clean]);
      need(Math.max(...clean.split('\n').map((l) => l.length)) <= width, `${name} has a line over ${width} characters`);
      return clean.split('\n');
    };
    if (py.walk?.keep) need(py.walk.keep.length <= 260, 'walk.keep over 260 characters');
    else {
      const lines = code('walk', py.walk?.code, 66);
      need(lines.length >= 8 && lines.length <= 36, `walk has ${lines.length} lines, want 8 to 36`);
      need(py.walk?.intro, 'walk.intro missing');
      const steps = py.walk?.steps || [];
      need(steps.length >= 4 && steps.length <= 7, `${steps.length} steps, want 4 to 7`);
      steps.forEach((s, i) => {
        need(s.title && s.title.length <= 34, `step ${i + 1} title missing or over 34 characters`);
        need(s.text && s.text.length <= 280, `step ${i + 1} text is ${s.text?.length} characters, max 280`);
        need(s.lines?.length && s.lines.every((n) => n >= 1 && n <= lines.length && lines[n - 1].trim()), `step ${i + 1} lines are missing, blank or out of range`);
        need(!s.state || (s.state.length <= 3 && s.state.every((r) => r.length >= 2 && typeof r[1] === 'string')), `step ${i + 1} state: up to 3 of [label, 'value', tone]`);
      });
    }
    need(py.compare?.length === page.compare.length, `${py.compare?.length} compare items, want ${page.compare.length}`);
    (py.compare || []).forEach((c, i) => {
      if (c.keep) { need(c.keep.length <= 260, `compare ${i + 1} keep over 260 characters`); return; }
      need(c.wrong && c.right && c.why, `compare ${i + 1} incomplete`);
      if (c.title) need(c.title.length <= 28, `compare ${i + 1} title over 28 characters`);
      code(`compare ${i + 1} wrong`, c.wrong, 54);
      code(`compare ${i + 1} right`, c.right, 54);
    });
    if (py.quiz) {
      need(py.quiz.length === 3, 'want 3 quiz questions');
      py.quiz.forEach((q, i) => need(q.q && q.why && q.options?.length === 3 && q.answer in q.options, `quiz ${i + 1} incomplete`));
      need(new Set(py.quiz.map((q) => q.answer)).size > 1, 'every quiz answer is in the same position');
    }
    errs.push(...parse(samples));
  }
  console.log(errs.length ? `FAIL ${id}\n  - ${errs.join('\n  - ')}` : `ok   ${id}`);
  bad += errs.length ? 1 : 0;
}
process.exit(bad ? 1 : 0);
