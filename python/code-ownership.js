Guide.python('code-ownership', {
  walk: {
    intro: 'You are asked to give members free delivery. It is a one-line change in a file somebody else wrote. Follow it from the first read to the week after it ships.',
    code: `
# Agreed with sales. The story is in docs/delivery.md
FREE_FROM_CENTS = 5000
FEE_CENTS = 495


def delivery_fee(subtotal_cents, is_member):
    if is_member or subtotal_cents >= FREE_FROM_CENTS:
        return 0
    return FEE_CENTS


def test_members_get_free_delivery_on_small_orders():
    assert delivery_fee(1200, is_member=True) == 0


def place_order(order, customer):
    fee = delivery_fee(order.subtotal_cents, customer.is_member)
    try:
        receipt = api.submit(order, fee_cents=fee)
    except ApiError:
        metrics.increment("order.failed")
        logger.exception("order %s failed", order.id)
        raise
    metrics.increment(
        "order.placed", free=fee == 0, member=customer.is_member
    )
    return receipt


# TODO(SHOP-88, by 1 March): the old mobile app still reads
# this table. Delete it when that version is switched off.
OLD_FEES = {"standard": FEE_CENTS}`,
    steps: [
      { title: 'Name what confused you', text: 'The old line said `if t >= 5000`, and you had to ask a colleague what 5000 meant. Give the number a name while you still remember being confused. The next person will not need to ask.', lines: [1, 2, 3], state: [['Time it took', '2 minutes'], ['Behaviour changed', 'no', 'ok']] },
      { title: 'Make your change easy to read', text: 'Now add the member rule. With clear names, a reviewer can check it against the request by reading one line. Keep the tidying in its own commit, so your real change stands alone.', lines: [7, 8], state: [['Commit 1', 'names only'], ['Commit 2', 'member rule']] },
      { title: 'Protect it with a test', text: 'You will forget this rule, and someone will rewrite this function. The test states the promise in one line and fails if anybody breaks it. In a real project it goes in its own test file.', lines: [12, 13], state: [['Fee for a member', '0'], ['Test', 'passes', 'ok']] },
      { title: 'Make failures findable', text: 'If an order fails, the counter shows that it is happening, and `logger.exception` records which order and the traceback. A bare `raise` then sends the same error on, because the page still has to tell the customer.', lines: [20, 21, 22, 23], state: [['Order id in the log', 'yes', 'ok'], ['Error hidden', 'no', 'ok']] },
      { title: 'Come back a week later', text: 'Passing tests do not prove that members use this. Large orders are free for everyone, so count `free` and `member` together. If no member order shows up as free, the feature is broken or nobody knows about it.', lines: [24, 25, 26], state: [['Look again on', 'Friday', 'person'], ['Question', 'do members use it?', 'person']] },
      { title: 'Give leftovers an end date', text: 'You could not remove the old table today, and that is fine. Say why it stays, what has to happen first, and which ticket tracks it. A bare "TODO: remove" would still be there in two years.', lines: [30, 31, 32], state: [['Ticket', 'SHOP-88'], ['Ends', '1 March', 'ok']] },
    ],
  },

  compare: [
    {
      wrong: `
# Not my code. I only added the last line.
def calc(d):
    r = get_quote(d)
    r2 = r.price if r.in_stock else 0
    return r2 * 1.2`,
      right: `
# Commit 1 renames things. Commit 2 adds the tax.
TAX_RATE = 0.2


def price_with_tax(product):
    quote = get_quote(product)
    price = quote.price if quote.in_stock else 0
    return price * (1 + TAX_RATE)`,
      why: 'You had to work out what `r2` was to make your change. Write the answer into the code. Tidying must not change what the code does, so commit it apart from the feature.',
    },
    {
      wrong: `
def calc(d, p):
    return sum(x.balance * p for x in d
               if x.status == "ACTIVE")`,
      right: `
def total_commission(accounts, rate):
    return sum(
        account.balance * rate
        for account in accounts
        if account.status == "ACTIVE"
    )`,
      why: 'Both return the same number. Only one tells you which number, so only one can be checked by reading it.',
    },
    {
      wrong: `
def export_report(report):
    api.export(report)
    notify(report.owner, "Export ready")`,
      right: `
def export_report(report):
    try:
        api.export(report)
    except ApiError:
        metrics.increment("export.failed")
        logger.exception("%s not exported", report.id)
        notify(report.owner, "Export failed. Retry?")
    else:
        metrics.increment("export.ok")
        notify(report.owner, "Export ready")`,
      why: 'If exports break on the left, the owner waits for a message that never comes, and you find out when they write in. On the right, the failed counter climbs and the log says which report to look at. `else` runs only when nothing was raised.',
    },
    {
      wrong: `
# TODO: fix this hack later
settings = account.settings or {}`,
      right: `
# Accounts from before 2024 have no settings until
# the migration runs (DEBT-41). Delete this after it.
def settings_for(account):
    if account.settings is not None:
        return account.settings
    logger.warning("no settings: %s", account.id)
    return {}`,
      why: 'The right version says why the workaround exists and when it can go. The warning also tells you when it is safe: once it stops appearing, nobody needs the fallback.',
    },
    {
      wrong: `
# Review: "Looks fine to me." Approved.

for order in reply["orders"]:
    total += order["cents"]`,
      right: `
# Review: "New customers have no orders field, so this
# raises KeyError. Can we default it to an empty list?
# tests/new_customer.json has a reply you can use."

for order in reply.get("orders", []):
    total += order["cents"]`,
      why: 'A useful review names the input that breaks, suggests a fix and points to help. The author learns something about the API, and the bug never ships.',
    },
  ],

  quiz: [
    { q: 'You need to add one line to a messy function. What is the best move?', options: ['Rewrite the whole file while you are there', 'Add the line and leave the rest alone', 'Tidy the part you had to understand, in its own commit'], answer: 2, why: 'You already paid to understand that part. A small, separate commit keeps the review easy, and a full rewrite would hide your change and add risk.' },
    { q: 'Which note about a workaround helps most in a year?', options: ['`# Needed until the March migration, see DEBT-41`', '`# TODO: clean this up`', '`# Sorry about this`'], answer: 0, why: 'It gives the reason, the event that ends it and a place to read more. The other two only say that somebody felt bad.' },
    { q: 'Your `except` block logs an error that the caller also needs to know about. What comes next in the block?', options: ['`pass`', '`raise`', '`return None`'], answer: 1, why: 'A bare `raise` sends the same error on, with its traceback. The other two hide it, so the caller carries on as if the work was done.' },
  ],
});
