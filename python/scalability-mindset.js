Guide.python('scalability-mindset', {
  walk: {
    intro: 'An admin page lists orders with customer names. The table holds 50,000 orders. Follow one page load and count what it costs.',
    code: `
# db.row_factory is sqlite3.Row, so order["id"] works
def list_orders(db, after=0, limit=20):
    size = max(1, min(limit, 100))
    found = db.execute(
        "SELECT id, customer_id, total FROM orders"
        " WHERE id > ? ORDER BY id LIMIT ?",
        (after, size + 1),
    ).fetchall()
    page = found[:size]
    if not page:
        return {"rows": [], "next": None}

    ids = list({order["customer_id"] for order in page})
    marks = ", ".join("?" * len(ids))
    customers = db.execute(
        f"SELECT id, name FROM customers WHERE id IN ({marks})",
        ids,
    )

    names = {c["id"]: c["name"] for c in customers}
    rows = [
        {**order, "customer": names.get(order["customer_id"])}
        for order in page
    ]
    last = page[-1]["id"] if len(found) > size else None
    return {"rows": rows, "next": last}`,
    steps: [
      { title: 'Cap the page size', text: 'The caller can ask for a size, but never more than 100. The `max` matters too: SQLite reads a negative `LIMIT` as no limit at all, so `limit=-5` would load the whole table.', lines: [3], state: [['Asked for', '20'], ['Allowed', '20', 'ok']] },
      { title: 'Read one page', text: 'The query starts after the last id you saw. An index is a sorted list the database keeps, so it can jump straight there, and page 2,000 costs the same as page 1. It asks for one extra row to learn if more exist.', lines: [4, 5, 6, 7, 8], state: [['Rows in the table', '50,000'], ['Rows read', '21', 'ok'], ['Queries so far', '1']] },
      { title: 'Collect the ids you need', text: 'Some customers have several orders on this page. The curly braces build a set, which keeps each id once, so 20 orders need only 14 customers.', lines: [13], state: [['Orders on the page', '20'], ['Customer ids', '14']] },
      { title: 'Ask for them all at once', text: 'One query brings back all 14 customers. A query inside a loop would make 20 trips to the database. The f-string adds only question marks. The ids still travel separately, which keeps the query safe.', lines: [14, 15, 16, 17, 18], state: [['Queries so far', '2', 'ok'], ['With a loop', '21', 'bad']] },
      { title: 'Build a lookup', text: 'A dict finds a name by id in one step, however many it holds. Searching a list of customers for each order would start from the top every time.', lines: [20], state: [['Entries', '14'], ['Cost of one lookup', '1 step', 'ok']] },
      { title: 'Return the page and a marker', text: '`{**order, "customer": ...}` copies the order and adds the name from the lookup. `next` is the id to continue from, or `None` at the end. With 500,000 rows in the table, this page still reads 21 orders with 2 queries.', lines: [21, 22, 23, 24, 25, 26], state: [['Rows sent', '20'], ['Queries', '2', 'ok'], ['At 10 times the data', 'the same', 'ok']] },
    ],
  },

  labNote: 'The simulator uses the JavaScript names. Read `find` as a `for` loop that stops at the first match, and `Map` as a `dict`.',

  compare: [
    {
      wrong: `
for order in orders:
    for customer in customers:
        if customer["id"] == order["customer_id"]:
            order["customer"] = customer
            break`,
      right: `
by_id = {c["id"]: c for c in customers}

for order in orders:
    key = order["customer_id"]
    order["customer"] = by_id.get(key)`,
      why: 'With 1,000 orders from 1,000 different customers, the left side makes about 500,000 checks, and 1,000,000 if nothing matches. The dict takes 2,000 steps. The same loop hides inside `x in some_list`, which reads from the start every time. `x in some_set` does not. For ten items, either is fine.',
    },
    {
      wrong: `
users = db.execute(PAGE_OF_USERS).fetchall()

posts = {}
for user in users:
    posts[user["id"]] = db.execute(
        "SELECT * FROM posts WHERE user_id = ?",
        (user["id"],),
    ).fetchall()`,
      right: `
users = db.execute(PAGE_OF_USERS).fetchall()
ids = [user["id"] for user in users]
marks = ", ".join("?" * len(ids))

posts = {user_id: [] for user_id in ids}
for post in db.execute(
    f"SELECT * FROM posts WHERE user_id IN ({marks})",
    ids,
):
    posts[post["user_id"]].append(post)`,
      why: 'For 100 users the left side sends 101 queries and the right side sends 2. SQLite is a local file, so the loop can feel fast on your laptop. With a database across a network, each query also waits for the trip. In Django, `prefetch_related` does this for you.',
    },
    {
      wrong: `
def get_products(db):
    return db.execute(
        "SELECT * FROM products"
    ).fetchall()`,
      right: `
def get_products(db, after=0, limit=20):
    size = max(1, min(limit, 100))
    return db.execute(
        "SELECT id, name, price FROM products"
        " WHERE id > ? ORDER BY id LIMIT ?",
        (after, size),
    ).fetchall()`,
      why: 'The left version works until the table is big, then loads all of it into memory for every visitor. Starting after the last id also beats `OFFSET`, which makes the database step over every row it skips.',
    },
    {
      wrong: `
def get_top_products(db):
    return db.execute(TOP_PRODUCTS_SQL).fetchall()`,
      right: `
FIVE_MINUTES = 300
saved = {"rows": None, "until": 0}


def get_top_products(db):
    now = time.monotonic()
    if saved["rows"] is None or now >= saved["until"]:
        saved["rows"] = db.execute(
            TOP_PRODUCTS_SQL
        ).fetchall()
        saved["until"] = now + FIVE_MINUTES
    return saved["rows"]`,
      why: 'Everyone sees the same list, so one query can serve five minutes of visitors. The price is a list that may be five minutes old. `functools.lru_cache` looks simpler, but it has no time limit, so the list would never change until a restart. Each server process keeps its own copy. To share one, use a store such as Redis.',
    },
    { keep: 'Drawing only the rows on screen is a job for the browser. The nearest Python habit is to read big data a piece at a time: loop over the file or the database cursor instead of calling `read()` or `fetchall()`.' },
  ],

  quiz: [
    { q: 'You check 1,000 emails with `if email in blocked`, and `blocked` is a list of 10,000. What helps most?', options: ['Sort the list first', 'Turn `blocked` into a set once, before the loop', 'Use a `while` loop'], answer: 1, why: '`in` on a list reads from the start each time, up to 10,000,000 checks in all. A set finds each email in about one step.' },
    { q: 'A page shows 50 users and runs one query for each user\'s posts. How many queries in total?', options: ['50', '2', '51'], answer: 2, why: 'One for the list of users, then one for each of the 50. This is the N+1 problem. Batched, it would be 2.' },
    { q: 'A loop inside a loop runs over the 7 days of the week. What should you do?', options: ['Leave it, the list cannot grow', 'Rewrite it with a dict', 'Cache the result'], answer: 0, why: 'At most 49 steps, forever. Worry about lists that grow with your users or your data.' },
  ],
});
