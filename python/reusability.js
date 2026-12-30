Guide.python('reusability', {
  walk: {
    intro: 'Two parts of a desktop reading app each remember a setting after you close it. Instead of two copies of the same code, both use one pair of functions. Someone chose text size `20` last week, and it is still saved in a file.',
    code: `
import json
import logging
from pathlib import Path

logger = logging.getLogger(__name__)
FOLDER = Path.home() / ".reading-app"


def read_setting(name, default):
    try:
        text = (FOLDER / f"{name}.json").read_text()
        return json.loads(text)
    except (OSError, ValueError):
        return default


def write_setting(name, value):
    try:
        FOLDER.mkdir(exist_ok=True)
        path = FOLDER / f"{name}.json"
        path.write_text(json.dumps(value))
    except OSError:
        logger.warning("setting %s was not saved", name)


def make_text_bigger():
    size = read_setting("text-size", 16) + 1
    write_setting("text-size", size)
    return size


def toggle_sidebar():
    is_open = not read_setting("sidebar", True)
    write_setting("sidebar", is_open)
    return is_open`,
    steps: [
      { title: 'Spot what repeats', text: 'Both functions read a saved value, change it and save it again. With two copies, it is often wise to wait for a third before you share code. Here you can be sure both mean the same thing, so the file handling moves into two shared functions.', lines: [27, 28, 33, 34], state: [['Features', '2'], ['Copies of the logic', '1', 'ok']] },
      { title: 'Turn differences into arguments', text: 'Only two things differ when reading: the name to look up and the value to use when nothing is saved. Those become `name` and `default`. Everything else stays inside.', lines: [9], state: [['name', 'text-size'], ['default', '16']] },
      { title: 'Read the saved value', text: 'A file holds text. `json.loads` turns that text back into a Python value, so `make_text_bigger` gets a number it can add 1 to.', lines: [11, 12], state: [['In the file', '20'], ['Returned', '20 (int)', 'ok']] },
      { title: 'Handle bad data in one place', text: 'On the first run there is no file: that is an `OSError`. A half-written file is broken JSON: that is a `ValueError`. Both give the default, and every caller gets this safety for free.', lines: [13, 14], state: [['In the file', '{oops', 'bad'], ['Returned', '16', 'ok']] },
      { title: 'Save after each change', text: 'The reader asks for bigger text. The new size goes into the file. If the disk is full, `write_setting` logs a warning and the app keeps going.', lines: [19, 20, 21, 22, 23], state: [['User presses', 'plus', 'person'], ['size', '21'], ['In the file', '21', 'ok']] },
      { title: 'Keep the outside small', text: 'A caller gives a name and a value, and never sees a path, a file or JSON. A third setting now costs one line. That is what makes shared code pleasant to use.', lines: [9, 17], state: [['New to learn', '2 names', 'ok'], ['Files to open', 'none', 'ok']] },
    ],
  },

  compare: [
    { keep: 'This hook remembers whether a dialog is showing, which is a React job. The closest Python habit: when several functions repeat the same opening and closing steps, put them in one context manager and use `with`.' },
    {
      wrong: `
def load_rooms():
    return httpx.get(f"{API}/rooms").json()


# guests.py repeats this with "/guests"
def load_guests():
    return httpx.get(f"{API}/guests").json()`,
      right: `
def get_json(path, **params):
    reply = httpx.get(
        f"{API}{path}", params=params, timeout=5)
    reply.raise_for_status()
    return reply.json()


def load_rooms():
    return get_json("/rooms")


def load_guests():
    return get_json("/guests")`,
      why: 'Checking the status is easy to forget, and both copies on the left forgot it. Write the check once and every caller gets it. The time limit also has one place to change.',
    },
    {
      wrong: `
# Shared by 12 scripts
def save_setting(name, value):
    SETTINGS.write_text(json.dumps({name: value}))


save_setting("size", 20)
save_setting("theme", "dark")  # size is gone`,
      right: `
# Shared by 12 scripts
def load_settings():
    if not SETTINGS.exists():
        return {}
    return json.loads(SETTINGS.read_text())


def save_setting(name, value):
    settings = load_settings()
    settings[name] = value
    SETTINGS.write_text(json.dumps(settings))


save_setting("size", 20)
save_setting("theme", "dark")  # both are kept`,
      why: 'Shared code spreads its bugs as well as its fixes. On the left, saving one setting wipes the others, for all 12 scripts. Trying it with a single setting would never show that. Test shared code harder than the rest.',
    },
    {
      wrong: `
errors = {}

street = form.get("street", "").strip()
if not street:
    errors["street"] = "Enter your street."

city = form.get("city", "").strip()
if not city:
    errors["street"] = "Enter your city."`,
      right: `
def read_required(form, names):
    values, errors = {}, {}
    for name in names:
        values[name] = form.get(name, "").strip()
        if not values[name]:
            errors[name] = f"Enter your {name}."
    return values, errors


values, errors = read_required(
    form, ["street", "city"])`,
      why: 'Did you spot it? The copy on the left still says `errors["street"]` for the city. Copied lines invite that mistake. On the right, a new field is one more word in the list.',
    },
    { keep: 'Waiting for someone to stop typing is a browser job. `useJson` is a loader from the JavaScript version of this page. Its Python cousin is `get_json` in the second example: `get_json("/books", q=query)` also handles an `&` in the search for you.' },
  ],

  quiz: [
    { q: 'You have written the same five lines twice. What is a sensible rule of thumb?', options: ['Extract them at once, always', 'Wait for a third use, unless you are sure they mean the same thing', 'Never extract fewer than ten lines'], answer: 1, why: 'Two pieces of code can look alike by chance. A third use shows what truly stays the same, so the shared version fits.' },
    { q: 'A shared function now takes six `True` or `False` arguments, and each caller sets different ones. What does that suggest?', options: ['It joins things that are really different jobs', 'It needs a seventh argument', 'It should be copied into every caller'], answer: 0, why: 'When every caller needs its own path through the code, the code is not shared. Split it into smaller functions that each do one job.' },
    { q: 'Why is a bug in copied code hard to remove?', options: ['Copies run more slowly', 'Python keeps old copies in memory', 'Copies drift apart, so one search does not find them all'], answer: 2, why: 'People rename variables and tweak lines. After a year the copies no longer look the same, but they still share the bug.' },
  ],

  labNote: 'The copies in the simulator are JavaScript: in Python they would say `text.lower()`, and the fix would be `text.strip().lower()`.',
});
