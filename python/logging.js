Guide.python('logging', {
  walk: {
    intro: 'A customer cannot check out, and support has only the reference number from the error page. Follow the code that lets you find that one checkout.',
    code: `
import logging
import time
import uuid
from contextvars import ContextVar

request_id = ContextVar("request_id", default="-")
logger = logging.getLogger(__name__)


class AddRequestId(logging.Filter):
    def filter(self, record):
        record.request_id = request_id.get()
        return True


@app.middleware("http")
async def name_request(request, call_next):
    request_id.set(str(uuid.uuid4()))
    return await call_next(request)


@app.post("/checkout")
async def checkout(order: Order):
    start = time.perf_counter()
    fields = {"order_id": order.id}
    logger.info("checkout started", extra=fields)
    try:
        await charge(order)
    except PaymentError as err:
        fields["ms"] = round((time.perf_counter() - start) * 1000)
        fields["reason"] = str(err)
        logger.error("checkout failed", extra=fields)
        body = {"error": "failed", "reference": request_id.get()}
        return JSONResponse(body, status_code=502)
    logger.info("checkout finished", extra=fields)
    return {"ok": True}`,
    steps: [
      { title: 'Give the request an id', text: 'Middleware is code that wraps every request. This one makes a random id, then `call_next` runs your route. `await` lets other requests run while this one waits, so a plain global would be overwritten. A `ContextVar` keeps a separate value for each request.', lines: [6, 16, 17, 18, 19], state: [['request_id', '7c1a…']] },
      { title: 'Add the id to every line', text: 'A logging filter can change a record as well as drop it. This one adds the id and returns `True` to keep the line. It is attached to the log handler at startup, so nobody has to remember it.', lines: [10, 11, 12, 13], state: [['Added to each line', 'request_id', 'ok']] },
      { title: 'Log the start as data', text: 'The message stays the same every time, and the details go in `extra`. You can then count all "checkout started" lines, or ask for one `order_id`.', lines: [25, 26], state: [['level', 'INFO'], ['msg', 'checkout started'], ['order_id', '1042']] },
      { title: 'The payment fails', text: '`charge` raises after five seconds. The "finished" line is never written. A start with no finish is already a clue.', lines: [28], state: [['charge', 'raised', 'bad'], ['Time so far', '5003 ms', 'bad']] },
      { title: 'Log the failure once', text: 'Level `ERROR` means someone should look at it. The fields answer the first three questions: which order, how long, and why. The card number is not here, and must not be.', lines: [30, 31, 32], state: [['level', 'ERROR', 'bad'], ['reason', 'provider timeout', 'bad'], ['Card number', 'not logged', 'ok']] },
      { title: 'Give the customer the id', text: 'The error page shows the id as a reference. The customer reads it to support, you search for it, and you get this request and no other.', lines: [33, 34], state: [['Customer sees', 'Reference 7c1a…', 'person'], ['Search finds', '1 request', 'ok']] },
    ],
  },

  compare: [
    {
      wrong: `
def sign_in(email, password):
    print("sign in")
    print(email)
    user = check_password(email, password)
    print(user)
    return user`,
      right: `
def sign_in(email, password):
    try:
        user = check_password(email, password)
    except WrongPassword:
        logger.warning("sign in refused")
        raise
    fields = {"user_id": user.id}
    logger.info("signed in", extra=fields)
    return user`,
      why: 'The left version prints three loose lines, one with an email and one with the whole user. The right one writes a single line with an id. A wrong password is a `warning`, because it happens all day and nobody needs to be woken up.',
    },
    {
      wrong: `
print("order saved")
print("retrying: " + str(err))
logging.info("order paid")  # never appears`,
      right: `
# once, when the program starts
# the names every log record already has
USUAL = vars(logging.makeLogRecord({})).keys()


class JsonLines(logging.Formatter):
    def format(self, record):
        line = {
            "time": self.formatTime(record),
            "level": record.levelname,
            "msg": record.getMessage(),
        }
        for name, value in vars(record).items():
            if name not in USUAL:  # came from extra
                line[name] = value
        if record.exc_info:
            line["error"] = self.formatException(
                record.exc_info
            )
        return json.dumps(line, default=str)


handler = logging.StreamHandler()
handler.setFormatter(JsonLines())
handler.addFilter(AddRequestId())
logging.basicConfig(level="INFO", handlers=[handler])

# in every file
logger = logging.getLogger(__name__)
logger.info("order saved", extra={"order_id": 1042})`,
      why: 'A handler decides where lines go. A formatter decides how they look. This one writes the usual parts, then adds every name that is not in `USUAL`, because those came from `extra`. Out of the box, `logging` shows only warnings and above, so the last line on the left vanishes. Set the level and format once and every file follows. Put filters on the handler: a filter on one logger does not see lines from the loggers below it. `extra` cannot reuse built-in names, so `extra={"name": "Ana"}` raises `KeyError`.',
    },
    {
      wrong: `
current_id = None


@app.middleware("http")
async def name_request(request, call_next):
    global current_id
    current_id = str(uuid.uuid4())
    return await call_next(request)


@app.get("/users")
async def list_users():
    users = await db.get_users()
    logger.info("users loaded, id %s", current_id)
    return users`,
      right: `
request_id = ContextVar("request_id", default="-")


@app.middleware("http")
async def name_request(request, call_next):
    request_id.set(str(uuid.uuid4()))
    return await call_next(request)


@app.get("/users")
async def list_users():
    users = await db.get_users()
    # the AddRequestId filter adds request_id
    fields = {"count": len(users)}
    logger.info("users loaded", extra=fields)
    return users`,
      why: 'While the left version waits for the database, a second request replaces the global. Both lines then carry the second id. Each request has its own copy of a `ContextVar`. If you accept an id from another service, check its length and characters first, because a caller can put anything in a header.',
    },
    {
      wrong: `
def register(form):
    logger.info("registering", extra={"form": form})
    user = db.create_user(form)
    logger.info("user created: %s", user)
    return user`,
      right: `
def register(form):
    user = db.create_user(form)
    fields = {"user_id": user.id, "plan": user.plan}
    logger.info("user created", extra=fields)
    return user


# a second net, for the day someone forgets
SECRET = {"password", "card", "email", "token"}


def hide(value):
    if isinstance(value, dict):
        return {
            k: "[hidden]" if str(k).lower() in SECRET
            else hide(v)
            for k, v in value.items()
        }
    if isinstance(value, list):
        return [hide(v) for v in value]
    if isinstance(value, tuple):
        return tuple(hide(v) for v in value)
    return value


class Redact(logging.Filter):
    def filter(self, record):
        vars(record).update(hide(vars(record)))
        return True


handler.addFilter(Redact())`,
      why: 'Name the fields you want instead of removing the ones you fear. `hide` calls itself, so it also reaches a password inside a dict inside a list. It still misses a field called `card_number`, an object that prints its own password, and anything glued into the message with an f-string.',
    },
    {
      wrong: `
def process_order(order_id):
    order = get_order(order_id)
    payment = charge(order)
    return ship(order, payment)`,
      right: `
@contextmanager
def timed(step):
    start = time.perf_counter()
    ok = False
    try:
        yield
        ok = True
    finally:
        seconds = time.perf_counter() - start
        ms = round(seconds * 1000)
        bad = not ok or seconds > 1
        log = logger.warning if bad else logger.info
        log(step, extra={"ms": ms, "ok": ok})


def process_order(order_id):
    with timed("load order"):
        order = get_order(order_id)
    with timed("charge"):
        payment = charge(order)
    with timed("ship"):
        return ship(order, payment)`,
      why: 'When an order takes nine seconds, the left version cannot say which step was slow. The `finally` block writes one line with the time, whether the step worked or not, and the exception still carries on to the caller.',
    },
  ],

  quiz: [
    { q: 'Which line is easiest to search later?', options: ['`logger.info(f"order {id} paid by {user}")`', '`logger.info("paid %s", order)`', '`logger.info("order paid", extra={"order_id": id})`'], answer: 2, why: 'The message is always the same and the detail has a name, so you can filter by it.' },
    { q: 'You call `logging.info("started")` in a new script and see nothing. Why?', options: ['The default level is `WARNING`', '`info` only writes to a file', 'You need `print` as well'], answer: 0, why: 'Until you set a level, `logging` drops everything below `WARNING`. Call `logging.basicConfig(level="INFO")` once at the start.' },
    { q: 'You redact the field named `password`. What can still leak?', options: ['Nothing, the password is gone', 'A password inside the text of a message', 'Only the user id'], answer: 1, why: 'Redaction works on field names. Text glued into a message has no name, so it goes straight through.' },
  ],
});
