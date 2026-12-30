Guide.python('predictability', {
  walk: {
    intro: 'A gym member renews for 12 months. Their membership is paid until `2027-03-01`. The code has one part that works things out, one that reads, and one that changes things.',
    code: `
from dataclasses import dataclass, replace
from datetime import date


@dataclass(frozen=True)
class Member:
    id: int
    email: str
    paid_until: date


# Works it out. Changes nothing.
def extend_membership(member, months):
    new_date = add_months(member.paid_until, months)
    return replace(member, paid_until=new_date)


# Reads. Gives None when nobody has that id.
def find_member(member_id) -> Member | None:
    return db.members.get(member_id)


# Changes things, and the name says which.
def renew_and_send_receipt(member_id, months):
    member = find_member(member_id)
    if member is None:
        raise MemberNotFound(member_id)

    renewed = extend_membership(member, months)

    db.members.save(renewed)
    send_receipt(renewed)
    return renewed`,
    steps: [
      { title: 'The name warns you', text: 'You call `renew_and_send_receipt`. Before opening it you know that it saves something and sends an email, so nobody will call it just to look a member up.', lines: [24], state: [['Kind', 'command'], ['Changes things', 'yes', 'person']] },
      { title: 'Reading only reads', text: '`find_member` looks in the database and stops there. It does not count visits or create a missing member. You can call it ten times and nothing is different afterwards.', lines: [19, 20, 25], state: [['Kind', 'query'], ['Changes things', 'no', 'ok'], ['paid_until', '2027-03-01']] },
      { title: 'Missing is a clear answer', text: '`Member | None` tells the caller that nobody may be found. The caller decides what that means. Here it is an error, but on a search page it might be a normal result.', lines: [19, 26, 27], state: [['member', 'found', 'ok'], ['Continue?', 'yes', 'ok']] },
      { title: 'The sum has no surprises', text: '`extend_membership` is a pure function. Its answer depends only on what you pass in, and it changes nothing. The same member and months always give the same date.', lines: [13, 14, 15, 29], state: [['Kind', 'pure'], ['renewed.paid_until', '2028-03-01', 'ok']] },
      { title: 'The original is untouched', text: '`replace` makes a new `Member` with one field changed. `frozen=True` guards the old one: writing `member.paid_until = ...` raises an error, so nobody can change it by accident.', lines: [5, 15], state: [['member.paid_until', '2027-03-01'], ['renewed.paid_until', '2028-03-01', 'ok']] },
      { title: 'Changes happen in plain sight', text: 'Both side effects sit next to each other, one per line. Anyone who asks "what does this change?" gets the full answer by reading these two lines.', lines: [31, 32], state: [['Database', 'saved', 'ok'], ['User gets', 'a receipt', 'person']] },
    ],
  },

  compare: [
    {
      wrong: `
def get_article(article_id):
    recent.append(article_id)
    record_view(article_id)
    return db.articles.get(article_id)`,
      right: `
def find_article(article_id):
    return db.articles.get(article_id)


def open_article(article_id):
    article = find_article(article_id)
    recent.append(article_id)
    try:
        record_view(article_id)
    except ViewCounterError:
        logger.exception("view was not counted")
    return article`,
      why: 'On the left, a preview or a test counts as a view, and a broken view counter stops the article from loading. Now reading has its own function, and opening an article says that more is going on.',
    },
    {
      wrong: `
def get_leaders(players):
    players.sort(
        key=lambda p: p.points, reverse=True)
    return players[:3]`,
      right: `
def get_leaders(players):
    ranked = sorted(
        players, key=lambda p: p.points, reverse=True)
    return ranked[:3]`,
      why: 'Python passes the list itself, not a copy. `players.sort()` reorders the caller\'s list, so asking for the leaders shuffles it for the rest of the program. `sorted` leaves the original alone and returns a new list, while `players.sort()` returns `None`.',
    },
    {
      wrong: `
baskets = defaultdict(list)


def get_basket(user_id):
    return baskets[user_id]


get_basket("ana")
len(baskets)  # 1, just from looking`,
      right: `
baskets = {}


def find_basket(user_id):
    return baskets.get(user_id)


def find_or_create_basket(user_id):
    basket = find_basket(user_id)
    if basket is None:
        basket = baskets[user_id] = []
    return basket`,
      why: 'A `defaultdict` adds a key when you read one that is missing, so a report that checks who has a basket gives one to everybody. Doing both is fine when the name says so. Test with `is None`: an empty basket also counts as false.',
    },
    {
      title: 'Mutable default arguments',
      wrong: `
def add_guest(name, guests=[]):
    guests.append(name)
    return guests


add_guest("Ana")  # ["Ana"]
add_guest("Ben")  # ["Ana", "Ben"]`,
      right: `
def add_guest(name, guests=None):
    if guests is None:
        guests = []
    return [*guests, name]


add_guest("Ana")  # ["Ana"]
add_guest("Ben")  # ["Ben"]`,
      why: 'Python makes the default list once, when it runs the `def` line, and every call shares it. Ana ends up at Ben\'s party. Use `None` and make a new list inside. The same goes for `{}` and `set()`. Numbers, text and `None` are safe, because they cannot change.',
    },
    {
      wrong: `
def is_valid(form):
    if not form["name"]:
        show_error("Enter your name.")
        return False
    form["name"] = form["name"].strip()
    return True


if is_valid(form):
    save(form)`,
      right: `
def clean(form):
    name = (form.get("name") or "").strip()
    return {**form, "name": name}


def find_errors(form):
    if not form["name"]:
        return ["Enter your name."]
    return []


cleaned = clean(form)
errors = find_errors(cleaned)
if errors:
    show_errors(errors)
else:
    save(cleaned)`,
      why: 'A name made of three spaces passes the left check, then gets trimmed to nothing and saved. Clean first, then check the cleaned copy. `{**form, ...}` builds a new dict, so the original form is untouched.',
    },
  ],

  quiz: [
    { q: 'Which of these functions is pure?', options: ['One that returns `date.today()`', 'One that adds tax to a price you pass in, with a rate you pass in', 'One that saves a price and returns it'], answer: 1, why: 'Its answer depends only on its arguments, and it changes nothing. The clock gives a new answer each day, and saving is a side effect.' },
    { q: 'You run `top = scores.sort()`. What happens?', options: ['`scores` is reordered and `top` is `None`', '`top` is a sorted copy and `scores` is unchanged', '`top` is the highest score'], answer: 0, why: '`list.sort` works on the list itself and returns `None`, as a hint that it changed something. Use `sorted(scores)` to get a new list.' },
    { q: 'A function starts with `def log(line, lines=[]):` and appends `line` to `lines`. You call it twice, each time with only a line. What is in the list?', options: ['One line, because each call gets a new list', 'Nothing, because the list is thrown away', 'Both lines, because the calls share one list'], answer: 2, why: 'The default list is made once and kept with the function. Write `lines=None` and create the list inside.' },
  ],

  labNote: 'The listings are JavaScript, but Python does the same: `basket["cents"] = ...` inside a function changes the caller\'s dict, and `@dataclass(frozen=True)` plays the part of the freeze.',
});
