Guide.page({
  id: 'code-ownership',
  idea: 'Your job does not end at the merge. Leave code tidier, watch it run, and share what you know.',

  walk: {
    intro: 'You are asked to give members free delivery. It is a one-line change in a file somebody else wrote. Follow it from the first read to the week after it ships.',
    code: `
// Agreed with sales. The story is in docs/delivery.md
const FREE_FROM_CENTS = 5000;
const FEE_CENTS = 495;

export function deliveryFee(order, customer) {
  const isFree = customer.isMember
    || order.subtotalCents >= FREE_FROM_CENTS;
  return isFree ? 0 : FEE_CENTS;
}

test('members get free delivery on small orders', () => {
  const order = { subtotalCents: 1200 };
  expect(deliveryFee(order, { isMember: true })).toBe(0);
});

export async function placeOrder(order, customer) {
  const feeCents = deliveryFee(order, customer);
  try {
    const receipt = await api.submit({ ...order, feeCents });
    metrics.increment('order.placed', {
      free: feeCents === 0,
      member: customer.isMember,
    });
    return receipt;
  } catch (err) {
    metrics.increment('order.failed');
    logger.error('order failed', { orderId: order.id, err });
    throw err;
  }
}

// TODO(SHOP-88, by 1 March): the old mobile app still reads
// this table. Delete it when that version is switched off.
export const oldFees = { standard: FEE_CENTS };`,
    steps: [
      { title: 'Name what confused you', text: 'The old line said `if (o.t >= 5000)`, and you had to ask a colleague what 5000 meant. Give the number a name while you still remember being confused. The next person will not need to ask.', lines: [1, 2, 3], state: [['Time it took', '2 minutes'], ['Behaviour changed', 'no', 'ok']] },
      { title: 'Make your change easy to read', text: 'Now add the member rule. With clear names, a reviewer can check it against the request by reading one expression. Keep the tidying in its own commit, so your real change stands alone.', lines: [6, 7, 8], state: [['Commit 1', 'names only'], ['Commit 2', 'member rule']] },
      { title: 'Protect it with a test', text: 'You will forget this rule, and someone will rewrite this function. The test states the promise in one line and fails if anybody breaks it.', lines: [11, 12, 13, 14], state: [['Fee for a member', '0'], ['Test', 'passes', 'ok']] },
      { title: 'Make failures findable', text: 'If an order fails, the counter shows that it is happening and the log shows which order. Throw the error again, because the page still has to tell the customer.', lines: [25, 26, 27, 28], state: [['Order id in the log', 'yes', 'ok'], ['Error hidden', 'no', 'ok']] },
      { title: 'Come back a week later', text: 'Passing tests do not prove that members use this. Large orders are free for everyone, so count `free` and `member` together. If no member order shows up as free, the feature is broken or nobody knows about it.', lines: [20, 21, 22, 23], state: [['Look again on', 'Friday', 'person'], ['Question', 'do members use it?', 'person']] },
      { title: 'Give leftovers an end date', text: 'You could not remove the old table today, and that is fine. Say why it stays, what has to happen first, and which ticket tracks it. A bare "TODO: remove" would still be there in two years.', lines: [32, 33, 34], state: [['Ticket', 'SHOP-88'], ['Ends', '1 March', 'ok']] },
    ],
  },

  lab: {
    title: 'Watch the mess add up',
    intro: 'Two teams make the same changes to the same file. One never tidies. The other spends a few minutes tidying with each change. The numbers are simulated: a change takes 2 hours in clean code, and 5 minutes of tidying removes 1 minute of drag.',
    mount(root, ui) {
      const CLEAN_MINUTES = 120;
      const TIDY_COST = 5;
      const WIDTH = 640;
      const HEIGHT = 150;
      const changes = ui.range('Changes each month', { min: 1, max: 20, value: 8 });
      const drag = ui.range('Drag each change adds to later ones', { min: 0, max: 5, step: 0.5, value: 2, unit: ' min' });
      const tidy = ui.range('Most time spent tidying per change', { min: 0, max: 30, step: 5, value: 10, unit: ' min' });
      const months = ui.range('Months', { min: 3, max: 24, value: 12 });

      const svgEl = (tag, attrs) => {
        const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        return el;
      };
      const line = (tone) => svgEl('polyline', { class: tone, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'vector-effect': 'non-scaling-stroke' });
      const neverLine = line('t-bad');
      const tidyLine = line('t-ok');
      const chart = svgEl('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: 'img', 'aria-label': 'Minutes per change, month by month' });
      chart.append(neverLine, tidyLine);
      const caption = ui.h('p', {}, 'Run the months to draw the time per change.');
      const out = ui.readings([['Month', '0'], ['Never tidies, per change', '2 h 0 min', 'quiet'], ['Tidies, per change', '2 h 0 min', 'quiet'], ['Tidying has saved', '0 h 0 min', 'quiet']]);
      const log = ui.log('Each month shows up here.');

      const time = (minutes) => {
        const whole = Math.round(Math.abs(minutes));
        return `${minutes < -0.5 ? 'minus ' : ''}${Math.floor(whole / 60)} h ${whole % 60} min`;
      };

      // Returns the average minutes per change for every month.
      function simulate(tidyLimit) {
        let extra = 0;
        const result = [];
        for (let month = 0; month < months.value; month++) {
          let spent = 0;
          for (let n = 0; n < changes.value; n++) {
            const removed = Math.min(extra + drag.value, tidyLimit / TIDY_COST);
            spent += CLEAN_MINUTES + extra + removed * TIDY_COST;
            extra += drag.value - removed;
          }
          result.push(spent / changes.value);
        }
        return result;
      }

      async function run() {
        log.clear();
        const never = simulate(0);
        const limit = tidy.value;
        const tidied = simulate(limit);
        const perMonth = changes.value;
        const top = Math.max(...never, ...tidied) * 1.05;
        const points = (values) => values
          .map((v, i) => `${(8 + (i / (never.length - 1)) * (WIDTH - 16)).toFixed(1)},${(HEIGHT - 8 - (v / top) * (HEIGHT - 16)).toFixed(1)}`)
          .join(' ');
        caption.textContent = `Red never tidies, green tidies. The bottom is 0, the top is ${time(top)} per change.`;
        let saved = 0;
        let paidBack = 0;
        for (let m = 1; m <= never.length; m++) {
          neverLine.setAttribute('points', points(never).split(' ').slice(0, m).join(' '));
          tidyLine.setAttribute('points', points(tidied).split(' ').slice(0, m).join(' '));
          const a = never[m - 1];
          const b = tidied[m - 1];
          saved += (a - b) * perMonth;
          if (saved > 0.5 && !paidBack) paidBack = m;
          if (saved <= 0.5) paidBack = 0;
          out.set('Month', String(m));
          out.set('Never tidies, per change', time(a), a > b ? 'bad' : 'ok');
          out.set('Tidies, per change', time(b), b > a ? 'bad' : 'ok');
          out.set('Tidying has saved', time(saved), saved < -0.5 ? 'bad' : 'ok');
          log.add(`month ${m}: ${time(a)} without tidying, ${time(b)} with it`);
          await ui.wait(180);
        }
        const last = never.length;
        chart.setAttribute('aria-label', `Time per change after ${last} months: ${time(never[last - 1])} without tidying, ${time(tidied[last - 1])} with it`);
        if (limit === 0) log.add('Nobody tidied, so both teams are the same. Give the second team a few minutes.', 'person');
        else if (paidBack) log.add(`Tidying paid for itself by month ${paidBack}`, 'ok');
        else log.add(`Tidying had not paid for itself after ${last} months. Code that rarely changes, or adds no mess, can be left alone.`, 'person');
      }

      root.append(
        ui.controls(changes.el, drag.el, tidy.el, months.el, ui.button('Run the months', run)),
        ui.pad(chart, caption), out.el, log.el);
    },
  },

  compare: [
    {
      title: 'Tidying as you go',
      wrong: `
// Not my code. I only added the last line.
const calc = (d) => {
  const r = getQuote(d);
  const r2 = r.inStock ? r.price : 0;
  return r2 * 1.2;
};`,
      right: `
// Commit 1 renames things. Commit 2 adds the tax.
const TAX_RATE = 0.2;

const priceWithTax = (product) => {
  const quote = getQuote(product);
  const price = quote.inStock ? quote.price : 0;
  return price * (1 + TAX_RATE);
};`,
      why: 'You had to work out what `r2` was to make your change. Write the answer into the code. Tidying must not change what the code does, so commit it apart from the feature.',
    },
    {
      title: 'Naming',
      wrong: `
const calc = (d, p) =>
  d.filter((x) => x.status === 'ACTIVE')
    .reduce((t, x) => t + x.balance * p, 0);`,
      right: `
const totalCommission = (accounts, rate) =>
  accounts
    .filter((account) => account.status === 'ACTIVE')
    .reduce((sum, account) => {
      return sum + account.balance * rate;
    }, 0);`,
      why: 'Both return the same number. Only one tells you which number, so only one can be checked by reading it.',
    },
    {
      title: 'Knowing if it works',
      wrong: `
async function exportReport(report) {
  await api.export(report);
  showToast('Export ready');
}`,
      right: `
async function exportReport(report) {
  try {
    await api.export(report);
    metrics.increment('export.ok');
    showToast('Export ready');
  } catch (err) {
    metrics.increment('export.failed');
    logger.error('export failed', {
      id: report.id,
      err,
    });
    showToast('Export failed. Try again.');
  }
}`,
      why: 'If exports break on the left, you find out when a customer writes in. On the right, the failed counter climbs and the log says which report to look at.',
    },
    {
      title: 'Leaving a workaround',
      wrong: `
// TODO: fix this hack later
const settings = account.settings || {};`,
      right: `
// Accounts from before 2024 have no settings until
// the migration runs (DEBT-41). Delete this after it.
function settingsFor(account) {
  if (account.settings) return account.settings;
  logger.warn('settings missing', { id: account.id });
  return {};
}`,
      why: 'The right version says why the workaround exists and when it can go. The warning also tells you when it is safe: once it stops appearing, nobody needs the fallback.',
    },
    {
      title: 'Reviewing',
      wrong: `
// Review: "Looks fine to me." Approved.

for (const order of reply.orders) {
  total += order.cents;
}`,
      right: `
// Review: "New customers have no orders field, so
// this loop would throw. Can we default it to []?
// test/new-customer.js has a reply you can use."

for (const order of reply.orders ?? []) {
  total += order.cents;
}`,
      why: 'A useful review names the input that breaks, suggests a fix and points to help. The author learns something about the API, and the bug never ships.',
    },
  ],

  quiz: [
    { q: 'You need to add one line to a messy function. What is the best move?', options: ['Rewrite the whole file while you are there', 'Add the line and leave the rest alone', 'Tidy the part you had to understand, in its own commit'], answer: 2, why: 'You already paid to understand that part. A small, separate commit keeps the review easy, and a full rewrite would hide your change and add risk.' },
    { q: 'Which note about a workaround helps most in a year?', options: ['`// Needed until the March migration, see DEBT-41`', '`// TODO: clean this up`', '`// Sorry about this`'], answer: 0, why: 'It gives the reason, the event that ends it and a place to read more. The other two only say that somebody felt bad.' },
    { q: 'Your feature is merged and the tests pass. When is it done?', options: ['Now', 'When you can see it working for real users', 'When someone reports the first bug'], answer: 1, why: 'Tests cover the cases you thought of. Counters and logs show what happens with the ones you did not.' },
  ],
});
