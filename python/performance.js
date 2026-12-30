Guide.python('performance', {
  walk: {
    intro: 'Someone searches a shop with 40,000 products for `lamp`. The page shows 20 results. Watch how much of the catalogue the server really reads. The times were measured on one laptop, so yours will differ.',
    code: `
from functools import lru_cache
from itertools import islice
from time import perf_counter

PAGE_SIZE = 20


def matches(query):
    for product in catalog.products:
        if query in product.search_text:
            yield product


@lru_cache(maxsize=500)
def first_page(query, version):
    # version is unused here, but it makes old answers miss
    return tuple(islice(matches(query), PAGE_SIZE))


def search(text):
    started = perf_counter()
    query = " ".join(text.lower().split())
    found = first_page(query, catalog.version)
    ms = (perf_counter() - started) * 1000
    logger.info("search %r took %.2f ms", query, ms)
    return found`,
    steps: [
      { title: 'Measure before you change it', text: '`perf_counter` is a clock made for timing. Log how long a search takes before you try to speed it up. Without a number from before, you cannot tell whether your change helped.', lines: [21, 24, 25], state: [['Reading all 40,000', '1.9 ms'], ['Results shown', '20', 'person']] },
      { title: 'Make equal searches equal', text: '`Lamp`, `lamp` and `lamp` with a space after it all mean the same thing. Turn them into one text first, so the later steps can treat them as one search.', lines: [22], state: [['Typed', 'Lamp', 'person'], ['Query', 'lamp']] },
      { title: 'Find one match at a time', text: '`yield` makes `matches` a generator. It finds a product, hands it over, and pauses until someone asks for the next one. It never builds the full list.', lines: [8, 9, 10, 11], state: [['List in memory', 'none', 'ok'], ['Matches in total', '1,213']] },
      { title: 'Stop at a full page', text: '`islice` asks for 20 products and then stops asking, so the loop stops too. The other 1,193 matches are never looked for, because nobody will see them on this page.', lines: [17], state: [['Products read', '628 of 40,000', 'ok'], ['Time', '0.03 ms', 'ok']] },
      { title: 'Remember the answer', text: '`lru_cache` stores results by their arguments. It helps most with a word like `zebra`, which has no match and reads every product. `maxsize` drops the least recently used answers, so memory stays limited.', lines: [14, 15], state: [['zebra, first time', '2.0 ms'], ['zebra, again', 'under 0.01 ms', 'ok']] },
      { title: 'Know when it goes stale', text: 'The cache cannot see that the catalogue changed. Whoever changes the products also raises `version`. That makes a new key, so the next search looks again and old answers are left to drop out.', lines: [15, 16, 23], state: [['Version', '7, now 8'], ['Next search', 'reads products', 'ok']] },
    ],
  },

  compare: [
    { keep: '`useMemo` stops React from redoing a calculation each time it draws. In Python, the closest habit is `functools.lru_cache` on a function that always gives the same answer for the same arguments. Measure first there too.' },
    { keep: 'Functions that stay the same between renders only matter in React, because `memo` compares them. A Python function is not run again by a screen, so there is nothing to fix. The nearest habit is to build costly objects once, outside the loop.' },
    {
      title: 'Work inside a loop',
      wrong: `
for n, row in enumerate(rows, start=1):
    import_row(row)
    job.save_progress(n)  # one database write per row`,
      right: `
last_saved = time.monotonic()
for n, row in enumerate(rows, start=1):
    import_row(row)
    if time.monotonic() - last_saved >= 1:
        job.save_progress(n)
        last_saved = time.monotonic()

job.save_progress(len(rows))`,
      why: 'This is throttling, the same idea as for resize and scroll. Nobody can read a progress bar that changes a thousand times a second, so save it once a second. The last line matters: without it, the bar can stop at 97%.',
    },
    { keep: 'This loop comes from how React runs effects after drawing, so it cannot happen in a Python script. The nearest trap is a save handler that saves again and so calls itself. The cure is similar: act only when the value really changed.' },
    {
      wrong: `
# Threads take turns here, so this is no faster
with ThreadPoolExecutor() as pool:
    reports = list(pool.map(build_report, months))`,
      right: `
if __name__ == "__main__":
    with ProcessPoolExecutor() as pool:
        reports = list(pool.map(build_report, months))`,
      why: 'In standard Python 3.12, only one thread runs Python code at a time. Four heavy reports took 2.3 s one by one, 2.3 s with threads and 0.7 s with processes. Starting processes and copying data costs time, so tiny jobs get slower. The first line stops each new process from running the whole script again. Threads do help when the work is mostly waiting, such as downloads: while one waits, another can run.',
    },
  ],

  quiz: [
    { q: 'Prices change in the database, but a function with `lru_cache` keeps returning the old ones. Why?', options: ['The cache is full', 'It only looks at the arguments, and those did not change', '`lru_cache` only works on text'], answer: 1, why: 'Same arguments, same stored answer. Add something that changes with the data, such as a version, or call `cache_clear()` after an update.' },
    { q: 'A script is slow. What comes first?', options: ['Run it with `python -m cProfile`', 'Add `lru_cache` to every function', 'Move it all into threads'], answer: 0, why: 'Guesses are often wrong. A profile shows which functions take the time, and running it again tells you whether your change helped.' },
    { q: 'You download 50 web pages, and the program mostly waits for the network. What helps?', options: ['`ProcessPoolExecutor`, because threads never help', 'Nothing can make waiting faster', '`ThreadPoolExecutor`, because waiting threads let others run'], answer: 2, why: 'A thread that waits for the network lets the others work, so threads suit downloads. Processes are for heavy calculation in Python itself.' },
  ],
});
