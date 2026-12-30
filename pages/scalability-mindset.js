Guide.page({
  id: 'scalability-mindset',
  idea: 'Before you ship a loop or a query, ask what it does with ten times the data.',

  walk: {
    intro: 'An admin page lists orders with customer names. The table holds 50,000 orders. Follow one page load and count what it costs.',
    code: `
async function listOrders({ after = 0, limit = 20 }) {
  const size = Math.max(1, Math.min(limit, 100));
  const found = await db.query(
    \`SELECT id, customer_id, total FROM orders
     WHERE id > ? ORDER BY id LIMIT ?\`,
    [after, size + 1],
  );
  const page = found.slice(0, size);
  if (page.length === 0) return { rows: [], next: null };

  const ids = [...new Set(page.map((o) => o.customer_id))];
  const customers = await db.query(
    'SELECT id, name FROM customers WHERE id IN (?)',
    [ids],
  );

  const byId = new Map(customers.map((c) => [c.id, c]));

  return {
    rows: page.map((order) => ({
      ...order,
      customer: byId.get(order.customer_id),
    })),
    next: found.length > size ? page.at(-1).id : null,
  };
}`,
    steps: [
      { title: 'Cap the page size', text: 'The caller can ask for a size, but never more than 100 or fewer than 1. Without the cap, `limit=50000` loads the whole table. Some databases read a negative limit as no limit at all.', lines: [2], state: [['Asked for', '20'], ['Allowed', '20', 'ok']] },
      { title: 'Read one page', text: 'The query starts after the last id you saw. The database uses the index on `id` to jump there, so page 2,000 costs the same as page 1. It asks for one extra row to learn if more exist.', lines: [3, 4, 5, 6, 7], state: [['Rows in the table', '50,000'], ['Rows read', '21', 'ok'], ['Queries so far', '1']] },
      { title: 'Collect the ids you need', text: 'Some customers have several orders on this page. A `Set` keeps each id once, so 20 orders need only 14 customers.', lines: [11], state: [['Orders on the page', '20'], ['Customer ids', '14']] },
      { title: 'Ask for them all at once', text: 'One query brings back all 14 customers. A query inside a loop would make 20 trips to the database, and most of the time would go on waiting. The driver turns the array into a list for `IN`.', lines: [12, 13, 14, 15], state: [['Queries so far', '2', 'ok'], ['With a loop', '21', 'bad']] },
      { title: 'Build a lookup', text: 'A `Map` finds a customer by id in one step, however many it holds. Calling `find` for each order would search the list again every time.', lines: [17], state: [['Entries', '14'], ['Cost of one lookup', '1 step', 'ok']] },
      { title: 'Return the page and a marker', text: '`next` is the id to continue from, or `null` at the end. The table can grow to 500,000 rows and this page still reads 21 orders with 2 queries.', lines: [19, 20, 21, 22, 23, 24], state: [['Rows sent', '20'], ['Queries', '2', 'ok'], ['At 10 times the data', 'the same', 'ok']] },
    ],
  },

  lab: {
    title: 'Grow the data and count the work',
    intro: 'Two jobs, each done two ways: match users to profiles in memory, and load their posts from a database. The lab runs all four at your size, then at ten times that. Steps, queries and loop times are measured. The database delay is simulated, with queries sent one after another.',
    mount(root, ui) {
      const users = ui.range('Users', { min: 10, max: 300, step: 10, value: 100 }, draw);
      const match = ui.select('Profiles to look up', [['all', 'Every user has one'], ['none', 'No user has one']], 'all', draw);
      const delay = ui.range('Delay per query', { min: 1, max: 50, value: 5, unit: ' ms' }, draw);

      const list = (n, from) => Array.from({ length: n }, (_, i) => ({ id: from + i }));

      // Each function does the real work and returns how many steps it took.
      function nested(people, profiles) {
        let steps = 0;
        people.forEach((person) => profiles.find((profile) => { steps += 1; return profile.id === person.id; }));
        return steps;
      }
      function lookup(people, profiles) {
        let steps = 0;
        const byId = new Map();
        profiles.forEach((profile) => { steps += 1; byId.set(profile.id, profile); });
        people.forEach((person) => { steps += 1; byId.get(person.id); });
        return steps;
      }

      // A small stand-in for a database. It answers from memory and counts every query it gets.
      function makeDb(n) {
        const people = list(n, 1);
        const posts = new Map(people.map((person) => [person.id, 'Post by ' + person.id]));
        const db = {
          queries: 0,
          users() { db.queries += 1; return people; },
          postsBy(ids) { db.queries += 1; return ids.map((id) => posts.get(id)); },
        };
        return db;
      }
      function perUser(db) {
        db.users().forEach((person) => db.postsBy([person.id]));
        return db.queries;
      }
      function batched(db) {
        db.postsBy(db.users().map((person) => person.id));
        return db.queries;
      }

      const num = (n) => n.toLocaleString('en-US');
      const wait = (ms) => (ms < 1000 ? `${num(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);
      const grew = (small, large) => (large === small ? 'not at all' : `${Number((large / small).toFixed(large / small < 20 ? 1 : 0))} times`);

      const views = { nested: ui.readings(), lookup: ui.readings(), perUser: ui.readings(), batched: ui.readings() };
      const growth = ui.readings();

      function loops(view, work, n, name) {
        const profiles = (size) => list(size, match.value === 'all' ? 1 : 1_000_000);
        const small = work(list(n, 1), profiles(n));
        const [people, others] = [list(n * 10, 1), profiles(n * 10)];
        const start = performance.now();
        const large = work(people, others);
        const ms = performance.now() - start;
        const tone = large / small > 11 ? 'bad' : 'ok';
        view.set('Steps now', num(small));
        view.set('Steps at 10x', num(large), tone);
        view.set('Time at 10x', ms < 0.1 ? '< 0.1 ms' : `${ms.toFixed(1)} ms`);
        growth.set(name, grew(small, large), tone);
      }

      function queries(view, work, n, name) {
        const small = work(makeDb(n));
        const large = work(makeDb(n * 10));
        const slow = (count) => (count * delay.value > 1000 ? 'bad' : 'ok');
        view.set('Queries now', num(small));
        view.set('Queries at 10x', num(large), large > small ? 'bad' : 'ok');
        view.set('Wait at 10x', wait(large * delay.value), slow(large));
        growth.set(name, grew(small, large), large > small ? 'bad' : 'ok');
      }

      function draw() {
        const n = users.value;
        loops(views.nested, nested, n, 'Loop work grew');
        loops(views.lookup, lookup, n, 'Map work grew');
        queries(views.perUser, perUser, n, 'Queries per user grew');
        queries(views.batched, batched, n, 'Batched queries grew');
      }

      root.append(
        ui.controls(users.el, match.el, delay.el),
        ui.split('In memory: find inside a loop', views.nested.el, 'In memory: Map lookup', views.lookup.el),
        ui.split('Database: one query per user', views.perUser.el, 'Database: one batched query', views.batched.el),
        growth.el);
      draw();
    },
  },

  compare: [
    {
      title: 'Matching two lists',
      wrong: `
const rows = orders.map((order) => ({
  ...order,
  customer: customers.find(
    (c) => c.id === order.customerId,
  ),
}));`,
      right: `
const byId = new Map(customers.map((c) => [c.id, c]));

const rows = orders.map((order) => ({
  ...order,
  customer: byId.get(order.customerId),
}));`,
      why: '`find` hides a loop inside `map`. With 1,000 orders and 1,000 customers it makes about 500,000 checks, and up to 1,000,000 if nothing matches. The `Map` takes 2,000 steps. For ten items, either is fine.',
    },
    {
      title: 'Queries in a loop',
      wrong: `
const users = await db.query(PAGE_OF_USERS);

for (const user of users) {
  user.posts = await db.query(
    'SELECT * FROM posts WHERE user_id = ?',
    [user.id],
  );
}`,
      right: `
const users = await db.query(PAGE_OF_USERS);
const posts = await db.query(
  'SELECT * FROM posts WHERE user_id IN (?)',
  [users.map((u) => u.id)],
);

const byUser = Map.groupBy(posts, (p) => p.user_id);
for (const user of users) {
  user.posts = byUser.get(user.id) ?? [];
}`,
      why: 'For 100 users the left side sends 101 queries and the right side sends 2. Group the posts once, as here. Filtering the whole list again for each user would fix the queries and bring the nested loop back.',
    },
    {
      title: 'Loading a long list',
      wrong: `
async function getProducts() {
  return db.query('SELECT * FROM products');
}`,
      right: `
async function getProducts(after = 0, limit = 20) {
  const size = Math.max(1, Math.min(limit, 100));

  return db.query(
    \`SELECT id, name, price FROM products
     WHERE id > ? ORDER BY id LIMIT ?\`,
    [after, size],
  );
}`,
      why: 'The left version works until the table is big, then sends all of it to every visitor. Starting after the last id also beats `OFFSET`, which makes the database read and throw away every row it skips.',
    },
    {
      title: 'Caching a slow query',
      wrong: `
async function getTopProducts() {
  return db.query(TOP_PRODUCTS_SQL);
}`,
      right: `
const KEY = 'top-products';
const FIVE_MINUTES = 300;

async function getTopProducts() {
  const saved = await redis.get(KEY);
  if (saved) return JSON.parse(saved);

  const rows = await db.query(TOP_PRODUCTS_SQL);
  const text = JSON.stringify(rows);
  await redis.set(KEY, text, 'EX', FIVE_MINUTES);
  return rows;
}`,
      why: 'Everyone sees the same list, so one query can serve five minutes of visitors. The price is a list that may be five minutes old. Do not also clear it on every order: in a busy shop the query would run all day again.',
    },
    {
      title: 'Showing 10,000 rows',
      wrong: `
<div className="list">
  {products.map((product) => (
    <Row key={product.id} product={product} />
  ))}
</div>`,
      right: `
const list = useVirtualizer({
  count: products.length,
  getScrollElement: () => boxRef.current,
  estimateSize: () => 72,
});

// inside a box as tall as the full list
list.getVirtualItems().map((item) => (
  <Row
    key={item.key}
    top={item.start}
    product={products[item.index]}
  />
));`,
      why: 'Only the rows on screen exist, plus a few either side, so the page stays quick. The catch is that the browser cannot find text in rows that are not there. Try pages of 50 first, and add this when people need to scroll.',
    },
  ],

  quiz: [
    { q: 'A `find` inside a `map` handles 100 items well. What happens to the work at 1,000 items?', options: ['It grows about 10 times', 'It grows about 100 times', 'It stays the same'], answer: 1, why: 'Ten times as many items, and each one searches a list ten times as long.' },
    { q: 'A page shows 50 users and runs one query for each user\'s posts. How many queries in total?', options: ['50', '2', '51'], answer: 2, why: 'One for the list of users, then one for each of the 50. This is the N+1 problem. Batched, it would be 2.' },
    { q: 'A loop inside a loop runs over the 7 days of the week. What should you do?', options: ['Leave it, the list cannot grow', 'Rewrite it with a `Map`', 'Cache the result'], answer: 0, why: 'At most 49 steps, forever. Worry about lists that grow with your users or your data.' },
  ],
});
