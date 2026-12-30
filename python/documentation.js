Guide.python('documentation', {
  walk: {
    intro: 'A new teammate opens this file next year to change how refunds work. You are not there to ask. Follow what each piece of writing tells them.',
    code: `
class Refund(BaseModel):
    request_id: UUID = Field(description="Same id means a retry")
    order_id: str
    amount_cents: int = Field(gt=0)


def refund_order(refund: Refund) -> str:
    """Refund part or all of a paid order.

    Returns the bank's id for the refund.
    Raises RefundTooLate over 90 days after payment.
    """
    order = orders.get(refund.order_id)

    # Our bank refuses refunds after 90 days, but its error only
    # says "declined". Stop here so support can see the reason.
    if days_since(order.paid_at) > 90:
        raise RefundTooLate(refund.order_id)

    # The bank can time out after it has paid. Without this key,
    # a retry pays the customer twice. See docs/decisions/012.md
    result = bank.refund(
        order.id,
        refund.amount_cents,
        idempotency_key=str(refund.request_id),
    )
    return result.id`,
    steps: [
      { title: 'Names answer first', text: '`refund_order` says what it does, and `amount_cents` says which unit. Neither needs a comment. Try a better name before you write a sentence, because names travel to every place the code is used.', lines: [4, 7], state: [['Unit', 'cents'], ['Comments needed', '0', 'ok']] },
      { title: 'The model is the contract', text: 'This `pydantic` model lists what a refund must contain, and checks it each time one is created. A paragraph in a wiki can fall out of date. A model that runs cannot, because wrong data gets refused.', lines: [1, 2, 3, 4], state: [['amount_cents: 12.5', 'refused', 'bad'], ['amount_cents: 1250', 'accepted', 'ok']] },
      { title: 'Type hints say what fits', text: 'The hints show what goes in and what comes out, and your editor uses them as you type. Python does not check them when the program runs. A tool such as `mypy` does that before you ship.', lines: [7], state: [['Takes', 'Refund'], ['Returns', 'str']] },
      { title: 'Describe it for the caller', text: 'The text in triple quotes right under `def` is a docstring. Editors show it, and so does `help(refund_order)`. Say what the code would not: what the returned text is, and which error to expect.', lines: [8, 10, 11], state: [['Seen in', 'the editor', 'person'], ['Must handle', 'RefundTooLate']] },
      { title: 'Explain the odd rule', text: 'The code shows a limit of 90. It cannot show where 90 came from. With the reason written down, your teammate knows to ask the bank before they change it.', lines: [15, 16, 17], state: [['What', '90 days'], ['Why', 'the bank refuses', 'ok']] },
      { title: 'Warn whoever tidies up', text: 'This key looks like something you could delete, and every test might still pass. The comment says what happens if you do. The longer story is in a file next to the code, so the comment stays short.', lines: [20, 21, 25], state: [['Without the key', 'paid twice', 'bad'], ['With the key', 'paid once', 'ok']] },
    ],
  },

  labNote: 'The file in this lab is JavaScript, but you judge comments the same way in Python, where they start with `#`.',

  compare: [
    {
      wrong: `
# Keep orders where status is FINAL
result = [o for o in orders if o.status == "FINAL"]`,
      right: `
# Drafts have no tax yet, and the billing service
# rejects the whole batch if one is missing it.
billable = [o for o in orders if o.status == "FINAL"]`,
      why: 'The left comment repeats the line below it. The right one tells you what breaks if you remove the filter.',
    },
    {
      wrong: `
# run cleanup every day
d = 86400
while True:
    run()
    time.sleep(d)`,
      right: `
ONE_DAY = timedelta(days=1)

while True:
    delete_expired_sessions()
    time.sleep(ONE_DAY.total_seconds())`,
      why: 'Good names make the comment unnecessary. `timedelta(days=1)` says the length in words, so nobody has to work out what 86400 is, and the function name says what gets cleaned.',
    },
    {
      title: 'Function arguments',
      wrong: `
def export(r, t="csv", cb=None):
    ...`,
      right: `
def export_report(
    report: Report,
    file_type: Literal["csv", "pdf"] = "csv",
    on_done: Callable[[Path], None] | None = None,
) -> Path:
    """Write the report to a file and return its path.

    Calls on_done with that path once it is written.
    """
    ...`,
      why: 'The editor now lists the allowed values as you type, and `mypy` reports a call with `"xls"`. Python itself does not check hints while it runs, so data from outside still needs a check, such as a `pydantic` model.',
    },
    {
      wrong: `
copy = json.loads(json.dumps(draft))`,
      right: `
# deepcopy took twice as long on our largest drafts.
# This copy turns tuples into lists and number keys
# into text, and fails on dates. Drafts hold only
# lists, text and numbers, so it is safe here.
copy = json.loads(json.dumps(draft))`,
      why: 'The code is the same. The comment says why the usual tool was not used and what this one loses, so nobody copies it into a place where dates matter. In a test with 5,000 order lines, `deepcopy` took 13 ms and this took 5 ms. For most code, use `copy.deepcopy`.',
    },
    {
      wrong: `
@app.post("/users", status_code=201)
async def create_user(request: Request):
    return await db.users.create(await request.json())`,
      right: `
class NewUser(BaseModel):
    name: str = Field(description="Shown on orders")
    age: int = Field(ge=18, description="18 or over")
    newsletter: bool = False


@app.post("/users", status_code=201)
async def create_user(user: NewUser):
    return await db.users.create(user.model_dump())`,
      why: 'Callers of the left version have to guess what to send, and it saves whatever arrives. FastAPI uses the model to check each request, answers 422 when it does not fit, and builds a reference page at `/docs` with your descriptions.',
    },
  ],

  quiz: [
    { q: 'Which comment earns its place?', options: ['`# Add one to the page number`', '`# The API counts pages from 1, our list from 0`', '`# Page number code`'], answer: 1, why: 'It explains a mismatch that you cannot see in the line `page + 1`. The others tell you nothing new.' },
    { q: 'A function says `age: int`, and someone calls it with `"twelve"`. What does Python do when the program runs?', options: ['It raises an error at the call', 'It turns the text into a number', 'It runs the function with the text'], answer: 2, why: 'Type hints are documentation that tools can check before you run the code. A `pydantic` model checks the value while the program runs.' },
    { q: 'You change a function, and its docstring is now false. What do you do?', options: ['Fix it in the same change', 'Leave it, since the code is what runs', 'Open a ticket to update it later'], answer: 0, why: 'A false docstring is worse than none, because people believe it. You will never know the subject better than you do now.' },
  ],
});
