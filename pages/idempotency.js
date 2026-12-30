Guide.page({
  id: 'idempotency',
  idea: 'Doing the same thing twice should leave you where doing it once did.',

  walk: {
    intro: 'A shopper pays for order `7401`. The card is charged, but the reply never reaches the phone, so they press Pay again.',
    code: `
// In the page: one key for this order, reused on every try
const key = crypto.randomUUID();
const pay = () => post('/api/payments', { orderId }, { key });

// On the server
async function takePayment({ orderId }, key) {
  const isNew = await payments.claim(key); // unique column
  if (!isNew) {
    const saved = await payments.find(key);
    if (saved?.status === 'done') return saved.result;
    throw new HttpError(409, 'Still working on it');
  }

  try {
    const { total } = await orders.find(orderId);
    const result = await processor.charge(total, { key });
    await payments.finish(key, result);
    return result;
  } catch (err) {
    await payments.release(key); // a retry may claim it again
    throw err;
  }
}`,
    steps: [
      { title: 'Name the intent', text: 'The page makes one random key when the checkout opens. Every press of Pay for this order sends the same key, so the server can tell a repeat from a new purchase.', lines: [2, 3], state: [['Key', 'b41f'], ['Charges', '0']] },
      { title: 'Claim the key first', text: '`claim` inserts a row, and the database allows each key only once. Two requests can arrive in the same instant and still only one of them wins. Looking first and inserting later would let both through.', lines: [7], state: [['Claim', 'won', 'ok'], ['Row', 'working'], ['Charges', '0']] },
      { title: 'Charge, and pass the key on', text: 'The card company gets the same key. If our server crashes right after this line, asking again will find the first charge there too.', lines: [15, 16], state: [['Charges', '1', 'ok'], ['Row', 'working']] },
      { title: 'Save the answer', text: 'The result is stored next to the key. From now on, this key has an answer that can be handed out again.', lines: [17, 18], state: [['Row', 'done', 'ok'], ['Charges', '1', 'ok']] },
      { title: 'The reply gets lost', text: 'The phone drops off the network. The shopper sees a timeout and cannot know whether they paid. Pressing Pay again is the sensible thing to do.', lines: [3], state: [['Screen', 'Timed out', 'person'], ['Charges', '1', 'ok']] },
      { title: 'The second press is harmless', text: 'Same key, so the claim fails. The row is done, so the server returns the saved result without touching the card.', lines: [7, 8, 9, 10], state: [['Claim', 'refused'], ['Screen', 'Paid', 'person'], ['Charges', '1', 'ok']] },
      { title: 'When the charge fails', text: 'Let go of the key, or every retry would be told to wait forever. Charging again is safe because the card company knows the key. A crash skips this line, so real systems also let old claims expire.', lines: [19, 20, 21], state: [['Row', 'released'], ['Retry allowed', 'yes', 'ok']] },
    ],
  },

  lab: {
    title: 'Pay on a bad connection',
    intro: 'Each press sends the same $25 payment to two simulated servers. Lose the reply, press Pay three times, and count the charges. Set the network to deliver everything and press once more: the side with a key shows Paid, still with one charge. Then press twice at once, with and without claiming the key first.',
    mount(root, ui) {
      const PRICE = 25;
      const loss = ui.select('What the network does', [
        ['reply', 'Loses the reply'],
        ['request', 'Loses the request'],
        ['none', 'Delivers everything'],
      ], 'reply');
      const claimFirst = ui.toggle('Server claims the key before charging', true, () => newOrder());

      const makeSide = (empty) => {
        const out = ui.readings([['Charges', '0'], ['Shopper sees', 'Ready to pay', 'quiet']]);
        const log = ui.log(empty);
        return { out, log, el: ui.h('div', {}, out.el, log.el) };
      };
      const plain = makeSide('No requests yet.');
      const keyed = makeSide('No requests yet.');
      const top = ui.readings([['Order', ''], ['Key for this order', ''], ['Presses', '0']]);

      let number = 7400;
      let order;

      function newOrder() {
        number += 1;
        order = {
          number,
          key: Math.random().toString(16).slice(2, 10).padEnd(8, '0'),
          presses: 0,
          servers: new Map([[plain, { charges: 0, keys: new Map() }], [keyed, { charges: 0, keys: new Map() }]]),
        };
        top.set('Order', String(number));
        top.set('Key for this order', order.key);
        top.set('Presses', '0');
        for (const side of [plain, keyed]) {
          side.log.clear();
          showCharges(side, order);
          side.out.set('Shopper sees', 'Ready to pay', 'quiet');
        }
      }

      function showCharges(side, forOrder) {
        const { charges } = forOrder.servers.get(side);
        const tone = charges === 0 ? undefined : charges === 1 ? 'ok' : 'bad';
        side.out.set('Charges', charges ? `${charges}, $${charges * PRICE} in all` : '0', tone);
      }

      // One server handling one request. It only skips the charge if the key tells it to.
      async function handle(server, key, claims) {
        if (key) {
          const saved = server.keys.get(key);
          if (saved === 'done') return { status: 200, note: 'known key, sent the saved result' };
          if (saved === 'working') return { status: 409, note: 'key is in use, did not charge' };
          if (claims) server.keys.set(key, 'working');
        }
        await ui.wait(350);
        server.charges += 1;
        if (key) server.keys.set(key, 'done');
        return { status: 200, note: 'charged the card' };
      }

      async function send(side, key, press) {
        const mine = order;
        const lost = loss.value;
        const claims = claimFirst.value;
        const current = () => mine === order;
        side.out.set('Shopper sees', 'Paying', 'quiet');
        await ui.wait(200);
        let reply = null;
        if (lost !== 'request') {
          reply = await handle(mine.servers.get(side), key, claims);
          if (!current()) return;
          side.log.add(`press ${press}: ${reply.note}`, reply.note === 'charged the card' && mine.servers.get(side).charges > 1 ? 'bad' : 'ok');
          showCharges(side, mine);
        }
        await ui.wait(200);
        if (!current()) return;
        if (lost !== 'none') {
          side.log.add(`press ${press}: the ${lost} was lost`);
          side.out.set('Shopper sees', 'Timed out. Try again.', 'person');
        } else if (reply.status === 200) {
          side.out.set('Shopper sees', 'Paid', 'ok');
        } else {
          side.log.add(`press ${press}: told to wait`);
          side.out.set('Shopper sees', 'Still working on it', 'person');
        }
      }

      function press() {
        order.presses += 1;
        const n = order.presses;
        top.set('Presses', String(n));
        return Promise.all([send(plain, null, n), send(keyed, order.key, n)]);
      }

      newOrder();
      root.append(
        ui.controls(loss.el, claimFirst.el),
        ui.controls(ui.button('Pay $25', press), ui.button('Press twice at once', () => Promise.all([press(), press()])), ui.button('New order', newOrder)),
        top.el,
        ui.split('No key', plain.el, 'Same key every press', keyed.el),
      );
    },
  },

  compare: [
    {
      title: 'Taking a payment',
      wrong: `
const pay = async (order) => {
  const result = await processor.charge(order.total);
  await payments.save(order.id, result);
  return result;
};`,
      right: `
const pay = async (order, key) => {
  const isNew = await payments.claim(key);
  if (!isNew) return payments.savedReply(key);

  try {
    const result = await processor.charge(
      order.total,
      { key },
    );
    await payments.finish(key, result);
    return result;
  } catch (err) {
    await payments.release(key); // allow a retry
    throw err;
  }
};`,
      why: 'On the left, a retry after a timeout is a second charge. On the right, a repeat gets the first answer back, or a "still working" reply if the first try has not finished. If the charge fails, the key is let go. Without that, every retry would be told to wait.',
    },
    {
      title: 'Create or update',
      wrong: `
const row = await prefs.find(userId);
if (row) {
  await prefs.update(userId, { theme });
} else {
  await prefs.insert({ userId, theme });
}`,
      right: `
await db.query(
  \`INSERT INTO prefs (user_id, theme)
   VALUES ($1, $2)
   ON CONFLICT (user_id)
   DO UPDATE SET theme = EXCLUDED.theme\`,
  [userId, theme],
);`,
      why: 'Two calls at once can both find nothing and both insert. You get a duplicate row, or an error if the column is unique. One statement leaves no gap between looking and writing.',
    },
    {
      title: 'Reading from a queue',
      wrong: `
const onOrderPaid = async (msg) => {
  await sales.add(msg.amount);
  await seen.insert(msg.id);
};`,
      right: `
const onOrderPaid = (msg) =>
  db.transaction(async (tx) => {
    const isNew = await tx.seen.addOnce(msg.id);
    if (!isNew) return;
    await tx.sales.add(msg.amount);
  });`,
      why: 'Most queues deliver a message again if they are not sure you got it. Recording the id and adding the sale in one transaction means both happen or neither does.',
    },
    {
      title: 'Adding to a list',
      wrong: `
const save = (item) => {
  setSaved([...saved, item]);
};`,
      right: `
const save = (item) => {
  setSaved((prev) =>
    prev.some((x) => x.id === item.id)
      ? prev
      : [...prev, item]
  );
};`,
      why: 'A double click on the left can save the item twice. Checking the id against the latest state makes the second click do nothing.',
    },
    {
      title: 'Retrying a request',
      wrong: `
const send = () =>
  api.post('/orders', order, {
    headers: {
      'Idempotency-Key': crypto.randomUUID(),
    },
  });

await retry(send);`,
      right: `
const key = crypto.randomUUID();

const send = () =>
  api.post('/orders', order, {
    headers: { 'Idempotency-Key': key },
  });

await retry(send);`,
      why: 'The left side makes a new key on every try, so the server sees several different orders. Make the key once, outside the part that repeats.',
    },
  ],

  quiz: [
    { q: 'When should the page make a new idempotency key?', options: ['Every time it sends a request', 'Once for each thing the user means to do', 'Once for each user'], answer: 1, why: 'A retry is the same intent, so it keeps the key. A second purchase is a new intent, so it needs a new one.' },
    { q: 'Two copies of a request arrive at the same moment. What stops both from charging?', options: ['Looking for the key before charging', 'A short delay before each charge', 'A unique key column, written before the charge'], answer: 2, why: 'Both copies can look and find nothing. Only the database can guarantee that a single insert wins.' },
    { q: 'The first DELETE returns 204 and the second returns 404. Is DELETE still idempotent?', options: ['Yes, the item is gone either way', 'No, the replies are different', 'Only if the server returns 204 both times'], answer: 0, why: 'Idempotent is about the state you end up in. The reply is allowed to differ.' },
  ],
});
