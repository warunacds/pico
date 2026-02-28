// pico.test.js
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

describe('mount + update', () => {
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
