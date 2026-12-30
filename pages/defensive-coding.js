Guide.page({
  id: 'defensive-coding',
  idea: 'Check what you were given before you use it, and stop early when it is not usable.',

  walk: {
    intro: 'A shop page gets a basket from the server. The customer is `null`, and the rug has the text `N/A` where its price should be. Follow that basket through the function.',
    code: `
function basketSummary(basket) {
  if (!Array.isArray(basket?.items)) {
    logger.warn('basket unreadable', { id: basket?.id });
    return { ok: false, reason: 'This basket is unreadable.' };
  }

  const name = basket.customer?.name ?? 'Guest';

  const unpriced = basket.items.filter((item) => !hasPrice(item));
  if (unpriced.length > 0) {
    logger.warn('items without a price', { id: basket.id });
    return { ok: false, reason: 'Some prices are missing.' };
  }

  const total = basket.items.reduce(
    (sum, item) => sum + item.price, 0);
  return { ok: true, name, total };
}

const hasPrice = (item) => Number.isFinite(item?.price);`,
    steps: [
      { title: 'Check the outside first', text: 'Everything below needs a list of items. `basket?.items` is safe even when the basket is `null`, so one line covers a missing basket and a missing list. Ours has a list, so it passes.', lines: [2], state: [['basket', 'an object', 'ok'], ['basket.items', '2 items', 'ok']] },
      { title: 'Know the way out', text: 'This is a guard clause: a check at the top that leaves early. It logs which basket was broken, then returns a reason the page can show. Our basket skips these lines.', lines: [3, 4, 5], state: [['Guard', 'not needed', 'quiet']] },
      { title: 'Fall back where it is harmless', text: 'The customer is `null`. `?.` stops there and gives `undefined`, and `??` swaps that for a default. Calling someone Guest costs nothing, so a fallback is fine here.', lines: [7], state: [['basket.customer', 'null', 'bad'], ['name', 'Guest', 'ok']] },
      { title: 'Test each price', text: '`Number.isFinite` says yes only to real numbers. It refuses `NaN`, `undefined` and any text, even the text `40`. The rug fails, so it lands in `unpriced`.', lines: [9, 20], state: [['Lamp', '40', 'ok'], ['Rug', 'N/A', 'bad'], ['unpriced', '1 item', 'bad']] },
      { title: 'Refuse where it matters', text: 'Counting the rug as 0 would sell it for free. A made-up total is worse than no total, so the function stops and says why.', lines: [10, 11, 12, 13], state: [['ok', 'false', 'bad'], ['Page shows', 'Some prices are missing.', 'person']] },
      { title: 'The main job stays flat', text: 'Only a good basket gets this far. The sum needs no checks of its own and no nesting, because the guards above already did that work.', lines: [15, 16, 17], state: [['With a rug at 25', '65', 'ok'], ['Checks left to do', 'none', 'ok']] },
    ],
  },

  lab: {
    title: 'Find the line that breaks',
    intro: 'Damage the basket, then run the same data through both functions. The lit line is where each one stopped. Watch for the runs that do not crash and still give a wrong answer.',
    mount(root, ui) {
      const plainCode = ui.code(`
function summary(basket) {
  const name = basket.customer.name;
  let total = 0;
  for (const item of basket.items) {
    total += item.price;
  }
  return \`\${name}: $\${total}\`;
}`);
      const guardedCode = ui.code(`
function summary(basket) {
  if (!Array.isArray(basket?.items)) {
    return 'We could not read this basket.';
  }
  const name = basket.customer?.name ?? 'Guest';
  let total = 0;
  for (const item of basket.items) {
    if (!Number.isFinite(item?.price)) {
      return \`\${item?.name ?? 'An item'} has no usable price.\`;
    }
    total += item.price;
  }
  return \`\${name}: $\${total}\`;
}`);

      // The same two functions, reporting each listing line as they reach it.
      function plain(basket, at) {
        at(2);
        const name = basket.customer.name;
        at(3);
        let total = 0;
        at(4);
        for (const item of basket.items) {
          at(5);
          total += item.price;
        }
        at(7);
        return `${name}: $${total}`;
      }
      function guarded(basket, at) {
        at(2);
        if (!Array.isArray(basket?.items)) {
          at(3);
          return 'We could not read this basket.';
        }
        at(5);
        const name = basket.customer?.name ?? 'Guest';
        at(6);
        let total = 0;
        at(7);
        for (const item of basket.items) {
          at(8);
          if (!Number.isFinite(item?.price)) {
            at(9);
            return `${item?.name ?? 'An item'} has no usable price.`;
          }
          at(11);
          total += item.price;
        }
        at(13);
        return `${name}: $${total}`;
      }

      const prices = { good: 40, text: '40', words: 'N/A', gone: undefined };
      function build() {
        if (whole.value === 'null') return null;
        const lists = { two: [{ name: 'Lamp', price: prices[price.value] }, { name: 'Rug', price: 25 }], empty: [], gone: undefined };
        return { customer: customer.value === 'mina' ? { name: 'Mina' } : null, items: lists[items.value] };
      }
      function attempt(fn, basket) {
        const lines = [];
        try {
          return { lines, value: fn(basket, (n) => lines.push(n)) };
        } catch (err) {
          return { lines, error: `${err.name}: ${err.message}` };
        }
      }
      // The right total, worked out from the settings and not from either function.
      function rightAnswer() {
        const total = { two: 65, empty: 0 }[items.value];
        const usable = whole.value === 'fine' && total !== undefined && (items.value === 'empty' || price.value === 'good');
        return usable ? total : null;
      }
      function judge(result) {
        if (result.error) return ['Crashed', 'bad'];
        const right = rightAnswer();
        const claimsTotal = result.value.includes('$');
        if (right === null) return claimsTotal ? ['Wrong, with no error', 'bad'] : ['Refused, with a reason', 'ok'];
        return result.value.endsWith(': $' + right) ? ['Correct', 'ok'] : ['Wrong, with no error', 'bad'];
      }

      const side = (code) => {
        const facts = ui.readings();
        const result = ui.readings();
        const set = (label, ...rest) => (label === 'Result' ? result : facts).set(label, ...rest);
        return { set, parts: [code, facts.el, result.el] };
      };
      const plainOut = side(plainCode);
      const guardedOut = side(guardedCode);
      const tally = ui.readings();
      const score = { runs: 0, plain: 0, guarded: 0 };
      function blank() {
        for (const [code, out] of [[plainCode, plainOut], [guardedCode, guardedOut]]) {
          code.light([]);
          out.set('Stopped at', 'not run', 'quiet');
          out.set('Result', 'not run', 'quiet');
          out.set('Verdict', 'not run', 'quiet');
        }
      }
      function drawTally() {
        tally.set('Baskets run', String(score.runs));
        tally.set('No checks, went wrong', String(score.plain), score.plain ? 'bad' : 'quiet');
        tally.set('With guards, went wrong', String(score.guarded), score.guarded ? 'bad' : 'ok');
      }

      const whole = ui.select('Basket', [['fine', 'Arrives'], ['null', 'Is null']], 'fine', blank);
      const customer = ui.select('Customer', [['mina', 'Mina'], ['null', 'Is null']], 'null', blank);
      const items = ui.select('Items', [['two', 'Lamp and rug'], ['empty', 'Empty list'], ['gone', 'List is missing']], 'two', blank);
      const price = ui.select('Lamp price', [['good', 'The number 40'], ['text', 'The text "40"'], ['words', 'The text "N/A"'], ['gone', 'Missing']], 'good', blank);

      async function run() {
        blank();
        const basket = build();
        const sides = [[attempt(plain, basket), plainCode, plainOut], [attempt(guarded, basket), guardedCode, guardedOut]];
        const longest = Math.max(...sides.map(([r]) => r.lines.length));
        for (let i = 0; i < longest; i++) {
          for (const [r, code] of sides) code.light([r.lines[Math.min(i, r.lines.length - 1)]]);
          await ui.wait(220);
        }
        const verdicts = sides.map(([r, , out]) => {
          const [verdict, tone] = judge(r);
          out.set('Stopped at', 'line ' + r.lines[r.lines.length - 1], r.error ? 'bad' : null);
          out.set('Result', r.error || r.value, r.error ? 'bad' : 'person');
          out.set('Verdict', verdict, tone);
          return tone;
        });
        score.runs += 1;
        score.plain += verdicts[0] === 'bad' ? 1 : 0;
        score.guarded += verdicts[1] === 'bad' ? 1 : 0;
        drawTally();
      }

      blank();
      drawTally();
      root.append(
        ui.controls(whole.el, customer.el, items.el, price.el, ui.button('Run both', run)),
        ui.split('No checks', plainOut.parts, 'With guards', guardedOut.parts),
        tally.el,
      );
    },
  },

  compare: [
    {
      title: 'Guard clauses',
      wrong: `
const shippingFor = (order) => {
  if (order) {
    if (order.address) {
      if (order.weightKg <= 20) {
        return order.address.abroad ? 18 : 6;
      } else {
        return 'too heavy';
      }
    }
  }
};`,
      right: `
const shippingFor = (order) => {
  if (!order?.address) {
    throw new Error('Order has no address');
  }
  if (!(order.weightKg <= 20)) {
    throw new Error('Weight missing or over 20 kg');
  }

  return order.address.abroad ? 18 : 6;
};`,
      why: 'The left version can hand back a number, a sentence or nothing at all, and the caller has to guess. The right one states each rule once and only ever returns a price. `!(x <= 20)` also catches a missing weight, which `x > 20` would let through.',
    },
    {
      title: 'Reaching into objects',
      wrong: `
const byline = (post) => {
  return 'By ' + post.author.name.trim();
};`,
      right: `
const byline = (post) => {
  const name = post?.author?.name?.trim();

  if (!name) {
    logger.warn('post without author', post?.id);
    return 'By a former member';
  }
  return 'By ' + name;
};`,
      why: 'One deleted account should not take down the page. `?.` stops at the first gap. The warning matters too: a silent fallback can hide broken data for months.',
    },
    {
      title: 'Working with lists',
      wrong: `
const averageStars = (reviews) => {
  let sum = 0;
  for (const review of reviews) sum += review.stars;
  return sum / reviews.length;
};`,
      right: `
const averageStars = (reviews) => {
  if (!Array.isArray(reviews)) return null;

  const stars = reviews
    .map((review) => review?.stars)
    .filter((n) => Number.isFinite(n));
  if (stars.length === 0) return null;

  let sum = 0;
  for (const n of stars) sum += n;
  return sum / stars.length;
};`,
      why: 'One review without stars turns the whole left average into `NaN`. When there is nothing to average, return `null` and not 0: zero stars reads as a terrible score, while `null` lets the page say there are no reviews.',
    },
    {
      title: 'Replies from an API',
      wrong: `
const res = await fetch('/api/weather?city=' + city);
const body = await res.json();

showTemp(body.days[0].temp.celsius);`,
      right: `
const res = await fetch('/api/weather?city=' + city);
if (!res.ok) throw new HttpError(res.status);

const body = await res.json();
const temp = body?.days?.[0]?.temp?.celsius;

if (!Number.isFinite(temp)) {
  logger.error('weather reply is odd', { city });
  return showMessage('No forecast right now.');
}
showTemp(temp);`,
      why: 'You do not control the other side, and it can change without telling you. Read the one value you need, check it at the door, and the rest of your code can trust it.',
    },
    {
      title: 'Doing sums',
      wrong: `
const withDelivery = (subtotal, fee) => {
  return '$' + (subtotal + fee).toFixed(2);
};

withDelivery(40, undefined); // '$NaN'
withDelivery('40', 5);       // TypeError`,
      right: `
const withDelivery = (subtotal, fee) => {
  for (const n of [subtotal, fee]) {
    if (!Number.isFinite(n)) {
      throw new TypeError('Not a number: ' + n);
    }
  }
  return '$' + (subtotal + fee).toFixed(2);
};

withDelivery(40, 5); // '$45.00'`,
      why: '`+` joins text, so `\'40\' + 5` is `\'405\'`, and text has no `toFixed`. It is tempting to swap bad values for 0, but then a broken fee becomes free delivery and nobody finds out.',
    },
  ],

  quiz: [
    { q: 'A user has saved an empty city, so `user.address.city` is `\'\'`. What does `user?.address?.city ?? \'Unknown\'` give?', options: ['`\'Unknown\'`', 'An error', 'An empty string'], answer: 2, why: '`??` only steps in for `null` and `undefined`. An empty string counts as a value, so check for it yourself when it matters.' },
    { q: 'One item in a basket has no price. What should the total do?', options: ['Refuse, and say which item is the problem', 'Count the item as 0', 'Leave the item out and carry on'], answer: 0, why: 'The other two show a total that looks right and is not. Fall back on things like names. Refuse on things like money.' },
    { q: 'TypeScript says the reply has `price: number`. Why check it anyway?', options: ['TypeScript cannot describe numbers', 'Types are gone by the time the reply arrives', 'It makes the code run faster'], answer: 1, why: 'Types are removed when the code is built. They describe what you hope the server sends, and nothing compares that with what it did send.' },
  ],
});
