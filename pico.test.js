// pico.test.js
import { html, mount, route, navigate, renderToDOM, _reset } from './pico.js'

describe('html tag + renderToDOM', () => {
  beforeEach(_reset)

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

  test('boolean false attribute is omitted', () => {
    const el = renderToDOM(html`<input type="checkbox" checked=${false} />`)
    expect(el.hasAttribute('checked')).toBe(false)
  })
})

describe('mount + update', () => {
  beforeEach(_reset)

  beforeEach(() => {
    // Static author-controlled markup — no user input, no XSS risk.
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
    handle.update({ x: 42 })
    expect(handle.getState().x).toBe(42)
  })

  test('update shallow-merges — does not clobber unrelated keys', () => {
    const handle = mount('#app', (s) => html`<div>${s.a}-${s.b}</div>`, { a: 1, b: 2 })
    handle.update({ a: 99 })
    expect(handle.getState()).toEqual({ a: 99, b: 2 })
    expect(document.querySelector('div').textContent).toBe('99-2')
  })
})

describe('composition + conditionals', () => {
  beforeEach(_reset)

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
    expect(document.querySelector('#n').textContent).toBe('0')   // baseline: initial render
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

describe('route + navigate', () => {
  beforeEach(_reset)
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
    expect(window.location.pathname).toBe('/about')
    expect(document.querySelector('h1').textContent).toBe('About')
  })
})
