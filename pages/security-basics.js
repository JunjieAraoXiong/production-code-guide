Guide.page({
  id: 'security-basics',
  idea: 'Keep what strangers send you as data, and never let it become code.',

  walk: {
    intro: 'A stranger posts the comment `<img src=x onerror=steal()>`. There is no picture called x, so a browser that treats this as HTML fails to load it and runs `steal()` as if your own site had written it. Follow the comment from the request to another reader\'s screen.',
    code: `
app.use((req, res, next) => {
  const nonce = randomBytes(16).toString('base64');
  res.locals.nonce = nonce;
  res.set('Content-Security-Policy', [
    \`script-src 'nonce-\${nonce}' 'strict-dynamic'\`,
    "object-src 'none'",
    "base-uri 'none'",
  ].join('; '));
  next();
});

app.post('/comments', signedIn, checkCsrf, async (req, res) => {
  const text = String(req.body.text ?? '').trim();
  if (!text || text.length > 2000) {
    return res.status(400).json({ error: 'Check the length.' });
  }
  await db.query(
    'INSERT INTO comments (user_id, body) VALUES ($1, $2)',
    [req.user.id, text],
  );
  res.status(201).end();
});

// In the browser
const Comment = ({ body }) => <p>{body}</p>;`,
    steps: [
      { title: 'Find out who is asking', text: '`signedIn` reads the session cookie. `checkCsrf` makes sure the request came from our own page, because browsers can attach cookies to requests that other sites start.', lines: [12], state: [['Session', 'valid', 'ok'], ['From our page', 'yes', 'ok']] },
      { title: 'Check it on the server', text: 'The form may check the length too, but anyone can skip the form and send a request by hand. Only the check on the server counts.', lines: [13, 14, 15, 16], state: [['Length', '27'], ['Accepted', 'yes', 'ok']] },
      { title: 'Keep values out of the SQL', text: 'The query has gaps, `$1` and `$2`, and the values travel separately. Whatever the comment says, the database never reads it as part of the command.', lines: [17, 18, 19, 20], state: [['Query', 'fixed', 'ok'], ['Values', 'sent apart', 'ok']] },
      { title: 'Trust the session, not the body', text: 'The author comes from the session. If it came from `req.body`, anyone could post as anyone.', lines: [19], state: [['user_id from', 'session', 'ok']] },
      { title: 'Show it as text', text: 'React escapes `{body}`, so the reader sees the characters `<img` and the browser makes no image. The comment was stored exactly as written. Escaping belongs here, where it is shown.', lines: [25], state: [['Reader sees', 'odd-looking text', 'person'], ['Code run', 'none', 'ok']] },
      { title: 'Plan for a mistake', text: 'One day someone will forget to escape. This header lets only scripts with this page load\'s random `nonce` run, so an injected `onerror` is refused. The last two rules block old plugins and stop a comment from redirecting your links. It is a second lock. The first still matters.', lines: [2, 5, 6, 7], state: [['Nonce', 'new per page'], ['Injected script', 'refused', 'ok']] },
    ],
  },

  lab: {
    title: 'Read it like a browser',
    intro: 'Write a comment, or pick one. The left side treats it as markup and the right side escapes it first. This is a small model of an HTML reader: everything stays text here, and nothing you type can run.',
    mount(root, ui) {
      const samples = {
        img: ['Image with a handler', 'Nice post <img src=x onerror=steal()>'],
        script: ['Script tag', 'Hello <script>steal()</script> there'],
        link: ['Link that runs code', '<a href="javascript:steal()">Free tickets</a>'],
        bold: ['Bold text', 'I <b>really</b> like this'],
        maths: ['No tags at all', 'Is 3 < 5 && 5 > 3?'],
      };
      const route = ui.select('How the comment reaches the page', [
        ['server', 'The server writes it into the HTML'],
        ['client', 'A script adds it later, as HTML'],
      ], 'server', draw);
      const box = ui.text('Comment', samples.img[1], draw);
      const pick = ui.select('Example comment', Object.entries(samples).map(([k, [name]]) => [k, name]), 'img', (k) => {
        box.value = samples[k][1];
        draw();
      });

      const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
      const PLAIN = Object.fromEntries(Object.entries(ESCAPES).map(([k, v]) => [v, k]));
      const escape = (s) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]);
      const decode = (s) => s.replace(/&(?:amp|lt|gt|quot|#39);/g, (c) => PLAIN[c]);

      function judgeTag(name, attrs) {
        for (const m of attrs.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g)) {
          const attr = m[1].toLowerCase();
          const value = decode((m[2] || '').replace(/^["']|["']$/g, ''));
          if (/^on[a-z]/.test(attr) && value) return { means: `<${name}> element whose ${attr} can run code`, runs: true };
          if (['href', 'src', 'action', 'formaction'].includes(attr) && /^javascript:/i.test(value.replace(/\s/g, ''))) {
            return { means: `<${name}> element with an address that runs code`, runs: true };
          }
        }
        if (['iframe', 'object', 'embed'].includes(name)) return { means: `<${name}> element that loads another page` };
        return { means: `Real <${name}> element` };
      }

      // Splits text the way an HTML reader would. Returns descriptions, never elements.
      function readAsHtml(src, how) {
        const pieces = [];
        let text = '';
        const flush = () => { if (text) pieces.push({ raw: text, means: 'Text', text: decode(text) }); text = ''; };
        let i = 0;
        while (i < src.length) {
          const rest = src.slice(i);
          const note = /^<!--[\s\S]*?(?:-->|$)/.exec(rest);
          const close = /^<\/([a-z][^\s/>]*)[^>]*>/i.exec(rest);
          const open = /^<([a-z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/i.exec(rest);
          let raw;
          if (note) {
            flush();
            raw = note[0];
            pieces.push({ raw, means: 'Hidden note, not shown' });
          } else if (close) {
            flush();
            raw = close[0];
            pieces.push({ raw, means: `End of <${close[1].toLowerCase()}>` });
          } else if (open && open[1].toLowerCase() === 'script') {
            flush();
            const end = /<\/script[^>]*>/i.exec(rest);
            raw = end ? rest.slice(0, end.index + end[0].length) : rest;
            const runs = Boolean(end) && how === 'server';
            pieces.push({ raw, runs, means: runs ? 'Script, runs at once' : end ? 'Script, but browsers skip scripts added this way' : 'Script with no end, does not run' });
          } else if (open) {
            flush();
            raw = open[0];
            pieces.push({ raw, ...judgeTag(open[1].toLowerCase(), open[2]) });
          } else if (/^<\/?[a-z]/i.test(rest)) {
            flush();
            raw = rest;
            pieces.push({ raw, means: 'Unfinished tag, swallows what follows it' });
          } else {
            raw = rest[0];
            text += raw;
          }
          i += raw.length;
        }
        flush();
        return pieces;
      }

      const makeSide = () => {
        const table = ui.table(['Sent', 'Read as']);
        const out = ui.readings();
        return { table, out, el: ui.h('div', {}, table.el, out.el) };
      };
      const raw = makeSide();
      const safe = makeSide();

      function fill(side, sent) {
        const pieces = readAsHtml(sent, route.value);
        side.table.rows(pieces.map((p) => [
          ui.h('code', {}, p.raw),
          ui.h('span', { class: p.runs ? 't-bad' : p.means === 'Text' ? 't-ok' : 't-person' }, p.means),
        ]));
        const running = pieces.filter((p) => p.runs).length;
        const shown = pieces.map((p) => p.text || '').join('');
        side.out.set('Pieces that can run code', String(running), running ? 'bad' : 'ok');
        side.out.set('Text the reader sees', shown || 'nothing', shown === box.value ? 'ok' : 'person');
      }

      function draw() {
        fill(raw, box.value);
        fill(safe, escape(box.value));
      }

      draw();
      root.append(ui.controls(box.el, pick.el, route.el), ui.split('Used as markup', raw.el, 'Escaped first', safe.el));
    },
  },

  compare: [
    {
      title: 'Showing a comment',
      wrong: `
const Comment = ({ html }) => (
  <div dangerouslySetInnerHTML={{ __html: html }} />
);`,
      right: `
// Plain text: let React escape it
const Comment = ({ text }) => <p>{text}</p>;

// Formatting needed: clean the HTML first
const RichComment = ({ html }) => {
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'a'],
    ALLOWED_ATTR: ['href'],
  });
  return <div dangerouslySetInnerHTML={{
    __html: clean,
  }} />;
};`,
      why: 'Escaping shows every tag as text, so use it by default. When people need bold and links, a sanitiser such as DOMPurify keeps the tags you list and removes the rest. Do not write your own.',
    },
    {
      title: 'Keeping a session',
      wrong: `
const { token } = await signIn(email, password);
localStorage.setItem('token', token);`,
      right: `
// On the server, after the password checks out
res.cookie('session', sessionId, {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
});`,
      why: 'Any script on the page can read `localStorage` and send the token away. Scripts cannot read an `httpOnly` cookie. Injected code can still act as the user while the page is open, so this limits the damage and does not fix XSS. `sameSite` helps against forged requests, but keep a CSRF token too.',
    },
    {
      title: 'Content Security Policy',
      wrong: `
Content-Security-Policy:
  script-src 'self' 'unsafe-inline'
    https://cdn.example.com`,
      right: `
Content-Security-Policy:
  script-src 'nonce-R4nd0m' 'strict-dynamic';
  object-src 'none';
  base-uri 'none'

<script nonce="R4nd0m" src="/app.js"></script>`,
      why: '`unsafe-inline` lets injected scripts run, which defeats the point. Lists of trusted sites are often bypassed too, because one of those sites may serve a file an attacker can use. A random nonce, new for every page load, marks only the scripts you wrote.',
    },
    {
      title: 'Building a query',
      wrong: `
const findUser = (name) =>
  db.query(
    \`SELECT * FROM users WHERE name = '\${name}'\`
  );`,
      right: `
const findUser = (name) =>
  db.query(
    'SELECT * FROM users WHERE name = $1',
    [name],
  );

const url = new URL('/search', location.origin);
url.searchParams.set('q', name);`,
      why: 'On the left, a quote in `name` ends the string and the rest becomes SQL. A placeholder keeps the value apart from the command. Placeholders cannot stand for table or column names, so pick those from a fixed list. `searchParams` does the same job for web addresses.',
    },
    {
      title: 'Sign-in errors',
      wrong: `
try {
  await signIn(email, password);
} catch (err) {
  res.status(500).json({
    error: err.message,
    stack: err.stack,
  });
}`,
      right: `
try {
  const user = await checkPassword(email, password);
  if (!user) {
    return res.status(401).json({
      error: 'Email or password is wrong.',
    });
  }
  await startSession(res, user);
  res.status(204).end();
} catch (err) {
  logger.error('sign-in broke', { err });
  res.status(500).json({
    error: 'Sign-in is not working. Try again soon.',
  });
}`,
      why: 'Raw errors tell attackers about your tables and files. Do not say whether the email or the password was wrong, and do not blame the password when the server is what broke. Never log the password itself.',
    },
  ],

  quiz: [
    { q: 'What does an `httpOnly` cookie protect you from?', options: ['All XSS attacks', 'Requests forged by other sites', 'A script reading the session id'], answer: 2, why: 'It stops the id from being stolen. An injected script can still send requests from the open page, and forged requests need a CSRF defence.' },
    { q: 'A comment contains `<b>`. Your page only shows plain text. What do you do?', options: ['Escape it when you show it', 'Delete every `<` before saving', 'Reject the comment'], answer: 0, why: 'Escaping keeps the comment exactly as written and makes it harmless. Deleting characters damages honest comments such as "3 < 5".' },
    { q: 'You add a strict CSP. Can you stop escaping?', options: ['Yes, scripts are blocked now', 'No, it is a backup for when escaping fails', 'Yes, if the nonce is random'], answer: 1, why: 'A policy limits scripts. Injected markup can still change the page or show a fake form, and older browsers may not enforce every rule.' },
  ],
});
