Guide.python('defensive-coding', {
  walk: {
    intro: 'A shop gets a basket from another service as JSON. The customer is `None`, and the rug has the text `N/A` where its price should be. Follow that basket through the function.',
    code: `
def basket_summary(basket):
    if not isinstance(basket, dict):
        logger.warning("basket is a %s", type(basket).__name__)
        return refuse("This basket is unreadable.")

    items = basket.get("items")
    if not isinstance(items, list):
        logger.warning("basket %s has no items", basket.get("id"))
        return refuse("This basket is unreadable.")

    customer = basket.get("customer")
    if not isinstance(customer, dict):
        customer = {}
    name = customer.get("name") or "Guest"

    unpriced = [item for item in items if not has_price(item)]
    if unpriced:
        logger.warning("basket %s lacks prices", basket.get("id"))
        return refuse("Some prices are missing.")

    total = sum(item["price"] for item in items)
    return {"ok": True, "name": name, "total": total}


def has_price(item):
    price = item.get("price") if isinstance(item, dict) else None
    return type(price) in (int, float) and price >= 0


def refuse(reason):
    return {"ok": False, "reason": reason}`,
    steps: [
      { title: 'Check the outside first', text: 'Everything below needs a dict with a list inside. JSON can also hold a list, some text or nothing at all, so check both levels before you reach in. Ours has the right shape, so it passes.', lines: [2, 6, 7], state: [['basket', 'a dict', 'ok'], ['items', '2 items', 'ok']] },
      { title: 'Know the way out', text: 'These are guard clauses: checks at the top that leave early. Each one logs what was broken, then returns a reason the page can show. Our basket skips these lines.', lines: [3, 4, 8, 9], state: [['Guards', 'not needed', 'quiet']] },
      { title: 'Fall back where it is harmless', text: 'The key `customer` exists and holds `None`, so `basket.get("customer", {})` would still give `None`. That default is only for missing keys. The type check covers both, and a customer sent as plain text too. Calling someone Guest costs nothing.', lines: [11, 12, 13, 14], state: [['customer', 'None', 'bad'], ['name', 'Guest', 'ok']] },
      { title: 'Test each price', text: 'The type must be exactly `int` or `float`, so text and `None` fail. `isinstance(price, int)` would let `True` through, because Python counts `True` as the number 1.', lines: [16, 26, 27], state: [['Lamp', '40', 'ok'], ['Rug', '"N/A"', 'bad'], ['unpriced', '1 item', 'bad']] },
      { title: 'Refuse where it matters', text: 'Counting the rug as 0 would sell it for free. A made-up total is worse than no total, so the function stops and says why.', lines: [17, 18, 19], state: [['ok', 'False', 'bad'], ['Page shows', 'Some prices are missing.', 'person']] },
      { title: 'The main job stays flat', text: 'Only a good basket gets this far. Here `item["price"]` is safe, and the sum needs no checks of its own, because the guards above already did that work.', lines: [21, 22], state: [['With a rug at 25', '65', 'ok'], ['Checks left to do', 'none', 'ok']] },
    ],
  },

  compare: [
    {
      wrong: `
def shipping_for(order):
    if order:
        if order.address:
            if order.weight_kg <= 20:
                return 18 if order.is_abroad else 6
            else:
                return "too heavy"`,
      right: `
def shipping_for(order):
    if order is None or not order.address:
        raise ValueError("Order has no address")
    if order.weight_kg is None:
        raise ValueError("Order has no weight")
    if order.weight_kg > 20:
        raise ValueError("Order is over 20 kg")

    return 18 if order.is_abroad else 6`,
      why: 'The left version can hand back a number, a sentence or `None`, which is what Python returns when a function ends without `return`. The caller has to guess. The right one states each rule once and only ever returns a price.',
    },
    {
      title: 'Reaching into dicts',
      wrong: `
def byline(post):
    author = post.get("author", {})
    return "By " + author.get("name", "").strip()


byline({"author": None})  # AttributeError`,
      right: `
def byline(post):
    author = post.get("author") or {}
    name = (author.get("name") or "").strip()

    if not name:
        logger.warning(
            "post %s has no author", post.get("id"))
        return "By a former member"
    return f"By {name}"`,
      why: 'The left one looks careful, but the second argument of `get` only helps when the key is missing. Here the key is there and holds `None`. The warning matters too: a silent fallback can hide broken data for months.',
    },
    {
      wrong: `
def average_stars(reviews):
    total = sum(r["stars"] for r in reviews)
    return total / len(reviews)


average_stars([])  # ZeroDivisionError`,
      right: `
def average_stars(reviews):
    stars = [
        r["stars"] for r in reviews
        if r.get("stars") is not None
    ]
    if not stars:
        return None
    return sum(stars) / len(stars)


average_stars([])  # None`,
      why: 'Every new product starts with no reviews, so the left version crashes on day one. One review without stars crashes it too. When there is nothing to average, return `None` and not 0: zero stars reads as a terrible score.',
    },
    {
      wrong: `
def get_temp(city):
    reply = httpx.get(
        WEATHER_URL, params={"city": city})
    day = reply.json()["days"][0]
    return day["temp"]["celsius"]`,
      right: `
def get_temp(city):
    reply = httpx.get(
        WEATHER_URL, params={"city": city})
    reply.raise_for_status()
    try:
        day = reply.json()["days"][0]
        return float(day["temp"]["celsius"])
    except (LookupError, TypeError, ValueError):
        logger.exception(
            "weather reply is odd, city=%s", city)
        return None`,
      why: 'You do not control the other side. In Python it is normal to try the whole path and catch what can go wrong: `LookupError` covers a missing key and an empty list, the other two cover a wrong type. The page can then say there is no forecast.',
    },
    {
      wrong: `
def line_total(price, count):
    return price * count


line_total(40, 3)    # 120
line_total("40", 3)  # "404040"`,
      right: `
def line_total(price, count):
    for n in (price, count):
        if type(n) not in (int, float):
            raise TypeError(f"Not a number: {n!r}")
    return price * count


line_total(40, 3)    # 120
line_total("40", 3)  # TypeError`,
      why: 'Python helps with `+`: `"40" + 1` raises a `TypeError`. But `*` repeats text, so a price of 40 becomes 404040 with no error at all. It is tempting to swap bad values for 0, but then a broken price becomes a free item. Writing `price: float` would not stop it either, because Python does not check type hints while the program runs.',
    },
  ],

  quiz: [
    { q: 'A user is stored as `{"city": None}`. What does `user.get("city", "Unknown")` give?', options: ['`"Unknown"`', 'A `KeyError`', '`None`'], answer: 2, why: 'The default is only used when the key is missing. Here the key exists, so you get what it holds. `user.get("city") or "Unknown"` covers both.' },
    { q: 'One item in a basket has no price. What should the total do?', options: ['Refuse, and say which item is the problem', 'Count the item as 0', 'Leave the item out and carry on'], answer: 0, why: 'The other two show a total that looks right and is not. Fall back on things like names. Refuse on things like money.' },
    { q: 'A function says `price: float` in its first line. Why might you check the price anyway?', options: ['Type hints cannot describe numbers', 'Python does not check type hints while the program runs', 'It makes the code run faster'], answer: 1, why: 'Hints are for people and for tools such as mypy. If JSON from another service holds text, Python passes it in without a word.' },
  ],

  labNote: 'The simulator runs JavaScript, where `0 + "40"` quietly makes the text `"040"`. In Python that line raises a `TypeError`, so you would see a crash instead of a wrong total.',
});
