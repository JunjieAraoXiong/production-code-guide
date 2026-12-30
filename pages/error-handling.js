Guide.page({
  id: 'error-handling',
  idea: 'A failure should tell the user what to do next, and tell you what broke.',

  walk: {
    intro: 'An order page asks the server for order `7401`, and the server is down. Follow the failure from the network to the screen.',
    code: `
async function loadOrder(id) {
  const res = await fetch(\`/api/orders/\${id}\`);

  if (!res.ok) {
    throw new HttpError(res.status, { id });
  }
  return res.json();
}

async function showOrder(id) {
  try {
    render(await loadOrder(id));
  } catch (err) {
    logger.error('order load failed', { id, err });

    if (err.status === 404) {
      renderMessage('We could not find that order.');
    } else {
      renderMessage('Orders are not loading.', { retry: true });
    }
  }
}`,
    steps: [
      { title: 'The request goes out', text: 'The page calls `loadOrder`, which waits on the network. From here on, anything can go wrong: no connection, a slow server, a bad reply.', lines: [2], state: [['Status', 'waiting'], ['Screen', 'loading']] },
      { title: 'The server answers 503', text: '`fetch` only rejects when the network fails. A 503 still counts as an answer, so the code has to check `res.ok` itself. Skip this line and the error body gets treated as an order.', lines: [4], state: [['Status', '503', 'bad'], ['res.ok', 'false', 'bad']] },
      { title: 'Turn it into an error', text: 'Throw something that carries facts: the status and the order id. A bare "Something failed" would lose both by the time anyone reads it.', lines: [5], state: [['err.status', '503', 'bad'], ['err.id', '7401']] },
      { title: 'Catch it where you can act', text: '`loadOrder` has no screen, so it lets the error pass. `showOrder` owns the screen, so it is the right place to catch.', lines: [13], state: [['Caught in', 'showOrder'], ['Screen', 'loading']] },
      { title: 'Record it for the team', text: 'Log first, with the id and the original error. The user never sees this line. It is what you will search for tomorrow.', lines: [14], state: [['Log level', 'error'], ['Has the id', 'yes', 'ok']] },
      { title: 'Tell the user what to do', text: 'A missing order and a broken server need different advice. Retrying fixes a 503, so offer it. Retrying will never fix a 404, so do not.', lines: [16, 17, 18, 19, 20], state: [['Message', 'Orders are not loading.', 'person'], ['Retry button', 'shown', 'ok']] },
    ],
  },

  lab: {
    title: 'Break it and see',
    intro: 'Choose what goes wrong, then load the order. Turn retries off and on to see which failures they help with.',
    mount(root, ui) {
      const kinds = {
        blip: { label: 'Server is down for two tries', reply: (n) => (n <= 2 ? 503 : 200) },
        missing: { label: 'Order does not exist', reply: () => 404 },
        down: { label: 'Server stays down', reply: () => 503 },
        fine: { label: 'Nothing goes wrong', reply: () => 200 },
      };
      const kind = ui.select('What goes wrong', Object.entries(kinds).map(([k, v]) => [k, v.label]), 'blip');
      const retry = ui.toggle('Retry server errors, up to 4 tries', true);
      const flow = ui.flow(['Request', 'Check the reply', 'Handle it', 'Screen']);
      const out = ui.readings([['Tries', '0'], ['Time spent waiting', '0 ms'], ['User sees', 'nothing yet', 'quiet']]);
      const log = ui.log('Load the order to see each try.');

      async function run() {
        flow.reset();
        log.clear();
        out.set('User sees', 'Loading', 'quiet');
        out.set('Time spent waiting', '0 ms');
        const limit = retry.value ? 4 : 1;
        let waited = 0;
        let status = 0;
        for (let n = 1; n <= limit; n++) {
          flow.reset();
          flow.set(0, 'active');
          out.set('Tries', String(n));
          await ui.wait(350);
          status = kinds[kind.value].reply(n);
          flow.set(0, 'ok');
          flow.set(1, status === 200 ? 'ok' : 'bad');
          log.add(`try ${n}: ${status}`, status === 200 ? 'ok' : 'bad');
          await ui.wait(300);
          if (status === 200) break;
          if (status === 404) { log.add('404 will not change, so stop here'); break; }
          if (n < limit) {
            const pause = 200 * 2 ** (n - 1);
            waited += pause;
            flow.set(2, 'active');
            log.add(`wait ${pause} ms, then try again`);
            out.set('Time spent waiting', waited + ' ms');
            await ui.wait(pause);
          }
        }
        flow.set(2, 'ok');
        flow.set(3, status === 200 ? 'ok' : 'bad');
        const message = { 200: 'Order 7401', 404: 'We could not find that order.', 503: 'Orders are not loading. Try again.' }[status];
        out.set('User sees', message, status === 200 ? 'ok' : 'person');
      }

      root.append(ui.controls(kind.el, retry.el, ui.button('Load the order', run)), flow.el, out.el, log.el);
    },
  },

  compare: [
    {
      title: 'Checking the reply',
      wrong: `
const getUser = async (id) => {
  const res = await fetch('/api/users/' + id);
  return res.json();
};`,
      right: `
const getUser = async (id) => {
  const res = await fetch('/api/users/' + id);
  if (!res.ok) {
    throw new HttpError(res.status, { id });
  }
  return res.json();
};`,
      why: 'On the left, a 500 comes back as if it were a user, and the crash happens later in code that did nothing wrong.',
    },
    {
      title: 'Showing a failure',
      wrong: `
useEffect(() => {
  getUser(id).then(setUser);
}, [id]);

return user ? <Card user={user} /> : <Spinner />;`,
      right: `
useEffect(() => {
  setError(null);
  getUser(id).then(setUser).catch(setError);
}, [id]);

if (error) return <LoadFailed onRetry={reload} />;
return user ? <Card user={user} /> : <Spinner />;`,
      why: 'Without an error state, a failed request looks the same as a slow one. The spinner never stops.',
    },
    {
      title: 'Error boundaries',
      wrong: `
<App>
  <Header />
  <Chart data={data} />
  <Orders />
</App>`,
      right: `
<App>
  <Header />
  <ErrorBoundary fallback={<ChartUnavailable />}>
    <Chart data={data} />
  </ErrorBoundary>
  <Orders />
</App>`,
      why: 'If `Chart` throws while rendering, React removes the whole tree. A boundary keeps the damage to one box.',
    },
    {
      title: 'Retrying',
      wrong: `
while (true) {
  try {
    return await send(order);
  } catch {
    // keep trying
  }
}`,
      right: `
for (let n = 1; ; n++) {
  try {
    return await send(order, { key: order.id });
  } catch (err) {
    if (n === 4 || !err.canRetry) throw err;
    await sleep(200 * 2 ** (n - 1));
  }
}`,
      why: 'The loop on the left hammers a server that is already struggling, and never gives up. The right one waits longer each time, stops, and sends a key so a repeat cannot create a second order.',
    },
    {
      title: 'Validation errors',
      wrong: `
if (!email || !email.includes('@') || age < 18) {
  throw new Error('Invalid input');
}`,
      right: `
const errors = {};
if (!email.includes('@')) {
  errors.email = 'Enter an email address.';
}
if (age < 18) errors.age = 'You must be 18 or over.';

if (Object.keys(errors).length) {
  throw new ValidationError(errors);
}`,
      why: 'One vague error makes people guess. Collect every problem and name the field, so they can fix it all in one go.',
    },
  ],

  quiz: [
    { q: 'The server replies 500. What does `fetch` do?', options: ['Throws an error', 'Resolves, with `res.ok` set to false', 'Tries again by itself'], answer: 1, why: '`fetch` rejects only when no reply arrives. Any status code, even a 500, counts as a reply.' },
    { q: 'Which failure is worth retrying?', options: ['404, not found', '400, bad request', '503, service unavailable'], answer: 2, why: 'A 503 can clear in a moment. The other two will give the same answer every time.' },
    { q: 'Where should an error be caught?', options: ['In the function closest to the failure, always', 'Where the code can do something useful about it', 'Only at the very top of the app'], answer: 1, why: 'Catching too early hides the problem from code that could respond. Let it travel until someone can act.' },
  ],
});
