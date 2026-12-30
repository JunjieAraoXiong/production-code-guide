/* Production code guide: shell, router and widget kit. Page sessions add files in ../pages and do not edit this one. */
(function () {
  'use strict';
  const SOURCE = 'https://production-code-docs.vercel.app/docs/';
  const TOC = [
    ['Core concepts', [['separation-of-concerns', 'Structure and separation'], ['reusability', 'Reusability'], ['readability', 'Readability'], ['predictability', 'Predictability']]],
    ['Reliability', [['defensive-coding', 'Defensive coding'], ['error-handling', 'Error handling'], ['edge-cases', 'Edge cases'], ['input-validation', 'Input validation']]],
    ['Maintainability', [['configuration', 'Configuration'], ['consistency', 'Consistency'], ['logging', 'Structured logging'], ['scalability-mindset', 'Scalability']]],
    ['Advanced', [['idempotency', 'Idempotency'], ['security-basics', 'Security basics'], ['performance', 'Performance'], ['testing-mindset', 'Testing']]],
    ['Working in a team', [['code-ownership', 'Code ownership'], ['documentation', 'Documentation'], ['monitoring', 'Monitoring'], ['environment-aware', 'Environments']]],
  ];
  const ORDER = TOC.flatMap(([, items]) => items);
  const TITLES = Object.fromEntries(ORDER);
  const pages = {};
  const python = {};

  /* ---------- DOM ---------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k === 'className' ? 'class' : k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
    return el;
  }
  // Text with `code` spans. Everything stays text, so nothing in a page can become markup.
  const rich = (text) => String(text).split('`').map((part, i) => (i % 2 ? h('code', {}, part) : part));
  const toneClass = (tone) => (tone ? 't-' + tone : null);

  function codeBlock(source, label, language) {
    const comment = language === 'python' ? /(^|\s)# / : /(^|\s)\/\//;
    const lines = source.replace(/^\n+|\s+$/g, '').split('\n').map((line, i) => {
      const at = line.search(comment);
      return h('span', { class: 'line', 'data-n': i + 1 }, at < 0 ? line || '\u200b' : [line.slice(0, at), h('span', { class: 'rem' }, line.slice(at))]);
    });
    const el = h('pre', { class: 'code', tabindex: 0, role: 'region', 'aria-label': label || 'Code' }, h('code', {}, lines));
    el.light = (numbers) => {
      const on = new Set(numbers || []);
      el.classList.toggle('lit', on.size > 0);
      lines.forEach((line, i) => line.classList.toggle('on', on.has(i + 1)));
      const first = lines[Math.min(...on) - 1];
      if (first && el.scrollHeight > el.clientHeight) el.scrollTop = Math.max(0, first.offsetTop - el.offsetTop - 60);
    };
    return el;
  }

  function readings(items) {
    const cells = new Map();
    const el = h('dl', { class: 'readings' });
    const set = (label, value, tone) => {
      if (!cells.has(label)) {
        const dd = h('dd');
        cells.set(label, dd);
        el.append(h('div', {}, h('dt', {}, label), dd));
      }
      const dd = cells.get(label);
      dd.className = toneClass(tone) || '';
      dd.textContent = value;
    };
    (items || []).forEach((item) => set(...item));
    return { el, set };
  }

  /* ---------- Lab kit, handed to each page's lab.mount(root, ui) ---------- */
  function makeUi() {
    let alive = true;
    const cleanups = [];
    let nextId = 0;
    const ui = {
      h, rich, readings,
      code: codeBlock,
      get alive() { return alive; },
      // Resolves after ms. Never resolves once the reader has left the page.
      wait: (ms) => new Promise((done) => setTimeout(() => alive && done(), ms)),
      onCleanup: (fn) => cleanups.push(fn),
      controls: (...kids) => h('div', { class: 'controls' }, kids),
      pad: (...kids) => h('div', { class: 'pad' }, kids),
      button: (label, onClick) => {
        const el = h('button', { type: 'button', class: 'btn' }, label);
        el.addEventListener('click', async () => {
          el.disabled = true;
          try { await onClick(); } finally { el.disabled = false; }
        });
        return el;
      },
      select(label, options, value, onChange) {
        const el = h('select', { name: 'lab-' + nextId++, onchange: () => onChange && onChange(el.value) },
          options.map((o) => { const [v, text] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: v === value }, text); }));
        return { el: h('label', { class: 'field' }, label, el), get value() { return el.value; } };
      },
      range(label, { min = 0, max = 100, step = 1, value = min, unit = '' }, onChange) {
        const out = h('output', {}, value + unit);
        const el = h('input', { type: 'range', name: 'lab-' + nextId++, min, max, step });
        el.value = value;
        el.addEventListener('input', () => { out.textContent = el.value + unit; if (onChange) onChange(Number(el.value)); });
        return { el: h('label', { class: 'field' }, h('span', {}, label + ' ', out), el), get value() { return Number(el.value); } };
      },
      toggle(label, value, onChange) {
        const el = h('input', { type: 'checkbox', name: 'lab-' + nextId++, checked: !!value, onchange: () => onChange && onChange(el.checked) });
        return { el: h('label', { class: 'check' }, el, label), get value() { return el.checked; } };
      },
      text(label, value, onInput) {
        const el = h('input', { type: 'text', name: 'lab-' + nextId++, autocomplete: 'off', spellcheck: 'false' });
        el.value = value || '';
        el.addEventListener('input', () => onInput && onInput(el.value));
        return { el: h('label', { class: 'field' }, label, el), get value() { return el.value; }, set value(v) { el.value = v; } };
      },
      flow(names) {
        const cells = names.map((name) => h('li', {}, name));
        return {
          el: h('ol', { class: 'flow' }, cells),
          set: (i, state) => { if (state) cells[i].dataset.state = state; else delete cells[i].dataset.state; },
          reset: () => cells.forEach((cell) => delete cell.dataset.state),
        };
      },
      log(emptyText) {
        const el = h('ol', { class: 'log', role: 'log', tabindex: 0, 'aria-label': 'Output', 'data-empty': emptyText || 'Nothing has run yet.' });
        return {
          el,
          add: (text, tone) => { el.append(h('li', { class: toneClass(tone) }, text)); el.scrollTop = el.scrollHeight; },
          clear: () => el.replaceChildren(),
        };
      },
      table(heads) {
        const body = h('tbody');
        return {
          el: h('div', { class: 'pad scroll' }, h('table', { class: 'table' }, h('thead', {}, h('tr', {}, heads.map((t) => h('th', { scope: 'col' }, t)))), body)),
          rows: (rows) => body.replaceChildren(...rows.map((row) => h('tr', {}, row.map((cell) => h('td', {}, cell))))),
        };
      },
      // Two labelled columns. tone: 'bad' on the left, 'ok' on the right.
      split: (leftLabel, left, rightLabel, right) => h('div', { class: 'split' },
        h('div', { class: 'split__side split__side--bad' }, h('div', { class: 'label' }, leftLabel), left),
        h('div', { class: 'split__side split__side--ok' }, h('div', { class: 'label' }, rightLabel), right)),
    };
    return { ui, stop: () => { alive = false; cleanups.forEach((fn) => fn()); } };
  }

  /* ---------- Progress ---------- */
  const KEY = 'production-guide.v1';
  let progress = {};
  function load() {
    try { progress = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* unreadable: keep what this visit has */ }
  }
  load();
  function save(id, patch) {
    load(); // another tab may have saved since
    progress[id] = { ...progress[id], ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* private mode: progress lasts for this visit */ }
    drawSide();
  }
  const score = (id) => {
    const total = pages[id] ? pages[id].quiz.length : 3;
    return progress[id].quiz === total ? 'Done' : `${progress[id].quiz} of ${total}`;
  };
  const isDone = (id) => progress[id] && progress[id].quiz != null;

  /* ---------- Language: Python where a page has it, with React examples left in React ---------- */
  const LANG_KEY = 'production-guide.lang';
  let lang = 'python';
  try { if (localStorage.getItem(LANG_KEY) === 'javascript') lang = 'javascript'; } catch { /* keep Python */ }
  function inLanguage(page) {
    const py = python[page.id];
    if (lang !== 'python' || !py) return page;
    return {
      ...page,
      walk: py.walk.keep ? { ...page.walk, keep: py.walk.keep } : { ...py.walk, language: 'python' },
      compare: page.compare.map((item, i) => {
        const swap = py.compare[i];
        return swap.keep ? { ...item, keep: swap.keep } : { ...item, ...swap, language: 'python' };
      }),
      quiz: py.quiz || page.quiz,
      labNote: py.labNote,
    };
  }
  const keepNote = (reason) => reason && h('p', { class: 'keep' }, h('strong', {}, 'Still in JavaScript. '), rich(reason));
  function languageSwitch(page) {
    if (!python[page.id]) return null;
    const pick = (value, name) => h('button', { type: 'button', 'aria-pressed': String(lang === value), onclick: () => {
      lang = value;
      try { localStorage.setItem(LANG_KEY, value); } catch { /* lasts for this visit */ }
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
      main.querySelector('.lang [aria-pressed="true"]').focus({ preventScroll: true });
    } }, name);
    return h('div', { class: 'lang', role: 'group', 'aria-label': 'Language for the code' }, pick('python', 'Python'), pick('javascript', 'JavaScript'));
  }

  /* ---------- Page parts ---------- */
  function walkBlock(page, startStep) {
    const { code, steps } = page.walk;
    let current = -1;
    const listing = codeBlock(code, 'Code for these steps', page.walk.language);
    const text = h('div', { class: 'walk__text', 'aria-live': 'polite' });
    const slot = h('div');
    const buttons = steps.map((step, i) => h('button', { type: 'button', onclick: () => go(i) }, h('span', {}, String(i + 1)), h('span', {}, step.title)));
    const back = h('button', { type: 'button', class: 'btn', onclick: () => go(current - 1) }, 'Back');
    const next = h('button', { type: 'button', class: 'btn btn--primary', onclick: () => go(current === steps.length - 1 ? 0 : current + 1) });
    function go(i, quiet) {
      current = Math.max(0, Math.min(steps.length - 1, i));
      const step = steps[current];
      buttons.forEach((b, n) => (n === current ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
      text.replaceChildren(h('p', {}, rich(step.text)));
      listing.light(step.lines);
      slot.replaceChildren(...(step.state && step.state.length ? [readings(step.state).el] : []));
      back.disabled = current === 0;
      next.textContent = current === steps.length - 1 ? 'Start again' : 'Next step';
      if (!quiet) {
        try { history.replaceState(null, '', `#/${page.id}/${current + 1}`); } catch { /* some browsers refuse this on file: pages */ }
        const seen = (progress[page.id] && progress[page.id].step) || 0;
        if (current + 1 > seen) save(page.id, { step: current + 1 });
      }
    }
    const el = h('div', { class: 'panel walk' },
      h('div', { class: 'walk__left' }, h('ol', { class: 'walk__steps' }, buttons.map((b) => h('li', {}, b))), text, h('div', { class: 'walk__nav' }, back, next)),
      h('div', { class: 'walk__right' }, listing, slot));
    el.addEventListener('keydown', (e) => {
      if (e.target.closest('.code') || !['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
      e.preventDefault();
      go(current + (e.key === 'ArrowRight' ? 1 : -1));
    });
    go((startStep || 1) - 1, true);
    return h('section', { class: 'block' }, h('h2', {}, 'Step through it'), h('p', { class: 'note' }, rich(page.walk.intro)), keepNote(page.walk.keep), el);
  }

  function compareBlock(page) {
    const body = h('div', { role: 'tabpanel', id: 'compare-panel' });
    const tabs = page.compare.map((item, i) => h('button', { type: 'button', role: 'tab', id: 'tab-' + i, 'aria-controls': 'compare-panel', onclick: () => show(i) }, item.title));
    function show(i) {
      const item = page.compare[i];
      tabs.forEach((t, n) => { t.setAttribute('aria-selected', String(n === i)); t.tabIndex = n === i ? 0 : -1; });
      body.setAttribute('aria-labelledby', 'tab-' + i);
      body.replaceChildren(
        makeUi().ui.split('Breaks in production', codeBlock(item.wrong, 'Version that breaks', item.language), 'Holds up', codeBlock(item.right, 'Version that holds up', item.language)),
        h('div', { class: 'pad' }, h('p', {}, rich(item.why)), keepNote(item.keep)));
      body.lastChild.style.setProperty('border-top', 'var(--rule-hair) solid var(--color-rule)');
    }
    const list = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Examples' }, tabs);
    list.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const i = (tabs.indexOf(document.activeElement) + step + tabs.length) % tabs.length;
      show(i);
      tabs[i].focus();
    });
    show(0);
    return h('section', { class: 'block' }, h('h2', {}, 'Compare the code'), h('p', { class: 'note' }, 'The same job written twice. Pick an example.'), h('div', { class: 'panel' }, list, body));
  }

  function labBlock(page) {
    const root = h('div', { class: 'panel' });
    const kit = makeUi();
    try {
      page.lab.mount(root, kit.ui);
    } catch (err) {
      console.error(`Lab failed on ${page.id}`, err);
      root.replaceChildren(h('p', { class: 'pad' }, 'This simulator did not start. The rest of the page still works.'));
    }
    return { stop: kit.stop, el: h('section', { class: 'block' }, h('h2', {}, page.lab.title), h('p', { class: 'note' }, rich(page.lab.intro)), page.labNote && h('p', { class: 'note' }, rich(page.labNote)), root) };
  }

  function quizBlock(page) {
    const panel = h('div', { class: 'panel quiz' });
    function draw() {
      let answered = 0;
      let correct = 0;
      const score = h('p', { role: 'status' }, `${page.quiz.length} questions`);
      const sets = page.quiz.map((q) => {
        const why = h('p', { class: 'why', 'aria-live': 'polite' });
        const buttons = q.options.map((option, i) => h('button', { type: 'button', onclick: () => {
          buttons.forEach((b) => { b.disabled = true; });
          buttons[q.answer].classList.add('right');
          if (i !== q.answer) buttons[i].classList.add('wrong');
          else correct += 1;
          answered += 1;
          why.replaceChildren(...rich((i === q.answer ? 'Correct. ' : 'Not quite. ') + q.why));
          score.textContent = `${correct} of ${answered} correct`;
          if (answered === page.quiz.length) save(page.id, { quiz: correct });
        } }, rich(option)));
        return h('fieldset', {}, h('legend', {}, rich(q.q)), h('div', { class: 'options' }, buttons), why);
      });
      panel.replaceChildren(...sets, h('div', { class: 'pad foot' }, score, h('button', { type: 'button', class: 'btn', onclick: draw }, 'Reset answers')));
    }
    draw();
    return h('section', { class: 'block' }, h('h2', {}, 'Check yourself'), h('p', { class: 'note' }, 'Answer from memory, then read why.'), panel);
  }

  /* ---------- Screens ---------- */
  const side = document.getElementById('side');
  const main = document.getElementById('main');
  let stopLab = () => {};
  let route = '';

  function drawSide() {
    side.querySelectorAll('.side__group').forEach((g) => g.remove());
    side.append(...TOC.map(([name, items]) => h('ul', { class: 'side__group' }, h('li', { class: 'side__name' }, name),
      items.map(([id, title]) => h('li', {}, h('a', { class: 'item', href: '#/' + id, 'aria-current': route === id ? 'page' : null }, title,
        isDone(id) && h('span', { class: 'mark' }, score(id))))))));
  }

  function status(id) {
    if (!pages[id]) return 'Did not load';
    const p = progress[id] || {};
    if (p.quiz != null) return `Quiz ${p.quiz} of ${pages[id].quiz.length}`;
    if (p.step) return `Step ${Math.min(p.step, inLanguage(pages[id]).walk.steps.length)} of ${inLanguage(pages[id]).walk.steps.length}`;
    return 'Not started';
  }

  function home() {
    const nextUp = ORDER.find(([id]) => pages[id] && !isDone(id)) || ORDER[0];
    return [
      h('header', { class: 'head' }, h('h1', {}, 'Production code, one step at a time'),
        h('p', {}, 'Each page takes one idea apart: step through the code, run it, compare two versions, then test yourself.'),
        h('div', {}, h('a', { class: 'btn btn--primary', href: '#/' + nextUp[0] }, 'Go to ' + nextUp[1].toLowerCase())),
        h('p', { class: 'source' }, 'Made for personal study, and not affiliated with the author. All credit for the original guide goes to ',
          h('a', { href: 'https://github.com/nikhilhuh/Production-Code-Docs', target: '_blank', rel: 'noopener' }, 'nikhilhuh'), ', who wrote ',
          h('a', { href: 'https://production-code-docs.vercel.app/', target: '_blank', rel: 'noopener' }, 'Production Code'), '. The wording, code and simulators here are new.')),
      ...TOC.map(([name, items]) => h('section', { class: 'block' }, h('h2', {}, name),
        h('table', { class: 'table table--home' }, h('thead', {}, h('tr', {}, ['Page', 'The idea', 'Progress'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, items.map(([id, title]) => h('tr', {}, h('td', {}, h('a', { href: '#/' + id }, title)), h('td', {}, pages[id] ? rich(pages[id].idea) : ''), h('td', {}, status(id)))))))),
    ];
  }

  function screen(id, step) {
    const page = pages[id] && inLanguage(pages[id]);
    const source = h('p', { class: 'source' }, 'Based on ', h('a', { href: SOURCE + id, target: '_blank', rel: 'noopener' }, 'the Production Code guide'), ' by nikhilhuh. Made for personal study.');
    if (!page) return [h('header', { class: 'head' }, h('h1', {}, TITLES[id]), h('p', {}, 'This page did not load. Reload to try again, or read the original.'), source)];
    const at = ORDER.findIndex(([x]) => x === id);
    const lab = labBlock(page);
    stopLab = lab.stop;
    const link = (entry, label) => (entry ? h('a', { href: '#/' + entry[0] }, `${label}: ${entry[1]}`) : h('span'));
    return [h('header', { class: 'head' }, h('h1', {}, TITLES[id]), h('p', {}, rich(page.idea)), languageSwitch(page), source),
      walkBlock(page, step), lab.el, compareBlock(page), quizBlock(page),
      h('nav', { class: 'links', 'aria-label': 'Next and previous page' }, link(ORDER[at - 1], 'Previous'), link(ORDER[at + 1], 'Next'))];
  }

  function render() {
    const [, id = '', step] = location.hash.split('/');
    stopLab();
    stopLab = () => {};
    route = TITLES[id] ? id : '';
    document.title = (route ? TITLES[route] + ', ' : '') + 'Production code guide';
    side.classList.remove('open');
    menu.setAttribute('aria-expanded', 'false');
    drawSide();
    main.replaceChildren(...(route ? screen(route, Number(step) || 1) : home()));
    window.scrollTo(0, 0);
  }

  const menu = h('button', { type: 'button', class: 'btn side__menu', 'aria-expanded': 'false', 'aria-controls': 'side', onclick: () => menu.setAttribute('aria-expanded', String(side.classList.toggle('open'))) }, 'Pages');
  side.append(h('div', { class: 'side__top' }, h('a', { class: 'brand', href: '#/' }, 'Production code'), menu));

  window.Guide = { page: (page) => { pages[page.id] = page; }, python: (id, version) => { python[id] = version; }, pages, pythonPages: python, start: () => { render(); window.addEventListener('hashchange', render); window.addEventListener('storage', () => { load(); drawSide(); }); } };
})();
