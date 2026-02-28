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
