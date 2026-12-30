Guide.page({
  id: 'documentation',
  idea: 'Code shows what happens. Write down the parts it cannot show: why, and what will go wrong.',

  walk: {
    intro: 'A new teammate opens this file next year to change how refunds work. You are not there to ask. Follow what each piece of writing tells them.',
    code: `
export const Refund = z.object({
  requestId: z.uuid().describe('Same id again means a retry'),
  orderId: z.string(),
  amountCents: z.number().int().positive(),
});

/**
 * Refund part or all of a paid order.
 *
 * @param {z.infer<typeof Refund>} refund
 * @returns {Promise<string>} The bank's id for the refund.
 * @throws {RefundTooLate} Over 90 days since payment.
 */
export async function refundOrder(refund) {
  const { requestId, orderId, amountCents } = refund;
  const order = await orders.get(orderId);

  // Our bank refuses refunds after 90 days, but its error only
  // says "declined". Stop here so support can see the reason.
  if (daysSince(order.paidAt) > 90) {
    throw new RefundTooLate(orderId);
  }

  // The bank can time out after it has paid. Without this key,
  // a retry pays the customer twice. See docs/decisions/012.md
  const options = { idempotencyKey: requestId };
  const result = await bank.refund(orderId, amountCents, options);
  return result.id;
}`,
    steps: [
      { title: 'Names answer first', text: '`refundOrder` says what it does, and `amountCents` says which unit. Neither needs a comment. Try a better name before you write a sentence, because names travel to every place the code is used.', lines: [14, 15], state: [['Unit', 'cents'], ['Comments needed', '0', 'ok']] },
      { title: 'The schema is the contract', text: 'This lists what a refund must contain, and the server checks real requests against it. A paragraph in a wiki can fall out of date. A schema that runs cannot, because wrong requests get refused.', lines: [1, 2, 3, 4, 5], state: [['amountCents: 12.5', 'refused', 'bad'], ['amountCents: 1250', 'accepted', 'ok']] },
      { title: 'Describe it for the caller', text: 'Someone calling this function sees the block when they hover over the name in their editor. Tell them what the code would not: what comes back, and which error to expect.', lines: [7, 8, 9, 10, 11, 12, 13], state: [['Seen in', 'the editor', 'person'], ['Must handle', 'RefundTooLate']] },
      { title: 'Explain the odd rule', text: 'The code shows a limit of 90. It cannot show where 90 came from. With the reason written down, your teammate knows to ask the bank before they change it.', lines: [18, 19, 20], state: [['What', '90 days'], ['Why', 'the bank refuses', 'ok']] },
      { title: 'Warn whoever tidies up', text: 'This key looks like something you could delete, and every test would still pass. The comment says what happens if you do. Write one wherever the right code looks wrong.', lines: [24, 25, 26], state: [['Without the key', 'paid twice', 'bad'], ['With the key', 'paid once', 'ok']] },
      { title: 'Link the longer story', text: 'Some decisions need a page: what you considered, what you picked, and why. Keep that page in the repository and link to it, so the comment stays short.', lines: [25], state: [['File', 'decisions/012.md'], ['Reviewed with', 'the code', 'ok']] },
    ],
  },

  lab: {
    title: 'Clean up the comments',
    intro: 'This file has six comments. For each one that lights up, decide whether to keep it, rewrite it or delete it. The file changes as you go, and you see what the next reader is left with.',
    mount(root, ui) {
      // Each choice: [verdict, what the next reader gets]. "new" replaces the comment when you rewrite it.
      const ok = 'ok';
      const part = 'person';
      const bad = 'bad';
      const file = [
        {
          was: ['/** Total to charge, in cents, with tax. */'],
          new: ['/** Adds up a cart and returns the total. */'],
          keep: [ok, 'The caller learns the unit and that tax is included. The name `cartTotal` tells them neither.'],
          rewrite: [bad, 'Your new version is longer and says less. "In cents" and "with tax" were the useful parts, and they are gone.'],
          delete: [bad, 'The next caller has to read the whole function to learn that this is cents. Some will guess dollars.'],
        },
        'export function cartTotal(cart, region) {',
        {
          was: ['  // Loop over the items and add them up'],
          new: ['  // Go through every item and add its price to the sum'],
          keep: [bad, 'The next reader reads the same thing twice. When the loop changes, someone has to remember to change this too.'],
          rewrite: [bad, 'It still repeats the code, now in more words. There is no hidden reason here to write down.'],
          delete: [ok, 'Nothing is lost. The loop already says this, and it cannot fall out of date.'],
        },
        '  let sum = 0;',
        '  for (const item of cart.items) {',
        '    sum += item.cents * item.quantity;',
        '  }',
        '',
        {
          was: ['  // Tax is 20%'],
          new: ['  // Rates change every January. Finance edits TAX_RATES.'],
          keep: [bad, 'It is wrong. The rate now depends on the region, so the next reader trusts a number that the code does not use.'],
          rewrite: [ok, 'The false number is gone, and the reader learns who changes the rates and when.'],
          delete: [part, 'Better than a false comment. But the reader still does not know who keeps the rates up to date.'],
        },
        {
          was: ['  // Round once, on the total. Rounding each item gives a', '  // different answer from the invoice.'],
          new: ['  // Round the tax'],
          keep: [ok, 'It explains a choice that looks like a detail, so nobody moves the rounding into the loop.'],
          rewrite: [bad, 'You kept what the code shows and lost the reason. The next reader may move the rounding and break the invoices.'],
          delete: [bad, 'The next reader may round each item instead. The tests could still pass while invoices are off by a cent.'],
        },
        '  const tax = Math.round(sum * TAX_RATES[region]);',
        '',
        {
          was: ['  // const discount = sum * 0.1;'],
          new: ['  // Old discount: const discount = sum * 0.1;'],
          keep: [bad, 'The next reader wonders whether it is unfinished, broken or needed soon. They will be afraid to touch it.'],
          rewrite: [part, 'Now they know it is old, but still not why it is here. Version control already remembers it.'],
          delete: [ok, 'The file only shows code that runs. If the discount returns, version control still has the old line.'],
        },
        {
          was: ['  // TODO: fix this'],
          new: ['  // Norway adds a flat fee per parcel. Remove this when', '  // the carrier bills it directly (SHOP-214).'],
          keep: [bad, 'Fix what? The next reader cannot tell what is wrong, who knows about it, or whether it still matters.'],
          rewrite: [ok, 'The reader learns why Norway is special, what ends the workaround and where to follow it.'],
          delete: [bad, 'The strange 1500 is still there, and now nothing hints that it is temporary.'],
        },
        "  const fee = region === 'NO' ? 1500 : 0;",
        '  return sum + tax + fee;',
        '}',
      ];
      const comments = file.filter((entry) => entry.was);
      const choices = new Map();
      let at = 0;

      const slot = ui.h('div');
      const ask = ui.h('p', { 'aria-live': 'polite' });
      const out = ui.readings();
      const log = ui.log('Decide on the first comment to see what it does for the next reader.');
      const actions = [['Keep it', 'keep'], ['Rewrite it', 'rewrite'], ['Delete it', 'delete']];
      const buttons = actions.map(([label, choice]) => ui.h('button', { type: 'button', class: 'btn', onclick: () => decide(choice) }, label));
      const again = ui.h('button', { type: 'button', class: 'btn', onclick: () => { restart(); buttons[0].focus(); } }, 'Start again');

      const linesOf = (comment) => {
        const choice = choices.get(comment);
        if (choice === 'delete') return [];
        return choice === 'rewrite' ? comment.new : comment.was;
      };

      function draw() {
        const lines = [];
        let lit = [];
        for (const entry of file) {
          const added = entry.was ? linesOf(entry) : [entry];
          if (entry === comments[at]) lit = added.map((_, i) => lines.length + i + 1);
          lines.push(...added);
        }
        const listing = ui.code(lines.join('\n'));
        slot.replaceChildren(listing);
        listing.light(lit);

        const left = comments.filter((c) => linesOf(c).length);
        const verdicts = comments.filter((c) => choices.has(c)).map((c) => c[choices.get(c)][0]);
        const finished = at === comments.length;
        out.set('Decided', `${choices.size} of ${comments.length}`);
        out.set('Comments in the file', String(left.length));
        out.set('Good calls', String(verdicts.filter((v) => v === ok).length), ok);
        out.set('Reader is worse off', String(verdicts.filter((v) => v === bad).length), verdicts.includes(bad) ? bad : 'quiet');
        buttons.forEach((b) => { b.disabled = finished; });
        ask.textContent = finished
          ? 'All six are decided. Read the file above as if you had never seen it.'
          : `Comment ${at + 1} of ${comments.length}: does the highlighted line help the next reader?`;
      }

      function decide(choice) {
        const comment = comments[at];
        choices.set(comment, choice);
        const [verdict, told] = comment[choice];
        const done = { keep: 'kept', rewrite: 'rewrote', delete: 'deleted' }[choice];
        log.add(`${at + 1}. You ${done} it. ${told.replaceAll('`', '')}`, verdict);
        at += 1;
        draw();
        if (at === comments.length) again.focus();
      }

      function restart() {
        choices.clear();
        at = 0;
        log.clear();
        draw();
      }

      draw();
      root.append(slot, ui.pad(ask), ui.controls(...buttons, again), out.el, log.el);
    },
  },

  compare: [
    {
      title: 'Saying why',
      wrong: `
// Filter orders where status is FINAL
const list = orders.filter((o) => {
  return o.status === 'FINAL';
});`,
      right: `
// Drafts have no tax yet, and the billing service
// rejects the whole batch if one is missing it.
const billable = orders.filter((order) => {
  return order.status === 'FINAL';
});`,
      why: 'The left comment repeats the line below it. The right one tells you what breaks if you remove the filter.',
    },
    {
      title: 'Names before comments',
      wrong: `
// run cleanup every day
const d = 86400000;
setInterval(() => run(), d);`,
      right: `
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

setInterval(deleteExpiredSessions, ONE_DAY_MS);`,
      why: 'Good names make the comment unnecessary. `ONE_DAY_MS` gives the length and the unit, and the function name says what gets cleaned.',
    },
    {
      title: 'Component props',
      wrong: `
const Button = ({ theme, size, cb }) => {
  // ...
};`,
      right: `
/**
 * @param {object} props
 * @param {'primary' | 'danger'} props.theme
 * @param {'sm' | 'md'} [props.size] Defaults to 'md'.
 * @param {() => void} props.onClick
 */
const Button = ({ theme, size = 'md', onClick }) => {
  // ...
};`,
      why: 'The editor now lists the allowed values as you type. The props arrive as one object, so each name is written as `props.theme`, and the brackets mark an optional one.',
    },
    {
      title: 'Trade-offs',
      wrong: `
const copy = JSON.parse(JSON.stringify(draft));`,
      right: `
// We ship to a kiosk browser without structuredClone.
// This copy turns dates into strings and drops
// undefined. Drafts hold only text and numbers, so it
// is safe here. Replace it after the kiosks update.
const copy = JSON.parse(JSON.stringify(draft));`,
      why: 'The code is the same. The comment says why the usual tool was not used, what this one loses, and when to switch, so nobody copies it into a place where dates matter.',
    },
    {
      title: 'What an API accepts',
      wrong: `
app.post('/users', async (req, res) => {
  const user = await db.users.create(req.body);
  res.status(201).json(user);
});`,
      right: `
export const NewUser = z.object({
  email: z.email().describe('Used to sign in'),
  age: z.number().min(18).describe('18 or over'),
  newsletter: z.boolean().default(false),
});

app.post('/users', validate(NewUser), createUser);`,
      why: 'Callers of the left version have to guess what to send, and it saves whatever arrives. The schema documents the request, checks it, and can generate a reference page.',
    },
  ],

  quiz: [
    { q: 'Which comment earns its place?', options: ['`// Add one to the page number`', '`// The API counts pages from 1, our list from 0`', '`// Page number code`'], answer: 1, why: 'It explains a mismatch that you cannot see in the line `page + 1`. The others tell you nothing new.' },
    { q: 'You change a function, and the comment above it is now false. What do you do?', options: ['Fix or remove it in the same change', 'Leave it, since the code is what runs', 'Open a ticket to update it later'], answer: 0, why: 'A false comment is worse than none, because people believe it. You will never know the subject better than you do now.' },
    { q: 'Why can a request schema be trusted more than a wiki page?', options: ['It is shorter', 'It sits closer to the top of the file', 'The server uses it, so it has to match what is accepted'], answer: 2, why: 'If the schema is wrong, requests fail and someone fixes it. Nothing happens when a wiki page is wrong.' },
  ],
});
