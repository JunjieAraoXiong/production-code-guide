Guide.page({
  id: 'separation-of-concerns',
  idea: 'Give fetching, rules and layout separate homes, so a change to one leaves the others alone.',

  walk: {
    intro: 'A library page lists the books you have out and any late fee. One book, Dune, is 3 days late. Follow it through four small files.',
    code: `
// api/loans.js talks to the server
export async function fetchLoans() {
  const res = await fetch('/api/loans');
  if (!res.ok) throw new HttpError(res.status);
  return (await res.json()).map((r) => ({
    id: r.id, title: r.book_title, daysLate: r.days_late,
  }));
}

// rules/fees.js makes decisions, in cents
export const lateFee = (daysLate) =>
  Math.min(Math.max(daysLate, 0) * 25, 1000);

// hooks/useLoans.js holds the state of the screen
export function useLoans() {
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    fetchLoans()
      .then((loans) => setState({ status: 'ready', loans }))
      .catch(() => setState({ status: 'failed' }));
  }, []);
  return state;
}

// LoanList.jsx draws what it is given
export function LoanList() {
  const { status, loans } = useLoans();
  if (status === 'loading') return <Spinner />;
  if (status === 'failed') return <LoadFailed />;
  return loans.map((loan) => (
    <LoanRow key={loan.id} loan={loan}
      fee={lateFee(loan.daysLate)} />
  ));
}`,
    steps: [
      { title: 'The view asks for loans', text: '`LoanList` calls one hook and gets back a status. It has no idea that a server exists, so nothing in it changes if the loans come from somewhere else.', lines: [26, 27], state: [['Layer', 'view'], ['status', 'loading'], ['Screen', 'a spinner', 'person']] },
      { title: 'The hook starts the request', text: 'The hook owns what changes over time: loading, ready or failed. It calls `fetchLoans` without knowing the address or the format of the reply.', lines: [16, 17, 18], state: [['Layer', 'hook'], ['status', 'loading']] },
      { title: 'The data layer reads the reply', text: 'Only this file knows the address and the server\'s field names. It checks the reply, then renames `book_title` to `title`. If the server renames a field, you fix it here.', lines: [3, 4, 5, 6, 7], state: [['Layer', 'data'], ['Server sent', 'book_title'], ['App gets', 'title', 'ok']] },
      { title: 'The hook stores the result', text: 'The loans arrive in the shape the app uses. The hook saves them, and React draws the view again. A failure lands in the same place, as a different status.', lines: [19, 20], state: [['Layer', 'hook'], ['status', 'ready', 'ok'], ['loans', '1']] },
      { title: 'A rule works out the fee', text: '`lateFee` is a plain function: 25 cents a day, never below zero, never above $10. You can test it by calling it, with no page, no server and no React.', lines: [11, 12], state: [['Layer', 'rules'], ['daysLate', '3'], ['Fee', '75 cents']] },
      { title: 'The view draws the row', text: 'Now the view has everything it needs. A new layout means editing this part and nothing else.', lines: [30, 31, 32, 33], state: [['Layer', 'view'], ['Screen', 'Dune, $0.75', 'person']] },
    ],
  },

  lab: {
    title: 'Make a change request',
    intro: 'The same app is written two ways. Mixed: every screen fetches, decides and draws for itself. Layered: the screens share one data file and one rules file. Pick a request, then edit one file at a time and watch what each screen shows. Layers do not win every time: try the author request.',
    mount(root, ui) {
      const names = ['Loans', 'Account', 'Reminders', 'FrontDesk'];
      const before = { field: 'book_title', free: 0, author: false, feeFirst: false };
      const requests = {
        rename: { label: 'The server renames book_title to title', to: { field: 'title' } },
        free: { label: 'The first 2 days late become free', to: { free: 2 } },
        author: { label: 'Every screen shows the author', to: { author: true } },
        layout: { label: 'The Loans screen puts the fee first', to: { feeFirst: true } },
      };
      const dollars = (cents) => '$' + (cents / 100).toFixed(2);
      const feeFor = (days, free) => Math.min(Math.max(days - free, 0) * 25, 1000);

      // Source text for each file, built from the options, so the edits below come from a real comparison.
      const days = (value, o) => (o.free ? `Math.max(${value} - ${o.free}, 0)` : value);
      const item = (o, name, from, title) => {
        const book = `{${from}.${title}}${o.author ? ` by {${from}.author}` : ''}`;
        return o.feeFirst && name === 'Loans' ? `{dollars(fee)}: ${book}` : `${book}, {dollars(fee)}`;
      };
      const mixedFiles = (o, screens) => screens.map((name) => [`${name}.jsx`, `
function ${name}() {
  const [rows, setRows] = useState([]);

  useEffect(() => {
    request('/api/loans').then(setRows);
  }, []);

  return rows.map((r) => {
    const days = ${days('r.days_late', o)};
    const fee = Math.min(days * 25, 1000);
    return (
      <li key={r.id}>
        ${item(o, name, 'r', o.field)}
      </li>
    );
  });
}`]);
      const layeredFiles = (o, screens) => [
        ['api/loans.js', `
export async function fetchLoans() {
  const rows = await request('/api/loans');
  return rows.map((r) => ({
    id: r.id,
    title: r.${o.field},${o.author ? '\n    author: r.author,' : ''}
    daysLate: r.days_late,
  }));
}`],
        ['rules/fees.js', `
export function lateFee(daysLate) {
  const days = ${days('daysLate', o)};
  return Math.min(days * 25, 1000);
}`],
        ...screens.map((name) => [`${name}.jsx`, `
function ${name}() {
  const { loans } = useLoans();

  return loans.map((loan) => {
    const fee = lateFee(loan.daysLate);
    return (
      <li key={loan.id}>
        ${item(o, name, 'loan', 'title')}
      </li>
    );
  });
}`]),
      ];
      const newLines = (from, to) => {
        const old = new Set(from.trim().split('\n'));
        return to.trim().split('\n').flatMap((line, i) => (old.has(line) ? [] : [i + 1]));
      };

      const draw = (o, name, book, fee) => {
        const text = `${book.title}${o.author ? ` by ${book.author}` : ''}`;
        return o.feeFirst && name === 'Loans' ? `${dollars(fee)}: ${text}` : `${text}, ${dollars(fee)}`;
      };

      let edited = 0;
      const request = ui.select('Change request', Object.entries(requests).map(([k, v]) => [k, v.label]), 'rename', restart);
      const count = ui.range('Screens that show loans', { min: 1, max: 4, value: 3 }, restart);
      const late = ui.range('Dune is late by', { min: 0, max: 50, value: 5, unit: ' days' }, show);
      const next = ui.button('Edit the next file', () => {
        edited = edited >= plan().most ? 0 : edited + 1;
        show();
      });
      const out = ui.readings([]);
      const table = ui.table(['Screen', 'Should show', 'Mixed shows', 'Layered shows']);
      const listing = ui.h('div');

      function plan() {
        const after = { ...before, ...requests[request.value].to };
        const screens = names.slice(0, count.value);
        const changed = (make) => {
          const old = new Map(make(before, screens));
          return make(after, screens).filter(([file, code]) => old.get(file) !== code)
            .map(([file, code]) => ({ file, code, unedited: old.get(file), lines: newLines(old.get(file), code) }));
        };
        const mixed = changed(mixedFiles);
        const layered = changed(layeredFiles);
        return { after, screens, mixed, layered, most: Math.max(mixed.length, layered.length) };
      }

      function restart() {
        edited = 0;
        show();
      }

      function show() {
        const { after, screens, mixed, layered, most } = plan();
        // What the server sends today. A rename has already happened on its side.
        const row = { [after.field]: 'Dune', author: 'Frank Herbert', days_late: late.value };
        const version = (files, file) => (files.slice(0, edited).some((f) => f.file === file) ? after : before);

        const results = screens.map((name) => {
          const m = version(mixed, `${name}.jsx`);
          const api = version(layered, 'api/loans.js');
          const rules = version(layered, 'rules/fees.js');
          const view = version(layered, `${name}.jsx`);
          return {
            name,
            want: draw(after, name, { title: 'Dune', author: row.author }, feeFor(row.days_late, after.free)),
            mixed: draw(m, name, { title: row[m.field], author: row.author }, feeFor(row.days_late, m.free)),
            layered: draw(view, name, { title: row[api.field], author: api.author ? row.author : undefined }, feeFor(row.days_late, rules.free)),
          };
        });

        const tell = (label, files, key) => {
          const done = Math.min(edited, files.length);
          const wrong = results.filter((r) => r[key] !== r.want).length;
          out.set(`${label}: files edited`, `${done} of ${files.length}`, done === files.length ? 'ok' : undefined);
          out.set(`${label}: screens wrong`, String(wrong), wrong ? 'bad' : 'ok');
        };
        tell('Mixed', mixed, 'mixed');
        tell('Layered', layered, 'layered');

        const mark = (r, key) => ui.h('span', { class: r[key] === r.want ? 't-ok' : 't-bad' }, r[key]);
        table.rows(results.map((r) => [r.name, r.want, mark(r, 'mixed'), mark(r, 'layered')]));

        const side = (files) => {
          const at = Math.min(Math.max(edited, 1), files.length) - 1;
          const { file, code, unedited, lines } = files[at];
          const el = ui.code(edited ? code : unedited);
          if (edited) el.light(lines);
          const state = edited ? `edited, lines changed: ${lines.length}` : 'first to edit';
          return [`${file}, ${state}`, el];
        };
        listing.replaceChildren(ui.split(...side(mixed).map((x, i) => (i ? x : `Mixed: ${x}`)), ...side(layered).map((x, i) => (i ? x : `Layered: ${x}`))));
        next.textContent = edited >= most ? 'Start again' : 'Edit the next file';
      }

      root.append(ui.controls(request.el, count.el, late.el, next), out.el, table.el, listing);
      show();
    },
  },

  compare: [
    {
      title: 'Loading a profile',
      wrong: `
function Profile({ id }) {
  const [person, setPerson] = useState(null);

  useEffect(() => {
    fetch('/api/people/' + id)
      .then((res) => res.json())
      .then(setPerson);
  }, [id]);

  if (!person) return <Spinner />;
  return <h1>{person.first_name}</h1>;
}`,
      right: `
// api/people.js
export async function getPerson(id) {
  const res = await fetch('/api/people/' + id);
  if (!res.ok) throw new HttpError(res.status);
  const raw = await res.json();
  return { id: raw.id, name: raw.first_name };
}

// Profile.jsx, usePerson wraps getPerson
function Profile({ id }) {
  const { person, error } = usePerson(id);
  if (error) return <LoadFailed />;
  if (!person) return <Spinner />;
  return <h1>{person.name}</h1>;
}`,
      why: 'On the left, the address, the server\'s field name and the heading are tied together. On the right, each can change alone, and the error check has an obvious place to live.',
    },
    {
      title: 'Checking a form',
      wrong: `
function SignUp() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!email.includes('@')) {
      return setError('Enter an email address.');
    }
    await fetch('/api/sign-up', {
      method: 'POST', body: JSON.stringify({ email }),
    });
  }
  // ...then the inputs
}`,
      right: `
// rules/signUp.js
export const emailError = (email) =>
  email.includes('@')
    ? ''
    : 'Enter an email address.';

// SignUp.jsx
async function submit(e) {
  e.preventDefault();
  const problem = emailError(email);
  setError(problem);
  if (problem) return;
  await accounts.signUp({ email });
}`,
      why: 'The rule on the left can only be tested by filling in the form. Pulled out, it is one function call, and the invite form can use it too.',
    },
    {
      title: 'Reshaping server data',
      wrong: `
function Seats({ rows }) {
  return rows.map((r) => (
    <li key={r.id}>
      {'$' + (r.price_cents / 100).toFixed(2)}
      {r.seats_total - r.seats_sold > 0
        ? 'Available'
        : 'Sold out'}
    </li>
  ));
}`,
      right: `
// api/seats.js
const toSeat = (r) => ({
  id: r.id,
  priceCents: r.price_cents,
  isAvailable: r.seats_total > r.seats_sold,
});

// Seats.jsx
function Seats({ seats }) {
  return seats.map((s) => (
    <li key={s.id}>
      {dollars(s.priceCents)}
      {s.isAvailable ? 'Available' : 'Sold out'}
    </li>
  ));
}`,
      why: 'Translate the reply once, where it arrives. Every screen then reads `isAvailable` instead of repeating the subtraction and hoping it matches.',
    },
    {
      title: 'Effects with one job each',
      wrong: `
useEffect(() => {
  track('view', 'board');
  loadScores().then(setScores);
  const id = setInterval(
    () => loadScores().then(setScores), 30_000);
  const chat = openChat(room, addMessage);
  return () => {
    clearInterval(id);
    chat.close();
  };
}, [room]);`,
      right: `
function Board({ room }) {
  usePageView('board');
  const scores = usePolling(loadScores, 30_000);
  const messages = useChat(room);
  // ...
}

function usePolling(load, ms) {
  const [data, setData] = useState(null);
  useEffect(() => {
    const run = () => load().then(setData);
    run();
    const id = setInterval(run, ms);
    return () => clearInterval(id);
  }, [load, ms]);
  return data;
}`,
      why: 'On the left, changing room also counts a new page view and restarts the timer. Take care with `load`: pass a function defined outside the component. One written inline is new on every render, so the effect restarts and loads again without end.',
    },
    {
      title: 'Business rules',
      wrong: `
function Basket({ items }) {
  const goods = items.reduce(
    (sum, i) => sum + i.cents * i.count, 0);
  const post = goods >= 4000 ? 0 : 350;
  return (
    <p>Total: {((goods + post) / 100).toFixed(2)}</p>
  );
}`,
      right: `
// rules/basket.js
export function priceBasket(items) {
  const goods = items.reduce(
    (sum, i) => sum + i.cents * i.count, 0);
  const post = goods >= 4000 ? 0 : 350;
  return { goods, post, total: goods + post };
}

// Basket.jsx
function Basket({ items }) {
  const { total } = priceBasket(items);
  return <p>Total: {dollars(total)}</p>;
}`,
      why: 'The question "is postage free at exactly $40?" now has one answer, in one function you can test. On the left, the checkout and the email would each need their own copy.',
    },
  ],

  quiz: [
    { q: 'The server renames a field. In a layered app, which file should change?', options: ['The file that talks to the server', 'Every component that shows the field', 'The hook that stores the data'], answer: 0, why: 'The data layer turns the server\'s names into your own. Everything after it only ever sees your names.' },
    { q: 'What is the clearest sign that a rule belongs outside a component?', options: ['The component has more than 100 lines', 'The rule uses a number', 'You cannot test the rule without drawing the component'], answer: 2, why: 'If testing a sum means rendering a page, the sum is in the wrong place. Length is only a hint.' },
    { q: 'You add a new field from the server to a screen. How many files change in the layered app?', options: ['Always exactly one', 'Usually two: the data file and the view', 'None, the hook finds it'], answer: 1, why: 'A new field crosses layers, so it touches more than one. Layers pay off when a change belongs to a single layer, or when many screens share it.' },
  ],
});
