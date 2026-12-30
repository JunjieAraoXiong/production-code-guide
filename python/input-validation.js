Guide.python('input-validation', {
  walk: {
    intro: 'A restaurant takes bookings with FastAPI, and pydantic checks the data. This request did not come from the booking form: someone wrote it by hand and asked for `40` guests. Follow it through the server.',
    code: `
from datetime import date

from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field, field_validator

app = FastAPI()


class Booking(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    email: str = Field(pattern=r"^[^\\s@]+@[^\\s@]+$")
    guests: int = Field(ge=1, le=8)
    day: date

    @field_validator("day")
    @classmethod
    def not_in_the_past(cls, day):
        if day < date.today():
            raise ValueError("Choose a date from today on.")
        return day


@app.post("/api/bookings", status_code=201)
def create_booking(booking: Booking):
    bookings.add(booking)
    return {"ok": True}`,
    steps: [
      { title: 'Treat the request as a stranger', text: 'The form has a menu that stops at 8 guests. This request never saw it. The type `Booking` tells FastAPI to check the body against that class before your function runs.', lines: [24, 25], state: [['Sent from', 'a script'], ['guests', '"40"'], ['Checked so far', 'nothing', 'bad']] },
      { title: 'Clean, then check the format', text: 'pydantic drops the stray spaces first, so nobody is refused over a space. The pattern asks for something, an @, and something. Only sending a message proves that an address works.', lines: [10, 12], state: [['Sent', '" ana@mail.test "'], ['email', '"ana@mail.test"', 'ok']] },
      { title: 'Check the type, then the range', text: '`int` turns the text `"40"` into the number 40, and would refuse `"four"` or `4.5`. Then `ge` (at least) and `le` (at most) apply. The restaurant has no table for 40, so this field fails.', lines: [13], state: [['guests', '40'], ['Whole number', 'yes', 'ok'], ['1 to 8', 'no', 'bad']] },
      { title: 'Add the rules only you know', text: '`date` already refuses 31 February. That a booking cannot be in the past is your own rule, so you write a small function. The two `@` lines tell pydantic to run it on `day`, and you can ignore `cls`. Raise `ValueError` and pydantic reports it for you.', lines: [14, 16, 17, 18, 19, 20, 21], state: [['Real day', 'yes', 'ok'], ['Today or later', 'yes', 'ok']] },
      { title: 'Answer with every problem', text: 'All the fields are checked, then FastAPI answers 422, which means the content was not acceptable. The reply names each bad field. `create_booking` never ran.', lines: [25], state: [['Status', '422', 'bad'], ['Field', 'guests', 'person'], ['Stored', 'nothing', 'ok']] },
      { title: 'Store only what you checked', text: 'A good request gets here. `booking` holds the cleaned values and only the three fields you named. An extra field the sender slipped in, such as `is_paid`, is left out.', lines: [26, 27], state: [['With 4 guests', '201', 'ok'], ['Fields stored', 'email, guests, day', 'ok']] },
    ],
  },

  compare: [
    {
      wrong: `
@app.post("/accounts", status_code=201)
async def sign_up(request: Request):
    body = await request.json()
    accounts.create(body["email"], body["password"])`,
      right: `
class Account(BaseModel):
    email: str = Field(pattern=r"^[^\\s@]+@[^\\s@]+$")
    password: str = Field(min_length=12)


@app.post("/accounts", status_code=201)
def sign_up(account: Account):
    accounts.create(account.email, account.password)`,
      why: 'The left one accepts an empty password, and a missing email becomes a 500 error. On the right the rules sit in one class. For passwords, ask for length. Rules like "one capital and one digit" mostly produce `Password1`.',
    },
    {
      wrong: `
reply = httpx.get(f"{API}/tracks/{track_id}")
track = reply.json()

player.load(track["url"], track["seconds"])`,
      right: `
class Track(BaseModel):
    url: HttpUrl
    seconds: float = Field(gt=0)


reply = httpx.get(f"{API}/tracks/{track_id}")
reply.raise_for_status()

track = Track.model_validate(reply.json())
player.load(str(track.url), track.seconds)`,
      why: 'Say the service starts to send `null` for `seconds`. On the left, `None` goes into the player and you start hunting there. On the right the error names the field, on the line where the data came in.',
    },
    {
      wrong: `
@app.get("/invoices/{invoice_id}")
def show_invoice(invoice_id: str):
    return db.execute(
        "SELECT * FROM invoices"
        f" WHERE id = {invoice_id}").fetchone()


# /invoices/0 OR 1=1 shows somebody's invoice`,
      right: `
@app.get("/invoices/{invoice_id}")
def show_invoice(
    invoice_id: int, user=Depends(current_user)
):
    row = db.execute(
        "SELECT * FROM invoices"
        " WHERE id = ? AND owner_id = ?",
        (invoice_id, user.id)).fetchone()
    if row is None:
        raise HTTPException(404)
    return row`,
      why: 'People edit the address bar. With `int`, FastAPI refuses anything that is not a whole number, and `?` keeps the value apart from the SQL. A well-formed id is still only a request, so the query also checks who owns the invoice.',
    },
    {
      wrong: `
@app.post("/photos", status_code=201)
def add_photo(photo: UploadFile):
    path = PHOTOS / photo.filename
    path.write_bytes(photo.file.read())`,
      right: `
MAX_BYTES = 5_000_000


def image_type(data):
    if data.startswith(b"\\x89PNG\\r\\n\\x1a\\n"):
        return "png"
    if data.startswith(b"\\xff\\xd8\\xff"):
        return "jpg"
    return None


@app.post("/photos", status_code=201)
def add_photo(photo: UploadFile):
    data = photo.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Use 5 MB or less.")
    kind = image_type(data)
    if kind is None:
        raise HTTPException(415, "Use a PNG or JPG.")
    path = PHOTOS / f"{uuid4()}.{kind}"
    path.write_bytes(data)`,
      why: 'A plain function fits here, because the check is about bytes and not fields. The sender picks the file name, and `../app.py` would land outside the folder. Limit the size, look at the first bytes to catch a renamed file, and pick the name yourself. FastAPI has received the whole upload before this function runs, so set a size limit in the web server in front of it too.',
    },
    {
      wrong: `
@app.get("/reviews/{review_id}")
def show_review(review_id: int):
    review = find_review(review_id)
    return HTMLResponse(f"<p>{review.text}</p>")`,
      right: `
from html import escape


@app.get("/reviews/{review_id}")
def show_review(review_id: int):
    review = find_review(review_id)
    text = escape(review.text)
    return HTMLResponse(f"<p>{text}</p>")`,
      why: 'On the left, a review can carry a script that runs for every visitor. `escape` turns `<` into `&lt;`, so tags show up as text. Django and Flask templates do this for you. Keep the original in the database: someone may really want to write `a < b`.',
    },
  ],

  quiz: [
    { q: 'The form already refuses bad values. Why does the server check them again?', options: ['A request can be sent without the form', 'The form check is slower', 'Browsers sometimes forget to run code'], answer: 0, why: 'The form helps honest people fix mistakes quickly. It cannot stop anyone, because a request can come from a script, an old app or an edited page.' },
    { q: 'The only rule is `guests: int = Field(le=8)`. Someone sends `-3`. What happens?', options: ['It is refused, because guests cannot be negative', 'It passes, because nothing sets a lower limit', 'pydantic turns it into 0'], answer: 1, why: '-3 is a whole number and it is less than 8. pydantic checks only the rules you write, so add `ge=1`.' },
    { q: 'An upload is named `cat.png` and its content type says `image/png`. What do you know for sure?', options: ['It is a PNG image', 'It is an image of some kind', 'Nothing about what is inside'], answer: 2, why: 'The sender writes both of those, and can write anything there. Read the first bytes on the server.' },
  ],

  labNote: 'The simulator answers a bad booking with status 400. FastAPI uses 422 for the same thing.',
});
