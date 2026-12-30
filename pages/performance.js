Guide.page({
  id: 'performance',
  idea: 'Measure first, then stop doing work nobody will see.',

  walk: {
    intro: 'Someone types `lamp` into a search box over 40,000 products. Watch how four key presses become one request and a short list.',
    code: `
function ProductSearch() {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { signal } = controller;
        setItems(await searchProducts(query, { signal }));
      } catch (err) {
        if (err.name !== 'AbortError') showError(err);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <VirtualList items={items} rowHeight={48} />
    </>
  );
}`,
    steps: [
      { title: 'A key is pressed', text: 'The input updates at once, so typing feels quick. That part must never wait. The search is the slow part, and it can.', lines: [25, 26], state: [['Box shows', 'l', 'person'], ['Requests', '0']] },
      { title: 'Start a short timer', text: 'The effect runs because `query` changed. It does not search yet. It sets a timer for 300 ms, which is longer than the usual gap between two keys.', lines: [7, 14], state: [['Timer', '300 ms'], ['Requests', '0']] },
      { title: 'The next key cancels it', text: 'React runs the cleanup before the next effect, so the old timer never fires. This happens for `l`, `la` and `lam`. This is debouncing: wait for a pause, then act once.', lines: [16, 17], state: [['Box shows', 'lamp', 'person'], ['Timers cancelled', '3'], ['Requests', '0', 'ok']] },
      { title: 'A pause, so search', text: 'Nobody has typed for 300 ms. One request goes out, for the word the person meant.', lines: [9, 10], state: [['Query', 'lamp'], ['Requests', '1', 'ok']] },
      { title: 'Drop answers nobody needs', text: 'If they type again while waiting, the cleanup aborts the old request. Without that, a slow reply for `lamp` could land after the reply for `lamps` and show the wrong list.', lines: [18, 20], state: [['Old request', 'aborted', 'ok'], ['List', 'matches the box', 'ok']] },
      { title: 'Draw only what fits', text: 'The search found 1,200 products, but the screen fits about a dozen. A virtual list creates rows for the visible part and reuses them while scrolling.', lines: [28], state: [['Found', '1,200'], ['Rows on the page', '16', 'ok']] },
    ],
  },

  lab: {
    title: 'Count the calls',
    intro: 'Each key could start a search. Plain searches on every key. A throttle searches at most once per wait. A debounce waits until you pause, then searches once. Press Type for me and compare the calls. Then turn off the final call and run it again: the throttle ends on old text. The time per call is simulated.',
    mount(root, ui) {
      const text = ui.text('Type a search', '', () => onKey());
      const wait = ui.range('Wait', { min: 50, max: 1000, step: 50, value: 300, unit: ' ms' }, reset);
      const cost = ui.range('Work per call, simulated', { min: 5, max: 60, step: 5, value: 20, unit: ' ms' }, draw);
      const trailing = ui.toggle('Throttle makes a final call', true, reset);
      const table = ui.table(['Handler', 'Calls', 'Time spent', 'Last text it handled', 'Up to date']);
      const out = ui.readings([['Keys pressed', '0'], ['Calls saved by throttling', '0'], ['Calls saved by debouncing', '0']]);
      const log = ui.log('Throttled and debounced calls appear here with their times.');

      const handlers = {
        plain: { name: 'Plain, every key' },
        throttled: { name: 'Throttled, at most once per wait' },
        debounced: { name: 'Debounced, after a pause' },
      };
      let keys;
      let startedAt;
      let lastThrottle;
      let throttleTimer;
      let debounceTimer;
      let round = 0;

      function stopTimers() {
        clearTimeout(throttleTimer);
        clearTimeout(debounceTimer);
        throttleTimer = debounceTimer = undefined;
      }

      function call(which) {
        const handler = handlers[which];
        handler.calls += 1;
        handler.saw = text.value;
        if (which !== 'plain') log.add(`${Math.round(performance.now() - startedAt)} ms, ${which}: "${text.value}"`);
        draw();
      }

      function runThrottled() {
        throttleTimer = undefined;
        lastThrottle = performance.now();
        call('throttled');
      }

      function onKey() {
        const now = performance.now();
        if (startedAt === undefined) startedAt = now;
        keys += 1;

        call('plain');

        const left = wait.value - (now - lastThrottle);
        if (left <= 0 && throttleTimer === undefined) runThrottled();
        else if (trailing.value && throttleTimer === undefined) throttleTimer = setTimeout(runThrottled, left);

        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => call('debounced'), wait.value);
        draw();
      }

      function draw() {
        const { plain, throttled, debounced } = handlers;
        table.rows(Object.values(handlers).map((x) => {
          const fresh = x.saw === text.value;
          return [
            x.name,
            String(x.calls),
            x.calls * cost.value + ' ms',
            x.saw === undefined ? 'nothing yet' : `"${x.saw}"`,
            keys ? ui.h('span', { class: fresh ? 't-ok' : 't-bad' }, fresh ? 'yes' : 'no') : '',
          ];
        }));
        out.set('Keys pressed', String(keys));
        out.set('Calls saved by throttling', String(plain.calls - throttled.calls), 'ok');
        out.set('Calls saved by debouncing', String(plain.calls - debounced.calls), 'ok');
      }

      function reset() {
        round += 1;
        stopTimers();
        keys = 0;
        startedAt = undefined;
        lastThrottle = -Infinity;
        text.value = '';
        for (const x of Object.values(handlers)) { x.calls = 0; x.saw = undefined; }
        log.clear();
        draw();
      }

      // The same burst each time, so two settings can be compared fairly.
      async function typeForMe() {
        reset();
        const mine = round;
        const phrase = 'desk lamp with a shade';
        for (let i = 0; i < phrase.length; i++) {
          await ui.wait(phrase[i] === ' ' ? 220 : 80 + (i % 4) * 25);
          if (mine !== round) return;
          text.value = phrase.slice(0, i + 1);
          onKey();
        }
        await ui.wait(wait.value + 50);
      }

      reset();
      ui.onCleanup(stopTimers);
      root.append(
        ui.controls(text.el, wait.el, cost.el, trailing.el),
        ui.controls(ui.button('Type for me', typeForMe), ui.button('Reset', reset)),
        table.el, out.el, log.el,
      );
    },
  },

  compare: [
    {
      title: 'Expensive calculations',
      wrong: `
function Report({ rows, year, theme }) {
  const totals = addUpByMonth(rows, year);
  return <Chart data={totals} theme={theme} />;
}`,
      right: `
function Report({ rows, year, theme }) {
  const totals = useMemo(
    () => addUpByMonth(rows, year),
    [rows, year],
  );
  return <Chart data={totals} theme={theme} />;
}`,
      why: 'Switching the theme should not add up 40,000 rows again. Use the Profiler to find out whether the work is slow first: `useMemo` on a cheap filter gains nothing. If your project uses React Compiler, it does most of this for you.',
    },
    {
      title: 'Stable props',
      wrong: `
const Row = memo(function Row({ item, onPick }) {
  return <li onClick={() => onPick(item.id)}>...</li>;
});

const List = ({ items, pick }) => items.map((i) => (
  <Row key={i.id} item={i}
    onPick={(id) => pick(id)} />
));`,
      right: `
const Row = memo(function Row({ item, onPick }) {
  return <li onClick={() => onPick(item.id)}>...</li>;
});

function List({ items, pick }) {
  const onPick = useCallback(
    (id) => pick(id),
    [pick],
  );
  return items.map((i) => (
    <Row key={i.id} item={i} onPick={onPick} />
  ));
}`,
      why: 'When a parent renders, its children render too, unless they are wrapped in `memo` and their props are unchanged. A new function on every render breaks the second half. You need both `memo` and a stable function, or neither helps.',
    },
    {
      title: 'Resize and scroll',
      wrong: `
useEffect(() => {
  window.addEventListener('resize', updateLayout);
}, []);`,
      right: `
useEffect(() => {
  const onResize = throttle(updateLayout, 100);
  window.addEventListener('resize', onResize);

  return () => {
    window.removeEventListener('resize', onResize);
    onResize.cancel();
  };
}, []);`,
      why: 'Dragging a window edge can fire this on every frame. A throttle runs it at most ten times a second. The cleanup matters as much: without it, each visit to the page leaves another listener behind.',
    },
    {
      title: 'Effects that loop',
      wrong: `
const options = { roomId };

useEffect(() => {
  loadMessages(options).then(setMessages);
}, [options]);`,
      right: `
useEffect(() => {
  let current = true;
  loadMessages({ roomId }).then((list) => {
    if (current) setMessages(list);
  });
  return () => { current = false; };
}, [roomId]);`,
      why: '`options` is a new object on every render. The effect sets state, which renders again, which makes a new object, and so on forever. Depend on the plain value and build the object inside.',
    },
    {
      title: 'Heavy work',
      wrong: `
const onImport = (rows) => {
  // The page freezes until this returns
  setReport(buildReport(rows));
};`,
      right: `
let latest = 0;

const onImport = (rows) => {
  latest += 1;
  setBusy(true);
  worker.postMessage({ id: latest, rows });
};

worker.onmessage = ({ data }) => {
  if (data.id !== latest) return; // an older job
  setReport(data.report);
  setBusy(false);
};`,
      why: 'A worker runs on its own thread, so the page can still scroll and respond. The id keeps an older, slower job from replacing the newest report. Sending data copies it, so small jobs are quicker without a worker.',
    },
  ],

  quiz: [
    { q: 'A search should run once the person stops typing. Which do you use?', options: ['Debounce', 'Throttle', 'A web worker'], answer: 0, why: 'Debouncing waits for a pause. Throttling keeps running at a steady pace during the typing, which suits scrolling better.' },
    { q: 'The page feels slow. What comes first?', options: ['Wrap everything in `useMemo`', 'Move the code to a worker', 'Record it in a profiler'], answer: 2, why: 'Guesses are often wrong. A recording shows which work takes the time, and tells you afterwards whether your change helped.' },
    { q: 'A `memo` child still renders every time. What is a likely cause?', options: ['It has a `key`', 'A prop is a new object or function each render', 'It uses `useState`'], answer: 1, why: '`memo` compares each prop with the one before. `{ id: 1 }` made twice gives two different objects, so the check fails.' },
  ],
});
