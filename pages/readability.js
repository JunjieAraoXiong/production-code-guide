Guide.page({
  id: 'readability',
  idea: 'Write code so the next person can tell what it does without working it out.',

  walk: {
    intro: 'This function prices an order. All amounts are in cents. Read it the way a new teammate would, with a real order: one title at `1600`, two copies, bought by a member.',
    code: `
const FREE_DELIVERY_FROM = 3000;
const DELIVERY_FEE = 499;
const MEMBER_DISCOUNT = 0.1;

function priceOrder(items, customer) {
  if (items.length === 0) {
    throw new Error('Cannot price an empty order');
  }

  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const discount = customer.isMember
    ? Math.round(subtotal * MEMBER_DISCOUNT)
    : 0;
  const goods = subtotal - discount;

  // Checked after the discount on purpose. Finance asked for
  // this, because members were getting both savings at once.
  const hasFreeDelivery = goods >= FREE_DELIVERY_FROM;
  const delivery = hasFreeDelivery ? 0 : DELIVERY_FEE;
  const total = goods + delivery;

  return { subtotal, discount, delivery, total };
}`,
    steps: [
      { title: 'The name says the job', text: '`priceOrder` takes items and a customer. You can guess what comes back before you read the body. A name like `calc` would send you inside to find out.', lines: [5], state: [['items', '2 books at 1600'], ['isMember', 'true']] },
      { title: 'Odd cases leave first', text: 'An empty order stops here. After this check you can forget about it, and the rest of the function has no extra level of nesting.', lines: [6, 7, 8], state: [['items.length', '1'], ['Continue?', 'yes', 'ok']] },
      { title: 'Each result gets a name', text: 'The sum is one step and it has a name. When a price looks wrong, you can check `subtotal` first, then the next line, and see where it goes off.', lines: [10, 11, 12, 13], state: [['subtotal', '3200']] },
      { title: 'Numbers get names too', text: 'You read "member discount", not `0.1`. When the discount changes, there is one line to edit at the top, and you know it is the right one.', lines: [3, 14, 15, 16, 17], state: [['discount', '320'], ['goods', '2880']] },
      { title: 'The comment says why', text: 'The code shows that delivery is checked after the discount. It cannot show that this was a decision. Without the comment, someone would "fix" it.', lines: [19, 20], state: [['Before discount', '3200'], ['After discount', '2880'], ['Free from', '3000']] },
      { title: 'Conditions read like a sentence', text: '`hasFreeDelivery` starts with "has", so you know it is true or false. The next line then reads almost like English.', lines: [21, 22], state: [['hasFreeDelivery', 'false'], ['delivery', '499']] },
      { title: 'The answer explains itself', text: 'The function returns every part, by name. The order page can show the parts, and a test can check each one.', lines: [23, 25], state: [['total', '3379', 'ok'], ['User sees', '$33.79', 'person']] },
    ],
  },

  lab: {
    title: 'Guess, then name things',
    intro: 'This function works, but its names tell you nothing. Guess what it is for. If you are stuck, give one thing a name and look again. Once you have it, you can run both versions on a task of your own.',
    mount(root, ui) {
      const HOUR = 60 * 60 * 1000;
      const guesses = {
        messages: { text: 'Finds the five newest messages', clue: 'The sort puts the smallest `t` first, so the newest would come last.' },
        tasks: { text: 'Finds the five most urgent open tasks', right: true },
        prices: { text: 'Finds the five cheapest items in stock', clue: '259200000 is a strange gap between two prices. What has that many of something in it?' },
        events: { text: 'Finds five events from the last three days', clue: 'It asks for `x.t - b` to be small. For something far in the past, that is a large negative number, so old things stay in.' },
      };

      // Each round names one more thing. The logic never changes.
      const rounds = ['nothing', 'the numbers', 'the inputs', 'the fields', 'the function'];
      const source = (n) => {
        const numbers = n >= 1;
        const [list, now, one] = n >= 2 ? ['tasks', 'now', 'task'] : ['a', 'b', 'x'];
        const [time, done] = n >= 3 ? ['dueAt', 'isDone'] : ['t', 'd'];
        const [name, result] = n >= 4 ? ['getMostUrgentTasks', 'urgent'] : ['f', 'c'];
        return `${numbers ? 'const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;\nconst MAX_SHOWN = 5;\n\n' : ''}const ${name} = (${list}, ${now}) => {
  const ${result} = ${list}.filter((${one}) =>
    !${one}.${done} && ${one}.${time} - ${now} < ${numbers ? 'THREE_DAYS' : '259200000'});
  ${result}.sort((x, y) => x.${time} - y.${time});
  return ${result}.slice(0, ${numbers ? 'MAX_SHOWN' : '5'});
};`;
      };

      // Both versions really run, so you can check that renaming changes nothing.
      const f = (a, b) => {
        const c = a.filter((x) =>
          !x.d && x.t - b < 259200000);
        c.sort((x, y) => x.t - y.t);
        return c.slice(0, 5);
      };
      const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;
      const MAX_SHOWN = 5;
      const getMostUrgentTasks = (tasks, now) => {
        const urgent = tasks.filter((task) =>
          !task.isDone && task.dueAt - now < THREE_DAYS);
        urgent.sort((x, y) => x.dueAt - y.dueAt);
        return urgent.slice(0, MAX_SHOWN);
      };

      let named = 0;
      let tries = 0;
      let solved = false;
      const guess = ui.select('What is it for?', Object.entries(guesses).map(([k, v]) => [k, v.text]), 'messages');
      const holder = ui.h('div');
      const out = ui.readings([]);
      const log = ui.log('Read the code, then check your guess.');
      const reveal = ui.button('Name one thing', () => {
        if (named === rounds.length - 1) {
          named = 0;
          tries = 0;
          solved = false;
          log.clear();
        } else {
          named += 1;
          log.add(`Named ${rounds[named]}. The logic is the same.`);
        }
        showCode();
      });
      const check = ui.button('Check my guess', () => {
        const picked = guesses[guess.value];
        if (!solved) tries += 1;
        if (picked.right) {
          if (!solved) log.add(`Yes. You got it with ${named} of ${rounds.length - 1} rounds of names.`, 'ok');
          solved = true;
          log.add('Now add your own task below and see who makes the list.', 'person');
        } else {
          log.add(ui.h('span', {}, 'Not that. ', ui.rich(picked.clue)), 'bad');
        }
        showCode();
      });

      function showCode() {
        const listing = ui.code(source(named));
        if (named) {
          const old = new Set(source(named - 1).split('\n'));
          listing.light(source(named).split('\n').flatMap((line, i) => (line && !old.has(line) ? [i + 1] : [])));
        }
        holder.replaceChildren(listing);
        out.set('Named so far', rounds.slice(1, named + 1).map((r) => r.replace('the ', '')).join(', ') || 'nothing', named ? undefined : 'bad');
        out.set('Guesses', String(tries));
        out.set('Purpose', solved ? 'most urgent open tasks' : 'not worked out yet', solved ? 'ok' : 'quiet');
        // The table names the function, so it stays hidden until the guessing is over.
        tryIt.hidden = !solved && named < rounds.length - 1;
        table.el.hidden = tryIt.hidden;
        reveal.textContent = named === rounds.length - 1 ? 'Start again' : 'Name one thing';
      }

      const others = [['Pay rent', 5, false], ['Call the bank', 20, false], ['Book train', -30, false], ['Send form', 9, true], ['Buy paint', 60, false], ['Water plants', 40, false]];
      const hours = ui.range('Your task is due in', { min: -48, max: 96, value: 24, unit: ' hours' }, showTasks);
      const done = ui.toggle('Your task is done', false, showTasks);
      const table = ui.table(['Place', 'f(a, b)', 'getMostUrgentTasks(tasks, now)', 'Due in']);

      const tryIt = ui.controls(hours.el, done.el);

      function showTasks() {
        const now = Date.now();
        const all = [...others, ['Your task', hours.value, done.value]];
        const short = f(all.map(([title, h, d]) => ({ title, t: now + h * HOUR, d })), now);
        const long = getMostUrgentTasks(all.map(([title, h, isDone]) => ({ title, dueAt: now + h * HOUR, isDone })), now);
        const mine = (title) => (title === 'Your task' ? ui.h('span', { class: 't-person' }, title) : title);
        table.rows(long.map((task, i) => {
          const h = Math.round((task.dueAt - now) / HOUR);
          return [String(i + 1), mine(short[i].title), mine(task.title), h < 0 ? `${-h} hours ago` : `${h} hours`];
        }));
      }

      root.append(ui.controls(guess.el, check, reveal), holder, out.el, log.el, tryIt, table.el);
      showCode();
      showTasks();
    },
  },

  compare: [
    {
      title: 'Names',
      wrong: `
const get = (d, n) => {
  const r = d.filter((x) => x.s >= 50);
  r.sort((a, b) => b.s - a.s);
  return r.slice(0, n);
};`,
      right: `
const PASS_MARK = 50;

const getTopPassingStudents = (students, count) => {
  const passed = students.filter(
    (student) => student.score >= PASS_MARK);
  passed.sort((a, b) => b.score - a.score);
  return passed.slice(0, count);
};`,
      why: 'Both do the same work. On the left you must find a caller to learn what `d` holds. Short names are fine when they live for one line, like `a` and `b` in a sort.',
    },
    {
      title: 'Clever one-liners',
      wrong: `
const label = (o) =>
  o.c ? 'Cancelled' : o.s ? o.d ? 'Delivered'
    : 'On its way' : o.p ? 'Packing' : 'Unpaid';`,
      right: `
function getOrderLabel(order) {
  if (order.isCancelled) return 'Cancelled';
  if (order.isDelivered) return 'Delivered';
  if (order.isShipped) return 'On its way';
  if (order.isPaid) return 'Packing';
  return 'Unpaid';
}`,
      why: 'Read the right side from the top and stop at the first match. When you untangle clever code, test it with missing values as well: a small rewrite can change what happens to them.',
    },
    {
      title: 'Order of the steps',
      wrong: `
async function join(event, person) {
  const left = event.seats - event.taken;
  if (!person) throw new Error('No person');
  const p = person.isStudent ? 500 : 1200;
  if (left < 1) throw new Error('Full');
  const t = await createTicket(event, person, p);
  await sendTicket(person.email, t);
  return t;
}`,
      right: `
async function joinEvent(event, person) {
  if (!person) throw new Error('Sign in to join');
  if (event.taken >= event.seats) {
    throw new Error('This event is full');
  }

  const price = person.isStudent
    ? STUDENT_PRICE
    : FULL_PRICE;

  const ticket = await createTicket({
    eventId: event.id, personId: person.id, price,
  });
  await sendTicket(person.email, ticket);
  return ticket;
}`,
      why: 'Checks, then price, then the changes. The blank lines show three parts, so you can skip to the one you need.',
    },
    {
      title: 'Long conditions',
      wrong: `
if (user && doc && !doc.isLocked &&
    (user.id === doc.ownerId ||
    (user.role === 'editor' && !doc.isPrivate))) {
  save(doc);
}`,
      right: `
function canEdit(user, doc) {
  if (!user || !doc || doc.isLocked) return false;

  const isOwner = user.id === doc.ownerId;
  const isAllowedEditor =
    user.role === 'editor' && !doc.isPrivate;

  return isOwner || isAllowedEditor;
}

if (canEdit(user, doc)) save(doc);`,
      why: 'Each part of the rule now has a name you can say out loud. `canEdit` also always gives true or false. The left condition can produce `null`.',
    },
    {
      title: 'Magic numbers',
      wrong: `
function parkingFee(minutes, type) {
  if (minutes <= 15) return 0;
  const fee = Math.ceil(minutes / 60) * 250;
  return Math.min(type === 2 ? fee / 2 : fee, 1800);
}`,
      right: `
const FREE_MINUTES = 15;
const CENTS_PER_HOUR = 250;
const DAILY_MAX_CENTS = 1800;

function getParkingFee(minutes, vehicle) {
  if (minutes <= FREE_MINUTES) return 0;

  const hours = Math.ceil(minutes / 60);
  const fullFee = hours * CENTS_PER_HOUR;
  const fee = vehicle === 'motorbike'
    ? fullFee / 2
    : fullFee;
  return Math.min(fee, DAILY_MAX_CENTS);
}`,
      why: 'Nobody can guess that `2` means a motorbike. Put the unit in the name as well: cents, minutes and hours are easy to mix up. The `60` can stay, because everyone knows it.',
    },
  ],

  quiz: [
    { q: 'Which comment helps the next reader most?', options: ['`// add one to the count`', '`// The bank counts from 1, so shift by one`', '`// changed on Tuesday`'], answer: 1, why: 'The code already says that it adds one. Only a comment can say why.' },
    { q: 'You rename `d` to `dueDate` everywhere and change nothing else. What happens to the result?', options: ['It stays the same', 'It gets slower with longer names', 'It depends on the browser'], answer: 0, why: 'Names of variables are for people. Use the rename command in your editor, so that every use changes together.' },
    { q: 'Which name suits a value that is true or false?', options: ['`email`', '`checkEmail`', '`hasVerifiedEmail`'], answer: 2, why: '"Is", "has" and "can" tell the reader to expect yes or no. `checkEmail` sounds like a function that does something.' },
  ],
});
