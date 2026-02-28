# Pico — Design Document

**Date:** 2026-02-28
**Status:** Approved

## Overview

Pico is an LLM-friendly frontend framework. It is a single JavaScript file (~200 lines) with no build step, no compiler, no implicit reactivity, and one canonical pattern for every UI problem. It is designed so that an LLM can write correct Pico code on the first attempt with a minimal system prompt.

## Core Philosophy

### The 5 Rules

1. **No build step** — works via `<script type="module">` in a plain HTML file. No bundler, no transpiler, no config.
2. **No implicit reactivity** — state only changes when you explicitly call `update()`. No proxy traps, no auto-tracking, no surprise re-renders.
3. **One pattern** — every UI piece is a function `(state, update) => html\`...\``. Components, pages, widgets — always the same shape.
4. **Events are just functions** — `onclick=${() => update({...})}` — no synthetic event system, no directive syntax.
5. **State is plain objects** — no `ref()`, no `reactive()`, no atoms. Just `{ count: 0 }`.

### Why This Is LLM-Friendly

Current frameworks fail LLMs because:
- React hook rules cause invalid code (hooks in conditionals, wrong dependency arrays)
- JSX requires a transform step LLMs can't verify
- Vue has 3 ways to do reactivity (Options API, Composition API, script setup)
- Angular requires understanding decorators, modules, DI, and the CLI

Pico eliminates all of these. The entire mental model fits in one sentence:
> "A component is a function that takes state and an update function, and returns an html template."

## Architecture

### File Layout

```
pico/
├── pico.js              # entire framework (~200 lines)
├── examples/
│   ├── counter/
│   │   └── index.html   # minimal counter demo
│   ├── todo/
│   │   └── index.html   # todo list (add, complete, delete)
│   └── routing/
│       └── index.html   # multi-page app with route()
└── README.md
```

### pico.js Internals

**`html` tag function**
Parses tagged template literals into a virtual DOM description: an array of static strings interleaved with dynamic values (strings, numbers, functions, or child vnodes). Produces a plain JS object tree — no classes, no symbols.

**`mount(selector, component, initialState)`**
- Finds the DOM node matching `selector`
- Renders the component to real DOM
- Wires `update` to trigger re-render on state change
- Returns a `{ getState, setState }` handle for testing

**`update(patch)`**
- Shallow-merges `patch` into current state
- Re-renders the component tree
- Diffs against previous render and patches only changed DOM nodes

**`route(routes)`** *(optional)*
- Maps URL paths to components: `{ '/path': Component }`
- Supports params: `'/post/:id'` → `state.params.id`
- Uses `History API` (`pushState`, `popstate`)
- Activated by passing `route(routes)` as the component to `mount`

### Diffing Strategy

Minimal keyed diffing:
- Static strings → set once, never touched again
- Dynamic values → compare by value, patch if changed
- Lists → keyed by `key` attribute if present, otherwise index
- Child components → re-called, diffed recursively

No virtual DOM reconciliation algorithm (not needed at PoC scale). Simple patch-in-place.

## Public API

```js
// Template tag — creates virtual DOM description
html`<div class=${cls}>Hello ${name}</div>`

// Mount — start the app
mount('#app', App, { count: 0, todos: [] })

// Update — change state and re-render (shallow merge)
update({ count: state.count + 1 })

// Route — map paths to components (optional)
route({
  '/':          Home,
  '/about':     About,
  '/post/:id':  Post,   // → state.params.id
})
```

## Component Model

```js
// Minimal component
function Counter(state, update) {
  return html`
    <div>
      <h1>Count: ${state.count}</h1>
      <button onclick=${() => update({ count: state.count + 1 })}>+</button>
    </div>
  `
}

// Composition — just call child components
function App(state, update) {
  return html`
    <div>
      ${Header(state, update)}
      ${state.page === 'home' ? Home(state, update) : About(state, update)}
    </div>
  `
}

// Entry point
mount('#app', App, { page: 'home', count: 0 })
```

## Complete Self-Contained App

```html
<!DOCTYPE html>
<html>
<body>
  <div id="app"></div>
  <script type="module">
    import { html, mount } from '/pico.js'

    function Counter(state, update) {
      return html`
        <div>
          <h1>Count: ${state.count}</h1>
          <button onclick=${() => update({ count: state.count + 1 })}>+</button>
          <button onclick=${() => update({ count: state.count - 1 })}>-</button>
        </div>
      `
    }

    mount('#app', Counter, { count: 0 })
  </script>
</body>
</html>
```

## LLM System Prompt (the whole thing)

> You are writing Pico components. Rules:
> 1. A component is always `function Name(state, update) { return html\`...\` }`
> 2. To change state: `update({ key: newValue })` — shallow merge
> 3. To compose: call child components inline `${Child(state, update)}`
> 4. Events: `onclick=${() => update({...})}` — just functions
> 5. Lists: `${items.map(item => html\`<li>${item.name}</li>\`)}`

That is the entire prompt needed for an LLM to generate correct Pico code.

## Examples to Build

1. **Counter** — increment/decrement. Demonstrates basic state + update.
2. **Todo list** — add, toggle complete, delete. Demonstrates list rendering, keyed items.
3. **Routing** — Home, About, Post(id) pages. Demonstrates `route()` and params.

## Out of Scope (PoC)

- Server-side rendering
- TypeScript types
- DevTools / inspector
- Async state (loading/error patterns) — not in v0
- CSS-in-JS or scoped styles
- Lifecycle hooks (onMount, onDestroy)
- Stores / global state beyond the root state object
