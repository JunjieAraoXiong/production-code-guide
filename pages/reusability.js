Guide.page({
  id: 'reusability',
  idea: 'Write shared logic once, so one fix reaches every place that uses it.',

  walk: {
    intro: 'Two parts of an app each remember a setting after a reload. Instead of two copies of the same code, both use one hook. Someone chose text size `20` last week, and it is still saved in the browser.',
    code: `
function useSavedState(key, initial) {
  const [value, setValue] = useState(() => read(key, initial));

  useEffect(() => write(key, value), [key, value]);

  return [value, setValue];
}

function read(key, initial) {
  try {
    const saved = localStorage.getItem(key);
    return saved === null ? initial : JSON.parse(saved);
  } catch {
    return initial;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked. The app still works.
  }
}

function TextSize() {
  const [size, setSize] = useSavedState('text-size', 16);
  return <Stepper value={size} onChange={setSize} />;
}

function Sidebar() {
  const [open, setOpen] = useSavedState('sidebar', true);
  return <Panel open={open} onToggle={() => setOpen(!open)} />;
}`,
    steps: [
      { title: 'Spot what repeats', text: 'Both components read a saved value at the start and save it after each change. They would be the same lines twice, so the lines move into a hook.', lines: [27, 32], state: [['Components', '2'], ['Copies of the logic', '1', 'ok']] },
      { title: 'Turn differences into arguments', text: 'Only two things differ between them: the name to save under and the value to start with. Those become `key` and `initial`. Everything else stays inside.', lines: [1], state: [['key', 'text-size'], ['initial', '16']] },
      { title: 'Read the saved value once', text: '`useState` gets a function, so React calls `read` for the first render only. Storage holds text, and `JSON.parse` turns it back into a number.', lines: [2, 11, 12], state: [['In storage', '"20"'], ['value', '20', 'ok']] },
      { title: 'Handle bad data in one place', text: 'Saved text can be broken by an old version of the app. `JSON.parse` throws, and the reader gets the starting value. Every component that uses the hook now has this safety.', lines: [13, 14], state: [['In storage', '{oops', 'bad'], ['value', '16', 'ok']] },
      { title: 'Save after each change', text: 'The reader presses plus. React draws the new size, then the effect saves it. If storage is full, `write` ignores the error and the page keeps going.', lines: [4, 20], state: [['User presses', 'plus', 'person'], ['value', '21'], ['In storage', '"21"', 'ok']] },
      { title: 'Keep the outside familiar', text: 'The hook returns the same pair as `useState`. Anyone who knows `useState` can use it without reading the inside. That is what makes shared code pleasant to use.', lines: [6, 27], state: [['Returns', '[21, setValue]'], ['New to learn', '1 name', 'ok']] },
    ],
  },

  lab: {
    title: 'Fix the bug everywhere',
    intro: 'Five screens search the same books. A space after the word hides Dune itself, because no title contains `dune` and then a space except Dune Messiah. One app has five copies of the clean-up code, which people have edited over time. The other has one shared function. Search the code, fix what you find, and check which screens still fail.',
    mount(root, ui) {
      const books = ['Dune', 'Dune Messiah', 'Emma', 'Kindred', 'Middlemarch'];
      const copies = [
        ['Catalogue', 'const q = input.toLowerCase();', (text) => text.toLowerCase()],
        ['My loans', 'const q = input.toLowerCase();', (text) => text.toLowerCase()],
        ['Staff desk', 'const term = text.toLowerCase();', (text) => text.toLowerCase()],
        ['Kiosk', 'const q = input.toLocaleLowerCase();', (text) => text.toLocaleLowerCase()],
        ['Phone app', 'const needle = value.toUpperCase();', (text) => text.toUpperCase().toLowerCase()],
      ].map(([name, code, run]) => ({ name, code, run, fixed: false }));
      const shared = { code: 'const clean = (input) => input.toLowerCase();', run: (text) => text.toLowerCase(), fixed: false };
      const addTrim = (code) => code.replace(/\.(to\w+Case)/, '.trim().$1');

      const find = (typed, cleaner) => {
        const word = cleaner.run(cleaner.fixed ? typed.trim() : typed);
        return books.filter((book) => book.toLowerCase().includes(word)).length;
      };

      const typed = ui.text('A reader searches for', 'dune ', show);
      const needle = ui.text('You search the code for', 'input.toLowerCase()');
      const out = ui.readings([]);
      const table = ui.table(['Screen', 'Its own copy of the code', 'With its copy', 'With the shared function']);
      const log = ui.log('Fix the bug to see which files your search reached.');

      function show() {
        const good = find(typed.value, { ...shared, fixed: true });
        const cell = (count) => ui.h('span', { class: count === good ? 't-ok' : 't-bad' }, count ? `${count} found` : 'Nothing found');
        table.rows(copies.map((copy) => [
          copy.name,
          ui.h('code', {}, copy.code),
          cell(find(typed.value, copy)),
          cell(find(typed.value, shared)),
        ]));
        const left = copies.filter((copy) => !copy.fixed).length;
        const failing = (list) => list.filter((cleaner) => find(typed.value, cleaner) !== good).length;
        const viaShared = copies.map(() => shared);
        out.set('Copies still to fix', `${left} of ${copies.length}`, left ? 'bad' : 'ok');
        out.set('Shared functions still to fix', `${shared.fixed ? 0 : 1} of 1`, shared.fixed ? 'ok' : 'bad');
        out.set('Screens failing, copied', String(failing(copies)), failing(copies) ? 'bad' : 'ok');
        out.set('Screens failing, shared', String(failing(viaShared)), failing(viaShared) ? 'bad' : 'ok');
      }

      function fixCopies() {
        const text = needle.value;
        if (!text.trim()) { log.add('Type some code to search for first.', 'person'); return; }
        const hits = copies.filter((copy) => copy.code.includes(text));
        const fresh = hits.filter((copy) => !copy.fixed);
        fresh.forEach((copy) => { copy.fixed = true; copy.code = addTrim(copy.code); });
        const files = (n) => `${n} ${n === 1 ? 'file' : 'files'}`;
        log.add(`Search "${text}": ${files(hits.length)} found, ${files(fresh.length)} fixed.`, fresh.length ? 'ok' : 'bad');
        const left = copies.filter((copy) => !copy.fixed).length;
        log.add(left ? `Copies the search never showed you: ${left}. Try a shorter search.` : 'Every copy is fixed at last.', left ? 'bad' : 'ok');
        show();
      }

      function fixShared() {
        if (shared.fixed) { log.add('The shared function is already fixed.', 'quiet'); return; }
        shared.fixed = true;
        shared.code = addTrim(shared.code);
        log.add(`Shared function: 1 edit, ${copies.length} screens fixed.`, 'ok');
        log.add(shared.code);
        show();
      }

      const originals = [...copies, shared].map(({ code }) => code);
      function reset() {
        [...copies, shared].forEach((item, i) => { item.code = originals[i]; item.fixed = false; });
        log.clear();
        show();
      }

      root.append(
        ui.controls(typed.el, needle.el),
        ui.controls(ui.button('Fix the copies you find', fixCopies), ui.button('Fix the shared function', fixShared), ui.button('Start again', reset)),
        out.el, table.el, log.el,
      );
      show();
    },
  },

  compare: [
    {
      title: 'Open and closed',
      wrong: `
function DeleteButton() {
  const [open, setOpen] = useState(false);
  const show = () => setOpen(true);
  const hide = () => setOpen(false);
  // ...
}

function ShareButton() {
  const [visible, setVisible] = useState(false);
  const show = () => setVisible(true);
  const hide = () => setVisible(false);
  // ...
}`,
      right: `
function useOpen(startsOpen = false) {
  const [isOpen, setIsOpen] = useState(startsOpen);
  return {
    isOpen,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
  };
}

function DeleteButton() {
  const dialog = useOpen();
  // dialog.isOpen, dialog.open, dialog.close
}`,
      why: 'Four lines are cheap to copy, but every copy picks its own names. A small hook gives the whole team one word for the idea.',
    },
    {
      title: 'Loading data',
      wrong: `
function Rooms() {
  const [rooms, setRooms] = useState(null);
  useEffect(() => {
    fetch('/api/rooms')
      .then((res) => res.json())
      .then(setRooms);
  }, []);
  // ...
}

// Guests.jsx repeats this with '/api/guests'`,
      right: `
function useJson(url) {
  const [state, setState] = useState({});
  useEffect(() => {
    const stop = new AbortController();
    setState({});
    getJson(url, { signal: stop.signal })
      .then((data) => setState({ data }))
      .catch((error) => {
        if (!stop.signal.aborted) setState({ error });
      });
    return () => stop.abort();
  }, [url]);
  return state;
}

const Rooms = () => {
  const { data, error } = useJson('/api/rooms');
  // ...
};`,
      why: 'Cancelling an old request and catching a failure are easy to forget. Write them once and every screen gets them. Many teams use a library such as TanStack Query for this job.',
    },
    {
      title: 'Saved settings',
      wrong: `
// Shared by 12 components
function useSaved(key, initial) {
  const [value, setValue] = useState(initial);
  const save = (change) => {
    const next = change(value);
    setValue(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  return [value, save];
}

save((n) => n + 1);
save((n) => n + 1); // adds 1, not 2`,
      right: `
// Shared by 12 components
function useSaved(key, initial) {
  const [value, setValue] = useState(
    () => read(key, initial));

  useEffect(() => write(key, value), [key, value]);

  return [value, setValue];
}

setValue((n) => n + 1);
setValue((n) => n + 1); // adds 2`,
      why: 'Shared code spreads its bugs as well as its fixes. On the left, both calls start from the same old `value`, and the saved one is never read back. Test shared code harder than the rest.',
    },
    {
      title: 'Form fields',
      wrong: `
const [street, setStreet] = useState('');
const [city, setCity] = useState('');

<input value={street}
  onChange={(e) => setStreet(e.target.value)} />
<input value={city}
  onChange={(e) => setCity(e.target.value)} />`,
      right: `
function useFields(initial) {
  const [values, setValues] = useState(initial);
  const field = (name) => ({
    name,
    value: values[name],
    onChange: (e) => {
      const { value } = e.target;
      setValues((old) => ({ ...old, [name]: value }));
    },
  });
  return { values, field };
}

const address = useFields({ street: '', city: '' });

<input {...address.field('street')} />
<input {...address.field('city')} />`,
      why: 'Adding a field on the left takes three edits. On the right it takes a starting value and one input, and the wiring cannot be mistyped.',
    },
    {
      title: 'Search as you type',
      wrong: `
// Copied into the book, author and staff search
useEffect(() => {
  const id = setTimeout(() => {
    fetch('/api/books?q=' + query)
      .then((res) => res.json())
      .then(setResults);
  }, 300);
  return () => clearTimeout(id);
}, [query]);`,
      right: `
function useSettled(value, ms) {
  const [settled, settle] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => settle(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return settled;
}

function BookSearch() {
  const [query, setQuery] = useState('');
  const settled = useSettled(query, 300);
  const { data, error } = useJson(
    '/api/books?q=' + encodeURIComponent(settled));
  // ...
}`,
      why: 'Two small hooks fit together. The copies on the left share two bugs: `&` in a search breaks the address, and a slow old reply can replace a newer one. `useJson` cancels the old request.',
    },
  ],

  quiz: [
    { q: 'You have written the same five lines twice. What is a sensible rule of thumb?', options: ['Extract them at once, always', 'Wait for a third use, unless you are sure they mean the same thing', 'Never extract fewer than ten lines'], answer: 1, why: 'Two pieces of code can look alike by chance. A third use shows what truly stays the same, so the shared version fits.' },
    { q: 'A shared function now has six on/off options, and each caller sets different ones. What does that suggest?', options: ['It joins things that are really different jobs', 'It needs a seventh option', 'It should be copied into every caller'], answer: 0, why: 'When every caller needs its own path through the code, the code is not shared. Split it into smaller pieces that each do one job.' },
    { q: 'Why is a bug in copied code hard to remove?', options: ['Copies run more slowly', 'JavaScript keeps old copies in memory', 'Copies drift apart, so one search does not find them all'], answer: 2, why: 'People rename variables and tweak lines. After a year the copies no longer look the same, but they still share the bug.' },
  ],
});
