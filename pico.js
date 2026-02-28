// pico.js — LLM-friendly frontend framework
// Security note: DOMParser is used intentionally here with framework-controlled
// markup only (output of html`` tag calls). Raw user input strings never flow
// through renderToDOM — they are escaped via escapeText before insertion.

const EVENT_KEY = '__pico_e_'
let _uid = 0
const _slots = new Map()   // vnode id -> vnode (for child slot replacement)
const _events = new Map()  // event key -> handler fn

// ─── html tag ────────────────────────────────────────────────────────────────

/**
 * Tagged template literal that produces a vnode descriptor.
 * Functions become event-handler sentinel keys; child vnodes become
 * <pico-slot> placeholders that renderToDOM replaces recursively.
 *
 * @param {TemplateStringsArray} strings
 * @param {...*} values
 * @returns {{ type: 'vnode', _id: string, _raw: string }}
 */
export function html(strings, ...values) {
  let raw = ''

  strings.forEach((str, i) => {
    raw += str
    if (i >= values.length) return
    const val = values[i]

    if (typeof val === 'function') {
      // Emit the sentinel key wrapped in single quotes so it parses as a
      // valid HTML attribute value. The key is then matched in renderToDOM.
      const key = EVENT_KEY + (++_uid)
      _events.set(key, val)
      raw += "'" + key + "'"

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

    } else if (val === false || val === null || val === undefined) {
      // Boolean false / null / undefined: remove the preceding `attr=` from raw
      // so that e.g. checked=${false} emits no attribute at all.
      raw = raw.replace(/\s*[\w][\w-]*=\s*$/, '')
    } else {
      raw += escapeText(val)
    }
  })

  return { type: 'vnode', _id: 'v' + (++_uid), _raw: raw }
}

function isVnode(v) { return v && typeof v === 'object' && v.type === 'vnode' }

function slotFor(vnode) {
  _slots.set(vnode._id, vnode)
  return '<pico-slot data-id="' + vnode._id + '"></pico-slot>'
}

function escapeText(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

// ─── renderToDOM ─────────────────────────────────────────────────────────────

/**
 * Converts a vnode produced by html`` into a live DOM element.
 * Restores event listeners and replaces <pico-slot> placeholders with
 * recursively-rendered child vnodes.
 *
 * @param {{ type: 'vnode', _id: string, _raw: string }} vnode
 * @returns {Element}
 */
export function renderToDOM(vnode) {
  const parser = new DOMParser()
  const doc = parser.parseFromString('<body>' + vnode._raw + '</body>', 'text/html')
  const root = doc.body.firstElementChild || doc.body.firstChild

  // Import the subtree into the live document so subsequent DOM APIs work.
  const el = document.importNode(root, true)

  // Resolve <pico-slot> placeholders first, collecting them upfront to
  // avoid live-NodeList mutation issues.
  // Also handle the case where the root element itself is a pico-slot.
  const slots = Array.from(el.querySelectorAll('pico-slot'))
  if (el.tagName && el.tagName.toLowerCase() === 'pico-slot') slots.unshift(el)
  slots.forEach(function(slot) {
    const id = slot.dataset.id
    const childVnode = _slots.get(id)
    if (childVnode) {
      slot.replaceWith(renderToDOM(childVnode))
      _slots.delete(id)
    }
  })

  // Re-attach event handlers by finding sentinel attribute values.
  walkElements(el, function(node) {
    // Snapshot attribute list before mutation to avoid iterator invalidation.
    const attrs = Array.from(node.attributes || [])
    attrs.forEach(function(attr) {
      const val = attr.value
      if (val && val.startsWith(EVENT_KEY)) {
        const fn = _events.get(val)
        if (fn) {
          node.removeAttribute(attr.name)
          // attr.name is e.g. 'onclick' — strip 'on' prefix for addEventListener.
          node.addEventListener(attr.name.slice(2), fn)
          _events.delete(val)
        }
      }
    })
  })

  return el
}

/**
 * Calls fn for el itself and every descendant Element.
 * @param {Element} el
 * @param {function(Element): void} fn
 */
function walkElements(el, fn) {
  fn(el)
  el.querySelectorAll('*').forEach(fn)
}

// ─── mount ───────────────────────────────────────────────────────────────────

let _rerender = null

/**
 * Mounts a component function into a DOM container and manages re-renders.
 *
 * @param {string} selector - CSS selector for the mount target
 * @param {function} component - (state, update) => vnode
 * @param {object} initialState
 * @returns {{ getState: function, update: function }}
 */
export function mount(selector, component, initialState) {
  const container = document.querySelector(selector)
  if (!container) throw new Error('pico: no element matches "' + selector + '"')

  let state = { ...initialState }

  function update(patch) {
    state = { ...state, ...patch }
    render()
  }

  function render() {
    const vnode = component(state, update)
    const el = renderToDOM(vnode)
    // replaceChildren() safely clears the container without innerHTML.
    container.replaceChildren(el)
  }

  if (_rerender) window.removeEventListener('popstate', _rerender)
  _rerender = render
  window.addEventListener('popstate', _rerender)

  render()

  return { getState: () => ({ ...state }), update }
}

// ─── route ───────────────────────────────────────────────────────────────────

/**
 * Creates a router component that selects a sub-component based on pathname.
 *
 * @param {Record<string, function>} routes - pattern -> component map
 * @returns {function} Router component
 */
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

/**
 * Navigates to a new path using the History API and triggers a re-render.
 * @param {string} path
 */
export function navigate(path) {
  window.history.pushState({}, '', path)
  if (_rerender) _rerender()
}

// For testing only — resets module-level state between tests
export function _reset() {
  if (_rerender) window.removeEventListener('popstate', _rerender)
  _uid = 0
  _slots.clear()
  _events.clear()
  _rerender = null
}

/**
 * Matches a route pattern (with :param segments) against an actual path.
 * Returns a params object on match, or null on mismatch.
 *
 * @param {string} pattern
 * @param {string} path
 * @returns {object|null}
 */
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
