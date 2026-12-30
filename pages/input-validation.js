Guide.page({
  id: 'input-validation',
  idea: 'Check everything that comes in from outside, on the server, before you use or store it.',

  walk: {
    intro: 'A restaurant takes bookings. This request did not come from its form: someone wrote it by hand and asked for `40` guests. Follow it through the server.',
    code: `
app.post('/api/bookings', async (req, res) => {
  const { email, guests, date } = req.body ?? {};
  const errors = {};

  const to = typeof email === 'string' ? email.trim() : '';
  if (!/^[^\\s@]+@[^\\s@]+$/.test(to)) {
    errors.email = 'Enter an email address.';
  }

  const seats = Number(guests);
  if (!Number.isInteger(seats) || seats < 1 || seats > 8) {
    errors.guests = 'Choose 1 to 8 guests.';
  }

  const day = parseDay(date);
  if (!day || day < today()) {
    errors.date = 'Choose a date from today on.';
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ errors });
  }

  await bookings.add({ email: to, seats, day });
  res.status(201).json({ ok: true });
});`,
    steps: [
      { title: 'Treat the request as a stranger', text: 'The form has a menu that stops at 8 guests. This request never saw it. Anyone can send any body to this address, so the server assumes nothing about what is inside.', lines: [1, 2], state: [['Sent from', 'a script'], ['guests', "'40'"], ['Checked so far', 'nothing', 'bad']] },
      { title: 'Check the type, then clean', text: 'Calling `trim` on a number would crash, so check for text first. Then drop the stray spaces around it. Cleaning comes before the rules, so nobody is refused over a space.', lines: [5], state: [['email', "' ana@mail.test '"], ['to', "'ana@mail.test'", 'ok']] },
      { title: 'Check the format, loosely', text: 'The pattern asks for something, an @, and something. Stricter patterns turn away real addresses. Only sending a message proves that an address works.', lines: [6, 7, 8], state: [['Looks like an email', 'yes', 'ok']] },
      { title: 'Check that it makes sense', text: '`40` is a whole number, so its type and format are fine. The restaurant has no table for 40. That is a rule about the business, and only your code knows it.', lines: [10, 11, 12, 13], state: [['seats', '40'], ['Whole number', 'yes', 'ok'], ['1 to 8', 'no', 'bad']] },
      { title: 'Answer with every problem', text: 'The function checked all three fields before it stopped. A 400 means the request was wrong, and naming the field lets a form show the message in the right place.', lines: [20, 21, 22], state: [['Status', '400', 'bad'], ['Stored', 'nothing', 'ok'], ['Sender sees', 'Choose 1 to 8 guests.', 'person']] },
      { title: 'Store only what you checked', text: 'A good request gets here. Save `to`, `seats` and `day`, the cleaned values. Saving `req.body` would bring back the spaces, and any extra field the sender slipped in.', lines: [24, 25], state: [['With 4 guests', '201', 'ok'], ['Fields stored', 'email, seats, day', 'ok']] },
    ],
  },

  lab: {
    title: 'Get a bad booking past the checks',
    intro: 'Type in the fields and watch each rule run in order. Then use the two switches to try to get 40 guests into the database. The server and database are simulated in this page.',
    mount(root, ui) {
      const pad = (n) => String(n).padStart(2, '0');
      const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const now = new Date();
      const today = isoDay(now);
      const nextWeek = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7));
      function isRealDay(text) {
        const d = new Date(text + 'T00:00:00Z');
        return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
      }

      // One list of rules, used by the browser check and the server check.
      const FIELDS = {
        email: { label: 'Email', clean: (v) => v.trim(), rules: [
          ['Filled in', (v) => v !== '', 'Enter your email address.'],
          ['Has an @ with text around it', (v) => /^[^\s@]+@[^\s@]+$/.test(v), 'That does not look like an email address.'],
          ['254 characters or fewer', (v) => v.length <= 254, 'That address is too long.'],
        ] },
        guests: { label: 'Guests', clean: (v) => v.trim(), rules: [
          ['Filled in', (v) => v !== '', 'Enter how many guests.'],
          ['Is a whole number', (v) => Number.isInteger(Number(v)), 'Use a whole number, like 4.'],
          ['Is 1 to 8', (v) => Number(v) >= 1 && Number(v) <= 8, 'We can seat 1 to 8 guests.'],
        ] },
        date: { label: 'Date', clean: (v) => v.trim(), rules: [
          ['Looks like 2027-01-31', (v) => /^\d{4}-\d{2}-\d{2}$/.test(v), 'Write the date like 2027-01-31.'],
          ['Is a real day', (v) => isRealDay(v), 'That day is not in the calendar.'],
          ['Is today or later', (v) => v >= today, 'That day has passed.'],
        ] },
      };
      const names = Object.keys(FIELDS);

      // Runs the rules in order and stops at the first one that fails.
      function check(name, raw) {
        const { clean, rules } = FIELDS[name];
        const value = clean(raw);
        const failedAt = rules.findIndex(([, test]) => !test(value));
        return { value, failedAt, message: failedAt < 0 ? null : rules[failedAt][2] };
      }
      function checkAll(body) {
        const errors = {};
        const values = {};
        for (const name of names) {
          const result = check(name, body[name]);
          values[name] = result.value;
          if (result.message) errors[name] = result.message;
        }
        return { errors, values, ok: Object.keys(errors).length === 0 };
      }

      const starts = { email: ' ana@mail.test ', guests: '40', date: nextWeek };
      const inputs = {};
      const flows = {};
      const verdicts = ui.readings();
      function drawField(name) {
        const { failedAt, message } = check(name, inputs[name].value);
        flows[name].reset();
        FIELDS[name].rules.forEach((_, i) => {
          if (failedAt < 0 || i < failedAt) flows[name].set(i, 'ok');
          else if (i === failedAt) flows[name].set(i, 'bad');
        });
        verdicts.set(FIELDS[name].label, message || 'All rules pass', message ? 'person' : 'ok');
      }
      const fieldRows = names.map((name) => {
        inputs[name] = ui.text(FIELDS[name].label, starts[name], () => drawField(name));
        flows[name] = ui.flow(FIELDS[name].rules.map(([label]) => label));
        return [ui.controls(inputs[name].el), flows[name].el];
      });

      const skipForm = ui.toggle('Skip the form and send the request directly', false);
      const serverChecks = ui.toggle('Server checks every request', true);
      const trip = ui.flow(['Form check', 'Request sent', 'Server check', 'Database']);
      const out = ui.readings([['Status', 'not sent', 'quiet'], ['Sender sees', 'nothing yet', 'quiet'], ['Bad rows stored', '0', 'ok']]);
      const log = ui.log('Send the booking to see where it stops.');
      const table = ui.table(['Stored email', 'Stored guests', 'Stored date', 'Fit to use']);
      const stored = [];
      function drawTable() {
        if (!stored.length) return table.rows([['Nothing stored yet', '', '', '']]);
        table.rows(stored.map((row) => {
          const { errors } = checkAll(row);
          const broken = Object.keys(errors).map((name) => FIELDS[name].label.toLowerCase());
          const untrimmed = names.some((name) => row[name] !== row[name].trim());
          const note = broken.length ? 'No: bad ' + broken.join(', ') : untrimmed ? 'No: stray spaces' : 'Yes';
          return [...names.map((name) => JSON.stringify(row[name])), ui.h('span', { class: note === 'Yes' ? 't-ok' : 't-bad' }, note)];
        }));
      }
      const isBad = (row) => !checkAll(row).ok || names.some((name) => row[name] !== row[name].trim());

      async function send() {
        const body = Object.fromEntries(names.map((name) => [name, inputs[name].value]));
        const direct = skipForm.value;
        const guarded = serverChecks.value;
        trip.reset();
        log.clear();
        out.set('Status', 'waiting', 'quiet');
        out.set('Sender sees', 'waiting', 'quiet');

        if (direct) {
          log.add('form: skipped, so its checks never ran');
        } else {
          trip.set(0, 'active');
          await ui.wait(300);
          const { errors, ok } = checkAll(body);
          trip.set(0, ok ? 'ok' : 'bad');
          if (!ok) {
            for (const name of Object.keys(errors)) log.add(`form: ${name}: ${errors[name]}`, 'bad');
            log.add('form: nothing was sent');
            out.set('Status', 'not sent', 'quiet');
            out.set('Sender sees', Object.values(errors).join(' '), 'person');
            return;
          }
          log.add('form: all rules pass', 'ok');
        }

        trip.set(1, 'active');
        log.add('request: ' + JSON.stringify(body));
        await ui.wait(400);
        trip.set(1, 'ok');

        let row = body;
        if (guarded) {
          trip.set(2, 'active');
          await ui.wait(300);
          const { errors, values, ok } = checkAll(body);
          trip.set(2, ok ? 'ok' : 'bad');
          if (!ok) {
            for (const name of Object.keys(errors)) log.add(`server: ${name}: ${errors[name]}`, 'bad');
            log.add('server: 400, nothing stored', 'ok');
            out.set('Status', '400', 'bad');
            out.set('Sender sees', Object.values(errors).join(' '), 'person');
            return;
          }
          log.add('server: all rules pass, keeping the cleaned values', 'ok');
          row = values;
        } else {
          log.add('server: no check, trusting the request');
        }

        trip.set(3, 'active');
        await ui.wait(300);
        stored.unshift(row);
        stored.length = Math.min(stored.length, 6);
        const bad = isBad(row);
        trip.set(3, bad ? 'bad' : 'ok');
        log.add(bad ? 'database: bad row stored, and no error anywhere' : 'database: row stored', bad ? 'bad' : 'ok');
        out.set('Status', '201', bad ? 'bad' : 'ok');
        out.set('Sender sees', 'Your table is booked.', 'person');
        const badRows = stored.filter(isBad).length;
        out.set('Bad rows stored', String(badRows), badRows ? 'bad' : 'ok');
        drawTable();
      }

      names.forEach(drawField);
      drawTable();
      root.append(
        ...fieldRows.flat(),
        verdicts.el,
        ui.controls(skipForm.el, serverChecks.el, ui.button('Send the booking', send)),
        trip.el, out.el, log.el, table.el,
      );
    },
  },

  compare: [
    {
      title: 'A sign-up form',
      wrong: `
const onSubmit = async (e) => {
  e.preventDefault();
  await api.post('/accounts', { email, password });
};`,
      right: `
// account.js, imported by the form and the server
export const Account = z.object({
  email: z.email('Enter an email address.'),
  password: z.string().min(12, 'Use 12 or more.'),
});

const onSubmit = async (e) => {
  e.preventDefault();
  const form = { email, password };
  const result = Account.safeParse(form);
  if (!result.success) {
    return showErrors(result.error.issues);
  }
  await api.post('/accounts', result.data);
};`,
      why: 'Write the rules once with a library such as Zod (this is version 4) and run them in both places, so the form and the server never disagree. For passwords, ask for length. Rules like "one capital and one digit" mostly produce `Password1`.',
    },
    {
      title: 'A reply from another service',
      wrong: `
const res = await fetch('/api/tracks/' + id);
const track = await res.json();

player.load(track.url, track.seconds);`,
      right: `
const Track = z.object({
  url: z.url(),
  seconds: z.number().positive(),
});

const res = await fetch('/api/tracks/' + id);
if (!res.ok) throw new HttpError(res.status);

const track = Track.parse(await res.json());
player.load(track.url, track.seconds);`,
      why: 'Say the service renames `seconds` to `duration`. On the left the player shows NaN:NaN and you start hunting in the player. On the right the error names the missing field, on the line where the data came in.',
    },
    {
      title: 'A value in the URL',
      wrong: `
const InvoicePage = () => {
  const { id } = useParams();
  const invoice = useJson('/api/invoices/' + id);

  return <Invoice data={invoice} />;
};`,
      right: `
const InvoicePage = () => {
  const { id } = useParams();
  if (!/^[0-9]{1,9}$/.test(id ?? '')) {
    return <NotFound />;
  }
  return <InvoiceLoader id={id} />;
};

const InvoiceLoader = ({ id }) => {
  const invoice = useJson('/api/invoices/' + id);
  return <Invoice data={invoice} />;
};`,
      why: 'People edit the address bar, and links get cut in half. Loading happens in a second component because React does not allow a hook after an early return. A well-formed id is still only a request: the server must check that this person may see that invoice.',
    },
    {
      title: 'An uploaded file',
      wrong: `
app.post('/photos', upload.single('photo'),
  async (req, res) => {
    const { originalname, buffer } = req.file;
    await save('photos/' + originalname, buffer);
    res.sendStatus(201);
  });`,
      right: `
const upload = multer({ limits: { fileSize: 5e6 } });

app.post('/photos', upload.single('photo'),
  async (req, res) => {
    if (!req.file) return res.sendStatus(400);
    const { buffer } = req.file;
    const type = await fileTypeFromBuffer(buffer);
    if (!['png', 'jpg'].includes(type?.ext)) {
      return res.sendStatus(415);
    }
    const name = crypto.randomUUID() + '.' + type.ext;
    await save('photos/' + name, buffer);
    res.sendStatus(201);
  });`,
      why: 'The file name and the type the browser reports both come from the sender, so a renamed program can call itself a photo. Limit the size, look at the first bytes to learn the real type, and pick the name yourself.',
    },
    {
      title: 'Text that people wrote',
      wrong: `
const Review = ({ review }) => (
  <p dangerouslySetInnerHTML={{
    __html: review.text,
  }} />
);`,
      right: `
const Review = ({ review }) => (
  <p>{review.text}</p>
);

// Only if you must allow bold and links:
const RichReview = ({ review }) => {
  const safe = {
    __html: DOMPurify.sanitize(review.html),
  };
  return <div dangerouslySetInnerHTML={safe} />;
};`,
      why: 'On the left, a review can carry a script that runs for every visitor. React shows `{text}` as plain text, so tags do nothing. There is no need to strip characters before saving: someone may really want to write `a < b`.',
    },
  ],

  quiz: [
    { q: 'The form already refuses bad values. Why does the server check them again?', options: ['A request can be sent without the form', 'The form check is slower', 'Browsers sometimes forget to run code'], answer: 0, why: 'The form helps honest people fix mistakes quickly. It cannot stop anyone, because a request can come from a script, an old app or an edited page.' },
    { q: 'The guests field is empty and the only check is `Number(value) <= 8`. What happens?', options: ['It fails, because empty text is not a number', 'It passes, because `Number(\'\')` is 0', 'It throws an error'], answer: 1, why: 'Empty text turns into 0, and 0 is less than 8. Check that the field is filled in first, and check the lower limit too.' },
    { q: 'An upload is named `cat.png` and the browser says it is `image/png`. What do you know for sure?', options: ['It is a PNG image', 'It is an image of some kind', 'Nothing about what is inside'], answer: 2, why: 'Browsers usually work out the type from the file name, and a sender can write anything there. Read the first bytes on the server.' },
  ],
});
