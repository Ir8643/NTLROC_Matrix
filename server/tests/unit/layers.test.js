const fs = require('fs');
const path = require('path');

// Keeps the backend tiers honest: each layer may only reach the one directly below it.
//   service (HTTP)  ->  business (rules)  ->  dal (Postgres + Redis)
// common/ holds shared error types and may be used by any layer.
const SRC = path.join(__dirname, '../../src');

const RULES = {
  common: { layers: [], packages: [] },
  dal: { layers: ['common', 'dal'], packages: ['pg', 'crypto', 'fs', 'path'] },
  business: { layers: ['common', 'business'], packages: [] },
  service: { layers: ['common', 'service'], packages: ['express'] },
  import: { layers: ['common', 'import', 'business/domain'], packages: ['exceljs', 'csv-parse/sync', 'fs', 'path'] },
};

function filesUnder(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return filesUnder(full);
    return e.name.endsWith('.js') ? [full] : [];
  });
}

function requiresOf(file) {
  const text = fs.readFileSync(file, 'utf8');
  return [...text.matchAll(/require\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
}

const layerOf = (file) => path.relative(SRC, file).split(path.sep)[0];

describe.each(Object.keys(RULES))('%s layer', (layer) => {
  const files = filesUnder(path.join(SRC, layer));

  test('has files', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  test('only requires what it is allowed to', () => {
    const problems = [];
    for (const file of files) {
      for (const spec of requiresOf(file)) {
        const where = path.relative(SRC, file);
        if (spec.startsWith('.')) {
          const target = path.relative(SRC, path.resolve(path.dirname(file), spec));
          const ok = RULES[layer].layers.some((allowed) => target === allowed || target.startsWith(`${allowed}${path.sep}`));
          if (!ok) problems.push(`${where} requires ${target}`);
        } else if (!RULES[layer].packages.includes(spec)) {
          problems.push(`${where} requires package ${spec}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

test('the business layer works only through the data access layer it is given', () => {
  // business/ never requires dal/ directly: the composition root (src/app.js) passes it in.
  const reaching = filesUnder(path.join(SRC, 'business'))
    .filter((f) => requiresOf(f).some((s) => s.includes('/dal')));
  expect(reaching.map((f) => path.relative(SRC, f))).toEqual([]);
});

test('every source file belongs to a layer, apart from the entry points', () => {
  const loose = filesUnder(SRC).filter((f) => !RULES[layerOf(f)]).map((f) => path.relative(SRC, f));
  expect(loose.sort()).toEqual(['app.js', 'server.js']);
});
