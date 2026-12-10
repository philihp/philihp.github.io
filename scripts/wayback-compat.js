// Compatibility shim for the archived philihp.com pages (1999–2006).
//
// scripts/wayback.mjs copies this file to /wayback/_compat.js and puts it
// at the start of the <head> of each archived HTML page. It must run before
// the inline scripts of the page, so it is a classic (not deferred) script.
//
// The pages were written for Internet Explorer 5 and 6. This shim gives a
// modern browser the IE features that the pages use:
//   1. a truthy document.all (the pages test it to find IE)
//   2. window.navigate(url)
//   3. el.style.filter = 'alpha(opacity=N)' sets el.style.opacity
;(function () {
  'use strict'

  // 1. Modern browsers keep document.all, but it is falsy on purpose.
  //    A callable proxy is truthy and still acts like the collection.
  var all = document.all
  if (all !== undefined && !all) {
    var proxy = new Proxy(function () {}, {
      get: function (_, key) {
        var value = all[key]
        return typeof value === 'function' ? value.bind(all) : value
      },
      apply: function (_, __, args) {
        return all.namedItem(args[0]) || all.item(args[0])
      }
    })
    Object.defineProperty(document, 'all', {
      configurable: true,
      get: function () {
        return proxy
      }
    })
  }

  // 2. IE had window.navigate(url) to go to a URL.
  if (typeof window.navigate !== 'function') {
    window.navigate = function (url) {
      window.location.assign(url)
    }
  }

  // 3. IE used `filter: alpha(opacity=N)` for transparency.
  var ALPHA = /alpha\s*\(\s*opacity\s*=\s*(\d+(?:\.\d+)?)\s*\)/i
  var findFilter = function (proto) {
    return !proto
      ? null
      : Object.getOwnPropertyDescriptor(proto, 'filter')
        ? proto
        : findFilter(Object.getPrototypeOf(proto))
  }
  var owner = findFilter(Object.getPrototypeOf(document.documentElement.style))
  var desc = owner && Object.getOwnPropertyDescriptor(owner, 'filter')
  if (desc && desc.set && desc.get) {
    Object.defineProperty(owner, 'filter', {
      configurable: true,
      enumerable: desc.enumerable,
      get: desc.get,
      set: function (value) {
        var match = ALPHA.exec(String(value))
        if (match) {
          this.opacity = String(Number(match[1]) / 100)
        } else {
          desc.set.call(this, value)
        }
      }
    })
  }
})()
