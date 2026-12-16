/* King Technology site runtime: binds {{ }} values, <sc-if>, <sc-for> and on* events
   in place, so the static page stays readable without JavaScript. */
(function () {
  'use strict';
  class DCLogic {
    constructor() { this.state = this.state || {}; this.props = {}; }
    setState(patch) {
      const p = typeof patch === 'function' ? patch(this.state) : patch;
      this.state = Object.assign({}, this.state, p);
      if (this.__update) this.__update();
    }
  }
  window.DCLogic = DCLogic;

  const ONE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  const ALL = /\{\{\s*([^}]+?)\s*\}\}/g;
  function get(expr, scope) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    let v = scope;
    for (const k of expr.split('.')) { if (v == null) return undefined; v = v[k]; }
    return v;
  }
  function interp(s, scope) {
    const one = s.match(ONE);
    if (one) return get(one[1], scope);
    return s.replace(ALL, (m, e) => { const v = get(e, scope); return v == null ? '' : String(v); });
  }
  const EVENTS = { onclick: 'click', onchange: 'input', oninput: 'input', onsubmit: 'submit',
                   onkeydown: 'keydown', onkeyup: 'keyup', onfocus: 'focus', onblur: 'blur' };

  // Walk a node list, replacing dynamic parts with updaters. Returns updaters.
  function bind(nodes, getScope) {
    const ups = [];
    const walk = (node) => {
      if (node.nodeType === 3) {
        if (node.nodeValue.indexOf('{{') !== -1) {
          const tpl = node.nodeValue;
          ups.push(() => { const v = interp(tpl, getScope()); const s = v == null ? '' : String(v); if (node.nodeValue !== s) node.nodeValue = s; });
        }
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName.toLowerCase();
      if (tag === 'sc-if' || tag === 'sc-for') { ups.push(block(node, tag, getScope)); return; }
      for (const attr of Array.from(node.attributes)) {
        const name = attr.name.toLowerCase(), val = attr.value;
        if (name.startsWith('hint-')) { node.removeAttribute(attr.name); continue; }
        if (EVENTS[name] && val.indexOf('{{') !== -1) {
          node.removeAttribute(attr.name);
          const m = val.match(ONE), expr = m ? m[1] : val;
          node.addEventListener(EVENTS[name], (ev) => { const f = get(expr, getScope()); if (typeof f === 'function') f(ev); });
          continue;
        }
        if (val.indexOf('{{') !== -1) {
          node.removeAttribute(attr.name);
          ups.push(() => {
            const v = interp(val, getScope());
            if (name === 'value' && ('value' in node)) { const s = v == null ? '' : String(v); if (node.value !== s) node.value = s; return; }
            if (v === false || v == null) node.removeAttribute(attr.name);
            else node.setAttribute(attr.name, v === true ? '' : String(v));
          });
        }
      }
      for (const c of Array.from(node.childNodes)) walk(c);
    };
    for (const n of Array.from(nodes)) walk(n);
    return ups;
  }

  // <sc-if value="{{ x }}"> and <sc-for list="{{ xs }}" as="t">
  function block(el, tag, getScope) {
    const start = document.createComment(tag), end = document.createComment('/' + tag);
    const tpl = document.createElement('template');
    while (el.firstChild) tpl.content.appendChild(el.firstChild);
    const expr = (el.getAttribute(tag === 'sc-if' ? 'value' : 'list') || '').replace(/^\s*\{\{|\}\}\s*$/g, '').trim();
    const as = el.getAttribute('as') || 'item';
    el.replaceWith(start, end);
    let mounted = null, ups = [];
    const clear = () => { let n = start.nextSibling; while (n && n !== end) { const nx = n.nextSibling; n.remove(); n = nx; } };
    return () => {
      const v = get(expr, getScope());
      if (tag === 'sc-if') {
        if (v && !mounted) {
          const frag = tpl.content.cloneNode(true); ups = bind(frag.childNodes, getScope);
          end.parentNode.insertBefore(frag, end); mounted = true;
        } else if (!v && mounted) { clear(); mounted = null; ups = []; }
        if (mounted) ups.forEach(u => u());
        return;
      }
      clear();
      (Array.isArray(v) ? v : []).forEach((item, i) => {
        const frag = tpl.content.cloneNode(true);
        const sc = () => { const s = Object.create(getScope()); s[as] = item; s.index = i; return s; };
        const u = bind(frag.childNodes, sc);
        end.parentNode.insertBefore(frag, end);
        u.forEach(f => f());
      });
    };
  }

  window.KT = {
    mount(Component) {
      const comp = new Component();
      let vals = {};
      const scope = () => vals;
      const ups = bind(document.body.childNodes, scope);
      let queued = false;
      comp.__update = () => {
        if (queued) return; queued = true;
        Promise.resolve().then(() => { queued = false; vals = comp.renderVals ? (comp.renderVals() || {}) : {}; ups.forEach(u => u()); });
      };
      vals = comp.renderVals ? (comp.renderVals() || {}) : {};
      ups.forEach(u => u());
      document.documentElement.classList.add('kt-ready');
      if (comp.componentDidMount) comp.componentDidMount();
    }
  };
})();
