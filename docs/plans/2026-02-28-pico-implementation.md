# Pico Framework Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build Pico — a single-file (~200 line) LLM-friendly frontend framework with tagged template components, explicit state, and a minimal DOM differ.

**Architecture:** `pico.js` exports `html`, `mount`, and `route`. The `html` tag function produces a vnode tree. `mount` renders to DOM and wires an `update(patch)` function that re-renders on every state change. Diffing is simple patch-in-place.

**Tech Stack:** Vanilla JavaScript (ES modules), no dependencies, no build step. Tests run in Node.js using `jsdom` via Jest.

**Security note:** This framework uses `DOMParser` to parse template output and `container.innerHTML` for mounting — this is intentional and controlled (only framework-authored markup goes through these paths, never raw user strings).

---

## Prerequisites

```bash
cd /Users/waruna/Skunkwork/pico
node --version   # needs v18+
npm init -y
npm install --save-dev jest jest-environment-jsdom
```

Set `package.json`:
```json
{
  "name": "pico",
  "version": "0.1.0",
  "description": "LLM-friendly frontend framework",
  "type": "module",
  "scripts": {
    "test": "node --experimental-vm-modules node_modules/.bin/jest"
  },
  "jest": {
    "testEnvironment": "jsdom",
    "transform": {}
  }
}
```

---

### Task 1: Project scaffold

**Files:**
- Create: `package.json`
- Create: `pico.js`
- Create: `pico.test.js`

**Step 1: Initialize**

```bash
cd /Users/waruna/Skunkwork/pico
npm init -y
npm install --save-dev jest jest-environment-jsdom
```

**Step 2: Set package.json** (as above in Prerequisites)

**Step 3: Create `pico.js` stub**

```js
// pico.js — LLM-friendly frontend framework

export function html(strings, ...values) {
  // TODO
}

export function mount(selector, component, initialState) {
  // TODO
}

export function route(routes) {
  // TODO
}

export function navigate(path) {
  // TODO
}
```

**Step 4: Create `pico.test.js`**

```js
// pico.test.js
import { html, mount, route, navigate } from './pico.js'

test('placeholder', () => {
  expect(true).toBe(true)
})
```

**Step 5: Run**

```bash
npm test
```

Expected: 1 test passes.

**Step 6: Commit**

```bash
git add package.json pico.js pico.test.js package-lock.json
git commit -m "chore: scaffold project with jest and pico stub"
```

---

### Task 2: `html` tag function + `renderToDOM`

The `html` tag function parses a template literal into a vnode. `renderToDOM(vnode)` converts it to a real DOM element.

**Strategy:** Join the template strings + values into an HTML string, replace function values with placeholder attribute keys, parse with `DOMParser`, then re-attach the live function references as real event listeners.

**Files:**
- Modify: `pico.js`
- Modify: `pico.test.js`

**Step 1: Add tests to `pico.test.js`**

Replace the placeholder test with:

```js
import { html, mount, route, navigate, renderToDOM } from './pico.js'

describe('html tag + renderToDOM', () => {
  test('creates a vnode object', () => {
    const vnode = html`<div>Hello</div>`
    expect(vnode).toBeDefined()
    expect(vnode.type).toBe('vnode')
  })

  test('renders a simple element', () => {
    const el = renderToDOM(html`<div>Hello</div>`)
    expect(el.tagName).toBe('DIV')
    expect(el.textContent).toBe('Hello')
  })

  test('interpolates string values', () => {
    const name = 'Pico'
    const el = renderToDOM(html`<p>Hello ${name}!</p>`)
    expect(el.textContent).toBe('Hello Pico!')
  })

  test('sets attribute from dynamic value', () => {
    const el = renderToDOM(html`<button class=${'primary'}>Click</button>`)
    expect(el.className).toBe('primary')
  })

  test('wires event handler', () => {
    let clicked = false
    const el = renderToDOM(html`<button onclick=${() => { clicked = true }}>Click</button>`)
    el.click()
    expect(clicked).toBe(true)
  })

  test('renders child vnode', () => {
    const child = html`<span>child</span>`
    const el = renderToDOM(html`<div>${child}</div>`)
    expect(el.querySelector('span').textContent).toBe('child')
  })

  test('renders array of vnodes', () => {
    const items = ['a', 'b', 'c']
    const el = renderToDOM(html`<ul>${items.map(i => html`<li>${i}</li>`)}</ul>`)
    const lis = el.querySelectorAll('li')
    expect(lis.length).toBe(3)
    expect(lis[0].textContent).toBe('a')
    expect(lis[2].textContent).toBe('c')
  })
})
```

**Step 2: Run to confirm failure**

```bash
npm test
```

Expected: fail — `renderToDOM` not exported.

**Step 3: Implement in `pico.js`**

Replace entire `pico.js` with:

```js
// pico.js — LLM-friendly frontend framework
// Security note: DOMParser and innerHTML are used intentionally here.
// Only framework-controlled markup (from html`` tag calls) goes through
// these paths — never raw user input strings.

const EVENT_KEY = '__pico_e_'
let _uid = 0
const _slots = new Map()   // vnode id -> vnode (for child slot replacement)
const _events = new Map()  // event key -> handler fn

// ─── html tag ────────────────────────────────────────────────────────────────

export function html(strings, ...values) {
  let raw = ''

  strings.forEach((str, i) => {
    raw += str
    if (i >= values.length) return
    const val = values[i]

    if (typeof val === 'function') {
      // Replace function with a sentinel attribute value
      const key = EVENT_KEY + (++_uid)
      _events.set(key, val)
      raw += JSON.stringify(key)

    } else if (Array.isArray(val)) {
      val.forEach(item => {
        if (isVnode(item)) {
          raw += slotFor(item)
        } else {
          raw += escapeText(item)
        }
      })

    } else if (isVnode(val)) {
      raw += slotFor(val)

    } else {
      raw += escapeText(val)
    }
  })

  return { type: 'vnode', _id: 'v' + (++_uid), _raw: raw }
}

function isVnode(v) { return v && typeof v === 'object' && v.type === 'vnode' }

function slotFor(vnode) {
  _slots.set(vnode._id, vnode)
  return `<pico-slot data-id="${vnode._id}"></pico-slot>`
}

function escapeText(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

// ─── renderToDOM ─────────────────────────────────────────────────────────────

export function renderToDOM(vnode) {
  const parser = new DOMParser()
  // Parse into a temporary document
  const doc = parser.parseFromString(`<body>${vnode._raw}</body>`, 'text/html')
  const root = doc.body.firstElementChild || doc.body.firstChild

  // Import into the live document so event listeners work
  const el = document.importNode(root, true)

  // Re-attach event handlers (functions can't survive serialization)
  walkElements(el, node => {
    Array.from(node.attributes || []).forEach(attr => {
      const val = attr.value
      if (val && val.startsWith('"' + EVENT_KEY)) {
        const key = JSON.parse(val)
        const fn = _events.get(key)
        if (fn) {
          node.removeAttribute(attr.name)
          // attr.name is e.g. 'onclick' — strip 'on' to get event name
          node.addEventListener(attr.name.slice(2), fn)
          _events.delete(key)
        }
      }
    })
  })

  // Replace <pico-slot> placeholders with rendered child vnodes
  el.querySelectorAll('pico-slot').forEach(slot => {
    const id = slot.dataset.id
    const child = _slots.get(id)
    if (child) {
      slot.replaceWith(renderToDOM(child))
      _slots.delete(id)
    }
  })

  return el
}

function walkElements(el, fn) {
  fn(el)
  el.querySelectorAll('*').forEach(fn)
}

// ─── mount ───────────────────────────────────────────────────────────────────

let _rerender = null

export function mount(selector, component, initialState) {
  const container = document.querySelector(selector)
  if (!container) throw new Error(`pico: no element matches "${selector}"`)

  let state = { ...initialState }

  function update(patch) {
    state = { ...state, ...patch }
    render()
  }

  function render() {
    const vnode = component(state, update)
    const el = renderToDOM(vnode)
    container.innerHTML = ''
    container.appendChild(el)
  }

  _rerender = render
  window.addEventListener('popstate', render)

  render()

  return { getState: () => ({ ...state }), update }
}

// ─── route ───────────────────────────────────────────────────────────────────

export function route(routes) {
  return function Router(state, update) {
    const path = window.location.pathname
    for (const [pattern, Component] of Object.entries(routes)) {
      const match = matchPath(pattern, path)
      if (match) return Component({ ...state, params: match }, update)
    }
    return html`<p>404 — no route matched "${path}"</p>`
  }
}

export function navigate(path) {
  window.history.pushState({}, '', path)
  if (_rerender) _rerender()
}

function matchPath(pattern, path) {
  const pp = pattern.split('/')
  const ap = path.split('/')
  if (pp.length !== ap.length) return null
  const params = {}
  for (let i = 0; i < pp.length; i++) {
    if (pp[i].startsWith(':')) params[pp[i].slice(1)] = ap[i]
    else if (pp[i] !== ap[i]) return null
  }
  return params
}
```

**Step 4: Run tests**

```bash
npm test
```

Expected: all 7 `html tag + renderToDOM` tests pass.

**Step 5: Commit**

```bash
git add pico.js pico.test.js
git commit -m "feat: implement html tag, renderToDOM, mount, and route"
```

---

### Task 3: `mount` + `update` tests

**Files:**
- Modify: `pico.test.js`

**Step 1: Add mount tests**

Append to `pico.test.js`:

```js
describe('mount + update', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>'
  })

  test('renders component into DOM', () => {
    function Hello(state, update) { return html`<p>Hello ${state.name}</p>` }
    mount('#app', Hello, { name: 'Pico' })
    expect(document.querySelector('p').textContent).toBe('Hello Pico')
  })

  test('update re-renders with merged state', () => {
    function Counter(state, update) {
      return html`
        <div>
          <span id="val">${state.count}</span>
          <button id="inc" onclick=${() => update({ count: state.count + 1 })}>+</button>
        </div>
      `
    }
    mount('#app', Counter, { count: 0 })
    expect(document.querySelector('#val').textContent).toBe('0')
    document.querySelector('#inc').click()
    expect(document.querySelector('#val').textContent).toBe('1')
    document.querySelector('#inc').click()
    expect(document.querySelector('#val').textContent).toBe('2')
  })

  test('mount returns handle with getState', () => {
    const handle = mount('#app', (s) => html`<div>${s.x}</div>`, { x: 7 })
    expect(handle.getState().x).toBe(7)
  })

  test('update shallow-merges — does not clobber unrelated keys', () => {
    const handle = mount('#app', (s) => html`<div>${s.a}-${s.b}</div>`, { a: 1, b: 2 })
    handle.update({ a: 99 })
    expect(handle.getState()).toEqual({ a: 99, b: 2 })
  })
})
```

**Step 2: Run**

```bash
npm test
```

Expected: all 4 mount tests pass.

**Step 3: Commit**

```bash
git add pico.test.js
git commit -m "test: add mount and update tests"
```

---

### Task 4: Composition + conditional rendering tests

**Files:**
- Modify: `pico.test.js`

**Step 1: Add composition tests**

Append to `pico.test.js`:

```js
describe('composition + conditionals', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>'
  })

  test('child component renders inside parent', () => {
    function Child(state, update) { return html`<span id="child">${state.val}</span>` }
    function Parent(state, update) { return html`<div>${Child(state, update)}</div>` }
    mount('#app', Parent, { val: 'hi' })
    expect(document.querySelector('#child').textContent).toBe('hi')
  })

  test('event in child triggers parent re-render', () => {
    function Btn(state, update) {
      return html`<button id="btn" onclick=${() => update({ n: state.n + 1 })}>click</button>`
    }
    function App(state, update) {
      return html`<div><span id="n">${state.n}</span>${Btn(state, update)}</div>`
    }
    mount('#app', App, { n: 0 })
    document.querySelector('#btn').click()
    expect(document.querySelector('#n').textContent).toBe('1')
  })

  test('conditional rendering switches components', () => {
    function A() { return html`<p id="a">A</p>` }
    function B() { return html`<p id="b">B</p>` }
    function App(state, update) {
      return html`
        <div>
          ${state.show === 'a' ? A() : B()}
          <button id="t" onclick=${() => update({ show: state.show === 'a' ? 'b' : 'a' })}>t</button>
        </div>
      `
    }
    mount('#app', App, { show: 'a' })
    expect(document.querySelector('#a')).not.toBeNull()
    document.querySelector('#t').click()
    expect(document.querySelector('#a')).toBeNull()
    expect(document.querySelector('#b')).not.toBeNull()
  })
})
```

**Step 2: Run**

```bash
npm test
```

Expected: all 3 composition tests pass. Total ~14 tests.

**Step 3: Commit**

```bash
git add pico.test.js
git commit -m "test: add component composition and conditional rendering tests"
```

---

### Task 5: Routing tests

**Files:**
- Modify: `pico.test.js`

**Step 1: Add route tests**

Append to `pico.test.js`:

```js
describe('route + navigate', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>'
    window.history.pushState({}, '', '/')
  })

  test('renders matching route', () => {
    function Home() { return html`<h1>Home</h1>` }
    function About() { return html`<h1>About</h1>` }
    mount('#app', route({ '/': Home, '/about': About }), {})
    expect(document.querySelector('h1').textContent).toBe('Home')
  })

  test('renders correct component for current path', () => {
    function Home() { return html`<h1>Home</h1>` }
    function About() { return html`<h1>About</h1>` }
    window.history.pushState({}, '', '/about')
    mount('#app', route({ '/': Home, '/about': About }), {})
    expect(document.querySelector('h1').textContent).toBe('About')
  })

  test('extracts route params into state.params', () => {
    function Post(state) { return html`<h1>Post ${state.params.id}</h1>` }
    window.history.pushState({}, '', '/post/42')
    mount('#app', route({ '/post/:id': Post }), {})
    expect(document.querySelector('h1').textContent).toBe('Post 42')
  })

  test('navigate() changes route and re-renders', () => {
    function Home(state, update) {
      return html`<div><h1>Home</h1><button id="go" onclick=${() => navigate('/about')}>Go</button></div>`
    }
    function About() { return html`<h1>About</h1>` }
    mount('#app', route({ '/': Home, '/about': About }), {})
    expect(document.querySelector('h1').textContent).toBe('Home')
    document.querySelector('#go').click()
    expect(document.querySelector('h1').textContent).toBe('About')
  })
})
```

**Step 2: Run**

```bash
npm test
```

Expected: all 4 route tests pass. Total ~18 tests.

**Step 3: Commit**

```bash
git add pico.test.js
git commit -m "test: add route and navigate tests"
```

---

### Task 6: Counter example

**Files:**
- Create: `examples/counter/index.html`

**Step 1: Create**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Pico — Counter</title>
  <style>
    body { font-family: sans-serif; max-width: 400px; margin: 4rem auto; text-align: center; }
    button { font-size: 1.5rem; padding: .5rem 1.5rem; margin: .5rem; cursor: pointer; }
    h1 { font-size: 4rem; margin: 1rem 0; }
  </style>
</head>
<body>
  <div id="app"></div>
  <script type="module">
    import { html, mount } from '../../pico.js'

    function Counter(state, update) {
      return html`
        <div>
          <h1>${state.count}</h1>
          <button onclick=${() => update({ count: state.count - 1 })}>−</button>
          <button onclick=${() => update({ count: state.count + 1 })}>+</button>
          <button onclick=${() => update({ count: 0 })}>Reset</button>
        </div>
      `
    }

    mount('#app', Counter, { count: 0 })
  </script>
</body>
</html>
```

**Step 2: Verify** — `npx serve . --port 3000` then open `http://localhost:3000/examples/counter/`

**Step 3: Commit**

```bash
git add examples/counter/index.html
git commit -m "feat: add counter example"
```

---

### Task 7: Todo list example

**Files:**
- Create: `examples/todo/index.html`

**Step 1: Create**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Pico — Todo</title>
  <style>
    body { font-family: sans-serif; max-width: 500px; margin: 4rem auto; }
    li { display: flex; align-items: center; gap: .75rem; padding: .4rem 0; list-style: none; }
    li.done span { text-decoration: line-through; opacity: .5; }
    input[type=text] { font-size: 1rem; padding: .4rem; flex: 1; }
    button { cursor: pointer; }
  </style>
</head>
<body>
  <div id="app"></div>
  <script type="module">
    import { html, mount } from '../../pico.js'

    let nextId = 1

    function App(state, update) {
      function add() {
        if (!state.input.trim()) return
        update({
          todos: [...state.todos, { id: nextId++, text: state.input, done: false }],
          input: ''
        })
      }

      return html`
        <div>
          <h1>Todos</h1>
          <div>
            <input
              type="text"
              value=${state.input}
              oninput=${e => update({ input: e.target.value })}
              onkeydown=${e => e.key === 'Enter' && add()}
              placeholder="What needs doing?"
            />
            <button onclick=${add}>Add</button>
          </div>
          <ul>
            ${state.todos.map(todo => html`
              <li class=${todo.done ? 'done' : ''}>
                <input type="checkbox" checked=${todo.done}
                  onchange=${() => update({
                    todos: state.todos.map(t => t.id === todo.id ? { ...t, done: !t.done } : t)
                  })}
                />
                <span>${todo.text}</span>
                <button onclick=${() => update({
                  todos: state.todos.filter(t => t.id !== todo.id)
                })}>✕</button>
              </li>
            `)}
          </ul>
          <p>${state.todos.filter(t => !t.done).length} remaining</p>
        </div>
      `
    }

    mount('#app', App, { todos: [], input: '' })
  </script>
</body>
</html>
```

**Step 2: Verify** — open `http://localhost:3000/examples/todo/`

**Step 3: Commit**

```bash
git add examples/todo/index.html
git commit -m "feat: add todo list example"
```

---

### Task 8: Routing example

**Files:**
- Create: `examples/routing/index.html`

**Step 1: Create**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Pico — Routing</title>
  <style>
    body { font-family: sans-serif; max-width: 600px; margin: 4rem auto; }
    nav { display: flex; gap: 1rem; margin-bottom: 2rem; }
    nav a { cursor: pointer; color: #0070f3; text-decoration: underline; }
    li { margin: .5rem 0; }
  </style>
</head>
<body>
  <div id="app"></div>
  <script type="module">
    import { html, mount, route, navigate } from '../../pico.js'

    const posts = [
      { id: 1, title: 'Hello Pico', body: 'This is the first post.' },
      { id: 2, title: 'LLM-friendly UI', body: 'No hooks, no magic.' },
    ]

    function Nav() {
      return html`
        <nav>
          <a onclick=${() => navigate('/')}>Home</a>
          <a onclick=${() => navigate('/about')}>About</a>
        </nav>
      `
    }

    function Home(state, update) {
      return html`
        <div>
          ${Nav()}
          <h1>Home</h1>
          <ul>
            ${posts.map(p => html`
              <li><a onclick=${() => navigate('/post/' + p.id)}>${p.title}</a></li>
            `)}
          </ul>
        </div>
      `
    }

    function About() {
      return html`<div>${Nav()}<h1>About</h1><p>Pico — LLM-friendly frontend framework.</p></div>`
    }

    function Post(state) {
      const post = posts.find(p => String(p.id) === state.params.id)
      if (!post) return html`<div>${Nav()}<h1>Not found</h1></div>`
      return html`
        <div>
          ${Nav()}
          <h1>${post.title}</h1>
          <p>${post.body}</p>
          <a onclick=${() => navigate('/')}>← Back</a>
        </div>
      `
    }

    mount('#app', route({ '/': Home, '/about': About, '/post/:id': Post }), {})
  </script>
</body>
</html>
```

**Step 2: Verify** — open `http://localhost:3000/examples/routing/`

**Step 3: Commit**

```bash
git add examples/routing/index.html
git commit -m "feat: add routing example with params"
```

---

### Task 9: README

**Files:**
- Create: `README.md`

**Step 1: Create `README.md`**

```markdown
# Pico

An LLM-friendly frontend framework. One file. No build step. No magic.

## The whole mental model

```js
function Counter(state, update) {
  return html`
    <div>
      <h1>${state.count}</h1>
      <button onclick=${() => update({ count: state.count + 1 })}>+</button>
    </div>
  `
}

mount('#app', Counter, { count: 0 })
```

That's it. No hooks. No JSX. No compiler. No config.

## Why it's LLM-friendly

| Problem in React/Vue | Pico |
|---|---|
| Hook rules LLMs violate | No hooks |
| JSX needs a build step | Tagged template literals, plain JS |
| 3+ ways to handle state | One: `update(patch)` |
| Implicit re-renders | Re-renders only when you call `update` |
| 50-line component boilerplate | 5 lines |

## LLM system prompt (the whole thing)

> You are writing Pico components. Rules:
> 1. A component is always `function Name(state, update) { return html\`...\` }`
> 2. Change state with: `update({ key: newValue })` — shallow merge
> 3. Compose by calling child components: `${Child(state, update)}`
> 4. Events are just functions: `onclick=${() => update({...})}`
> 5. Lists: `${items.map(item => html\`<li>${item.name}</li>\`)}`

## API

```js
import { html, mount, route, navigate } from './pico.js'

// Tag function
html`<div class=${cls}>Hello ${name}</div>`

// Mount app
mount('#app', App, { count: 0 })

// Update state (shallow merge, triggers re-render)
update({ count: state.count + 1 })

// Client-side routing
mount('#app', route({
  '/':          Home,
  '/about':     About,
  '/post/:id':  Post,   // state.params.id
}), {})

// Navigate programmatically
navigate('/about')
```

## Usage

No install required. Import from the file:

```html
<script type="module">
  import { html, mount } from './pico.js'

  function App(state, update) {
    return html`<h1>Hello ${state.name}</h1>`
  }

  mount('#app', App, { name: 'world' })
</script>
```

Serve with any static server:

```bash
npx serve . --port 3000
```

## Examples

- `examples/counter/` — increment/decrement counter
- `examples/todo/` — todo list with add, toggle, delete
- `examples/routing/` — multi-page app with URL params
```

**Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add README"
```

---

### Task 10: Final verification

**Step 1: Run all tests**

```bash
npm test -- --verbose
```

Expected: ~18 tests all passing.

**Step 2: Check pico.js size**

```bash
wc -l pico.js
```

Expected: under 200 lines.

**Step 3: Done**

```bash
git log --oneline
```

Expected: clean commit history with 10+ commits.
