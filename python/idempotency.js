Guide.python('idempotency', {
  walk: {
    intro: 'A shopper pays for order `7401`. The card is charged, but the reply never reaches the phone, so they press Pay again. The checkout page made one random key when it opened, and sends it with every press.',
    code: `
TABLE = """CREATE TABLE payments (
    key TEXT NOT NULL PRIMARY KEY, status TEXT, result TEXT)"""
CLAIM = """INSERT INTO payments (key, status)
    VALUES (?, 'working') ON CONFLICT (key) DO NOTHING"""
FINISH = """UPDATE payments SET status = 'done', result = ?
    WHERE key = ?"""
RELEASE = "DELETE FROM payments WHERE key = ?"


def take_payment(db, key, order_id):
    with db:
        claimed = db.execute(CLAIM, (key,)).rowcount == 1
    if not claimed:
        return saved_reply(db, key)

    try:
        total = order_total(db, order_id)
        result = card_company.charge(total, key=key)
        with db:
            db.execute(FINISH, (json.dumps(result), key))
        return result
    except Exception:
        with db:  # let go, so a retry may claim it again
            db.execute(RELEASE, (key,))
        raise


def saved_reply(db, key):
    find = "SELECT status, result FROM payments WHERE key = ?"
    row = db.execute(find, (key,)).fetchone()
    if row and row[0] == "done":
        return json.loads(row[1])
    raise StillWorking(key)`,
    steps: [
      { title: 'Let the database hold the rule', text: '`PRIMARY KEY` means the table can hold each key only once. The database keeps that promise for every thread, process and server at the same time. Your Python code cannot.', lines: [1, 2], state: [['Key', 'b41f'], ['Charges', '0']] },
      { title: 'Claim the key first', text: 'The insert adds a row, or does nothing if the key is taken. `rowcount` tells you which. Two requests can arrive in the same instant and still only one gets a 1. Looking first and inserting later would let both through.', lines: [3, 4, 11, 12], state: [['rowcount', '1', 'ok'], ['Row', 'working'], ['Charges', '0']] },
      { title: 'Charge, and pass the key on', text: 'The card company gets the same key. If our server crashes right after this line, asking again will find the first charge there too.', lines: [17, 18], state: [['Charges', '1', 'ok'], ['Row', 'working']] },
      { title: 'Save the answer', text: 'The result is stored next to the key. `with db:` commits at the end of the block, or rolls back if something raises. From now on, this key has an answer that can be handed out again.', lines: [19, 20, 21], state: [['Row', 'done', 'ok'], ['Charges', '1', 'ok']] },
      { title: 'The second press is harmless', text: 'The first reply got lost, so the shopper saw a timeout and pressed Pay again. Same key, so the claim gets 0. The row is done, so the server returns the saved result without touching the card.', lines: [13, 14, 29, 30, 31, 32], state: [['rowcount', '0'], ['Screen', 'Paid', 'person'], ['Charges', '1', 'ok']] },
      { title: 'When the first is still running', text: 'A double click can arrive before the first charge finishes. There is no answer to hand out yet, so `StillWorking` becomes a 409 reply and the page asks again in a moment.', lines: [33], state: [['Row', 'working'], ['Reply', '409'], ['Charges', '0 or 1', 'ok']] },
      { title: 'When the charge fails', text: 'Let go of the key, or every retry would be told to wait forever. Charging again is safe because the card company knows the key. A crash skips this block, so real systems also let old claims expire.', lines: [22, 23, 24, 25], state: [['Row', 'deleted'], ['Retry allowed', 'yes', 'ok']] },
    ],
  },

  compare: [
    {
      wrong: `
def pay(order):
    result = card_company.charge(order.total)
    payments.save(order.id, result)
    return result`,
      right: `
def pay(order, key):
    if not payments.claim(key):
        return payments.saved_reply(key)

    try:
        result = card_company.charge(
            order.total, key=key)
        payments.finish(key, result)
        return result
    except Exception:
        payments.release(key)  # let a retry claim it
        raise`,
      why: 'On the left, a retry after a timeout is a second charge. On the right, a repeat gets the first answer back, or a "still working" reply if the first try has not finished. If the charge fails, the key is let go. Without that, every retry would be told to wait.',
    },
    {
      wrong: `
row = db.execute(
    "SELECT 1 FROM prefs WHERE user_id = ?",
    (user_id,),
).fetchone()

with db:
    if row:
        db.execute(
            "UPDATE prefs SET theme = ?"
            " WHERE user_id = ?",
            (theme, user_id),
        )
    else:
        db.execute(
            "INSERT INTO prefs (user_id, theme)"
            " VALUES (?, ?)",
            (user_id, theme),
        )`,
      right: `
# user_id is the primary key of prefs
with db:
    db.execute(
        "INSERT INTO prefs (user_id, theme)"
        " VALUES (?, ?)"
        " ON CONFLICT (user_id)"
        " DO UPDATE SET theme = excluded.theme",
        (user_id, theme),
    )`,
      why: 'Two calls at once can both find nothing and both insert. You get a duplicate row, or an `IntegrityError` if the column is unique. One statement leaves no gap between looking and writing. `ON CONFLICT` needs that unique column to work.',
    },
    {
      wrong: `
def on_order_paid(db, msg):
    with db:
        db.execute(
            "UPDATE sales SET total = total + ?",
            (msg["amount"],),
        )
    with db:
        db.execute(
            "INSERT INTO seen (id) VALUES (?)",
            (msg["id"],),
        )`,
      right: `
def on_order_paid(db, msg):
    with db:  # one transaction: both or neither
        is_new = db.execute(
            "INSERT INTO seen (id) VALUES (?)"
            " ON CONFLICT (id) DO NOTHING",
            (msg["id"],),
        ).rowcount
        if is_new:
            db.execute(
                "UPDATE sales SET total = total + ?",
                (msg["amount"],),
            )`,
      why: 'Most queues deliver a message again if they are not sure you got it. On the left, the second delivery adds the sale again before `seen` can complain. On the right, recording the id and adding the sale happen together or not at all.',
    },
    {
      wrong: `
saved = []


def save_item(item):
    saved.append(item)`,
      right: `
saved = {}


def save_item(item):
    saved[item["id"]] = item`,
      why: 'Call the left one twice and the item is in the list twice. A dict has one place for each id, so the second call writes the same thing in the same place. This protects one program. If several servers save items, the rule belongs in the database.',
    },
    {
      wrong: `
def send():
    key = str(uuid.uuid4())
    return httpx.post(
        ORDERS_URL,
        json=order,
        headers={"Idempotency-Key": key},
    )


retry(send)`,
      right: `
key = str(uuid.uuid4())


def send():
    return httpx.post(
        ORDERS_URL,
        json=order,
        headers={"Idempotency-Key": key},
    )


retry(send)`,
      why: 'The left side makes a new key on every try, so the server sees several different orders. Make the key once, outside the part that repeats.',
    },
  ],

  quiz: [
    { q: 'When should the page make a new idempotency key?', options: ['Every time it sends a request', 'Once for each thing the user means to do', 'Once for each user'], answer: 1, why: 'A retry is the same intent, so it keeps the key. A second purchase is a new intent, so it needs a new one.' },
    { q: 'Two threads both run `if not find(key): insert(key)` at the same moment. What stops a double charge?', options: ['The `if`', 'Nothing, unless `key` is unique in the database', 'Python runs one thread at a time, so it cannot happen'], answer: 1, why: 'Python can switch threads between the look and the insert, and other servers do not share your threads at all. Only a unique column guarantees that one insert wins.' },
    { q: 'You ask a server to delete an item twice. The first reply says "deleted" and the second says "not found". Is deleting still idempotent?', options: ['Yes, the item is gone either way', 'No, the replies are different', 'Only if both replies say deleted'], answer: 0, why: 'Idempotent is about the state you end up in. The reply is allowed to differ.' },
  ],
});
