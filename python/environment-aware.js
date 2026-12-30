Guide.python('environment-aware', {
  labNote: 'The simulator writes log levels in lower case. The Python code above accepts only `DEBUG`, `INFO` or `ERROR`.',

  walk: {
    intro: 'The same server starts on your laptop, on staging and in production. Only the environment variables differ. Follow what happens when you start it on your laptop.',
    code: `
class Settings(BaseModel, hide_input_in_errors=True):
    APP_ENV: str = "unknown"
    DATABASE_URL: str
    EMAIL_MODE: Literal["log", "test-inbox", "send"]
    LOG_LEVEL: Literal["DEBUG", "INFO", "ERROR"]


settings = Settings.model_validate(dict(os.environ))

logging.basicConfig(level=settings.LOG_LEVEL)
db = connect(settings.DATABASE_URL)


def hold(mail):
    logger.info("mail %s not sent", mail.id)


def send_to_team(mail):
    smtp.send(mail, to=TEAM_INBOX)


def send_to_customer(mail):
    smtp.send(mail, to=mail.customer_email)


senders = {
    "log": hold,
    "test-inbox": send_to_team,
    "send": send_to_customer,
}
send_mail = senders[settings.EMAIL_MODE]

if settings.APP_ENV == "development":
    app.include_router(debug_routes, prefix="/debug")`,
    steps: [
      { title: 'List what the app needs', text: 'Four settings change between machines, and this is the full list. Copy the names into `.env.example` so a new teammate knows what to fill in. Never commit the real `.env` file.', lines: [1, 2, 3, 4, 5], state: [['APP_ENV', 'development'], ['EMAIL_MODE', 'log'], ['LOG_LEVEL', 'DEBUG']] },
      { title: 'Check before anything starts', text: 'This line reads the environment once. If one of the last three settings is missing, or has a value that is not allowed, `pydantic` names every problem and the app stops. `hide_input_in_errors` keeps passwords out of that message.', lines: [1, 8], state: [['Problems found', '0', 'ok'], ['App', 'starts', 'ok']] },
      { title: 'Use one line everywhere', text: 'From here on, code uses `settings` and never `os.environ`. The log level and the database address differ on each machine, and these two lines stay the same.', lines: [10, 11], state: [['Your laptop', 'localhost/shop'], ['Production', 'prod-db/shop']] },
      { title: 'Choose what an email does', text: '`senders` is a dict of functions. Line 31 picks one by the word in `EMAIL_MODE`, without calling it yet. Your laptop gets `hold`, which only logs. Staging sends to a team inbox, so you can look at the real thing. Only production writes to customers.', lines: [14, 15, 27, 28, 29, 31], state: [['Email sent', 'no', 'ok'], ['Customer sees', 'nothing', 'person']] },
      { title: 'Keep debug pages at home', text: 'The debug pages show internal data. Ask "is this development?" and not "is this production?". Then staging, and any environment you add later, stays closed unless you decide otherwise.', lines: [33, 34], state: [['/debug on your laptop', 'open', 'ok'], ['/debug elsewhere', '404', 'ok']] },
      { title: 'Make a missing name safe', text: 'Someone sets up a server and forgets `APP_ENV`. It becomes `unknown`, which is not `development`, so the debug pages stay closed. If the default were `development`, one forgotten line would open them to everyone.', lines: [2, 33], state: [['APP_ENV', 'unknown'], ['/debug', '404', 'ok']] },
    ],
  },

  compare: [
    {
      wrong: `
API_URL = "https://staging-api.example.com"`,
      right: `
# Each machine sets its own API_URL.
# A missing one stops the app here, at startup.
API_URL = os.environ["API_URL"]`,
      why: 'The left version will send customers to staging one day. Square brackets raise `KeyError: \'API_URL\'` at once if it is missing. `os.environ.get("API_URL")` would give you `None`, and the app would fail later, in a place that does not name the setting.',
    },
    {
      wrong: `
# Runs on every machine, with real addresses
mailer = MailClient(os.environ["MAIL_KEY"])


def send_receipt(order):
    mailer.send(order.email, receipt(order))`,
      right: `
class HeldMail:
    def send(self, to, text):
        logger.info("mail held")


if os.environ.get("EMAIL_MODE") == "send":
    mailer = MailClient(os.environ["MAIL_KEY"])
else:
    mailer = HeldMail()


def send_receipt(order):
    mailer.send(order.email, receipt(order))`,
      why: '`HeldMail` is a fake with the same `send` method, so the rest of the code cannot tell the difference. Real email needs the exact word `send`. Anything else, including a missing setting, falls on the safe side. Treat card payments and text messages the same way.',
    },
    {
      wrong: `
# Visitors see your code when a page crashes
app = FastAPI(debug=True)`,
      right: `
is_dev = os.environ.get("APP_ENV") == "development"

app = FastAPI(debug=is_dev)`,
      why: 'With `debug=True`, a crash sends the full traceback to the browser, with file paths and lines of your code. That helps on your laptop and helps an attacker in production. On the right, only the exact word `development` turns it on.',
    },
    {
      wrong: `
# Goes live for everyone the moment you deploy
def checkout_page(user):
    return new_checkout(user)`,
      right: `
def checkout_page(user):
    if flags.is_on("new-checkout", user.id):
        return new_checkout(user)
    return old_checkout(user)


# Delete the flag and old_checkout once it is at 100%`,
      why: 'You can deploy on Monday, turn it on for 1% on Tuesday, and turn it off in seconds if it breaks. Plan to remove the flag, or you will maintain both checkouts forever.',
    },
    {
      wrong: `
print("order state", order)`,
      right: `
level = os.environ.get("LOG_LEVEL", "INFO")
logging.basicConfig(level=level)
logger = logging.getLogger("shop")

logger.debug("order %s: %s", order.id, order.state)
logger.info("order %s placed", order.id)`,
      why: 'With the level set to `INFO`, production skips the debug line and keeps the one you need. When you are chasing a bug, change the setting and leave the code alone.',
    },
  ],

  quiz: [
    { q: 'A required setting is missing. When should the app fail?', options: ['The first time the setting is used', 'At startup, before it takes traffic', 'Never, it should guess a value'], answer: 1, why: 'At startup, the person who deployed is still watching and customers still have the old version. A guess can be worse than a crash.' },
    { q: 'Which check keeps debug pages safest?', options: ['`settings.APP_ENV == "development"`', '`settings.APP_ENV != "production"`', '`not settings.APP_ENV`'], answer: 0, why: 'It opens the pages in one known place. The second opens them on staging and on a server with a misspelled name. The third opens them where the name is empty.' },
    { q: 'Nobody set `EMAIL_MODE` on a new server. Which default is safest?', options: ['`send`, so no customer misses an email', 'Whatever the last server used', 'One that holds the email and logs a line'], answer: 2, why: 'A held email can be sent later. An email to the wrong people cannot be taken back. A default should do the least harm.' },
  ],
});
