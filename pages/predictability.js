Guide.page({
  id: 'predictability',
  idea: 'A function should do what its name says, give the same answer each time, and hide nothing.',

  walk: {
    intro: 'A gym member renews for 12 months. Their membership is paid until `2027-03-01`. The code has one part that works things out, one that reads, and one that changes things.',
    code: `
// Works it out. Changes nothing.
function extendMembership(member, months) {
  return {
    ...member,
    paidUntil: addMonths(member.paidUntil, months),
  };
}

// Reads. Gives null when nobody has that id.
async function findMember(id) {
  return (await db.members.get(id)) ?? null;
}

// Changes things, and the name says which.
async function renewAndSendReceipt(id, months) {
  const member = await findMember(id);
  if (!member) throw new NotFoundError('member', { id });

  const renewed = extendMembership(member, months);

  await db.members.save(renewed);
  await sendReceipt(renewed);
  return renewed;
}`,
    steps: [
      { title: 'The name warns you', text: 'You call `renewAndSendReceipt`. Before opening it you know that it saves something and sends an email, so nobody will call it just to look a member up.', lines: [15], state: [['Kind', 'command'], ['Changes things', 'yes', 'person']] },
      { title: 'Reading only reads', text: '`findMember` looks in the database and stops there. It does not count visits or create a missing member. You can call it ten times and nothing is different afterwards.', lines: [10, 11, 16], state: [['Kind', 'query'], ['Changes things', 'no', 'ok'], ['paidUntil', '2027-03-01']] },
      { title: 'Missing is a clear answer', text: 'A query gives `null` when it finds nobody. The caller decides what that means. Here it is an error, but on a search page it might be a normal result.', lines: [11, 17], state: [['member', 'found', 'ok'], ['Continue?', 'yes', 'ok']] },
      { title: 'The sum has no surprises', text: '`extendMembership` is a pure function. Its answer depends only on what you pass in, and it changes nothing. The same member and months always give the same date.', lines: [2, 3, 4, 5, 6, 19], state: [['Kind', 'pure'], ['renewed.paidUntil', '2028-03-01', 'ok']] },
      { title: 'The original is untouched', text: 'The spread makes a new object, so `member` still holds the old date. If saving fails, no other code is left holding a renewal that never happened.', lines: [4, 5], state: [['member.paidUntil', '2027-03-01'], ['renewed.paidUntil', '2028-03-01', 'ok']] },
      { title: 'Changes happen in plain sight', text: 'Both side effects sit next to each other, one per line. Anyone who asks "what does this change?" gets the full answer by reading these two lines.', lines: [21, 22], state: [['Database', 'saved', 'ok'], ['User gets', 'a receipt', 'person']] },
    ],
  },

  lab: {
    title: 'Call it again',
    intro: 'Both functions price the same basket. Call them a few times without touching the controls. A predictable function gives the same answer every time. Freezing the basket is a way to catch the culprit: in a module, changing a frozen object throws an error.',
    mount(root, ui) {
      const dollars = (cents) => '$' + (cents / 100).toFixed(2);
      const off = (cents, percent) => Math.round(cents * (1 - percent / 100));

      let basket;
      let calls;

      // Each pair is run for real. The listings show the same logic.
      const kinds = {
        argument: {
          label: 'Changes the basket it is given',
          badCode: `
function getPrice(basket, percent) {
  basket.cents = off(basket.cents, percent);
  return basket.cents;
}`,
          goodCode: `
function getPrice(basket, percent) {
  return off(basket.cents, percent);
}`,
          bad(b, percent) {
            'use strict';
            b.cents = off(b.cents, percent);
            return b.cents;
          },
          good: (b, percent) => off(b.cents, percent),
        },
        memory: {
          label: 'Remembers earlier calls',
          badCode: `
let calls = 0; // every third order: 5% extra

function getPrice(basket, percent) {
  calls += 1;
  const extra = calls % 3 === 0 ? 5 : 0;
  return off(basket.cents, percent + extra);
}`,
          goodCode: `
function getPrice(basket, percent, orderNumber) {
  const extra = orderNumber % 3 === 0 ? 5 : 0;
  return off(basket.cents, percent + extra);
}`,
          bad(b, percent) {
            calls += 1;
            const extra = calls % 3 === 0 ? 5 : 0;
            return off(b.cents, percent + extra);
          },
          good(b, percent, orderNumber) {
            const extra = orderNumber % 3 === 0 ? 5 : 0;
            return off(b.cents, percent + extra);
          },
        },
      };

      const kind = ui.select('The surprise', Object.entries(kinds).map(([k, v]) => [k, v.label]), 'argument', restart);
      const price = ui.range('Basket price', { min: 10, max: 100, step: 5, value: 50, unit: ' dollars' }, restart);
      const percent = ui.range('Discount', { min: 0, max: 50, step: 5, value: 10, unit: '%' }, restart);
      const order = ui.range('Order number', { min: 1, max: 6, value: 1 }, restart);
      const freeze = ui.toggle('Freeze the basket first', false, restart);
      const listing = ui.h('div');
      const out = ui.readings([]);
      const table = ui.table(['Call', 'Surprising version returns', 'Pure version returns', 'Basket price in the surprising version']);
      let rows;

      function restart() {
        const { badCode, goodCode } = kinds[kind.value];
        basket = { bad: { cents: price.value * 100 }, good: { cents: price.value * 100 } };
        if (freeze.value) { Object.freeze(basket.bad); Object.freeze(basket.good); }
        calls = 0;
        rows = [];
        order.el.hidden = kind.value !== 'memory';
        freeze.el.hidden = kind.value !== 'argument';
        listing.replaceChildren(ui.split('Surprising', ui.code(badCode), 'Pure', ui.code(goodCode)));
        show();
      }

      function call() {
        const { bad, good } = kinds[kind.value];
        let surprising;
        try {
          surprising = dollars(bad(basket.bad, percent.value));
        } catch (err) {
          surprising = err.name;
        }
        rows.push([surprising, dollars(good(basket.good, percent.value, order.value)), dollars(basket.bad.cents)]);
        show();
      }

      function show() {
        const first = rows[0];
        const mark = (value, start) => ui.h('span', { class: value === start && !value.endsWith('Error') ? 't-ok' : 't-bad' }, value);
        table.rows(rows.length
          ? rows.map((r, i) => [String(i + 1), mark(r[0], first[0]), mark(r[1], first[1]), mark(r[2], dollars(price.value * 100))])
          : [['0', 'Not called yet', 'Not called yet', dollars(price.value * 100)]]);
        const crashed = rows.some((r) => r[0].endsWith('Error'));
        const different = (i) => new Set(rows.map((r) => r[i])).size;
        const verdict = (n) => (!rows.length ? ['nothing yet', 'quiet'] : n === 1 ? ['1', 'ok'] : [String(n), 'bad']);
        out.set('Calls', String(rows.length));
        out.set('Different answers, surprising', ...(crashed ? ['stopped by the freeze', 'person'] : verdict(different(0))));
        out.set('Different answers, pure', ...verdict(different(1)));
      }

      root.append(
        ui.controls(kind.el, price.el, percent.el, order.el, freeze.el),
        ui.controls(ui.button('Call both', call), ui.button('Start again', restart)),
        listing, out.el, table.el,
      );
      restart();
    },
  },

  compare: [
    {
      title: 'Getters that do more',
      wrong: `
async function getArticle(id) {
  recent.push(id);
  await api.post('/views', { id });
  return api.get('/articles/' + id);
}`,
      right: `
function fetchArticle(id) {
  return api.get('/articles/' + id);
}

async function openArticle(id) {
  const article = await fetchArticle(id);
  recent.push(id);
  recordView(id).catch(reportError);
  return article;
}`,
      why: 'On the left, a preview or a test counts as a view, and a broken view counter stops the article from loading. Now reading has its own function, and opening an article says that more is going on.',
    },
    {
      title: 'Changing an argument',
      wrong: `
function getLeaders(players) {
  return players
    .sort((a, b) => b.points - a.points)
    .slice(0, 3);
}`,
      right: `
function getLeaders(players) {
  return [...players]
    .sort((a, b) => b.points - a.points)
    .slice(0, 3);
}`,
      why: '`sort` reorders the array it is called on. On the left, asking for the leaders also shuffles the list for every other part of the page. Copy first, or use `toSorted`, which returns a new array.',
    },
    {
      title: 'Asking or changing',
      wrong: `
function getBasket(userId) {
  if (!baskets.has(userId)) {
    baskets.set(userId, { userId, items: [] });
  }
  return baskets.get(userId);
}`,
      right: `
function findBasket(userId) {
  return baskets.get(userId) ?? null;
}

function createBasket(userId) {
  const basket = { userId, items: [] };
  baskets.set(userId, basket);
  return basket;
}

function findOrCreateBasket(userId) {
  return findBasket(userId) ?? createBasket(userId);
}`,
      why: 'On the left, a report that checks who has a basket gives one to everybody. Doing both is fine when the name says so. A command may also return what it made: that is handy and hides nothing.',
    },
    {
      title: 'Hidden shared state',
      wrong: `
let language = 'en';

function switchLanguage() {
  language = language === 'en' ? 'fr' : 'en';
  document.documentElement.lang = language;
  localStorage.setItem('language', language);
}`,
      right: `
const otherLanguage = (current) =>
  current === 'en' ? 'fr' : 'en';

function applyLanguage(language) {
  document.documentElement.lang = language;
  localStorage.setItem('language', language);
}

// In the click handler
const next = otherLanguage(language);
setLanguage(next);
applyLanguage(next);`,
      why: 'What the left one does depends on how many times it ran before, and the rest of the page is never told. On the right, the choice is a pure function and each change is a visible step.',
    },
    {
      title: 'Checks that also edit',
      wrong: `
function isValid(form) {
  if (!form.name) {
    showError('Enter your name.');
    return false;
  }
  form.name = form.name.trim();
  return true;
}

if (isValid(form)) save(form);`,
      right: `
const clean = (form) => ({
  ...form,
  name: (form.name ?? '').trim(),
});

const findErrors = (form) =>
  form.name ? [] : ['Enter your name.'];

const cleaned = clean(form);
const errors = findErrors(cleaned);
if (errors.length) showErrors(errors);
else save(cleaned);`,
      why: 'A name made of three spaces passes the left check, then gets trimmed to nothing and saved. Clean first, then check the cleaned copy. Neither step touches the original form or the screen.',
    },
  ],

  quiz: [
    { q: 'Which of these functions is pure?', options: ['One that returns the current time', 'One that adds tax to a price you pass in, with a rate you pass in', 'One that saves a price and returns it'], answer: 1, why: 'Its answer depends only on its arguments, and it changes nothing. The clock gives a new answer each time, and saving is a side effect.' },
    { q: 'What does `const top = scores.sort()` do to `scores`?', options: ['Reorders it', 'Leaves it alone', 'Empties it'], answer: 0, why: '`sort` works on the array itself and returns that same array. Use `[...scores].sort()` or `scores.toSorted()` to keep the original order.' },
    { q: 'A function must save an order and send an email. What makes it predictable?', options: ['Calling it `processOrder`', 'Hiding the email inside `getOrder`', 'A name and body that show both effects'], answer: 2, why: 'Side effects are part of real work. The goal is that a caller can see them coming.' },
  ],
});
