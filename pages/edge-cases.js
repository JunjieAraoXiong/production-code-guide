Guide.page({
  id: 'edge-cases',
  idea: 'Bugs gather at the edges: nothing, one, the last one, and one past the last.',

  walk: {
    intro: 'A search found 23 results, shown 10 at a time. Someone opens an old link to page 9, which no longer exists. Follow the numbers.',
    code: `
function getPage(items, page, size) {
  if (items.length === 0) {
    return { rows: [], page: 1, pages: 1, label: 'No results' };
  }

  const perPage = clamp(Math.trunc(size) || 10, 1, 100);
  const pages = Math.ceil(items.length / perPage);
  const current = clamp(Math.trunc(page) || 1, 1, pages);

  const start = (current - 1) * perPage;
  const end = Math.min(start + perPage, items.length);

  return {
    rows: items.slice(start, end),
    page: current,
    pages,
    label: \`\${start + 1} to \${end} of \${items.length}\`,
  };
}

function clamp(n, low, high) {
  return Math.min(high, Math.max(low, n));
}`,
    steps: [
      { title: 'Deal with nothing first', text: 'An empty list has no first row, so "1 to 10 of 0" would be nonsense. Give it its own answer and the rest of the function can count on at least one item. We have 23, so we carry on.', lines: [2, 3, 4], state: [['items.length', '23', 'ok']] },
      { title: 'Make the size safe to divide by', text: 'A size of 0 would mean dividing by zero on the next line. `|| 10` replaces 0 and `NaN` with a default, and `clamp` keeps the rest between 1 and 100.', lines: [6, 21, 22, 23], state: [['size', '10'], ['perPage', '10', 'ok']] },
      { title: 'Count the last, short page', text: '23 divided by 10 is 2.3. Rounding down would lose the last three results, so round up. With exactly 20 items this gives 2, with no empty page at the end.', lines: [7], state: [['23 / 10', '2.3'], ['pages', '3', 'ok']] },
      { title: 'Pull the page back in range', text: 'Page 9 of 3 does not exist. `clamp` moves it to the nearest page that does. Page 0 and page -4 would both become 1.', lines: [8], state: [['page asked for', '9', 'bad'], ['current', '3', 'ok']] },
      { title: 'Stop at the last item', text: 'The third page starts at index 20 and would like to run to 30. Only 23 items exist, so `Math.min` stops it there.', lines: [10, 11], state: [['start', '20'], ['start + perPage', '30', 'bad'], ['end', '23', 'ok']] },
      { title: 'Report what really happened', text: 'Return the page you used, not the page you were asked for. The buttons and the label then agree with the rows on screen.', lines: [13, 14, 15, 16, 17, 18], state: [['rows', '3'], ['page', '3 of 3'], ['Reader sees', '21 to 23 of 23', 'person']] },
    ],
  },

  lab: {
    title: 'Push it off the edge',
    intro: 'Each row is a number, so you can see which ones come back. Drag the page past the end, below 1, and set the size to 0. Then test every setting at once to find the edges you missed.',
    mount(root, ui) {
      const LIMITS = { count: [0, 60], size: [0, 20], page: [-3, 12] };
      const listOf = (count) => Array.from({ length: count }, (_, i) => i + 1);
      const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

      function naive(items, page, size) {
        const pages = Math.ceil(items.length / size);
        const start = (page - 1) * size;
        return {
          rows: items.slice(start, start + size),
          page,
          pages,
          label: `${start + 1} to ${start + size} of ${items.length}`,
          back: true,
          next: true,
        };
      }
      function careful(items, page, size) {
        if (items.length === 0) return { rows: [], page: 1, pages: 1, label: 'No results', back: false, next: false };
        const perPage = clamp(Math.trunc(size) || 10, 1, 100);
        const pages = Math.ceil(items.length / perPage);
        const current = clamp(Math.trunc(page) || 1, 1, pages);
        const start = (current - 1) * perPage;
        const end = Math.min(start + perPage, items.length);
        return { rows: items.slice(start, end), page: current, pages, label: `${start + 1} to ${end} of ${items.length}`, back: current > 1, next: current < pages };
      }

      // What a reader would call broken, checked on the result alone.
      const PROBLEMS = [
        ['The page count is not a usable number', (r) => !Number.isFinite(r.pages)],
        ['The page number does not exist', (r) => Number.isFinite(r.pages) && (r.page < 1 || r.page > Math.max(1, r.pages))],
        ['There are items, but no rows show', (r, count) => count > 0 && r.rows.length === 0],
        ['Rows show for a page that does not exist', (r) => r.rows.length > 0 && r.page < 1],
        ['The label counts items that do not exist', (r, count) => { const m = r.label.match(/^(-?\d+) to (-?\d+)/); return Boolean(m) && (Number(m[1]) < 1 || Number(m[2]) > count); }],
        ['A button leads to a page that does not exist', (r) => (r.back && r.page <= 1) || (r.next && !(r.page < r.pages))],
      ];
      const problemsIn = (result, count) => PROBLEMS.filter(([, test]) => test(result, count)).map(([name]) => name);

      const side = () => {
        const facts = ui.readings();
        const verdict = ui.readings();
        return { facts, verdict, el: ui.h('div', {}, facts.el, verdict.el) };
      };
      const left = side();
      const right = side();
      function show({ facts: out, verdict }, r, count) {
        const problems = problemsIn(r, count);
        out.set('Rows', r.rows.length ? r.rows.join(', ') : 'none', r.rows.length || count === 0 ? null : 'bad');
        out.set('Label', r.label, 'person');
        out.set('Page', `${r.page} of ${r.pages}`);
        out.set('Buttons that work', [r.back && 'Back', r.next && 'Next'].filter(Boolean).join(', ') || 'none');
        verdict.set('Problems', problems.length ? problems.join('. ') + '.' : 'None', problems.length ? 'bad' : 'ok');
      }
      function draw() {
        const items = listOf(count.value);
        show(left, naive(items, page.value, size.value), items.length);
        show(right, careful(items, page.value, size.value), items.length);
      }

      const span = ([min, max], value) => ({ min, max, value });
      const count = ui.range('Items', span(LIMITS.count, 23), draw);
      const size = ui.range('Page size', span(LIMITS.size, 10), draw);
      const page = ui.range('Page asked for', span(LIMITS.page, 3), draw);

      const totals = ui.readings([['Settings tested', 'none yet', 'quiet'], ['Naive version broke on', 'not run', 'quiet'], ['Careful version broke on', 'not run', 'quiet']]);
      const found = ui.table(['What broke in the naive version', 'How often', 'Try this']);
      const foundBox = ui.h('div', { hidden: true }, found.el);

      function testAll() {
        const seen = new Map();
        let tested = 0;
        let naiveBroke = 0;
        let carefulBroke = 0;
        for (let c = LIMITS.count[0]; c <= LIMITS.count[1]; c++) {
          const items = listOf(c);
          for (let s = LIMITS.size[0]; s <= LIMITS.size[1]; s++) {
            for (let p = LIMITS.page[0]; p <= LIMITS.page[1]; p++) {
              tested += 1;
              const problems = problemsIn(naive(items, p, s), c);
              if (problems.length) naiveBroke += 1;
              if (problemsIn(careful(items, p, s), c).length) carefulBroke += 1;
              for (const name of problems) {
                const entry = seen.get(name) || { times: 0, distance: Infinity };
                entry.times += 1;
                // Suggest the failing setting closest to an ordinary one.
                const distance = Math.abs(c - 23) + Math.abs(s - 10) + Math.abs(p - 2);
                if (distance < entry.distance) Object.assign(entry, { distance, example: `Items ${c}, size ${s}, page ${p}` });
                seen.set(name, entry);
              }
            }
          }
        }
        const share = (n) => `${n.toLocaleString('en')} (${Math.round((n / tested) * 100)}%)`;
        totals.set('Settings tested', tested.toLocaleString('en'));
        totals.set('Naive version broke on', share(naiveBroke), naiveBroke ? 'bad' : 'ok');
        totals.set('Careful version broke on', share(carefulBroke), carefulBroke ? 'bad' : 'ok');
        found.rows([...seen].sort((a, b) => b[1].times - a[1].times).map(([name, entry]) => [name, entry.times.toLocaleString('en'), entry.example]));
        foundBox.hidden = false;
      }

      draw();
      root.append(
        ui.controls(count.el, size.el, page.el),
        ui.split('Naive: trusts every number', left.el, 'Careful: checks the edges', right.el),
        ui.controls(ui.button('Test every setting', testAll)),
        totals.el,
        foundBox,
      );
    },
  },

  compare: [
    {
      title: 'An empty list',
      wrong: `
const Inbox = ({ messages }) => (
  <>
    <h2>Newest: {messages[0].subject}</h2>
    <MessageList items={messages} />
  </>
);`,
      right: `
const Inbox = ({ messages }) => {
  if (messages.length === 0) {
    return <Empty text="No messages yet." />;
  }

  return (
    <>
      <h2>Newest: {messages[0].subject}</h2>
      <MessageList items={messages} />
    </>
  );
};`,
      why: 'Every new account starts with an empty inbox, so the left version crashes for each new user on their first day. You never see it, because your own test account has messages.',
    },
    {
      title: 'First and last page',
      wrong: `
<button onClick={() => go(page - 1)}>Back</button>
<span>Page {page} of {pages}</span>
<button onClick={() => go(page + 1)}>Next</button>`,
      right: `
<button
  disabled={page <= 1}
  onClick={() => go(page - 1)}
>Back</button>
<span>Page {page} of {pages}</span>
<button
  disabled={page >= pages}
  onClick={() => go(page + 1)}
>Next</button>`,
      why: 'Use `<=` and `>=`, not `===`. If results are deleted while someone is on page 9 of what is now 3, `page === pages` is false and Next stays on.',
    },
    {
      title: 'Very long text',
      wrong: `
<textarea value={bio} onChange={onType} />
<button onClick={() => save(bio)}>Save</button>`,
      right: `
const MAX = 160;
const used = [...bio.trim()].length;

<textarea value={bio} onChange={onType} />
<p>{used} of {MAX} characters</p>
<button
  disabled={used === 0 || used > MAX}
  onClick={() => save(bio.trim())}
>Save</button>`,
      why: 'Someone will paste a whole essay. Let it in, show the count and let them trim it: cutting it off silently loses their words. `[...bio]` counts most emoji as one, while `bio.length` counts them as two. The server needs the same limit.',
    },
    {
      title: 'Numbers out of range',
      wrong: `
const salePrice = (price, percentOff) =>
  price - price * (percentOff / 100);

const nextQty = (qty, change) => qty + change;

salePrice(80, 150); // -40, the shop pays you
nextQty(1, -2);     // -1 lamps`,
      right: `
const salePrice = (price, percentOff) => {
  if (!(percentOff >= 0 && percentOff <= 100)) {
    throw new RangeError('Discount must be 0 to 100');
  }
  return price - price * (percentOff / 100);
};

const nextQty = (qty, change, stock) =>
  Math.min(stock, Math.max(0, qty + change));`,
      why: 'Two ways to handle a limit. A quantity can be clamped: one click too many should stop at 0. A 150% discount is a mistake, and clamping it to 100% gives the item away, so refuse it.',
    },
    {
      title: 'Dividing by zero',
      wrong: `
const perGuest = (cost, guests) => cost / guests;

label.textContent = '$' + perGuest(300, 0);
// $Infinity`,
      right: `
const perGuest = (cost, guests) =>
  guests > 0 ? cost / guests : null;

const share = perGuest(300, 0);
label.textContent = share === null
  ? 'Add a guest to split the cost.'
  : '$' + share.toFixed(2);`,
      why: 'JavaScript does not stop you: `300 / 0` is `Infinity` and `0 / 0` is `NaN`. Returning 0 would claim the party is free. `null` makes the caller decide what to say.',
    },
  ],

  quiz: [
    { q: 'A list has 40 items, 10 per page. The page count is `Math.floor(40 / 10) + 1`. What goes wrong?', options: ['Nothing, it gives 4', 'It gives 5, and the last page is empty', 'It gives `NaN`'], answer: 1, why: 'It works for 23 items and fails for exact multiples, which is why it slips through. `Math.ceil(40 / 10)` gives 4.' },
    { q: 'The page size is 10. Which list lengths are the best ones to test?', options: ['0, 1, 10 and 11', '5, 15 and 25', '100, 1,000 and 10,000'], answer: 0, why: 'Nothing, one, exactly full, and one too many. Each takes a different path. 5, 15 and 25 all behave alike.' },
    { q: 'For page -1 with size 10, the code runs `items.slice(-20, -10)`. What happens?', options: ['It throws an error', 'It returns an empty list', 'It counts from the end and returns the wrong rows'], answer: 2, why: 'Negative numbers are allowed in `slice`, and they count back from the end. If the list is long enough you get real rows, no error and no hint that they are wrong.' },
  ],
});
