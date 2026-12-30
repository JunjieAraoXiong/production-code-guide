Guide.page({
  id: 'consistency',
  idea: 'When every file follows the same rules, knowing one file means knowing them all.',

  walk: {
    intro: 'You know the posts feature well. Today you have a bug in comments, a feature you have never opened. See how much you can predict before reading it.',
    code: `
// features/comments/services/commentService.js
import { api } from '@/shared/api';
import { MAX_PAGE_SIZE } from '@/shared/config';
import { toAppError } from '@/shared/errors';

import { toComment } from './toComment';

export async function getCommentsByPostId(postId) {
  try {
    const rows = await api.get(\`/posts/\${postId}/comments\`, {
      limit: MAX_PAGE_SIZE,
    });
    return rows.map(toComment);
  } catch (err) {
    throw toAppError('comments not loaded', { postId, err });
  }
}

export async function deleteCommentById(commentId) {
  try {
    await api.delete(\`/comments/\${commentId}\`);
  } catch (err) {
    throw toAppError('comment not deleted', { commentId, err });
  }
}`,
    steps: [
      { title: 'Guess where the file is', text: 'Posts keep their server calls in `features/posts/services/postService.js`. Swap the word and you have the path here. You opened the right file without a search.', lines: [1], state: [['Files opened', '1', 'ok'], ['Searches', '0', 'ok']] },
      { title: 'Skim the imports', text: 'Shared code comes first, then files from this folder, each group in alphabetical order. You can see what the file depends on at a glance.', lines: [2, 3, 4, 6], state: [['Shared', '3'], ['From this folder', '1']] },
      { title: 'Read the shape of a name', text: 'Capitals with underscores mean a fixed value. A small first letter and a verb mean a function. The shape tells you what a thing is before you know what it does.', lines: [3, 8, 11], state: [['MAX_PAGE_SIZE', 'fixed value'], ['getCommentsByPostId', 'function']] },
      { title: 'Guess the function name', text: 'Posts have `getPostsByUserId`, so comments have `getCommentsByPostId`. A search for `getComments` finds it, and finds every place that calls it.', lines: [8], state: [['Pattern', 'verb, thing, By, key'], ['Your guess', 'correct', 'ok']] },
      { title: 'Expect the same failure', text: 'Every service catches, adds the id, and throws the same kind of error. A screen that handles a failed post can handle a failed comment with the same code.', lines: [14, 15, 16], state: [['On failure', 'throws AppError'], ['Carries', 'postId, err']] },
      { title: 'Spot the odd one out', text: 'The second function has the same shape as the first. When everything matches, a missing `try` or a strange name stands out in review, and is probably a mistake.', lines: [19, 20, 21, 22, 23, 24, 25], state: [['New patterns to learn', '0', 'ok']] },
    ],
  },

  lab: {
    title: 'Search a codebase before and after one convention',
    intro: 'You are about to change how one job works, so you need every place that does it. Both sides hold the same code. Only the names differ. Search, then ignore upper and lower case, and see what each side still misses.',
    mount(root, ui) {
      // "@" marks the call that does the job. Lines without it do something else.
      const jobs = {
        load: {
          label: 'Load one user by id', name: ['get', 'user', 'by', 'id'],
          mixed: ['getUserById', 'get_user_by_id', 'fetchUser', 'getUserById', 'GetUserByID', 'loadUserData', 'userLookup'],
          lines: [
            ['routes/profile.js:12', 'const user = await @(id);'],
            ['routes/admin.js:40', 'const u = await @(params.id);'],
            ['jobs/email.js:8', 'const to = await @(order.userId);'],
            ['routes/users.js:5', 'const users = await listUsers();'],
            ['routes/invite.js:17', 'if (await @(invite.from)) {'],
            ['pages/Team.js:21', 'ids.map((id) => @(id))'],
            ['api/orders.js:33', 'const owner = await @(ownerId);'],
            ['pages/Header.js:9', 'setUserMenuOpen(true);'],
            ['jobs/cleanup.js:14', 'const old = await @(row.userId);'],
          ],
        },
        cancel: {
          label: 'Cancel an order', name: ['cancel', 'order'],
          mixed: ['cancelOrder', 'cancel_order', 'orderCancel', 'voidOrder', 'cancelOrder', 'CancelOrder'],
          lines: [
            ['routes/orders.js:51', 'await @(order.id);'],
            ['routes/admin.js:77', 'await @(params.orderId, admin);'],
            ['pages/Order.js:30', 'onClick={() => @(id)}'],
            ['pages/Order.js:44', 'const order = await getOrderById(id);'],
            ['jobs/expired.js:19', 'await @(order.id);'],
            ['jobs/fraud.js:26', 'if (score > 90) await @(id);'],
            ['api/support.js:12', 'return @(ticket.orderId);'],
          ],
        },
        date: {
          label: 'Show a date', name: ['format', 'date'],
          mixed: ['formatDate', 'format_date', 'dateToString', 'fmtDate', 'formatDate', 'prettyDate'],
          lines: [
            ['pages/Order.js:18', '<td>{@(order.createdAt)}</td>'],
            ['jobs/invoice.js:22', 'pdf.text(@(invoice.due));'],
            ['pages/Post.js:11', '<time>{@(post.date)}</time>'],
            ['jobs/email.js:31', 'const sent = @(new Date());'],
            ['pages/Profile.js:27', 'const joined = @(user.joined);'],
            ['api/export.js:9', 'const date = parseDate(row.date);'],
            ['api/export.js:15', 'row.push(@(date));'],
          ],
        },
      };
      const cap = (word) => word[0].toUpperCase() + word.slice(1);
      const styles = {
        camel: { label: 'camelCase', join: (words) => words[0] + words.slice(1).map(cap).join('') },
        snake: { label: 'snake_case', join: (words) => words.join('_') },
      };
      const job = ui.select('The job', Object.entries(jobs).map(([k, v]) => [k, v.label]), 'load', suggest);
      const style = ui.select('Team convention', Object.entries(styles).map(([k, v]) => [k, v.label]), 'camel', suggest);
      const query = ui.text('Search for', '', draw);
      const ignoreCase = ui.toggle('Ignore upper and lower case', false, draw);

      const sides = ['mixed', 'same'].map(() => ({
        out: ui.readings([['Found', '0'], ['Missed', '0'], ['Unrelated', '0']]),
        log: ui.log('This job has no code.'),
      }));
      const verdict = ui.readings();

      // The convention supplies the search term, because that is the name you would expect.
      function suggest() {
        query.value = styles[style.value].join(jobs[job.value].name);
        draw();
      }

      function search(side, nameAt) {
        const fold = (text) => (ignoreCase.value ? text.toLowerCase() : text);
        const term = fold(query.value.trim());
        const count = { found: 0, missed: 0, noise: 0 };
        let call = 0;
        side.log.clear();
        for (const [place, code] of jobs[job.value].lines) {
          const wanted = code.includes('@');
          const line = wanted ? code.replace('@', nameAt(call++)) : code;
          const hit = term !== '' && fold(line).includes(term);
          if (hit && wanted) count.found += 1;
          else if (hit) count.noise += 1;
          else if (wanted) count.missed += 1;
          const mark = hit ? (wanted ? 'found' : 'extra') : wanted ? 'MISSED' : 'other';
          side.log.add(`${mark}, ${place}: ${line}`, hit ? (wanted ? 'ok' : 'person') : wanted ? 'bad' : 'quiet');
        }
        side.log.el.scrollTop = 0;
        side.out.set('Found', `${count.found} of ${count.found + count.missed}`, count.missed ? 'bad' : 'ok');
        side.out.set('Missed', String(count.missed), count.missed ? 'bad' : 'ok');
        side.out.set('Unrelated', String(count.noise), count.noise ? 'person' : 'quiet');
        return count;
      }

      function draw() {
        const { name, mixed } = jobs[job.value];
        const agreed = styles[style.value].join(name);
        const before = search(sides[0], (i) => mixed[i]);
        search(sides[1], () => agreed);
        verdict.set('Names for this job, mixed', String(new Set(mixed).size));
        verdict.set('Names, one convention', '1');
        verdict.set('If you change only what you found', before.missed ? `${before.missed} mixed calls keep the old behaviour` : 'every mixed call is changed', before.missed ? 'bad' : 'ok');
      }

      root.append(
        ui.controls(job.el, style.el, query.el, ignoreCase.el),
        ui.split('Mixed names', ui.h('div', {}, sides[0].out.el, sides[0].log.el), 'One convention', ui.h('div', {}, sides[1].out.el, sides[1].log.el)),
        verdict.el);
      suggest();
    },
  },

  compare: [
    {
      title: 'Names',
      wrong: `
const user_name = 'Ana';
const UserAge = 25;
const MAX_retries = 3;

function Get_User(id) {}
function fetchuser(id) {}
const user_card = () => <Card />;`,
      right: `
const userName = 'Ana';
const userAge = 25;
const MAX_RETRIES = 3;

function getUserById(id) {}
function getUserByEmail(email) {}
const UserCard = () => <Card />;`,
      why: 'Each shape now has one meaning: `camelCase` for values and functions, `PascalCase` for components, capitals for fixed settings. For components it is also a rule: React treats a lower case tag as plain HTML, so `<user_card />` would not run your function.',
    },
    {
      title: 'Component shape',
      wrong: `
// UserPage.js: loads its own data
const [user, setUser] = useState(null);
useEffect(() => { load(id).then(setUser); }, [id]);

// TeamPage.js: uses a hook, ignores errors
const team = useTeam(id);

// OrderPage.js: a wrapper loads for it
return <OrderView order={props.order} />;`,
      right: `
// every page reads like this one
function TeamPage({ id }) {
  const { data: team, loading, error } = useTeam(id);

  if (loading) return <Spinner />;
  if (error) return <LoadFailed error={error} />;
  if (!team) return <NotFound />;

  return <TeamView team={team} />;
}`,
      why: 'With three patterns, a reader has to work out each page from scratch, and it is easy to miss that one of them never shows an error. With one pattern, a missing line is obvious.',
    },
    {
      title: 'Import order',
      wrong: `
import { useState } from 'react';
import { UserCard } from './UserCard';
import axios from 'axios';
import { formatDate } from '../../utils/date';
import { useEffect } from 'react';
import './styles.css';
import { API_URL } from '../config';`,
      right: `
import axios from 'axios';
import { useEffect, useState } from 'react';

import { API_URL } from '@/config';
import { formatDate } from '@/utils/date';

import { UserCard } from './UserCard';
import './styles.css';`,
      why: 'Packages, then your shared code, then this folder. The double import from `react` was hard to see on the left. Let a lint rule such as `import/order` sort them. Prettier alone leaves the order as it is.',
    },
    {
      title: 'Handling errors',
      wrong: `
async function getUsers() {
  try {
    return await api.get('/users');
  } catch (err) {
    console.log(err);
  }
}

async function getPosts() {
  return api.get('/posts');
}`,
      right: `
async function getUsers() {
  try {
    return await api.get('/users');
  } catch (err) {
    throw toAppError('users not loaded', { err });
  }
}

async function getPosts() {
  try {
    return await api.get('/posts');
  } catch (err) {
    throw toAppError('posts not loaded', { err });
  }
}`,
      why: 'On the left, a failed `getUsers` returns `undefined` and a failed `getPosts` throws, so every caller has to know which is which. Have `toAppError` build a real `Error`, because a plain object has no stack trace.',
    },
    {
      title: 'Folders',
      wrong: `
users/
  UserList.js
  api.js
posts/
  components/PostList.js
  services/postService.js
comments/
  index.js
  useComments.js`,
      right: `
features/
  users/
    components/UserList.js
    services/userService.js
  posts/
    components/PostList.js
    services/postService.js
  comments/
    components/CommentList.js
    services/commentService.js`,
      why: 'You can type the path to a file you have never seen. Leave out a folder a feature does not need. The rule is that a thing always goes in the same place, so empty folders add nothing.',
    },
  ],

  quiz: [
    { q: 'You join a project that uses `snake_case`. You prefer `camelCase`. What do you write?', options: ['`camelCase` in new files only', '`snake_case`, like the rest', '`camelCase`, and rename as you go'], answer: 1, why: 'A second style makes every search less reliable. If the team wants to switch, do it in one planned change.' },
    { q: 'Why did ignoring upper and lower case not fix the mixed codebase?', options: ['Some calls use different words', 'Search tools cannot ignore case', 'The files were in different folders'], answer: 0, why: 'It finds `GetUserByID`, but `fetchUser` and `loadUserData` share no spelling with your search.' },
    { q: 'What is the best way to keep spacing and quotes the same everywhere?', options: ['Point it out in code review', 'Write it in a guide and trust people', 'Let a formatter do it on every save'], answer: 2, why: 'A formatter never forgets and never argues. Reviews can then be about what the code does.' },
  ],
});
