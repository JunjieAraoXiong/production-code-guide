# Production code guide

Twenty ideas behind production-quality code, each one broken into steps you can click through.

**Open it: https://junjiearaoxiong.github.io/production-code-guide/**

Every page has four parts:

- **Step through it.** Walk the code with the current lines lit up and the values shown.
- **A simulator.** Break something and see what happens.
- **Compare the code.** Five examples, one version that breaks beside one that holds up.
- **Check yourself.** Three questions. Progress is saved in your browser.

Code is in Python where a Python version exists, with a switch to JavaScript. Examples that are only about React stay in React.

## Run it

Open `index.html` in a browser. There is nothing to install or build.

## Add or change a page

- `pages/<id>.js` holds a page, and `python/<id>.js` holds its Python version
- `assets/guide.js` is the shell and the simulator kit
- `node tools/check.mjs` and `node tools/check-python.mjs` check every page

## Credit

This is a personal study project. It is not affiliated with the original author and not for commercial use.

All credit for the original guide goes to [nikhilhuh](https://github.com/nikhilhuh), who wrote [Production Code](https://production-code-docs.vercel.app/) ([source](https://github.com/nikhilhuh/Production-Code-Docs)). The topics and the example themes come from there. The explanations, code and simulators here were written separately, with Claude Code, and every page links to its original.

If you are the author and want anything changed or taken down, please open an issue.
