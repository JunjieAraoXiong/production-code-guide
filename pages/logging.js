Guide.page({
  id: 'logging',
  idea: 'Write each log line as data, so you can find one request among thousands.',

  walk: {
    intro: 'A customer cannot check out, and support has only the reference number from the error page. Follow the code that lets you find that one checkout.',
    code: `
app.use((req, res, next) => {
  req.id = crypto.randomUUID();
  req.log = logger.child({ requestId: req.id });
  next();
});

app.post('/checkout', async (req, res) => {
  const { orderId } = req.body;
  const started = performance.now();
  const ms = () => Math.round(performance.now() - started);

  req.log.info('checkout started', { orderId });

  try {
    await charge(orderId);
    req.log.info('checkout finished', { orderId, ms: ms() });
    res.json({ ok: true });
  } catch (err) {
    req.log.error('checkout failed', {
      orderId,
      ms: ms(),
      reason: err.message,
    });
    res.status(502).json({ error: 'failed', reference: req.id });
  }
});`,
    steps: [
      { title: 'Give the request an id', text: 'Every request gets its own id before any other code runs. Hundreds of requests write to the same log at once, and this id is what tells their lines apart.', lines: [2], state: [['requestId', '7c1a…']] },
      { title: 'Make a logger that knows it', text: '`logger.child` returns a logger that adds the id to every line it writes. Nobody has to remember to pass it, so no line is missing it.', lines: [3], state: [['Added to each line', 'requestId', 'ok']] },
      { title: 'Log the start as data', text: 'The message stays the same every time, and the details go in fields. You can then count all "checkout started" lines, or ask for one `orderId`.', lines: [12], state: [['level', 'info'], ['msg', 'checkout started'], ['orderId', '1042']] },
      { title: 'The payment fails', text: '`charge` throws after five seconds. The "finished" line is never written. A start with no finish is already a clue.', lines: [15], state: [['charge', 'threw', 'bad'], ['Time so far', '5003 ms', 'bad']] },
      { title: 'Log the failure once', text: 'Level `error` means someone should look at it. The fields answer the first three questions: which order, how long, and why. The card number is not here, and must not be.', lines: [19, 20, 21, 22, 23], state: [['level', 'error', 'bad'], ['reason', 'provider timeout', 'bad'], ['Card number', 'not logged', 'ok']] },
      { title: 'Give the customer the id', text: 'The error page shows the id as a reference. The customer reads it to support, you search for it, and you get this request and no other.', lines: [24], state: [['Customer sees', 'Reference 7c1a…', 'person'], ['Search finds', '1 request', 'ok']] },
    ],
  },

  lab: {
    title: 'Find the failed checkout',
    intro: 'Several checkouts run at once and one fails. Which order was it, and why? Try the filters on plain text first, then turn on structured logs. The traffic is made up, and so are the names and card numbers.',
    mount(root, ui) {
      const people = ['ana', 'ben', 'chloe', 'dev', 'ema', 'finn', 'gita', 'hugo', 'ines', 'jon', 'kai', 'lena'];
      const reasons = ['provider timeout', 'card declined', 'stock ran out', 'address not found'];
      const rank = { info: 1, warn: 2, error: 3 };
      const secret = ['email', 'card'];
      const pick = (list) => list[Math.floor(Math.random() * list.length)];
      let events = [];

      const busy = ui.range('Checkouts at once', { min: 2, max: 12, value: 6 }, traffic);
      const structured = ui.toggle('Structured logs', false, draw);
      const redact = ui.toggle('Redact email and card fields', false, draw);
      const level = ui.select('Level', [['info', 'All levels'], ['warn', 'Warnings and errors'], ['error', 'Errors only']], 'info', draw);
      const id = ui.text('Request id contains', '', draw);
      const out = ui.readings();
      const log = ui.log('No line has that field, so the filter finds nothing.');

      // Build one list of steps per checkout, then deal them out at random, keeping each checkout in order.
      function traffic() {
        const n = busy.value;
        const failing = Math.floor(Math.random() * n);
        const used = new Set();
        const queues = people.slice(0, n).map((person, i) => {
          let requestId;
          do requestId = Math.floor(4096 + Math.random() * 61439).toString(16); while (used.has(requestId));
          used.add(requestId);
          const base = { requestId, orderId: 1040 + i };
          const step = (lvl, msg, fields) => ({ level: lvl, msg, ...base, ...fields });
          const start = [
            step('info', 'checkout started', {}),
            step('info', 'cart loaded', { items: 1 + Math.floor(Math.random() * 5) }),
            step('info', 'charging card', { email: person + '@mail.example', card: '4000 0000 0000 ' + (1000 + i * 7) }),
          ];
          if (i === failing) return [...start, step('error', 'checkout failed', { reason: pick(reasons) })];
          return [...start, step('info', 'payment accepted', {}), step('info', 'checkout finished', {})];
        });
        events = [];
        let clock = 0;
        // Everyone starts before anyone moves on, so the checkouts really overlap.
        queues.forEach((queue) => events.push(queue.shift()));
        while (queues.some((queue) => queue.length)) events.push(pick(queues.filter((queue) => queue.length)).shift());
        // Payment time is the gap between two lines of the same checkout, so it always agrees with the clock.
        const charged = {};
        events = events.map((event) => {
          clock += 20 + Math.floor(Math.random() * 230);
          const line = { time: '10:04:' + (clock / 1000).toFixed(3).padStart(6, '0'), ...event };
          if (line.msg === 'charging card') charged[line.orderId] = clock;
          if (line.msg === 'payment accepted') {
            line.ms = clock - charged[line.orderId];
            if (line.ms > 1000) Object.assign(line, { level: 'warn', msg: 'payment was slow' });
          }
          return line;
        });
        id.value = '';
        draw();
      }

      const hide = (event) => Object.fromEntries(Object.entries(event).map(([k, v]) => [k, secret.includes(k) ? '[redacted]' : v]));

      // What console.log('charging card ' + card) would leave behind: a sentence, with no field names.
      function plain({ time, msg, items, email, card, ms }) {
        const extra = card ? ` ${card} for ${email}` : items ? `, ${items} items` : ms ? `, ${ms} ms` : '';
        return `${time} ${msg}${extra}`;
      }

      function draw() {
        const asData = structured.value;
        const term = id.value.trim().toLowerCase();
        const least = rank[level.value];
        // A filter reads fields. A plain line has none, so any filter in use rejects it.
        const shown = events.filter((event) => (asData
          ? rank[event.level] >= least && event.requestId.includes(term)
          : least === 1 && term === ''));
        const lines = shown.map((event) => (asData ? JSON.stringify(redact.value ? hide(event) : event) : plain(event)));

        log.clear();
        shown.forEach((event, i) => log.add(lines[i], asData ? { error: 'bad', warn: 'person' }[event.level] : undefined));
        log.el.scrollTop = 0;

        const failedAt = events.findIndex((event) => event.level === 'error');
        const failed = events[failedAt];
        const sawFailure = shown.includes(failed);
        // A plain line has no id, so it could be any checkout still open at that moment.
        const open = new Set(events.slice(0, failedAt).map((event) => event.orderId));
        events.slice(0, failedAt).filter((event) => event.msg === 'checkout finished').forEach((event) => open.delete(event.orderId));
        const leaks = lines.filter((line) => events.some((event) => event.card && (line.includes(event.card) || line.includes(event.email)))).length;

        out.set('Lines to read', `${shown.length} of ${events.length}`);
        out.set('Order on the failed line', !sawFailure ? 'not in view' : asData ? String(failed.orderId) : `none, and ${open.size} were open`, !sawFailure ? 'quiet' : asData ? 'ok' : 'bad');
        out.set('Reason on the failed line', !sawFailure ? 'not in view' : asData ? failed.reason : 'none', !sawFailure ? 'quiet' : asData ? 'ok' : 'bad');
        out.set('Lines leaking private data', String(leaks), leaks ? 'bad' : 'ok');
      }

      function follow() {
        const failed = events.find((event) => event.level === 'error');
        // Only a structured line carries an id to copy.
        if (structured.value) {
          id.value = failed.requestId;
          draw();
        } else {
          log.add('The failed line has no id to copy.', 'person');
        }
      }

      root.append(
        ui.controls(busy.el, level.el, id.el),
        ui.controls(structured.el, redact.el, ui.button('Copy the id from the error line', follow), ui.button('New traffic', traffic)),
        out.el, log.el);
      traffic();
    },
  },

  compare: [
    {
      title: 'Logging a sign-in',
      wrong: `
async function signIn(email, password) {
  console.log('sign in');
  console.log(email);
  const user = await checkPassword(email, password);
  console.log(user);
  return user;
}`,
      right: `
async function signIn(email, password, log) {
  try {
    const user = await checkPassword(email, password);
    log.info('signed in', { userId: user.id });
    return user;
  } catch (err) {
    log.warn('sign in refused', { reason: err.code });
    throw err;
  }
}`,
      why: 'The left version writes three loose lines, one with an email and one with the whole user. The right one writes a single line with an id. A wrong password is `warn`, because it happens all day and nobody needs to be woken up.',
    },
    {
      title: 'One logger for the app',
      wrong: `
console.log('order saved');
console.log('retrying: ' + err);
console.error('it broke', err);`,
      right: `
const RANK = { debug: 1, info: 2, warn: 3, error: 4 };
const least = RANK[config.logLevel];

function write(level, msg, fields) {
  if (RANK[level] < least) return;
  const time = new Date().toISOString();
  const line = { ...fields, level, msg, time };
  console.log(JSON.stringify(line));
}

export const logger = {
  info: (msg, fields) => write('info', msg, fields),
  error: (msg, fields) => write('error', msg, fields),
  // debug and warn work the same way
};`,
      why: 'One function decides the format, the lowest level to keep and where lines go. Log `err.message` and `err.stack` as text: `JSON.stringify` turns an `Error` into `{}`. In a real project, a library such as `pino` does all this for you.',
    },
    {
      title: 'Following one request',
      wrong: `
app.get('/users', async (req, res) => {
  console.log('loading users');
  const users = await db.getUsers();
  console.log('users loaded');
  res.json(users);
});`,
      right: `
app.use((req, res, next) => {
  req.id = crypto.randomUUID();
  req.log = logger.child({ requestId: req.id });
  next();
});

app.get('/users', async (req, res) => {
  const users = await db.getUsers();
  const count = users.length;
  req.log.info('users loaded', { count });
  res.json(users);
});`,
      why: 'Two people loading users at once give four lines on the left, and no way to pair them. If you accept an id from another service, check its length and characters first, because a caller can put anything in a header.',
    },
    {
      title: 'Private data',
      wrong: `
async function register(form) {
  logger.info('registering', form);
  const user = await db.createUser(form);
  logger.info('user created', user);
  return user;
}`,
      right: `
async function register(form) {
  const user = await db.createUser(form);
  logger.info('user created', {
    userId: user.id,
    plan: user.plan,
  });
  return user;
}`,
      why: 'Name the fields you want instead of removing the ones you fear. A list of banned names misses the next new field, and misses a password nested one level down. Keep redaction in the logger as a second net.',
    },
    {
      title: 'Timing slow work',
      wrong: `
async function processOrder(id) {
  const order = await getOrder(id);
  const payment = await charge(order);
  return ship(order, payment);
}`,
      right: `
async function timed(step, log, work) {
  const start = performance.now();
  let ok = false;
  try {
    const result = await work();
    ok = true;
    return result;
  } finally {
    const ms = Math.round(performance.now() - start);
    const level = !ok || ms > 1000 ? 'warn' : 'info';
    log[level](step, { ms, ok });
  }
}

const load = () => getOrder(id);
const order = await timed('load', log, load);`,
      why: 'When an order takes nine seconds, the left version cannot say which step was slow. The `finally` block writes one line with the time, whether the step worked or not.',
    },
  ],

  quiz: [
    { q: 'Which line is easiest to search later?', options: ['`log.info("order 1042 paid by user 7")`', '`log.info("paid " + JSON.stringify(order))`', '`log.info("order paid", { orderId, userId })`'], answer: 2, why: 'The message is always the same and each detail has a name, so you can filter by either one.' },
    { q: 'Someone types the wrong password. Which level fits?', options: ['`warn` or `info`', '`error`', 'Do not log it'], answer: 0, why: 'The system worked as planned, so it is not an error. It is still worth a line, because a sudden flood of them can mean an attack.' },
    { q: 'You redact the field named `password`. What can still leak?', options: ['Nothing, the password is gone', 'A password inside the text of a message', 'Only the user id'], answer: 1, why: 'Redaction works on field names. Text glued into a message has no name, so it goes straight through.' },
  ],
});
