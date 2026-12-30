Guide.python('security-basics', {
  walk: {
    intro: 'A stranger posts the comment `<img src=x onerror=steal()>`. There is no picture called x, so a browser that treats this as HTML fails to load it and runs `steal()` as if your own site had written it. Follow the comment from the request to another reader\'s screen.',
    code: `
@app.middleware("http")
async def only_our_scripts(request, call_next):
    nonce = secrets.token_urlsafe(16)
    request.state.nonce = nonce
    reply = await call_next(request)
    reply.headers["Content-Security-Policy"] = (
        f"script-src 'nonce-{nonce}' 'strict-dynamic'; "
        "object-src 'none'; base-uri 'none'"
    )
    return reply


@app.post("/comments", dependencies=[Depends(check_csrf)])
def add_comment(
    text: Annotated[str, Form()],
    user: Annotated[User, Depends(signed_in)],
):
    text = text.strip()
    if not 1 <= len(text) <= 2000:
        raise HTTPException(400, "Check the length.")
    with db:
        db.execute(
            "INSERT INTO comments (user_id, body) VALUES (?, ?)",
            (user.id, text),
        )


@app.get("/comments", response_class=HTMLResponse)
def show_comments():
    rows = db.execute("SELECT body FROM comments")
    return "".join(
        f"<p>{html.escape(body)}</p>" for (body,) in rows
    )`,
    steps: [
      { title: 'Find out who is asking', text: '`Annotated` gives the type, then tells FastAPI where the value comes from. Here `signed_in` reads the session cookie to find the user. `check_csrf` makes sure the request came from our own page, because browsers can attach cookies to requests that other sites start.', lines: [13, 16], state: [['Session', 'valid', 'ok'], ['From our page', 'yes', 'ok']] },
      { title: 'Check it on the server', text: 'The form may check the length too, but anyone can skip the form and send a request by hand. Only the check on the server counts.', lines: [18, 19, 20], state: [['Length', '27'], ['Accepted', 'yes', 'ok']] },
      { title: 'Keep values out of the SQL', text: 'The query has gaps, written `?`, and the values travel separately. Whatever the comment says, the database never reads it as part of the command. An f-string here would undo that.', lines: [22, 23, 24], state: [['Query', 'fixed', 'ok'], ['Values', 'sent apart', 'ok']] },
      { title: 'Trust the session, not the form', text: 'The author comes from the session. If it came from a form field, anyone could post as anyone.', lines: [24], state: [['user_id from', 'session', 'ok']] },
      { title: 'Show it as text', text: '`html.escape` turns `<` into `&lt;`, so the reader sees the characters `<img` and the browser makes no image. The comment was stored exactly as written. Escaping belongs here, where it is shown.', lines: [32], state: [['Reader sees', 'odd-looking text', 'person'], ['Code run', 'none', 'ok']] },
      { title: 'Plan for a mistake', text: 'One day someone will forget to escape. This header lets only scripts with this page load\'s random `nonce` run, so an injected `onerror` is refused. The last two rules block old plugins and stop a comment from redirecting your links. It is a second lock. The first still matters.', lines: [3, 6, 7, 8], state: [['Nonce', 'new per page'], ['Injected script', 'refused', 'ok']] },
    ],
  },

  compare: [
    {
      wrong: `
def comment_page(body):
    return HTMLResponse(f"<p>{body}</p>")`,
      right: `
# comment.html holds: <p>{{ body }}</p>
env = Environment(
    loader=FileSystemLoader("templates"),
    autoescape=True,
)


# Plain text: the template escapes it
def comment_page(body):
    page = env.get_template("comment.html")
    return HTMLResponse(page.render(body=body))


# Formatting needed: clean the HTML first
def rich_comment_page(body):
    clean = nh3.clean(
        body,
        tags={"b", "i", "em", "strong", "a"},
        attributes={"a": {"href"}},
    )
    return comment_page(Markup(clean))`,
      why: 'An f-string puts tags straight into the page. Jinja escapes every value, but only if you turn `autoescape` on: a plain `Environment()` leaves it off. Flask turns it on for `.html` files. When people need bold and links, a sanitiser such as `nh3` keeps the tags you list and removes the rest. Do not write your own.',
    },
    {
      wrong: `
session_id = f"{random.getrandbits(128):032x}"

reply.set_cookie("session", session_id)`,
      right: `
session_id = secrets.token_urlsafe(32)

reply.set_cookie(
    "session",
    session_id,
    httponly=True,
    secure=True,
    samesite="lax",
)`,
      why: '`random` is made for games and simulations. Someone who collects enough of its numbers can work out the next ones, and with them other people\'s sessions. `secrets` cannot be predicted. `httponly` stops scripts from reading the cookie, and `secure` keeps it on HTTPS. `samesite` helps against forged requests, but keep a CSRF token too.',
    },
    {
      wrong: `
def add_csp(reply):
    reply.headers["Content-Security-Policy"] = (
        "script-src 'self' 'unsafe-inline' "
        "https://cdn.example.com"
    )`,
      right: `
def add_csp(reply, nonce):
    reply.headers["Content-Security-Policy"] = (
        f"script-src 'nonce-{nonce}' "
        "'strict-dynamic'; "
        "object-src 'none'; base-uri 'none'"
    )


# for every page load
nonce = secrets.token_urlsafe(16)

# in the template:
# <script nonce="{{ nonce }}" src="/app.js"></script>`,
      why: '`unsafe-inline` lets injected scripts run, which defeats the point. Lists of trusted sites are often bypassed too, because one of them may serve a file an attacker can use. A random nonce marks only the scripts you wrote. Make it inside the request: a nonce at the top of the file stays the same until a restart, and anyone can copy it.',
    },
    {
      wrong: `
def find_user(db, name):
    return db.execute(
        f"SELECT * FROM users WHERE name = '{name}'"
    ).fetchone()`,
      right: `
def find_user(db, name):
    return db.execute(
        "SELECT * FROM users WHERE name = ?",
        (name,),
    ).fetchone()


url = "/search?" + urlencode({"q": name})`,
      why: 'On the left, a quote in `name` ends the string and the rest becomes SQL. A placeholder keeps the value apart from the command. The comma in `(name,)` matters, because without it Python passes a string, not a tuple. Placeholders cannot stand for table or column names, so pick those from a fixed list. `urlencode` does the same job for web addresses.',
    },
    {
      title: 'Sign-in and passwords',
      wrong: `
@app.post("/sign-in")
def sign_in(form: SignIn):
    try:
        user = find_user(form.email)
        digest = sha256(form.password.encode())
        if digest.hexdigest() != user.password_hash:
            raise ValueError("wrong password")
    except Exception as err:
        raise HTTPException(500, str(err))
    return start_session(user)`,
      right: `
# argon2-cffi. Sign-up stores hasher.hash(password)
hasher = PasswordHasher()
NOBODY = hasher.hash("no such account")


@app.post("/sign-in")
def sign_in(form: SignIn):
    user = find_user(form.email)  # None if unknown
    stored = user.password_hash if user else NOBODY
    try:
        hasher.verify(stored, form.password)
    except VerifyMismatchError:
        user = None
    if user is None:
        raise HTTPException(
            401, "Email or password is wrong."
        )
    return start_session(user)`,
      why: 'SHA-256 is built to be fast, so a stolen table can be guessed at billions of tries a second. Argon2 is slow on purpose and gives each password its own salt. Checking `NOBODY` makes an unknown email take as long as a wrong password. If something else breaks, FastAPI replies with a plain 500 and the details stay in your log.',
    },
  ],

  quiz: [
    { q: 'You need a token for a password reset link. What makes it?', options: ['`random.randint(100000, 999999)`', '`hashlib.md5(email.encode()).hexdigest()`', '`secrets.token_urlsafe(32)`'], answer: 2, why: '`secrets` cannot be predicted. The first can be guessed, and anyone who knows the email can compute the second.' },
    { q: 'A comment contains `<b>`. Your page only shows plain text. What do you do?', options: ['Escape it when you show it', 'Delete every `<` before saving', 'Reject the comment'], answer: 0, why: 'Escaping keeps the comment exactly as written and makes it harmless. Deleting characters damages honest comments such as "3 < 5".' },
    { q: 'Which query is safe when `name` comes from a stranger?', options: ['`db.execute(f"... WHERE name = \'{name}\'")`', '`db.execute("... WHERE name = ?", (name,))`', '`db.execute("... WHERE name = \'%s\'" % name)`'], answer: 1, why: 'Only the placeholder sends the value separately. The other two build one string, so a quote in the name changes the command.' },
  ],
});
