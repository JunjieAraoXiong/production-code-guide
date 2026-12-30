Guide.python('readability', {
  walk: {
    intro: 'This function prices an order. All amounts are in cents. Read it the way a new teammate would, with a real order: one title at `1600`, two copies, bought by a member.',
    code: `
FREE_DELIVERY_FROM = 3000
DELIVERY_FEE = 499
MEMBER_DISCOUNT = 0.1


@dataclass
class OrderPrice:
    subtotal: int
    discount: int
    delivery: int
    total: int


def price_order(items, customer):
    if not items:
        raise ValueError("Cannot price an empty order")

    subtotal = sum(item.price * item.quantity for item in items)
    discount = 0
    if customer.is_member:
        discount = round(subtotal * MEMBER_DISCOUNT)
    goods = subtotal - discount

    # Checked after the discount on purpose. Finance asked for
    # this, because members were getting both savings at once.
    has_free_delivery = goods >= FREE_DELIVERY_FROM
    delivery = 0 if has_free_delivery else DELIVERY_FEE

    return OrderPrice(
        subtotal=subtotal,
        discount=discount,
        delivery=delivery,
        total=goods + delivery,
    )`,
    steps: [
      { title: 'The name says the job', text: '`price_order` takes items and a customer. You can guess what comes back before you read the body. A name like `calc` would send you inside to find out.', lines: [14], state: [['items', '2 books at 1600'], ['is_member', 'True']] },
      { title: 'Odd cases leave first', text: 'An empty list counts as false in Python, so `if not items` reads as "if there are no items". After this check you can forget about it, and the rest needs no extra nesting.', lines: [15, 16], state: [['len(items)', '1'], ['Continue?', 'yes', 'ok']] },
      { title: 'Each result gets a name', text: 'The sum is one step and it has a name. When a price looks wrong, you can check `subtotal` first, then the next line, and see where it goes off.', lines: [18], state: [['subtotal', '3200']] },
      { title: 'Numbers get names too', text: 'You read "member discount", not `0.1`. Capitals tell a Python reader that the value is fixed. When the discount changes, there is one line to edit at the top.', lines: [3, 19, 20, 21, 22], state: [['discount', '320'], ['goods', '2880']] },
      { title: 'The comment says why', text: 'The code shows that delivery is checked after the discount. It cannot show that this was a decision. Without the comment, someone would "fix" it.', lines: [24, 25], state: [['Before discount', '3200'], ['After discount', '2880'], ['Free from', '3000']] },
      { title: 'Conditions read like a sentence', text: '`has_free_delivery` starts with "has", so you know it is true or false. The next line then reads almost like English.', lines: [26, 27], state: [['has_free_delivery', 'False'], ['delivery', '499']] },
      { title: 'The answer explains itself', text: 'The caller writes `price.total`, not `price[3]`. The class at the top lists every part, so the order page can show the parts and a test can check each one.', lines: [6, 7, 8, 9, 10, 11, 29, 30, 31, 32, 33, 34], state: [['total', '3379', 'ok'], ['User sees', '$33.79', 'person']] },
    ],
  },

  compare: [
    {
      wrong: `
def get(d, n):
    r = [x for x in d if x.score >= 50]
    r.sort(key=lambda x: x.score, reverse=True)
    return r[:n]`,
      right: `
PASS_MARK = 50


def get_top_passing_students(students, count):
    passed = [
        student for student in students
        if student.score >= PASS_MARK
    ]
    passed.sort(key=lambda s: s.score, reverse=True)
    return passed[:count]`,
      why: 'Both do the same work. On the left you must find a caller to learn what `d` holds. Short names are fine when they live for one line, like `s` in the sort.',
    },
    {
      wrong: `
def label(o):
    return ("Cancelled" if o.cancelled else
            ("Delivered" if o.delivered else
             "On its way") if o.shipped else
            "Packing" if o.paid else "Unpaid")`,
      right: `
def get_order_label(order):
    if order.cancelled:
        return "Cancelled"
    if order.delivered:
        return "Delivered"
    if order.shipped:
        return "On its way"
    if order.paid:
        return "Packing"
    return "Unpaid"`,
      why: 'Read the right side from the top and stop at the first match. The two differ in one odd case: an order marked delivered but never shipped. When you untangle clever code, test cases like that, because a small rewrite can change them.',
    },
    {
      wrong: `
def join(event, person):
    left = event.seats - event.taken
    if person is None:
        raise ValueError("No person")
    p = 500 if person.is_student else 1200
    if left < 1:
        raise ValueError("Full")
    t = create_ticket(event, person, p)
    send_ticket(person.email, t)
    return t`,
      right: `
def join_event(event, person):
    if person is None:
        raise ValueError("Sign in to join")
    if event.taken >= event.seats:
        raise ValueError("This event is full")

    price = FULL_PRICE
    if person.is_student:
        price = STUDENT_PRICE

    ticket = create_ticket(event, person, price)
    send_ticket(person.email, ticket)
    return ticket`,
      why: 'Checks, then price, then the changes. The blank lines show three parts, so you can skip to the one you need.',
    },
    {
      wrong: `
if (user and doc and not doc.is_locked and
        (user.id == doc.owner_id or
         (user.role == "editor"
          and not doc.is_private))):
    save(doc)`,
      right: `
def can_edit(user, doc):
    if user is None or doc is None or doc.is_locked:
        return False

    is_owner = user.id == doc.owner_id
    is_allowed_editor = (
        user.role == "editor" and not doc.is_private)

    return is_owner or is_allowed_editor


if can_edit(user, doc):
    save(doc)`,
      why: 'Each part of the rule now has a name you can say out loud. `can_edit` also always gives `True` or `False`. The left condition gives `None` when there is no user.',
    },
    {
      wrong: `
def parking_fee(minutes, kind):
    if minutes <= 15:
        return 0
    fee = math.ceil(minutes / 60) * 250
    return min(fee // 2 if kind == 2 else fee, 1800)`,
      right: `
FREE_MINUTES = 15
CENTS_PER_HOUR = 250
DAILY_MAX_CENTS = 1800


def get_parking_fee(minutes, vehicle):
    if minutes <= FREE_MINUTES:
        return 0

    hours = math.ceil(minutes / 60)
    fee = hours * CENTS_PER_HOUR
    if vehicle == "motorbike":
        fee = fee // 2  # whole cents
    return min(fee, DAILY_MAX_CENTS)`,
      why: 'Nobody can guess that `2` means a motorbike. Put the unit in the name as well: cents, minutes and hours are easy to mix up. The `60` can stay, because everyone knows it.',
    },
  ],

  quiz: [
    { q: 'Which comment helps the next reader most?', options: ['`# add one to the count`', '`# The bank counts from 1, so shift by one`', '`# changed on Tuesday`'], answer: 1, why: 'The code already says that it adds one. Only a comment can say why.' },
    { q: 'You rename the variable `d` to `due_date` everywhere in a function and change nothing else. What happens to the result?', options: ['It stays the same', 'It gets slower with longer names', 'It depends on the Python version'], answer: 0, why: 'Names of variables are for people. Use the rename command in your editor, so that every use changes together.' },
    { q: 'Which name suits a value that is `True` or `False`?', options: ['`email`', '`check_email`', '`has_verified_email`'], answer: 2, why: '"Is", "has" and "can" tell the reader to expect yes or no. `check_email` sounds like a function that does something.' },
  ],

  labNote: 'The puzzle is written in JavaScript: `a.filter(...)` keeps some of the items, like a list comprehension with `if`, and `c.slice(0, 5)` is `c[:5]`.',
});
