Guide.python('edge-cases', {
  walk: {
    intro: 'A search found 23 results, shown 10 at a time. Someone opens an old link to page 9, which no longer exists. Follow the numbers.',
    code: `
import math


def get_page(items, page: int, size: int):
    if not items:
        return {"rows": [], "page": 1, "pages": 1,
                "label": "No results"}

    per_page = clamp(size or 10, 1, 100)
    pages = math.ceil(len(items) / per_page)
    current = clamp(page, 1, pages)

    start = (current - 1) * per_page
    rows = items[start:start + per_page]
    end = start + len(rows)

    return {
        "rows": rows,
        "page": current,
        "pages": pages,
        "label": f"{start + 1} to {end} of {len(items)}",
    }


def clamp(n, low, high):
    return max(low, min(n, high))`,
    steps: [
      { title: 'Deal with nothing first', text: 'An empty list has no first row, so "1 to 0 of 0" would be nonsense. Give it its own answer and the rest of the function can count on at least one item. We have 23, so we carry on.', lines: [5, 6, 7], state: [['len(items)', '23', 'ok']] },
      { title: 'Make the size safe to divide by', text: 'A size of 0 would raise `ZeroDivisionError` on the next line. `or 10` replaces 0 and `None` with a default, and `clamp` keeps the rest between 1 and 100.', lines: [9, 25, 26], state: [['size', '10'], ['per_page', '10', 'ok']] },
      { title: 'Count the last, short page', text: '23 divided by 10 is 2.3. Rounding down with `//` would lose the last three results, so round up. With exactly 20 items this gives 2, with no empty page at the end.', lines: [10], state: [['23 / 10', '2.3'], ['pages', '3', 'ok']] },
      { title: 'Pull the page back in range', text: 'Python would not complain about page 9: a slice past the end is an empty list. Page -1 is worse. `items[-20:-10]` counts from the end and returns real, wrong rows. `clamp` stops both.', lines: [11], state: [['page asked for', '9', 'bad'], ['current', '3', 'ok']] },
      { title: 'Let the slice stop itself', text: 'The third page starts at index 20 and asks for everything up to 30. A slice stops at the last item without an error, so count the rows you really got to find the end.', lines: [13, 14, 15], state: [['Slice asked for', '20 to 30'], ['len(rows)', '3', 'ok'], ['end', '23', 'ok']] },
      { title: 'Report what really happened', text: 'Return the page you used, not the page you were asked for. The buttons and the label then agree with the rows on screen.', lines: [17, 18, 19, 20, 21, 22], state: [['rows', '3'], ['page', '3 of 3'], ['Reader sees', '21 to 23 of 23', 'person']] },
    ],
  },

  compare: [
    {
      wrong: `
def inbox_heading(messages):
    newest = messages[0]
    return f"Newest: {newest.subject}"


inbox_heading([])  # IndexError`,
      right: `
def inbox_heading(messages):
    if not messages:
        return "No messages yet."

    newest = messages[0]
    return f"Newest: {newest.subject}"


inbox_heading([])  # "No messages yet."`,
      why: 'Every new account starts with an empty inbox, so the left version crashes for each new user on their first day. You never see it, because your own test account has messages.',
    },
    {
      title: 'First and last item',
      wrong: `
songs = ["Intro", "Blue", "Home"]


def song_before(i):
    return songs[i - 1]


def song_after(i):
    return songs[i + 1]


song_before(0)  # "Home", the last song
song_after(2)   # IndexError`,
      right: `
songs = ["Intro", "Blue", "Home"]


def song_before(i):
    return songs[i - 1] if i > 0 else None


def song_after(i):
    is_last = i >= len(songs) - 1
    return None if is_last else songs[i + 1]


song_before(0)  # None
song_after(2)   # None`,
      why: 'The two ends fail in different ways. One past the end raises an error, so you find it. One before the start is `songs[-1]`, which is Python\'s way to ask for the last item, so you get a wrong song and no error.',
    },
    {
      wrong: `
def save_bio(user, bio):
    user.bio = bio[:160]
    db.save(user)`,
      right: `
MAX_BIO = 160


def save_bio(user, bio):
    bio = bio.strip()
    if len(bio) > MAX_BIO:
        extra = len(bio) - MAX_BIO
        raise ValueError(f"Too long by {extra}.")
    user.bio = bio
    db.save(user)`,
      why: 'Someone will paste a whole essay. A slice never complains, so the left version throws away their words and says nothing. Say how far over they are and let them trim it. The form can show the same limit while they type.',
    },
    {
      wrong: `
def sale_price(price, percent_off):
    return price - price * percent_off / 100


def next_quantity(quantity, change):
    return quantity + change


sale_price(80, 150)   # -40.0, the shop pays you
next_quantity(1, -2)  # -1 lamps`,
      right: `
def sale_price(price, percent_off):
    if not 0 <= percent_off <= 100:
        raise ValueError("Discount must be 0 to 100")
    return price - price * percent_off / 100


def next_quantity(quantity, change, stock):
    return max(0, min(quantity + change, stock))`,
      why: 'Two ways to handle a limit. A quantity can be clamped: one click too many should stop at 0. A 150% discount is a mistake, and clamping it to 100% gives the item away, so refuse it.',
    },
    {
      wrong: `
def per_guest(cost, guests):
    return cost / guests


text = f"\${per_guest(300, 0):.2f}"
# ZeroDivisionError`,
      right: `
def per_guest(cost, guests):
    return cost / guests if guests > 0 else None


share = per_guest(300, 0)
if share is None:
    text = "Add a guest to split the cost."
else:
    text = f"\${share:.2f}"`,
      why: 'Python stops the program when you divide by zero. That is better than a wrong number, but someone who has not added guests yet did nothing wrong. Returning 0 would claim the party is free. `None` makes the caller decide what to say.',
    },
  ],

  quiz: [
    { q: 'A list has 40 items, 10 per page. The page count is `len(items) // 10 + 1`. What goes wrong?', options: ['Nothing, it gives 4', 'It gives 5, and the last page is empty', 'It raises an error'], answer: 1, why: 'It works for 23 items and fails for exact multiples, which is why it slips through. `math.ceil(40 / 10)` gives 4.' },
    { q: 'The page size is 10. Which list lengths are the best ones to test?', options: ['0, 1, 10 and 11', '5, 15 and 25', '100, 1,000 and 10,000'], answer: 0, why: 'Nothing, one, exactly full, and one too many. Each takes a different path. 5, 15 and 25 all behave alike.' },
    { q: '`items` holds 3 things. What does `items[5:10]` give?', options: ['An `IndexError`', 'The last item', 'An empty list'], answer: 2, why: '`items[5]` raises an `IndexError`, but a slice past the end is allowed and comes back empty. Code that forgets this shows a blank page instead of an error.' },
  ],

  labNote: 'The simulator runs JavaScript, where a page size of 0 gives `Infinity` pages. In Python the naive version would stop with a `ZeroDivisionError`.',
});
