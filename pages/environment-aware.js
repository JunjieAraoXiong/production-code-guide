Guide.page({
  id: 'environment-aware',
  idea: 'Run the same code everywhere, and let settings decide what is real, what is loud and what is off.',

  walk: {
    intro: 'The same server starts on your laptop, on staging and in production. Only the environment variables differ. Follow what happens when you start it on your laptop.',
    code: `
const Env = z.object({
  APP_ENV: z.enum(['development', 'staging', 'production']),
  DATABASE_URL: z.url(),
  EMAIL_MODE: z.enum(['log', 'test-inbox', 'send']),
  LOG_LEVEL: z.enum(['debug', 'info', 'error']),
});

const parsed = Env.safeParse(process.env);
if (!parsed.success) {
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}
const env = parsed.data;

const db = connect(env.DATABASE_URL);
const logger = createLogger({ level: env.LOG_LEVEL });

const mailers = {
  log: (mail) => logger.info('mail not sent', { id: mail.id }),
  'test-inbox': (mail) => smtp.send({ ...mail, to: TEAM_INBOX }),
  send: (mail) => smtp.send(mail),
};
const sendMail = mailers[env.EMAIL_MODE];

if (env.APP_ENV === 'development') {
  app.use('/debug', debugRoutes);
}`,
    steps: [
      { title: 'List what the app needs', text: 'Four settings change between machines, and this is the full list. Copy the names into `.env.example` so a new teammate knows what to fill in. Never commit the real `.env` file.', lines: [1, 2, 3, 4, 5, 6], state: [['APP_ENV', 'development'], ['EMAIL_MODE', 'log'], ['LOG_LEVEL', 'debug']] },
      { title: 'Check before anything starts', text: 'If a setting is missing or misspelled, the app prints every problem and stops. You fix it in a minute. Without this, the app starts and fails later, in front of a customer.', lines: [8, 9, 10, 11, 12], state: [['Problems found', '0', 'ok'], ['App', 'starts', 'ok']] },
      { title: 'Read settings from one place', text: 'From here on, code uses `env` and never `process.env`. The database address is the clearest case: same line, different database on each machine.', lines: [13, 15], state: [['Your laptop', 'localhost/shop'], ['Production', 'prod-db/shop']] },
      { title: 'Choose how much to print', text: 'On your laptop you want every detail. In production, debug lines cost money to store and may contain private data, so the level is `info` there. The calls in your code stay the same.', lines: [16], state: [['Your laptop', 'debug, info, error'], ['Production', 'info, error']] },
      { title: 'Choose what an email does', text: 'You place a test order. Your laptop logs the email. Staging sends it to a team inbox, so you can look at the real thing. Only production writes to customers.', lines: [18, 19, 20, 21, 22, 23], state: [['Email sent', 'no', 'ok'], ['Customer sees', 'nothing', 'person']] },
      { title: 'Keep debug pages at home', text: 'The debug pages show internal data. Ask "is this development?" and not "is this production?". Then staging, and any environment you add later, stays closed unless you decide otherwise.', lines: [25, 26, 27], state: [['/debug on your laptop', 'open', 'ok'], ['/debug elsewhere', '404', 'ok']] },
    ],
  },

  lab: {
    title: 'Start it somewhere else',
    intro: 'Pick an environment, then take a setting away and place an order. Turn the startup check off to see what the missing setting does when nobody looks for it. This is a simulation: no email is sent.',
    mount(root, ui) {
      const sets = {
        development: { APP_ENV: 'development', DATABASE_URL: 'postgres://localhost/shop', EMAIL_MODE: 'log', LOG_LEVEL: 'debug' },
        staging: { APP_ENV: 'staging', DATABASE_URL: 'postgres://staging-db/shop', EMAIL_MODE: 'test-inbox', LOG_LEVEL: 'debug' },
        production: { APP_ENV: 'production', DATABASE_URL: 'postgres://prod-db/shop', EMAIL_MODE: 'send', LOG_LEVEL: 'info' },
      };
      const needs = {
        APP_ENV: 'development, staging or production',
        DATABASE_URL: 'a URL',
        EMAIL_MODE: 'log, test-inbox or send',
        LOG_LEVEL: 'debug, info or error',
      };
      const LEVELS = ['debug', 'info', 'error'];
      const where = ui.select('Environment', [['development', 'Development, your laptop'], ['staging', 'Staging'], ['production', 'Production']], 'development', () => showSettings());
      const missing = ui.select('Setting to take away', [['', 'None'], ['DATABASE_URL', 'DATABASE_URL'], ['EMAIL_MODE', 'EMAIL_MODE'], ['LOG_LEVEL', 'LOG_LEVEL'], ['DATABASE_URL,EMAIL_MODE', 'DATABASE_URL and EMAIL_MODE']], '', () => showSettings());
      const check = ui.toggle('Check settings at startup', true, () => showSettings());

      const table = ui.table(['Setting', 'Value it loads', 'What the app does with it']);
      const flow = ui.flow(['Load settings', 'Check them', 'Start the app', 'Place an order']);
      const out = ui.readings();
      const log = ui.log('Start the app to see what it prints.');

      function loadEnv() {
        const env = { ...sets[where.value] };
        missing.value.split(',').filter(Boolean).forEach((name) => { delete env[name]; });
        return env;
      }

      // The unchecked app has the fallbacks people often write: process.env.EMAIL_MODE || 'send'
      const settingsUsed = (env) => ({ ...env, EMAIL_MODE: env.EMAIL_MODE || 'send', LOG_LEVEL: env.LOG_LEVEL || 'debug' });

      function reset() {
        flow.reset();
        log.clear();
        [['App', 'not started', 'quiet'], ['Emails to customers', '0', 'quiet'], ['Log lines printed', '0', 'quiet'], ['Debug page', 'closed', 'quiet'], ['Customer sees', 'nothing yet', 'quiet']].forEach((r) => out.set(...r));
      }

      // Changing a control starts over, so a run that is still going has to stop.
      let latest = 0;
      function showSettings() {
        latest += 1;
        const env = loadEnv();
        const used = settingsUsed(env);
        const effects = {
          APP_ENV: used.APP_ENV === 'development' ? 'Opens the debug page' : 'Keeps the debug page closed',
          DATABASE_URL: used.DATABASE_URL ? 'Connects to ' + new URL(used.DATABASE_URL).host : 'Has nowhere to connect',
          EMAIL_MODE: { log: 'Writes a log line instead of an email', 'test-inbox': 'Sends every email to the team', send: 'Emails real customers' }[used.EMAIL_MODE],
          LOG_LEVEL: 'Prints ' + LEVELS.slice(LEVELS.indexOf(used.LOG_LEVEL)).join(', '),
        };
        table.rows(Object.keys(needs).map((name) => {
          const absent = !(name in env);
          const effect = absent && check.value ? 'Stops the app at startup' : (absent && used[name] ? `Falls back to "${used[name]}". ` : '') + effects[name];
          return [ui.h('code', {}, name), absent ? ui.h('span', { class: 't-bad' }, 'missing') : ui.h('code', {}, env[name]), effect];
        }));
        reset();
      }

      async function run() {
        reset();
        const mine = latest;
        const env = loadEnv();
        flow.set(0, 'active');
        await ui.wait(350);
        if (mine !== latest) return;
        flow.set(0, 'ok');

        const problems = Object.keys(needs).filter((name) => !(name in env));
        if (check.value) {
          flow.set(1, 'active');
          await ui.wait(350);
          if (mine !== latest) return;
          if (problems.length) {
            flow.set(1, 'bad');
            problems.forEach((name) => log.add(`${name}: missing. Expected ${needs[name]}.`, 'bad'));
            log.add('The app stopped before it took any traffic. Add the setting and start again.', 'ok');
            out.set('App', 'refused to start', 'person');
            out.set('Customer sees', 'the old version, still running', 'ok');
            if (where.value === 'development') out.set('Customer sees', 'nothing, this is your laptop', 'ok');
            if (where.value === 'staging') out.set('Customer sees', 'nothing, this is staging', 'ok');
            return;
          }
          flow.set(1, 'ok');
        }

        const used = settingsUsed(env);
        let printed = 0;
        const print = (level, text, tone) => {
          if (LEVELS.indexOf(level) < LEVELS.indexOf(used.LOG_LEVEL)) return;
          printed += 1;
          log.add(`${level}  ${text}`, tone);
          out.set('Log lines printed', String(printed));
        };
        const live = where.value === 'production';

        flow.set(2, 'active');
        await ui.wait(350);
        if (mine !== latest) return;
        flow.set(2, 'ok');
        out.set('App', 'running', 'ok');
        const debugOpen = used.APP_ENV === 'development';
        out.set('Debug page', debugOpen ? 'open' : 'closed', debugOpen ? 'person' : 'ok');
        print('info', `started in ${used.APP_ENV}`);

        flow.set(3, 'active');
        await ui.wait(450);
        if (mine !== latest) return;
        print('debug', 'cart loaded { name: "Maya", address: "4 Hill Road" }', live ? 'bad' : 'quiet');
        try {
          const db = new URL(used.DATABASE_URL);
          print('debug', `insert into orders on ${db.host}`, 'quiet');
        } catch (err) {
          flow.set(3, 'bad');
          print('error', `order failed: ${err.message}`, 'bad');
          log.add('The app looked healthy until the first order. The message does not name the missing setting.', 'person');
          out.set('App', 'running, but broken', 'bad');
          out.set('Customer sees', live ? 'an error at checkout' : 'nothing, but your test order fails', live ? 'bad' : 'person');
          return;
        }
        print('info', 'order 7401 saved');
        await ui.wait(350);
        if (mine !== latest) return;

        if (used.EMAIL_MODE === 'log') print('info', 'mail not sent { id: "receipt-7401" }');
        if (used.EMAIL_MODE === 'test-inbox') print('info', 'receipt-7401 sent to the team inbox');
        if (used.EMAIL_MODE === 'send') {
          print('info', 'receipt-7401 sent to maya@example.com', live ? 'ok' : 'bad');
          out.set('Emails to customers', '1', live ? 'ok' : 'bad');
        }

        const wrongMail = used.EMAIL_MODE === 'send' && !live;
        flow.set(3, wrongMail ? 'bad' : 'ok');
        if (used.EMAIL_MODE === 'send') out.set('Customer sees', live ? 'a receipt for their order' : 'a receipt for an order they never made', live ? 'ok' : 'bad');
        else out.set('Customer sees', 'nothing, this was a test', 'ok');
        if (wrongMail) log.add('EMAIL_MODE fell back to "send", so your test order wrote to a real customer.', 'person');
        if (live && !env.LOG_LEVEL) log.add('LOG_LEVEL fell back to "debug", so a customer\'s address is now in the production logs.', 'person');
      }

      showSettings();
      root.append(ui.controls(where.el, missing.el, check.el, ui.button('Start and place an order', run)), table.el, flow.el, out.el, log.el);
    },
  },

  compare: [
    {
      title: 'Where the address lives',
      wrong: `
const API_URL = 'https://staging-api.example.com';`,
      right: `
// Each deploy writes its own public/config.json
const res = await fetch('/config.json');
if (!res.ok) throw new Error('no config.json');

const Config = z.object({ apiUrl: z.url() });
export const config = Config.parse(await res.json());`,
      why: 'The left version will send customers to staging one day. In a browser app, Vite writes `VITE_` values into the files when you build, so they cannot change later. Loading a small file at startup lets one build run everywhere.',
    },
    {
      title: 'Side effects',
      wrong: `
// Runs on every machine, with real addresses
const mailer = new MailClient(process.env.MAIL_KEY);

export const sendReceipt = (order) =>
  mailer.send(order.email, receipt(order));`,
      right: `
// On the server. The key never reaches the browser.
const mailer = env.EMAIL_MODE === 'send'
  ? new MailClient(env.MAIL_KEY)
  : { send: async () => logger.info('mail held') };

export const sendReceipt = (order) =>
  mailer.send(order.email, receipt(order));`,
      why: 'Real email needs the exact word `send`. Anything else, including a mistake, falls on the safe side. Treat card payments and text messages the same way.',
    },
    {
      title: 'Debug tools',
      wrong: `
const App = () => (
  <>
    <Shop />
    <StateInspector />
  </>
);`,
      right: `
const StateInspector = import.meta.env.DEV
  ? lazy(() => import('./StateInspector'))
  : () => null;

const App = () => (
  <>
    <Shop />
    <Suspense fallback={null}>
      <StateInspector />
    </Suspense>
  </>
);`,
      why: 'Vite turns `import.meta.env.DEV` into `false` in a production build, so the inspector is left out of the files. If you only hide it while the app runs, everyone still downloads it.',
    },
    {
      title: 'Turning features on',
      wrong: `
// Goes live for everyone the moment you deploy
const Checkout = () => <NewCheckout />;`,
      right: `
const Checkout = ({ user }) => {
  const isOn = useFlag('new-checkout', user.id);
  return isOn ? <NewCheckout /> : <OldCheckout />;
};

// Delete the flag and OldCheckout once it is at 100%`,
      why: 'You can deploy on Monday, turn it on for 1% on Tuesday, and turn it off in seconds if it breaks. Plan to remove the flag, or you will maintain both checkouts forever.',
    },
    {
      title: 'How much to log',
      wrong: `
console.log('order state', order);`,
      right: `
const logger = createLogger({ level: env.LOG_LEVEL });

logger.debug('order state', { id: order.id });
logger.info('order placed', { id: order.id });`,
      why: 'With the level set to `info`, production skips the debug line and keeps the one you need. When you are chasing a bug, change the setting and leave the code alone.',
    },
  ],

  quiz: [
    { q: 'A required setting is missing. When should the app fail?', options: ['The first time the setting is used', 'At startup, before it takes traffic', 'Never, it should guess a value'], answer: 1, why: 'At startup, the person who deployed is still watching and customers still have the old version. A guess can be worse than a crash.' },
    { q: 'Which check keeps debug pages safest?', options: ["`env.APP_ENV === 'development'`", "`env.APP_ENV !== 'production'`", "`location.hostname !== 'shop.com'`"], answer: 0, why: 'It opens the pages in one known place. The others open them everywhere you forgot about, such as staging or a preview site.' },
    { q: 'You put `VITE_MAIL_KEY` in the settings of a browser app. Who can read it?', options: ['Only your build server', 'Only people who are signed in', 'Anyone who opens the site'], answer: 2, why: 'Vite copies every `VITE_` value it finds in your code into the public files. Keep secrets on the server and let the browser ask the server to send the email.' },
  ],
});
