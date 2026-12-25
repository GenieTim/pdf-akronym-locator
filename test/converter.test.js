const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const source = fs.readFileSync(path.join(__dirname, '..', 'converter.js'), 'utf8');

// runs converter.js with the given file translations on the given result.csv
function convert(translator, csv) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'converter-'));
  try {
    fs.writeFileSync(path.join(dir, 'result.csv'), csv);
    // translations are configured by editing converter.js, so do that on a copy
    const script = source.replace(/let translator = \{[^}]*\};/, `let translator = ${JSON.stringify(translator)};`);
    assert.notStrictEqual(script, source);
    fs.writeFileSync(path.join(dir, 'converter.js'), script);
    fs.symlinkSync(path.join(__dirname, '..', 'node_modules'), path.join(dir, 'node_modules'));
    const run = spawnSync(process.execPath, ['converter.js'], { cwd: dir, encoding: 'utf8' });
    assert.strictEqual(run.status, 0, run.stderr);
    return run.stdout;
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
}

test('collects the pages of each search string across files', () => {
  const out = convert({ a: 'first.pdf', b: 'second.pdf' }, [
    '/some/dir/first.pdf,DNA,1 2 3 ',
    '/some/dir/first.pdf,RNA,',
    '/some/dir/second.pdf,DNA,7 ',
    '"/some/dir/second.pdf","R,NA",9 ',
    '',
  ].join('\n'));

  const lines = out.trim().split('\n');
  assert.deepStrictEqual(lines.slice(-4), ['a:1 2 3 b:7 ', '', 'b:9 ', 'CSV file successfully processed']);
  assert.match(out, /'R,NA': 'b:9 '/);
});

test('treats the first line as data, not as headers', () => {
  const out = convert({ a: 'first.pdf' }, 'first.pdf,DNA,4\r\n');

  assert.match(out, /DNA: 'a:4'/);
});
