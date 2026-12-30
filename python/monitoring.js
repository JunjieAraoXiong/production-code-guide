Guide.python('monitoring', {
  walk: {
    intro: 'At 14:02 the card provider slows down and some checkouts start to fail. Follow what each part of this FastAPI code records, and who finds out. The values are examples.',
    code: `
@app.post("/checkout", status_code=201)
async def checkout(cart: Cart):
    started = time.perf_counter()
    result = "failed"
    try:
        order = await pay_and_save(cart)
        result = "ok"
        return order
    except Exception:
        logger.exception("checkout failed for cart %s", cart.id)
        raise
    finally:
        took = time.perf_counter() - started
        metrics.record("checkout.seconds", took, result=result)


@app.get("/ready")
async def ready():
    try:
        async with asyncio.timeout(0.5):
            await db.ping()
    except Exception:
        return JSONResponse({"db": False}, status_code=503)
    return {"db": True}


# Rules for the alerting tool
CHECKOUT_FAILING = {
    "when": "over 5% of checkout.seconds has result=failed",
    "lasting": "5 minutes",
    "tell": "whoever is on call for payments",
    "first_step": "Open runbooks/checkout.md",
}`,
    steps: [
      { title: 'Start the clock', text: 'A customer presses Pay. Before any work begins, note the time. `perf_counter` only ever moves forward. `time.time()` can jump when the computer corrects its clock, so do not measure with it.', lines: [3], state: [['Timer', 'running'], ['Customer sees', 'Paying', 'person']] },
      { title: 'Record how it ended', text: 'A metric is a number your app reports so that a tool can chart it. `finally` runs on both paths, so every checkout is measured. That gives you how many checkouts there were, what share failed, and how long they took.', lines: [4, 7, 12, 13, 14], state: [['Failed', '9%', 'bad'], ['95% finish within', '4.2 s', 'bad']] },
      { title: 'Log it, then let it continue', text: 'The metric cannot say which checkouts failed. The log has the cart id and the traceback. `raise` then passes the error on, so the customer gets an error and not a false success. Leave card numbers out.', lines: [9, 10, 11], state: [['Cart in the log', 'c_51c', 'ok'], ['Reply', '500', 'bad']] },
      { title: 'Answer "can you take traffic?"', text: 'A load balancer shares visitors between your servers. It calls `/ready` every few seconds and sends no traffic to a server that says 503. `asyncio.timeout` gives up after half a second, so a stuck database cannot make the check stuck too.', lines: [17, 20, 21, 22, 23], state: [['Database', 'answers', 'ok'], ['/ready', '200', 'ok']] },
      { title: 'Notice what it cannot see', text: 'The database is fine, so `/ready` stays green while customers fail to pay. A health check only covers what it asks about. You also need to watch the thing customers came to do.', lines: [21, 29], state: [['/ready', '200', 'ok'], ['Checkouts failing', '9%', 'bad']] },
      { title: 'Tell one person what to do', text: 'The rule waits 5 minutes, so a short blip wakes nobody. When it does fire, it goes to someone who can act, and it says where to start.', lines: [28, 29, 30, 31, 32, 33], state: [['Alert at', '14:08'], ['Goes to', 'payments on call', 'person']] },
    ],
  },

  compare: [
    {
      wrong: `
def like(post_id):
    api.like(post_id)`,
      right: `
def like(post_id):
    try:
        api.like(post_id)
    except ApiError:
        metrics.increment("like", result="failed")
        logger.exception("like failed: %s", post_id)
        raise
    metrics.increment("like", result="ok")`,
      why: 'Two counts give you a failure rate, so a bad release shows up on a chart within minutes. Put the post id in the log only: a metric that has a separate series for every post gets slow and expensive.',
    },
    {
      wrong: `
def load_report():
    started = time.time()
    report = api.get("/report")
    print("took", time.time() - started)
    return report`,
      right: `
@contextmanager
def timed(name):
    started = time.perf_counter()
    result = "failed"
    try:
        yield
        result = "ok"
    finally:
        took = time.perf_counter() - started
        metrics.record(name, took, result=result)


def load_report():
    with timed("report.seconds"):
        return api.get("/report")`,
      why: 'If the request fails on the left, nothing is recorded, and those are often the slowest ones. On the right, `with timed(...)` records both endings, and you can reuse it anywhere. Look at the slowest 5% as well as the average, because an average can hide people who wait 4 seconds.',
    },
    {
      wrong: `
logger.warning(f"User {user.id} tried to open {page}")`,
      right: `
logger.warning("page access denied", extra={
    "request_id": request_id,
    "user_id": user.id,
    "role": user.role,
    "page": page,
})`,
      why: 'The message stays the same every time and the details have names, so you can count the denials for each `role`. Python\'s default format does not print `extra`, so set up a formatter that writes each line as JSON.',
    },
    {
      wrong: `
@app.get("/ready")
async def ready():
    await db.ping()
    return {"status": "healthy"}`,
      right: `
# Is the process alive? If not, restart it.
@app.get("/live")
async def live():
    return {"alive": True}


# Can it do its job? If not, send it no traffic.
@app.get("/ready")
async def ready():
    try:
        async with asyncio.timeout(0.5):
            await db.ping()
    except Exception:
        return JSONResponse({"db": False}, 503)
    return {"db": True}`,
      why: 'If the database hangs, so does the left check, when you need it most. The right one answers within about half a second. Keep the two questions apart, because restarting your servers will not repair a database.',
    },
    {
      title: 'Errors nobody sees',
      wrong: `
# If this fails, the error is never shown
pool.submit(send_receipt, order)`,
      right: `
def log_failure(job):
    if error := job.exception():
        logger.error("receipt failed", exc_info=error)


job = pool.submit(send_receipt, order)
job.add_done_callback(log_failure)`,
      why: 'A thread pool runs jobs in the background. If one fails, the pool keeps the error inside the job, and nobody hears about it unless you ask. The callback asks each time a job ends. `:=` stores the error and tests it in the same line.',
    },
  ],

  quiz: [
    { q: 'The health check is green, but customers cannot pay. What is the likely reason?', options: ['The health check must be broken', 'The customers are doing something wrong', 'The check never asks about the part that is failing'], answer: 2, why: 'A check covers only what it asks. Watch the share of checkouts that succeed as well.' },
    { q: 'Why measure a duration with `time.perf_counter()` and not `time.time()`?', options: ['It never jumps when the computer\'s clock is corrected', 'It gives today\'s date as well', 'It makes the code run faster'], answer: 0, why: '`time.time()` follows the computer\'s clock, which can be moved, even backwards. `perf_counter` has no date and is only good for differences, which is what you need.' },
    { q: 'A chart shows failures going up. Where do you look to find out why one order failed?', options: ['At a longer time range on the chart', 'In the logs, by its id', 'At the health check'], answer: 1, why: 'Metrics tell you how much and how often. Logs hold the details of a single request.' },
  ],
});
