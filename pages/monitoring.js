Guide.page({
  id: 'monitoring',
  idea: 'Your team should hear about a problem from an alert, before a customer has to tell you.',

  walk: {
    intro: 'At 14:02 the card provider slows down and some checkouts start to fail. Follow what each part of this code records, and who finds out. The values are examples.',
    code: `
app.post('/checkout', async (req, res) => {
  const stop = metrics.startTimer('checkout.duration');
  try {
    const order = await payAndSave(req.body);
    stop({ result: 'ok' });
    res.status(201).json(order);
  } catch (err) {
    stop({ result: 'failed' });
    logger.error('checkout failed', {
      requestId: req.id,
      cartId: req.body.cartId,
      err,
    });
    res.status(502).json({ message: 'Checkout did not finish.' });
  }
});

app.get('/ready', async (req, res) => {
  // false if the database errors or takes over 500 ms
  const dbOk = await answersWithin(500, () => db.ping());
  res.status(dbOk ? 200 : 503).json({ db: dbOk });
});

// Rules for the alerting tool
export const checkoutFailing = {
  when: 'over 5% of checkout.duration has result=failed',
  lasting: '5 minutes',
  tell: 'whoever is on call for payments',
  firstStep: 'Open runbooks/checkout.md and check the provider',
};`,
    steps: [
      { title: 'Start the clock', text: 'A customer presses Pay. Before any work begins, a timer starts. The slow part here is somebody else\'s service, which is exactly the part you want to measure.', lines: [2], state: [['Timer', 'running'], ['Customer sees', 'Paying', 'person']] },
      { title: 'Record how it ended', text: 'Both paths stop the timer and say how it went. That one metric now gives you three numbers: how many checkouts there were, what share failed, and how long they took.', lines: [5, 8], state: [['Failed', '9%', 'bad'], ['95% finish within', '4,200 ms', 'bad']] },
      { title: 'Keep the details in a log', text: 'The metric says that 9% failed, but it cannot say which ones. The log line has the ids and the error, so you can follow one request. Leave out card numbers and passwords.', lines: [9, 10, 11, 12, 13], state: [['requestId', 'req_51c'], ['err.code', 'ETIMEDOUT', 'bad']] },
      { title: 'Answer "can you take traffic?"', text: 'A load balancer calls `/ready` every few seconds and stops sending traffic to a server that says 503. `answersWithin` turns a hang or an error into `false`, so the check itself cannot get stuck.', lines: [18, 19, 20, 21, 22], state: [['Database', 'answers', 'ok'], ['/ready', '200', 'ok']] },
      { title: 'Notice what it cannot see', text: 'The database is fine, so `/ready` stays green while customers fail to pay. A health check only covers what it asks about. You also need to watch the thing customers came to do.', lines: [20, 26], state: [['/ready', '200', 'ok'], ['Checkouts failing', '9%', 'bad']] },
      { title: 'Tell one person what to do', text: 'The rule waits 5 minutes, so a short blip wakes nobody. When it does fire, it goes to someone who can act, and it says where to start.', lines: [25, 26, 27, 28, 29, 30], state: [['Alert at', '14:08'], ['Goes to', 'payments on call', 'person']] },
    ],
  },

  lab: {
    title: 'Who notices first?',
    intro: 'A simulated shop takes 60 checkouts a minute. A one-minute blip passes at minute 3, then a real fault grows from minute 8. A customer writes in once about 40 people have been hurt. Nobody fixes anything, so you can see who would have found out, and when.',
    mount(root, ui) {
      const PER_MINUTE = 60;
      const MINUTES = 30;
      const BLIP = 3;
      const FAULT = 8;
      const HURT_BEFORE_COMPLAINT = 40;
      const SLOW_MS = 1500;
      const place = ui.select('Where the fault is', [['provider', 'Card provider'], ['database', 'Database']], 'provider');
      const errors = ui.range('Checkouts failing at the worst', { min: 0, max: 50, value: 20, unit: '%' });
      const latency = ui.range('Reply time at the worst', { min: 200, max: 6000, step: 200, value: 1200, unit: ' ms' });
      const health = ui.select('Health check', [['process', 'Only says the server is up'], ['database', 'Also asks the database']], 'process');
      const limit = ui.range('Alert when failures pass', { min: 1, max: 50, value: 5, unit: '%' });
      const lasting = ui.range('For at least', { min: 1, max: 10, value: 3, unit: ' min' });
      const slowAlert = ui.toggle('Also alert when replies take over 1,500 ms', false);

      const flow = ui.flow(['Normal', 'Fault starts', 'Team knows', 'Customer complains']);
      const out = ui.readings();
      const log = ui.log('Run the shop to see who finds out first.');

      // What the service does in one minute. The reader's settings are the worst case, reached after 5 minutes.
      function serviceAt(minute, set) {
        const share = Math.min(1, Math.max(0, (minute - FAULT + 1) / 5));
        const failed = 0.2 + (minute === BLIP ? 6 : 0) + share * set.errors;
        const ms = Math.round(180 + share * (set.latency - 180));
        const dbBroken = set.place === 'database' && share > 0 && (ms > 1000 || failed >= 25);
        return { failed, ms, healthOk: !(set.health === 'database' && dbBroken) };
      }

      function reset() {
        flow.reset();
        flow.set(0, 'ok');
        log.clear();
        [['Minute', '0'], ['Checkouts failing', '0.2%', 'ok'], ['Reply time', '180 ms', 'ok'], ['Health check', 'passing', 'ok'],
          ['Team finds out', 'not yet', 'quiet'], ['First complaint', 'not yet', 'quiet'], ['Hurt before the team knew', '0', 'quiet'], ['False alarms', '0', 'quiet']].forEach((r) => out.set(...r));
      }

      async function run() {
        reset();
        // Read the controls once, so moving one during a run affects the next run.
        const set = { place: place.value, errors: errors.value, latency: latency.value, health: health.value, limit: limit.value, lasting: lasting.value };
        const rules = [
          { name: `Failures over ${set.limit}% for ${set.lasting} min`, need: set.lasting, broken: (s) => s.failed > set.limit },
          { name: 'Health check failed 3 times in a row', need: 3, broken: (s) => !s.healthOk },
        ];
        if (slowAlert.value) rules.push({ name: `Replies over 1,500 ms for ${set.lasting} min`, need: set.lasting, broken: (s) => s.ms > SLOW_MS });
        rules.forEach((rule) => { rule.count = 0; });

        let teamAt = 0;
        let complaintAt = 0;
        let hurt = 0;
        let falseAlarms = 0;
        for (let minute = 1; minute <= MINUTES; minute++) {
          const now = serviceAt(minute, set);
          out.set('Minute', String(minute));
          out.set('Checkouts failing', now.failed.toFixed(1) + '%', now.failed > 1 ? 'bad' : 'ok');
          out.set('Reply time', now.ms.toLocaleString('en') + ' ms', now.ms > SLOW_MS ? 'bad' : 'ok');
          out.set('Health check', now.healthOk ? 'passing' : 'failing', now.healthOk ? 'ok' : 'bad');
          if (minute === BLIP) log.add(`minute ${minute}: a short blip, ${now.failed.toFixed(1)}% fail`, 'quiet');
          if (minute === BLIP + 1) log.add(`minute ${minute}: back to normal by itself`, 'quiet');
          if (minute === FAULT) {
            flow.set(0, null);
            flow.set(1, 'active');
            log.add(`minute ${minute}: the ${set.place === 'database' ? 'database' : 'card provider'} starts to struggle`);
          }

          for (const rule of rules) {
            rule.count = rule.broken(now) ? rule.count + 1 : 0;
            if (rule.count !== rule.need) continue;
            if (minute < FAULT) {
              falseAlarms += 1;
              out.set('False alarms', String(falseAlarms), 'bad');
              log.add(`minute ${minute}: ALERT for something that fixed itself. ${rule.name}`, 'bad');
            } else {
              log.add(`minute ${minute}: ALERT. ${rule.name}`, 'ok');
              if (!teamAt) {
                teamAt = minute;
                flow.set(2, 'ok');
                out.set('Team finds out', `minute ${minute}`, complaintAt ? 'bad' : 'ok');
              }
            }
          }

          if (minute >= FAULT) {
            const failing = (now.failed / 100) * PER_MINUTE;
            const tooSlow = (PER_MINUTE - failing) * Math.min(1, Math.max(0, (now.ms - 2000) / 4000));
            hurt += failing + tooSlow;
          }
          if (!teamAt || teamAt === minute) out.set('Hurt before the team knew', String(Math.round(hurt)), teamAt ? 'ok' : 'person');
          if (!complaintAt && hurt >= HURT_BEFORE_COMPLAINT) {
            complaintAt = minute;
            flow.set(3, 'bad');
            out.set('First complaint', `minute ${minute}`, 'person');
            log.add(`minute ${minute}: a customer writes in: "${now.failed > 5 ? 'I cannot pay' : 'Paying takes forever'}"`, 'person');
          }
          await ui.wait(130);
        }

        if (!teamAt) {
          flow.set(2, complaintAt ? 'bad' : null);
          out.set('Team finds out', 'never', complaintAt ? 'bad' : 'quiet');
        }
        if (!complaintAt) out.set('First complaint', 'none', 'ok');
        let verdict = ['Too few people were hurt for anyone to notice. Make the fault worse.', 'quiet'];
        if (teamAt && (!complaintAt || teamAt < complaintAt)) verdict = [`The team knew first${complaintAt ? `, ${complaintAt - teamAt} min ahead` : ''}.`, 'ok'];
        else if (teamAt && teamAt === complaintAt) verdict = ['The alert and the complaint came in the same minute. That is too late.', 'person'];
        else if (teamAt) verdict = [`Customers knew first, ${teamAt - complaintAt} min ahead of the team.`, 'bad'];
        else if (complaintAt) verdict = ['Customers told you. No alert fired at all.', 'bad'];
        log.add(...verdict);
        if (falseAlarms) log.add('The false alarm has a cost too. People who get many of them stop reading alerts.', 'person');
      }

      reset();
      root.append(
        ui.controls(place.el, errors.el, latency.el),
        ui.controls(health.el, limit.el, lasting.el, slowAlert.el, ui.button('Run 30 minutes', run)),
        flow.el, out.el, log.el);
    },
  },

  compare: [
    {
      title: 'Counting what happens',
      wrong: `
const onLike = (postId) => {
  api.like(postId);
};`,
      right: `
const onLike = async (postId) => {
  try {
    await api.like(postId);
    metrics.increment('like', { result: 'ok' });
  } catch (err) {
    metrics.increment('like', { result: 'failed' });
    logger.error('like failed', { postId, err });
    showToast('Your like was not saved.');
  }
};`,
      why: 'Two counts give you a failure rate, so a bad release shows up on a chart within minutes. Put the post id in the log only: a metric that has a separate series for every post gets slow and expensive.',
    },
    {
      title: 'Timing slow work',
      wrong: `
const loadReport = () => api.get('/report');`,
      right: `
const loadReport = async () => {
  const stop = metrics.startTimer('report.duration');
  let result = 'failed';
  try {
    const report = await api.get('/report');
    result = 'ok';
    return report;
  } finally {
    stop({ result });
  }
};`,
      why: 'The `finally` block records the time on both paths. Look at the slowest 5% as well as the average, because an average of 200 ms can hide people who wait 4 seconds.',
    },
    {
      title: 'Logs you can search',
      wrong: `
console.warn(
  'User ' + user.id + ' tried to open ' + page
);`,
      right: `
logger.warn('page access denied', {
  requestId: req.id,
  userId: user.id,
  role: user.role,
  page,
});`,
      why: 'The message stays the same every time and the details have names. You can count the denials for each `role`, or use `requestId` to find everything else that happened in that request.',
    },
    {
      title: 'Health checks',
      wrong: `
app.get('/ready', async (req, res) => {
  await db.ping();
  res.json({ status: 'healthy' });
});`,
      right: `
// Is the process alive? If not, restart it.
app.get('/live', (req, res) => res.sendStatus(200));

// Can it do its job? If not, send it no traffic.
app.get('/ready', async (req, res) => {
  const dbOk = await answersWithin(500, () => {
    return db.ping();
  });
  res.status(dbOk ? 200 : 503).json({ db: dbOk });
});`,
      why: 'If the database hangs, so does the left check, when you need it most. The right one always answers. Keep the two questions apart, because restarting your servers will not repair a database.',
    },
    {
      title: 'Errors in the browser',
      wrong: `
window.onerror = () => true; // keep the console clean`,
      right: `
Sentry.init({
  dsn: SENTRY_DSN,
  environment: APP_ENV,
  release: APP_VERSION,
  tracesSampleRate: 0.1,
});

<Sentry.ErrorBoundary fallback={<PageFailed />}>
  <App />
</Sentry.ErrorBoundary>`,
      why: 'Your server never sees a crash in the browser. An error tracker sends you the stack trace, and the release tells you which deploy caused it. Tracing one visit in ten is a reasonable start for a busy site.',
    },
  ],

  quiz: [
    { q: 'The health check is green, but customers cannot pay. What is the likely reason?', options: ['The health check must be broken', 'The customers are doing something wrong', 'The check never asks about the part that is failing'], answer: 2, why: 'A check covers only what it asks. Watch the share of checkouts that succeed as well.' },
    { q: 'An alert fires ten times a week, and nobody ever has to do anything. What should you do?', options: ['Change it so it fires only when someone must act', 'Send it to more people', 'Ask everyone to take it more seriously'], answer: 0, why: 'People learn to ignore alerts that need no action. Then they ignore the one that does.' },
    { q: 'A chart shows failures going up. Where do you look to find out why one order failed?', options: ['At a longer time range on the chart', 'In the logs, by its request id', 'At the health check'], answer: 1, why: 'Metrics tell you how much and how often. Logs hold the details of a single request.' },
  ],
});
