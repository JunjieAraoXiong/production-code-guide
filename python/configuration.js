Guide.python('configuration', {
  walk: {
    intro: 'A shop server is starting in production. Someone forgot to set `PAYMENT_KEY` on the new machine. Follow the settings from three places into one object.',
    code: `
import os
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Settings:
    api_url: str
    timeout: float
    test_payments: bool
    payment_key: str = field(repr=False)


def load_settings(env):
    file = read_env_file(f".env.{env['APP_ENV']}")
    raw = {"TIMEOUT_MS": "5000", **file, **env}
    errors = []
    url = raw.get("API_URL", "")
    if not url.startswith(("http://", "https://")):
        errors.append("API_URL must start with http or https")
    if not raw.get("PAYMENT_KEY"):
        errors.append("PAYMENT_KEY is missing")
    ms = raw["TIMEOUT_MS"]
    if not ms.isdecimal() or int(ms) < 1:
        errors.append("TIMEOUT_MS must be a whole number above 0")
    if raw.get("TEST_PAYMENTS") not in ("true", "false"):
        errors.append("TEST_PAYMENTS must be true or false")
    if errors:
        raise ValueError("Bad settings: " + "; ".join(errors))
    return Settings(
        url, int(ms) / 1000,
        test_payments=raw["TEST_PAYMENTS"] == "true",
        payment_key=raw["PAYMENT_KEY"],
    )


settings = load_settings(os.environ)`,
    steps: [
      { title: 'Read the environment file', text: 'An environment variable is a named text value set on the machine, outside your code. `APP_ENV` is one, and it says which file to read. Production serves real customers and staging is a practice copy, so each has its own file. Never commit a file that holds secrets.', lines: [14], state: [['File', '.env.production'], ['TIMEOUT_MS in it', '10000']] },
      { title: 'Stack the layers', text: 'In a dict, a later value replaces an earlier one. The file beats the default, and a variable set on the machine beats the file. `PAYMENT_KEY` gets no default, because its absence should be noticed.', lines: [15], state: [['TIMEOUT_MS', '10000'], ['Came from', 'the file']] },
      { title: 'Check every setting', text: 'The code collects each problem instead of stopping at the first. It also looks for `http`, because `httpx` cannot send a request to a bare `localhost:3000`.', lines: [16, 17, 18, 19, 20, 21, 22, 23, 24], state: [['API_URL', 'valid', 'ok'], ['PAYMENT_KEY', 'missing', 'bad']] },
      { title: 'Do not trust bool()', text: 'Every value in `os.environ` is text, and `bool("false")` is `True`. Any text that is not empty counts as true. So compare with the word, or production would run on test payments and charge nobody.', lines: [25, 26, 31], state: [['TEST_PAYMENTS', "'false'"], ['bool() gives', 'True', 'bad'], ["== 'true' gives", 'False', 'ok']] },
      { title: 'Refuse to start', text: 'The server stops here, before it takes a single order. The message names the setting, so the fix takes a minute. Without this check, the first customer to pay would find the problem.', lines: [27, 28], state: [['Server', 'stopped', 'bad'], ['Message', 'PAYMENT_KEY is missing', 'person'], ['Orders lost', '0', 'ok']] },
      { title: 'Turn text into real types', text: 'Once the key is set, the text becomes a number and a bool, one time, in one place. Python timeouts are in seconds, so the milliseconds are divided here and nobody has to remember it.', lines: [29, 30, 31, 32, 33], state: [['Before', "'10000'"], ['timeout', '10.0', 'ok']] },
      { title: 'Share one frozen object', text: 'The rest of the app imports `settings` and never reads `os.environ`. `frozen=True` refuses later changes. `repr=False` leaves the key out when someone prints the object.', lines: [5, 10, 36], state: [['Server', 'running', 'ok'], ['Places to look', '1', 'ok']] },
    ],
  },

  compare: [
    {
      wrong: `
API_URL = "https://api.shop.example"
API_KEY = "live-key-1234"

reply = httpx.get(
    f"{API_URL}/orders",
    headers={"Authorization": f"Bearer {API_KEY}"},
)`,
      right: `
# settings.py checked these when the app started
from settings import settings

key = settings.api_key
reply = httpx.get(
    f"{settings.api_url}/orders",
    headers={"Authorization": f"Bearer {key}"},
    timeout=settings.timeout,
)`,
      why: 'A key in the code stays in the Git history even after you delete it. Reading it with `os.environ.get("API_KEY")` at the point of use has its own trap: if the variable is missing you get `None`, and the request goes out with the header `Bearer None`.',
    },
    {
      wrong: `
if order.status == 2:
    send_tracking(order)

if order.total_cents >= 10_000:
    order.shipping_cents = 0

can_return = order.age_days <= 30`,
      right: `
from enum import StrEnum


class Status(StrEnum):
    PAID = "paid"
    SHIPPED = "shipped"


FREE_SHIPPING_FROM_CENTS = 10_000
RETURN_DAYS = 30

if order.status == Status.SHIPPED:
    send_tracking(order)

if order.total_cents >= FREE_SHIPPING_FROM_CENTS:
    order.shipping_cents = 0

can_return = order.age_days <= RETURN_DAYS`,
      why: 'On the left you have to guess what 2, 10,000 and 30 mean. A name explains the number, and a new return period becomes a change in one place. An enum also catches typos: `Status.SHIPED` raises an error, while a misspelled string is just never equal.',
    },
    {
      wrong: `
def checkout(user, cart):
    if bool(os.environ.get("NEW_CHECKOUT")):
        return new_checkout(user, cart)
    return old_checkout(user, cart)`,
      right: `
def checkout(user, cart):
    # False is the answer when flags cannot load
    use_new = flags.get("new-checkout", user, False)
    if use_new:
        return new_checkout(user, cart)
    return old_checkout(user, cart)`,
      why: 'Set `NEW_CHECKOUT=false` on the left and the new checkout stays on, because `bool("false")` is `True`. Even when read correctly, an environment variable needs a restart to change. A flag can be on for a few users first and off again in seconds. Delete the flag and the old code once everyone has the new one.',
    },
    {
      wrong: `
env = os.environ

url = env.get("API_URL", "http://localhost:3000")
retries = int(env.get("RETRIES", "0")) or 3`,
      right: `
DEFAULTS = {"RETRIES": "3"}
DEV = {"API_URL": "http://localhost:3000"}
PROD = {"API_URL": "https://api.shop.example"}
PER_ENV = {"development": DEV, "production": PROD}

env = os.environ
file = PER_ENV[env["APP_ENV"]]
raw = {**DEFAULTS, **file, **env}
retries = int(raw["RETRIES"])`,
      why: 'If `API_URL` is missing in production, the left version quietly calls localhost. It also turns `RETRIES=0` into 3, because `or` treats the number 0 as missing. Layers keep the zero and give each environment its own values. Check the result before you use it.',
    },
    {
      wrong: `
MAX_BYTES = 5_000_000


def check_file(data):
    if len(data) > MAX_BYTES:
        raise ValueError("File too large")`,
      right: `
limits = {"max_bytes": 5_000_000}


def keep_limits_fresh():
    while True:
        try:
            new = load_limits()
            if new["max_bytes"] > 0:
                limits.update(new)
        except Exception:
            logger.exception("limits not refreshed")
        time.sleep(60)


threading.Thread(
    target=keep_limits_fresh, daemon=True
).start()`,
      why: 'The right version picks up a new limit within about a minute, with no release. If the reload fails or returns nonsense, the last good value stays. `update` changes the dict that other files already imported. Assigning a new dict to `limits` would leave them holding the old one.',
    },
  ],

  quiz: [
    { q: 'The machine has `DEBUG=false`. What is `bool(os.environ["DEBUG"])`?', options: ['`False`', '`True`', 'It raises an error'], answer: 1, why: 'The value is the text `"false"`, and any text that is not empty is true. Compare it with the word: `== "true"`.' },
    { q: 'The default timeout is 5000, the production file says 10000, and the machine sets 2000. Which one does `{**defaults, **file, **env}` keep?', options: ['2000', '5000', '10000'], answer: 0, why: 'The machine is the last layer, so it replaces both of the others.' },
    { q: 'A required key is missing. When should you find out?', options: ['When a request first needs the key', 'In the weekly log review', 'When the app starts'], answer: 2, why: 'At startup, the old version is still serving people and the message can name the setting. Later, a customer finds it for you.' },
  ],
});
