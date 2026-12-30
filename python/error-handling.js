Guide.python('error-handling', {
  walk: {
    intro: 'A shop\'s web server asks the orders service for order `7401`, and that service is down. Follow the failure from the network to the page.',
    code: `
import logging

import httpx

logger = logging.getLogger(__name__)


class OrderNotFound(Exception):
    """The shop has no order with this id."""


def load_order(order_id):
    reply = httpx.get(f"{API}/orders/{order_id}", timeout=5)
    if reply.status_code == 404:
        raise OrderNotFound(order_id)
    reply.raise_for_status()
    return reply.json()


def show_order(order_id):
    try:
        order = load_order(order_id)
    except OrderNotFound:
        return page("We could not find that order.")
    except httpx.HTTPError:
        logger.exception("order %s did not load", order_id)
        return page("Orders are not loading.", retry=True)
    return page(order)`,
    steps: [
      { title: 'The request goes out', text: '`load_order` waits on the network. `timeout=5` gives up after 5 seconds of silence, so a service that answers in small pieces can take longer. From here on, anything can go wrong: no connection, a slow service, a bad reply.', lines: [13], state: [['Status', 'waiting'], ['Longest silence', '5 s']] },
      { title: 'The service answers 503', text: 'Every reply has a status number: 200 is fine, 404 means not found, and 500 or more means the service failed. `httpx.get` raises only when no reply arrives. A 503 is a reply, so nothing is raised yet, and `reply.json()` would treat the error body as an order.', lines: [13, 14], state: [['Status', '503', 'bad'], ['Raised', 'nothing yet', 'bad']] },
      { title: 'Turn it into an exception', text: '`raise_for_status` raises `HTTPStatusError`, which carries the reply. A missing order gets an exception of its own, because the page will treat it differently.', lines: [14, 15, 16], state: [['Raised', 'HTTPStatusError', 'bad'], ['Status', '503', 'bad']] },
      { title: 'Catch it where you can act', text: '`load_order` has no page to show, so it lets the exception pass. `show_order` builds the page, so it catches. It names the exceptions it expects: a bare `except` would hide your typos too.', lines: [23, 25], state: [['Caught in', 'show_order'], ['Caught as', 'httpx.HTTPError']] },
      { title: 'Record it for the team', text: '`logger.exception` writes the message and the full traceback. The customer never sees this line. It is what you will search for tomorrow.', lines: [26], state: [['Log level', 'error'], ['Has the id', 'yes', 'ok']] },
      { title: 'Tell the user what to do', text: 'A missing order and a broken service need different advice. Retrying can fix a 503, so offer it. Retrying will not fix a 404, so do not.', lines: [24, 27], state: [['Message', 'Orders are not loading.', 'person'], ['Retry button', 'shown', 'ok']] },
    ],
  },

  compare: [
    {
      wrong: `
def get_user(user_id):
    reply = httpx.get(f"{API}/users/{user_id}")
    return reply.json()`,
      right: `
def get_user(user_id):
    reply = httpx.get(f"{API}/users/{user_id}")
    reply.raise_for_status()
    return reply.json()`,
      why: 'On the left, a 500 comes back as if it were a user, and the crash happens later in code that did nothing wrong.',
    },
    { keep: 'This one is about what a React component draws while it waits. The rule for Python is the same: give failure its own result, so it never looks like "still loading".' },
    { keep: 'Error boundaries are a React feature. The nearest thing in Python is one handler around each request or job, so a single failure does not stop the whole program.' },
    {
      wrong: `
def send_with_retry(order):
    while True:
        try:
            return send(order)
        except Exception:
            pass  # keep trying`,
      right: `
def send_with_retry(order, tries=4):
    for n in range(1, tries + 1):
        try:
            return send(order, key=order.id)
        except TemporaryError:
            if n == tries:
                raise
            time.sleep(0.2 * 2 ** (n - 1))`,
      why: 'The loop on the left hammers a service that is already struggling, and never gives up. The right one retries only errors that can clear, waits longer each time, and sends a key so a repeat cannot create a second order.',
    },
    {
      wrong: `
if "@" not in email or age < 18:
    raise ValueError("Invalid input")`,
      right: `
errors = {}
if "@" not in email:
    errors["email"] = "Enter an email address."
if age < 18:
    errors["age"] = "You must be 18 or over."

if errors:
    raise ValidationError(errors)`,
      why: 'One vague error makes people guess. Collect every problem and name the field, so they can fix it all in one go.',
    },
  ],

  quiz: [
    { q: 'The service replies 500. What does `httpx.get` do?', options: ['Raises an exception', 'Returns a reply, and leaves the check to you', 'Tries again by itself'], answer: 1, why: 'It raises only when no reply arrives. Call `raise_for_status` to turn a bad status into an exception.' },
    { q: 'Which failure is worth retrying?', options: ['404, not found', '400, bad request', '503, service unavailable'], answer: 2, why: 'A 503 can clear in a moment. The other two will usually give the same answer every time.' },
    { q: 'What is wrong with a bare `except:`?', options: ['It also hides bugs such as a misspelled name', 'It is slower', 'It only works on network errors'], answer: 0, why: 'A bare `except` catches everything, even `NameError` and Ctrl+C. Name the exceptions you know how to handle.' },
  ],
});
