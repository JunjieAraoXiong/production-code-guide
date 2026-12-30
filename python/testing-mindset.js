Guide.python('testing-mindset', {
  walk: {
    intro: 'A password reset link works once, for one hour. Write code that is easy to test, then pin that rule down with `pytest`.',
    code: `
# reset_link.py
HOUR = timedelta(hours=1)


def link_status(link, now):
    if link["used_at"]:
        return "used"
    if now - link["sent_at"] >= HOUR:
        return "expired"
    return "valid"


# test_reset_link.py
SENT = datetime(2026, 3, 1, 9, 0, tzinfo=timezone.utc)


@pytest.fixture
def link():
    return {"sent_at": SENT, "used_at": None}


@pytest.mark.parametrize("minutes, status", [
    (10, "valid"),
    (59, "valid"),
    (60, "expired"),
])
def test_status_depends_on_age(link, minutes, status):
    now = SENT + timedelta(minutes=minutes)
    assert link_status(link, now) == status


def test_a_used_link_stays_used(link):
    link["used_at"] = SENT + timedelta(minutes=5)
    now = SENT + timedelta(minutes=10)
    assert link_status(link, now) == "used"`,
    steps: [
      { title: 'Pass the clock in', text: 'If the function called `datetime.now()` itself, a test would have to wait an hour or fake the clock. Taking `now` as an argument makes the answer depend only on what you pass.', lines: [5], state: [['Inputs', 'link, now'], ['Hidden inputs', 'none', 'ok']] },
      { title: 'Choose a fixed moment', text: 'The tests use one made-up start time and count minutes from there. They give the same result today, next year and on any machine. The time zone is written down, so your laptop\'s own zone does not matter.', lines: [14], state: [['Sent at', '09:00 UTC'], ['Depends on today', 'no', 'ok']] },
      { title: 'Let a fixture set things up', text: 'A test that names `link` as an argument gets one from this function. By default `pytest` runs it again for every test, so each gets a fresh link and no test can spoil the next.', lines: [17, 18, 19], state: [['Links made', '1 per test', 'ok'], ['Shared', 'no', 'ok']] },
      { title: 'Test both sides of the edge', text: '`parametrize` runs one test three times with different values. Rules break at their limits, so 59 and 60 minutes are worth more than ten times in the middle.', lines: [22, 23, 24, 25, 26, 27], state: [['59 minutes', 'valid', 'ok'], ['60 minutes', 'expired', 'ok']] },
      { title: 'Test the unhappy path', text: 'This link is only ten minutes old, but someone has used it. A second use must be refused, and that is easy to forget. Changing `link` here is safe, because the fixture made it for this test alone.', lines: [32, 33, 34, 35], state: [['Used at', '09:05'], ['Result', 'used', 'ok']] },
      { title: 'Check that the test can fail', text: 'Change `>=` to `>` and run it again. The case for 60 minutes goes red, so it is guarding something. A test you have never seen fail may not check anything.', lines: [8, 25], state: [['Expected', 'expired'], ['Received', 'valid', 'bad'], ['Tests failing', '1 of 4', 'bad']] },
    ],
  },

  labNote: 'The functions shown in this lab are JavaScript, but the lesson about what to test is the same in Python.',

  compare: [
    {
      wrong: `
member_rate = 0.1

def price_for(cents):
    return round(cents * (1 - member_rate))

def test_members_pay_less():
    global member_rate
    member_rate = 0.2  # leaks into the next test
    assert price_for(1000) == 800`,
      right: `
def price_for(cents, rate):
    return round(cents * (1 - rate))

def test_members_pay_less():
    assert price_for(1000, rate=0.2) == 800`,
      why: 'On the left, the answer depends on a variable that any test can change, so tests pass or fail depending on their order. On the right, everything that matters is in the call. If you cannot change the function, `monkeypatch.setattr` sets a value and puts the old one back after the test.',
    },
    {
      wrong: `
def test_loads_the_user():
    # Calls the real server
    user = get_user(1)
    assert user["name"] == "Ada"`,
      right: `
def test_reports_a_server_error(monkeypatch):
    def fake_get(url, **options):
        request = httpx.Request("GET", url)
        return httpx.Response(500, request=request)

    monkeypatch.setattr(httpx, "get", fake_get)

    with pytest.raises(httpx.HTTPStatusError):
        get_user(1)`,
      why: 'A real server makes tests slow, and they fail when the wifi does. `monkeypatch` swaps `httpx.get` for one test and puts it back afterwards, so you can ask for a 500 whenever you like. `pytest.raises` fails the test if no error comes.',
    },
    { keep: 'Hooks only run inside React, so they need `renderHook`. In Python you rarely need a helper like that: call the function, or create the object and call its method, then check the result.' },
    {
      title: 'Checking a page',
      wrong: `
def test_order_page():
    page = client.get("/orders/7401").text
    assert page == (
        '<div class="card"><p class="blue">'
        "Order 7401 is on its way</p></div>"
    )`,
      right: `
def test_order_page_says_it_is_on_its_way():
    reply = client.get("/orders/7401")
    assert reply.status_code == 200
    assert "Order 7401 is on its way" in reply.text`,
      why: 'Classes and tags change with every redesign, and the left test fails each time although the page still works. Check what the customer reads. `client` is a FastAPI `TestClient`, which calls your app without starting a server.',
    },
    { keep: 'Error boundaries are a React feature, so this test stays in React. The Python habit is the same: use `monkeypatch` to make a helper raise an error on purpose, then check what the caller returns.' },
  ],

  quiz: [
    { q: 'You rewrite a function. It gives the same results, but five tests fail. What is most likely wrong?', options: ['The rewrite', 'The version of `pytest`', 'The tests check how it works inside'], answer: 2, why: 'Tests tied to the inside of a function punish safe changes. After a while, people stop believing them.' },
    { q: 'Two tests use the same fixture, and the first one changes what it gets. What does the second test get?', options: ['A fresh one, because the fixture runs again', 'The changed one', 'An error'], answer: 0, why: 'A fixture runs once per test by default. If you give it `scope="module"`, tests share one object and can spoil it for each other.' },
    { q: 'Every line is covered by tests. What does that prove?', options: ['The code has no bugs', 'Each line ran during a test', 'Every rule is checked'], answer: 1, why: 'Coverage counts lines that ran. A test with no `assert` can cover everything and check nothing.' },
  ],
});
