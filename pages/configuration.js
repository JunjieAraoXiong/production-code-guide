Guide.page({
  id: 'configuration',
  idea: 'Keep settings outside the code, and refuse to start when one is missing or wrong.',

  walk: {
    intro: 'A shop server is starting in production. Someone forgot to set `PAYMENT_KEY` on the new machine. Follow the settings from three places into one object.',
    code: `
const defaults = { TIMEOUT_MS: '5000' };

function loadConfig(env) {
  const file = readEnvFile(\`.env.\${env.APP_ENV}\`);
  const raw = { ...defaults, ...file, ...env };

  const errors = [];
  if (!/^https?:/.test(raw.API_URL)) {
    errors.push('API_URL must start with http: or https:');
  }
  if (!raw.PAYMENT_KEY) {
    errors.push('PAYMENT_KEY is missing');
  }
  const timeoutMs = Number(raw.TIMEOUT_MS);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    errors.push('TIMEOUT_MS must be a whole number above 0');
  }

  if (errors.length) {
    throw new Error('Bad settings: ' + errors.join('; '));
  }
  return Object.freeze({
    apiUrl: raw.API_URL,
    paymentKey: raw.PAYMENT_KEY,
    timeoutMs,
  });
}

export const config = loadConfig(process.env);`,
    steps: [
      { title: 'Begin with safe defaults', text: 'A default is for a setting that has a sensible value everywhere, like a timeout. `PAYMENT_KEY` has none, so it gets no default. Its absence should be noticed.', lines: [1], state: [['TIMEOUT_MS', '5000'], ['PAYMENT_KEY', 'no default', 'quiet']] },
      { title: 'Read the environment file', text: '`APP_ENV` says which file to read. Production and staging each have their own, so the same code runs in both. Secrets stay out of any file you commit.', lines: [4], state: [['File', '.env.production'], ['TIMEOUT_MS in it', '10000']] },
      { title: 'Stack the layers', text: 'With object spread, a later value replaces an earlier one. The file beats the defaults, and a variable set on the machine beats the file. This one line is the whole rule.', lines: [5], state: [['TIMEOUT_MS', '10000'], ['Came from', 'the file']] },
      { title: 'Check every setting', text: 'The code collects each problem instead of stopping at the first. It also looks for `http`, because a bare `localhost:3000` is not an address `fetch` can use.', lines: [7, 8, 9, 10, 11, 12, 13], state: [['API_URL', 'valid', 'ok'], ['PAYMENT_KEY', 'missing', 'bad']] },
      { title: 'Turn text into numbers', text: 'Environment variables are always text. `Number("5s")` gives `NaN`, which the check rejects. `parseInt("5s")` would return 5 and hide the typo.', lines: [14, 15, 16, 17], state: [['Before', "'10000'"], ['After', '10000', 'ok']] },
      { title: 'Refuse to start', text: 'The server stops here, before it takes a single order. The message names the setting, so the fix takes a minute. Without this check, the first customer to pay would find the problem.', lines: [19, 20, 21], state: [['Server', 'stopped', 'bad'], ['Message', 'PAYMENT_KEY is missing', 'person'], ['Orders lost', '0', 'ok']] },
      { title: 'Share one frozen object', text: 'Once the key is set, the rest of the app imports `config` and never reads `process.env`. Freezing it means no file can change a setting halfway through.', lines: [22, 23, 24, 25, 26, 29], state: [['Server', 'running', 'ok'], ['Places to look', '1', 'ok']] },
    ],
  },

  lab: {
    title: 'Stack the layers and see which value wins',
    intro: 'The table updates as you change a layer. Then start the app, with and without the check at startup. Try `5s` or `0` as the timeout, or production with no key. The app is simulated, but the merging and checking are real.',
    mount(root, ui) {
      const defaults = { TIMEOUT_MS: '5000' };
      const files = {
        development: { API_URL: 'http://localhost:3000', PAYMENT_KEY: 'test-key' },
        staging: { API_URL: 'https://staging.shop.example', PAYMENT_KEY: 'test-key', TIMEOUT_MS: '8000' },
        production: { API_URL: 'https://api.shop.example', TIMEOUT_MS: '10000' },
      };
      const names = ['API_URL', 'TIMEOUT_MS', 'PAYMENT_KEY'];
      const env = ui.select('Environment', Object.keys(files), 'production', refresh);
      const url = ui.text('API_URL on the machine', '', refresh);
      const timeout = ui.text('TIMEOUT_MS on the machine', '', refresh);
      const key = ui.toggle('PAYMENT_KEY is set on the machine', false, refresh);
      const check = ui.toggle('Check settings at startup', false, refresh);
      const table = ui.table(['Setting', '1. Default', '2. File', '3. Machine', 'Value the app gets']);
      const flow = ui.flow(['Merge layers', 'Check settings', 'App is running', 'First payment']);
      const out = ui.readings();
      const log = ui.log('Start the app to see when a bad setting is noticed.');

      function layers() {
        // An empty box means the variable is not set.
        const machine = {};
        if (url.value.trim()) machine.API_URL = url.value.trim();
        if (timeout.value.trim()) machine.TIMEOUT_MS = timeout.value.trim();
        if (key.value) machine.PAYMENT_KEY = 'live-key';
        return [defaults, files[env.value], machine];
      }

      // "localhost:3000" parses as a URL with the scheme "localhost:", so look at the scheme too.
      function isWebAddress(text) {
        try { return ['http:', 'https:'].includes(new URL(text).protocol); } catch { return false; }
      }

      function problems(raw) {
        const list = [];
        if (!isWebAddress(raw.API_URL)) list.push('API_URL must start with http: or https:');
        const ms = Number(raw.TIMEOUT_MS);
        if (!Number.isInteger(ms) || ms < 1) list.push('TIMEOUT_MS must be a whole number above 0');
        if (!raw.PAYMENT_KEY) list.push('PAYMENT_KEY is missing');
        return list;
      }

      function refresh() {
        const stack = layers();
        const raw = Object.assign({}, ...stack);
        const from = ['the default', 'the file', 'the machine'];
        table.rows(names.map((name) => {
          const winner = stack.findLastIndex((layer) => name in layer);
          const show = (value) => (value === undefined ? 'not set' : name === 'PAYMENT_KEY' ? 'set, hidden' : value);
          return [ui.h('code', {}, name), ...stack.map((layer) => show(layer[name])), winner < 0 ? ui.h('span', { class: 't-bad' }, 'nothing') : ui.h('strong', {}, `${show(raw[name])}, from ${from[winner]}`)];
        }));
        flow.reset();
        log.clear();
        out.set('Problem noticed', 'not started yet', 'quiet');
        out.set('Failed payments', '0');
        out.set('Customer sees', 'nothing yet', 'quiet');
      }

      async function run() {
        refresh();
        const raw = Object.assign({}, ...layers());
        const checking = check.value;
        flow.set(0, 'ok');
        await ui.wait(350);
        const found = problems(raw);
        if (checking) {
          flow.set(1, found.length ? 'bad' : 'ok');
          if (found.length) {
            found.forEach((text) => log.add(text, 'bad'));
            log.add('The app did not start. Fix the list and try again.');
            out.set('Problem noticed', 'at startup', 'ok');
            out.set('Customer sees', 'the old version, still running', 'ok');
            return;
          }
          log.add('Every setting is valid.', 'ok');
        } else {
          log.add('Nobody checked the settings.');
        }
        await ui.wait(350);
        flow.set(2, 'ok');
        log.add('The app says it is running.');
        flow.set(3, 'active');
        await ui.wait(700);
        if (found.length) {
          flow.set(3, 'bad');
          log.add(crash(raw), 'bad');
          out.set('Problem noticed', 'when a customer paid', 'bad');
          out.set('Failed payments', '1', 'bad');
          out.set('Customer sees', 'Payment failed', 'person');
        } else {
          flow.set(3, 'ok');
          log.add(`Payment sent to ${raw.API_URL}`, 'ok');
          out.set('Problem noticed', 'nothing to notice', 'ok');
          out.set('Customer sees', 'Payment accepted', 'ok');
        }
      }

      // What the first payment runs into when nothing was checked, in the order the code would hit it.
      function crash(raw) {
        if (!isWebAddress(raw.API_URL)) return `Payment failed: cannot send a request to "${raw.API_URL}"`;
        const ms = Number(raw.TIMEOUT_MS);
        if (Number.isNaN(ms)) return `Payment failed: the timeout "${raw.TIMEOUT_MS}" turned into NaN`;
        if (!Number.isInteger(ms) || ms < 1) return `Payment failed: ${ms} ms is not a usable timeout`;
        return 'Payment failed: the provider replied 401, no key was sent';
      }

      root.append(ui.controls(env.el, url.el, timeout.el), ui.controls(key.el, check.el, ui.button('Start the app', run)), table.el, flow.el, out.el, log.el);
      refresh();
    },
  },

  compare: [
    {
      title: 'Addresses and secrets',
      wrong: `
const API_URL = 'https://api.shop.example';
const API_KEY = 'live-key-1234';

const res = await fetch(API_URL + '/orders', {
  headers: { Authorization: 'Bearer ' + API_KEY },
  timeout: 5000,
});`,
      right: `
// runs on the server, where the key stays private
import { config } from './config.js';

const res = await fetch(config.apiUrl + '/orders', {
  headers: { Authorization: 'Bearer ' + config.key },
  signal: AbortSignal.timeout(config.timeoutMs),
});`,
      why: 'A key in the code stays in the project history even after you delete it. Moving it to a variable only helps on a server: anything bundled for the browser can be read by every visitor. Also, `fetch` ignores a `timeout` option, so the left version waits as long as the server does.',
    },
    {
      title: 'Numbers with no name',
      wrong: `
if (order.status === 2) {
  sendTracking(order);
}
if (order.total >= 100) {
  order.shipping = 0;
}
order.tax = order.total * 0.08;`,
      right: `
const STATUS = { PAID: 'paid', SHIPPED: 'shipped' };
const FREE_SHIPPING_FROM = 100;
const TAX_RATE = 0.08;

if (order.status === STATUS.SHIPPED) {
  sendTracking(order);
}
if (order.total >= FREE_SHIPPING_FROM) {
  order.shipping = 0;
}
order.tax = order.total * TAX_RATE;`,
      why: 'On the left you have to guess what 2, 100 and 0.08 mean. A name explains the number, and a new tax rate becomes a change in one place.',
    },
    {
      title: 'Feature flags',
      wrong: `
function Home() {
  const showNew = true;

  return showNew ? <NewHome /> : <OldHome />;
}`,
      right: `
function Home({ user }) {
  // false is the answer when flags cannot load
  const showNew = useFlag('new-home', user, false);

  return showNew ? <NewHome /> : <OldHome />;
}`,
      why: 'With `true` in the code, turning a broken home page off means a new release. A flag can be on for a few users first and off again in seconds. Delete the flag and the old page once everyone has the new one.',
    },
    {
      title: 'Layers of settings',
      wrong: `
const env = process.env;

const url = env.API_URL || 'http://localhost:3000';
const retries = Number(env.RETRIES) || 3;`,
      right: `
const defaults = { RETRIES: '3' };
const perEnv = {
  development: { API_URL: 'http://localhost:3000' },
  production: { API_URL: 'https://api.shop.example' },
};

const env = process.env;
const file = perEnv[env.APP_ENV];
const raw = { ...defaults, ...file, ...env };
const retries = Number(raw.RETRIES);`,
      why: 'If `API_URL` is missing in production, the left version quietly calls localhost. It also turns `RETRIES=0` into 3, because `||` treats 0 as missing. Layers keep the zero and give each environment its own values. Check the result before you use it.',
    },
    {
      title: 'Changing a limit live',
      wrong: `
const MAX_BYTES = 5_000_000;

function checkFile(file) {
  if (file.size > MAX_BYTES) {
    throw new Error('File too large');
  }
}`,
      right: `
let limits = { maxBytes: 5_000_000 };

async function refreshLimits() {
  try {
    const next = await loadLimits();
    if (next.maxBytes > 0) limits = next;
  } catch (err) {
    logger.warn('limits not refreshed', { err });
  }
}
setInterval(refreshLimits, 60_000);`,
      why: 'The right version picks up a new limit within a minute, with no release. If the reload fails or returns nonsense, the last good value stays. Check the size on the server as well, since a browser check can be skipped.',
    },
  ],

  quiz: [
    { q: 'The default timeout is 5000, the production file says 10000, and the machine sets 2000. Which one does the app use?', options: ['2000', '5000', '10000'], answer: 0, why: 'The machine is the last layer, so it replaces both of the others.' },
    { q: 'A required key is missing. When should you find out?', options: ['When a request first needs the key', 'In the weekly log review', 'When the app starts'], answer: 2, why: 'At startup, the old version is still serving people and the message can name the setting. Later, a customer finds it for you.' },
    { q: 'You put a secret key in a variable that your build tool copies into the browser code. Is it safe?', options: ['Yes, it is no longer in the source', 'No, any visitor can read it', 'Yes, if the file is minified'], answer: 1, why: 'Everything sent to the browser is public. Keep the key on a server and have the page call that server.' },
  ],
});
