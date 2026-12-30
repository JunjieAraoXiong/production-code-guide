Guide.page({
  id: 'testing-mindset',
  idea: 'A good test fails when the behaviour breaks, and stays quiet when you tidy up.',

  walk: {
    intro: 'A password reset link works once, for one hour. Write code that is easy to test, then pin that rule down.',
    code: `
// resetLink.js
const HOUR = 60 * 60 * 1000;

export function linkStatus(link, now) {
  if (link.usedAt) return 'used';
  if (now - link.sentAt >= HOUR) return 'expired';
  return 'valid';
}

// resetLink.test.js
const sentAt = Date.parse('2026-03-01T09:00:00Z');
const minutesLater = (n) => sentAt + n * 60 * 1000;

test('a fresh link is valid', () => {
  const status = linkStatus({ sentAt }, minutesLater(10));
  expect(status).toBe('valid');
});

test('a link expires at exactly one hour', () => {
  const at = (n) => linkStatus({ sentAt }, minutesLater(n));
  expect(at(59)).toBe('valid');
  expect(at(60)).toBe('expired');
});

test('a used link stays used', () => {
  const link = { sentAt, usedAt: minutesLater(5) };
  expect(linkStatus(link, minutesLater(10))).toBe('used');
});`,
    steps: [
      { title: 'Pass the clock in', text: 'If the function called `Date.now()` itself, a test would have to wait an hour or fake the clock. Taking `now` as an input makes the answer depend only on what you pass.', lines: [4], state: [['Inputs', 'link, now'], ['Hidden inputs', 'none', 'ok']] },
      { title: 'Choose a fixed moment', text: 'The tests use one made-up start time, and count minutes from there. They give the same result today, next year and on any machine.', lines: [11, 12], state: [['Sent at', '09:00'], ['Depends on today', 'no', 'ok']] },
      { title: 'Test the ordinary case', text: 'Start with what happens most. The name says the rule in plain words, so a failure reads like a sentence.', lines: [14, 15, 16, 17], state: [['Clock', '09:10'], ['Result', 'valid', 'ok']] },
      { title: 'Test both sides of the edge', text: 'Rules break at their limits. One minute before the hour and the hour itself are worth more than ten times in the middle.', lines: [19, 20, 21, 22, 23], state: [['09:59', 'valid', 'ok'], ['10:00', 'expired', 'ok']] },
      { title: 'Test the unhappy path', text: 'This link is only ten minutes old, but someone has used it. A second use must be refused, and that is easy to forget.', lines: [25, 26, 27, 28], state: [['Used at', '09:05'], ['Result', 'used', 'ok']] },
      { title: 'Check that the test can fail', text: 'Change `>=` to `>` and run it again. The edge test goes red, so it is guarding something. A test you have never seen fail may not check anything.', lines: [6, 22], state: [['Expected', 'expired'], ['Received', 'valid', 'bad'], ['Tests failing', '1 of 3', 'bad']] },
    ],
  },

  lab: {
    title: 'Change the code, watch the tests',
    intro: 'Pick a change to an order total. The code below is the code that runs, and both sets of tests run against it. Look for two failures: a bug that nobody catches, and an alarm when nothing is wrong.',
    mount(root, ui) {
      const parts = {
        sum(items) {
          return items.reduce((total, price) => total + price, 0);
        },
        discount(amount, percent) {
          return amount - Math.round(amount * percent / 100);
        },
        shipping(amount) {
          return amount >= 5000 ? 0 : 500;
        },
      };

      function orderTotal(items, percent, use) {
        const goods = use.sum(items);
        const price = use.discount(goods, percent);
        return price + use.shipping(price);
      }

      function tidyTotal(items, percent) {
        let goods = 0;
        for (const item of items) goods += item;
        const price = goods - Math.round(goods * percent / 100);
        return price >= 5000 ? price : price + 500;
      }

      function earlyShipping(items, percent, use) {
        const goods = use.sum(items);
        const price = use.discount(goods, percent);
        return price + use.shipping(goods);
      }

      const lateShipping = {
        shipping(amount) {
          return amount > 5000 ? 0 : 500;
        },
      };
      const wrongWay = {
        discount(amount, percent) {
          return amount + Math.round(amount * percent / 100);
        },
      };

      const versions = {
        same: { name: 'Nothing, the original', total: orderTotal, show: orderTotal },
        tidy: { name: 'Tidy-up: one function, no helpers', total: tidyTotal, show: tidyTotal },
        edge: { name: 'Bug: free shipping starts too late', total: orderTotal, swap: lateShipping, show: lateShipping.shipping },
        plus: { name: 'Bug: the coupon adds money', total: orderTotal, swap: wrongWay, show: wrongWay.discount },
        order: { name: 'Bug: shipping ignores the coupon', total: earlyShipping, show: earlyShipping },
      };

      const money = (cents) => '$' + (cents / 100).toFixed(2);
      const partsOf = (v) => ({ ...parts, ...v.swap });

      // Tests of behaviour: give an order, check the price.
      const behaviour = [
        { name: 'two $10 items cost $25 with shipping', items: [1000, 1000], percent: 0, want: 2500 },
        { name: 'a 10% coupon comes off the goods', items: [2000], percent: 10, want: 2300 },
        { name: 'a coupon can take you under free shipping', items: [6000], percent: 20, want: 5300 },
        { name: 'exactly $50 ships free', items: [5000], percent: 0, want: 5000, edge: true },
      ];
      const runBehaviour = (v, t) => {
        const got = v.total(t.items, t.percent, partsOf(v));
        return got === t.want ? null : `got ${money(got)}, wanted ${money(t.want)}`;
      };

      // Tests of internals: watch which helpers get called, and with what.
      const internals = [
        { name: 'calls sum() once', check: (c) => (c.sum.length === 1 ? null : `called ${c.sum.length} times`) },
        { name: 'passes the sum to discount()', check: (c) => (c.discount.length && c.discount[0].args[0] === c.sum[0].result ? null : c.discount.length ? 'got another number' : 'never called') },
        { name: 'passes the discounted price to shipping()', check: (c) => (c.shipping.length && c.shipping[0].args[0] === c.discount[0].result ? null : c.shipping.length ? 'got another number' : 'never called') },
      ];
      function watch(v) {
        const calls = {};
        const watched = {};
        for (const [name, fn] of Object.entries(partsOf(v))) {
          calls[name] = [];
          watched[name] = (...args) => {
            const result = fn(...args);
            calls[name].push({ args, result });
            return result;
          };
        }
        v.total([6000], 20, watched);
        return calls;
      }

      // Compares many orders with the original, so the lab does not take a label's word for it.
      function changesPrices(v) {
        for (let goods = 0; goods <= 10000; goods += 250) {
          for (const percent of [0, 10, 20, 50]) {
            if (v.total([goods], percent, partsOf(v)) !== orderTotal([goods], percent, parts)) return true;
          }
        }
        return false;
      }

      // Shows the source of the function that really runs.
      function sourceOf(fn) {
        const lines = fn.toString().split('\n');
        const indent = Math.min(...lines.slice(1).filter((l) => l.trim()).map((l) => l.search(/\S/)));
        return [lines[0], ...lines.slice(1).map((l) => l.slice(indent))].join('\n');
      }

      const change = ui.select('What you changed', Object.entries(versions).map(([k, v]) => [k, v.name]), 'tidy', run);
      const edge = ui.toggle('Include the test at exactly $50', true, run);
      const code = ui.h('div');
      const inside = ui.table(['Test', 'Result']);
      const outside = ui.table(['Test', 'Result']);
      const out = ui.readings();

      const row = (name, problem) => [name, ui.h('span', { class: problem ? 't-bad' : 't-ok' }, problem ? 'Fail: ' + problem : 'Pass')];

      function verdict(broken, failures) {
        if (broken) return failures ? ['Caught the bug', 'ok'] : ['Missed the bug', 'bad'];
        return failures ? ['False alarm', 'bad'] : ['Quiet, as it should be', 'ok'];
      }

      function run() {
        const v = versions[change.value];
        const calls = watch(v);
        const inner = internals.map((t) => [t.name, t.check(calls)]);
        const outer = behaviour.filter((t) => edge.value || !t.edge).map((t) => [t.name, runBehaviour(v, t)]);
        const broken = changesPrices(v);
        const failed = (list) => list.filter(([, problem]) => problem).length;

        code.replaceChildren(ui.code(sourceOf(v.show)));
        inside.rows(inner.map((r) => row(...r)));
        outside.rows(outer.map((r) => row(...r)));
        out.set('Prices compared with the original', broken ? 'Some are different' : 'All the same', broken ? 'bad' : 'ok');
        out.set('Tests of internals', ...verdict(broken, failed(inner)));
        out.set('Tests of behaviour', ...verdict(broken, failed(outer)));
      }

      run();
      root.append(ui.controls(change.el, edge.el), code, ui.split('Tests of internals', inside.el, 'Tests of behaviour', outside.el), out.el);
    },
  },

  compare: [
    {
      title: 'Hidden inputs',
      wrong: `
let memberRate = 0.1;

const priceFor = (cents) =>
  Math.round(cents * (1 - memberRate));

test('members pay less', () => {
  memberRate = 0.2; // leaks into the next test
  expect(priceFor(1000)).toBe(800);
});`,
      right: `
const priceFor = (cents, rate) =>
  Math.round(cents * (1 - rate));

test('members pay less', () => {
  expect(priceFor(1000, 0.2)).toBe(800);
});`,
      why: 'On the left, the answer depends on a variable that any test can change, so tests pass or fail depending on their order. On the right, everything that matters is in the call.',
    },
    {
      title: 'Faking the network',
      wrong: `
test('loads the user', async () => {
  // Calls the real server
  const user = await getUser(1);
  expect(user.name).toBe('Ada');
});`,
      right: `
const server = setupServer(
  http.get('/api/users/:id', () =>
    HttpResponse.json({ id: 1, name: 'Ada' })),
);
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test('reports a server error', async () => {
  server.use(http.get('/api/users/:id', () =>
    new HttpResponse(null, { status: 500 })));
  await expect(getUser(1)).rejects.toThrow();
});`,
      why: 'A real server makes tests slow, and they fail when the wifi does. A fake one also lets you ask for a 500 whenever you like. This is Mock Service Worker, version 2. Older guides use `rest` and `ctx`, which are gone.',
    },
    {
      title: 'Testing a hook',
      wrong: `
function Probe() {
  const { count } = useCounter();
  return <p id="n">{count}</p>;
}

test('starts at zero', () => {
  render(<Probe />);
  const el = document.querySelector('#n');
  expect(el.textContent).toBe('0');
});`,
      right: `
test('goes up by one', () => {
  const { result } = renderHook(() => useCounter());

  act(() => result.current.increment());

  expect(result.current.count).toBe(1);
});`,
      why: 'The made-up component adds code to maintain and still never tests `increment`. `renderHook` calls the hook directly. If only one component uses the hook, testing that component is often better still.',
    },
    {
      title: 'Finding a button',
      wrong: `
await page
  .locator('.card > div:nth-child(2) .btn-blue')
  .click();`,
      right: `
await page
  .getByRole('button', { name: 'Sign in' })
  .click();

// When there is no good role or label
await page.getByTestId('price-chart').hover();`,
      why: 'Classes and positions change with every redesign. People find a button by its name, so let the test do the same. It also fails if the button loses its label, which is a real bug. Keep test ids for things with no role or text.',
    },
    {
      title: 'Testing a crash',
      wrong: `
test('shows the chart', () => {
  render(<Dashboard data={goodData} />);
  expect(screen.getByRole('img')).toBeVisible();
});

// Nobody knows what bad data does`,
      right: `
test('a crash shows the fallback', () => {
  const Broken = () => { throw new Error('boom'); };

  render(
    <ErrorBoundary fallback={<p>No chart today</p>}>
      <Broken />
    </ErrorBoundary>
  );

  expect(screen.getByText('No chart today'))
    .toBeVisible();
});`,
      why: 'The fallback is code too, and it runs on your worst day. An error boundary only catches errors thrown while rendering. A failed request does not reach it by itself, so test that screen separately with a fake 500.',
    },
  ],

  quiz: [
    { q: 'You rewrite a function. It gives the same results, but five tests fail. What is most likely wrong?', options: ['The rewrite', 'The test runner', 'The tests check how it works inside'], answer: 2, why: 'Tests tied to the inside of a function punish safe changes. After a while, people stop believing them.' },
    { q: 'Shipping is free from $50. Which test is worth the most?', options: ['An order of exactly $50', 'An order of $500', 'An order of $20'], answer: 0, why: 'Mixing up `>` and `>=` only shows at the limit itself. The other two pass either way.' },
    { q: 'Every line is covered by tests. What does that prove?', options: ['The code has no bugs', 'Each line ran during a test', 'Every rule is checked'], answer: 1, why: 'Coverage counts lines that ran. A test with no `expect` can cover everything and check nothing.' },
  ],
});
