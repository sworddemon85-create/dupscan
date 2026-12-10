const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('wide directory trees preserve breadth-first visits across queue compactions and read errors', async () => {
  const root = path.resolve('virtual-root');
  const tree = new Map();
  const directory = name => ({ name, isDirectory: () => true, isFile: () => false });
  const file = name => ({ name, isDirectory: () => false, isFile: () => true });
  const roots = Array.from({ length: 5000 }, (_, i) => 'dir-' + i);
  tree.set(root, roots.map(directory));
  const expectedFiles = [], expectedVisits = [root];
  for (const name of roots) {
    const dir = path.join(root, name);
    expectedVisits.push(dir);
    if (name === 'dir-2500') { tree.set(dir, null); continue; }
    tree.set(dir, [file('file.txt'), directory('child')]);
    tree.set(path.join(dir, 'child'), [file('nested.txt')]);
    expectedFiles.push(path.join(dir, 'file.txt'), path.join(dir, 'child', 'nested.txt'));
  }
  for (const name of roots) if (name !== 'dir-2500') expectedVisits.push(path.join(root, name, 'child'));
  const visits = [], warnings = [];
  const context = {
    module: { exports: {} },
    require(name) {
      if (name === 'path') return path;
      if (name === 'fs/promises') return { async readdir(dir) {
        visits.push(dir);
        assert.ok(tree.has(dir), 'unexpected directory: ' + dir);
        const entries = tree.get(dir);
        if (!entries) throw Object.assign(new Error('denied'), { code: 'EACCES' });
        return entries;
      } };
      throw new Error('Unexpected import: ' + name);
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../lib/walk.js'), 'utf8'), context);
  const output = await context.module.exports.walk(root, { onWarn: message => warnings.push(message) });
  assert.deepEqual(Array.from(output), expectedFiles.sort());
  assert.deepEqual(visits, expectedVisits);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /EACCES/);
});
