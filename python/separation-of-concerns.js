Guide.python('separation-of-concerns', {
  walk: {
    intro: 'A library\'s web service lists the books a member has out, with any late fee. Dune was due on `2027-03-01`, and today is `2027-03-04`. Follow one request through three small files.',
    code: `
# loans_db.py talks to the database
@dataclass
class Loan:
    title: str
    due: date


def fetch_loans(db, member_id):
    rows = db.execute(
        "SELECT book_title, due_on FROM loans"
        " WHERE member_id = ?", (member_id,))
    return [Loan(title=row["book_title"],
                 due=date.fromisoformat(row["due_on"]))
            for row in rows]


# fees.py makes decisions, in cents
def late_fee(due, today):
    days_late = max((today - due).days, 0)
    return min(days_late * 25, 1000)


# routes.py answers web requests
@app.get("/members/{member_id}/loans")
def list_loans(member_id: int, db=Depends(open_db)):
    today = date.today()
    return [
        {"title": loan.title,
         "fee_cents": late_fee(loan.due, today)}
        for loan in fetch_loans(db, member_id)
    ]`,
    steps: [
      { title: 'A request reaches the route', text: 'FastAPI is a library for web services. The `@app.get` line makes `list_loans` a route: FastAPI calls it when someone asks for that address. `Depends(open_db)` hands it an open database, so the route does not need to know where that database lives.', lines: [24, 25], state: [['Layer', 'route'], ['Asked for', '/members/12/loans', 'person'], ['member_id', '12']] },
      { title: 'The route asks for loans', text: 'One call, in plain words. There is no SQL here, so nothing in the route changes if the loans move to another table or another service.', lines: [30], state: [['Layer', 'route'], ['Calls', 'fetch_loans']] },
      { title: 'The data layer reads the rows', text: 'Only this file knows the table and its column names. It turns `book_title` into `title`, and the text `2027-03-01` into a real date. If a column is renamed, you fix it here.', lines: [9, 10, 11, 12, 13, 14], state: [['Layer', 'data'], ['Column', 'book_title'], ['App gets', 'title', 'ok']] },
      { title: 'A rule works out the fee', text: '`late_fee` is a plain function: 25 cents a day, never below zero, never above $10. It is given today\'s date instead of looking it up, so a test can pick any day.', lines: [18, 19, 20], state: [['Layer', 'rules'], ['days_late', '3'], ['Fee', '75 cents']] },
      { title: 'The route builds the reply', text: 'Now the route has everything it needs. It picks the names the reader of the reply will see, and FastAPI turns the list into JSON.', lines: [27, 28, 29, 30, 31], state: [['Layer', 'route'], ['title', 'Dune', 'person'], ['fee_cents', '75', 'person']] },
      { title: 'Each part can be tested alone', text: 'Test the fee by calling `late_fee` with two dates. Test `fetch_loans` with a small temporary database. Neither test has to start a web server.', lines: [8, 18], state: [['Fee test needs', 'two dates', 'ok'], ['Data test needs', 'a database', 'ok']] },
    ],
  },

  compare: [
    {
      wrong: `
@app.get("/people/{person_id}")
def profile(person_id: int):
    reply = httpx.get(f"{PEOPLE_API}/{person_id}")
    raw = reply.json()
    return page("profile.html",
                name=raw["first_name"])`,
      right: `
# people_api.py
def get_person(person_id):
    reply = httpx.get(f"{PEOPLE_API}/{person_id}")
    reply.raise_for_status()
    raw = reply.json()
    return Person(
        id=raw["id"], name=raw["first_name"])


# routes.py
@app.get("/people/{person_id}")
def profile(person_id: int):
    person = get_person(person_id)
    return page("profile.html", name=person.name)`,
      why: 'On the left, the address, the other service\'s field name and the page are tied together. On the right, each can change alone, and the status check has an obvious place to live.',
    },
    {
      wrong: `
@app.post("/sign-up")
def sign_up(form: SignUpForm):
    if "@" not in form.email:
        raise HTTPException(
            422, "Enter an email address.")
    accounts.create(form.email)`,
      right: `
# rules.py
def email_problem(email):
    if "@" not in email:
        return "Enter an email address."
    return None


# routes.py
@app.post("/sign-up")
def sign_up(form: SignUpForm):
    problem = email_problem(form.email)
    if problem:
        raise HTTPException(422, problem)
    accounts.create(form.email)`,
      why: 'The rule on the left can only be tested by sending a web request. Pulled out, it is one function call, and a script that imports 500 members can use it too.',
    },
    {
      title: 'Reshaping database rows',
      wrong: `
def seat_lines(rows):
    lines = []
    for r in rows:
        left = r["seats_total"] - r["seats_sold"]
        price = f"\${r['price_cents'] / 100:.2f}"
        lines.append(
            f"{price} Available" if left > 0
            else f"{price} Sold out")
    return lines`,
      right: `
# seats_db.py
def to_seat(row):
    return Seat(
        price_cents=row["price_cents"],
        is_available=(
            row["seats_total"] > row["seats_sold"]),
    )


# seats_page.py
def seat_line(seat):
    price = dollars(seat.price_cents)
    if seat.is_available:
        return f"{price} Available"
    return f"{price} Sold out"`,
      why: 'Translate each row once, where it arrives. Every page, email and report then reads `is_available` instead of repeating the subtraction and hoping it matches.',
    },
    { keep: 'Effects belong to React. The closest Python habit is one function per background job: polling the scores, reading the chat and counting visits each get their own, so one can change or fail without the others.' },
    {
      wrong: `
def basket_email(items):
    goods = sum(
        item.cents * item.count for item in items)
    post = 0 if goods >= 4000 else 350
    return f"Total: \${(goods + post) / 100:.2f}"`,
      right: `
# basket_rules.py
def basket_total(items):
    goods = sum(
        item.cents * item.count for item in items)
    post = 0 if goods >= 4000 else 350
    return goods + post


# emails.py
def basket_email(items):
    return f"Total: {dollars(basket_total(items))}"`,
      why: 'The question "is postage free at exactly $40?" now has one answer, in one function you can test. On the left, the checkout and the invoice would each need their own copy.',
    },
  ],

  quiz: [
    { q: 'The column `book_title` is renamed to `title`. In the layered service, which part should change?', options: ['The function that reads the database', 'Every route that shows a title', 'The late fee rule'], answer: 0, why: 'The data layer turns column names into your own names. Everything after it only ever sees `loan.title`.' },
    { q: 'What is the clearest sign that a rule belongs outside a route?', options: ['The route has more than 30 lines', 'The rule uses a number', 'You cannot test the rule without sending a web request'], answer: 2, why: 'If testing a sum means starting a web service, the sum is in the wrong place. Length is only a hint.' },
    { q: 'You add the author to the reply. How many parts change in the layered service?', options: ['Always exactly one', 'Usually two: the data function and the route', 'None, FastAPI finds it'], answer: 1, why: 'A new field crosses layers, so it touches more than one. Layers pay off when a change belongs to a single layer, or when many routes share it.' },
  ],

  labNote: 'The files in the simulator are JavaScript: read `api/loans.js` as your data module, `rules/fees.js` as your rules module, and each screen as a route.',
});
