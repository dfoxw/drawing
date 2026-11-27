// Reads the coloring book's pages out of color/color.js, for the tools in this folder.
// The pages live inside that file's main function, so the part that defines them is run on its own.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadColoringPages() {
  const src = fs.readFileSync(path.join(__dirname, '../../color/color.js'), 'utf8');
  const from = src.indexOf('  function traceShape(ctx, cmd) {');
  const to = src.indexOf('  // 6. RENDER ENGINE');
  if (from < 0 || to < 0) throw new Error('color/color.js has changed shape: cannot find the pages');
  // A pretend canvas is enough: the page builders only measure text with it.
  const fakeCtx = { measureText: (s) => ({ width: String(s).length * 10 }), font: '' };
  const box = { Math, console, DEFAULT_PROFILES: [], document: { createElement: () => ({ getContext: () => fakeCtx }) } };
  vm.createContext(box);
  vm.runInContext(src.slice(from, src.lastIndexOf('\n', to)).replace(/\n\s*\/\/ =+\s*$/, '') + '\nthis.PAGES = PAGES; this.CATEGORIES = CATEGORIES;', box);
  return { pages: box.PAGES, categories: box.CATEGORIES };
}

module.exports = { loadColoringPages };

if (require.main === module) {
  const { pages } = loadColoringPages();
  console.log(pages.length + ' pages');
  pages.slice(0, 80).forEach((p, i) => {
    const kinds = {};
    p.shapes.forEach((s) => { kinds[s[0]] = (kinds[s[0]] || 0) + 1; });
    console.log(String(i).padStart(2), p.id.padEnd(18), p.cat.padEnd(10), String(p.shapes.length).padStart(2) + ' shapes', String(p.details.length).padStart(2) + ' details ',
      Object.keys(kinds).map((k) => k + kinds[k]).join(' '));
  });
}
