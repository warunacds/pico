# Pico

Alpha. Working in progress...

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
> 1. A component is always ``function Name(state, update) { return html`...` }``
> 2. Change state with: `update({ key: newValue })` — shallow merge
> 3. Compose by calling child components: `${Child(state, update)}`
> 4. Events are just functions: `onclick=${() => update({...})}`
> 5. Lists: ``${items.map(item => html`<li>${item.name}</li>`)}``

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
