import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Runs the coverage check exactly as written in SKILL.md, with fake pypdf and pdfinfo.
const skill = readFileSync(new URL('../SKILL.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const block = skill.match(/    if not p\.is_file\(\):\n[\s\S]*?partial\.append\(\(src, n, total\)\)\n/)[0];
const python = process.platform === 'win32' ? 'python' : 'python3';

function partial(pypdf, files, pdfinfo = missing) {
  const dir = mkdtempSync(join(tmpdir(), 'pdf-coverage-'));
  writeFileSync(join(dir, 'pypdf.py'), pypdf);
  writeFileSync(join(dir, 'subprocess.py'), pdfinfo);
  for (const [name, , body] of files) writeFileSync(join(dir, name), body);
  const code = `from pathlib import Path\npartial = []\nfor src, n in ${JSON.stringify(files.map(f => f.slice(0, 2)))}:\n    p = Path(src)\n${block}print(','.join(s for s, _, _ in partial))\n`;
  return execFileSync(python, ['-c', code], { cwd: dir, encoding: 'utf8' }).trim();
}

// A fake PDF holds only its page count.
const pages = 'class PdfReader:\n    def __init__(self, p): self.pages = range(int(open(p).read()))\n';

const noPypdf = 'raise ImportError\n';
const missing = 'def run(*a, **k): raise FileNotFoundError\n';
const installed = 'class run:\n    def __init__(self, cmd, **k): self.stdout = "Pages:  " + open(cmd[1]).read()\n';

test('a fully read PDF is not partial and a partly read one is', () => {
  assert.equal(partial(pages, [['full.pdf', 12, '12'], ['part.pdf', 2, '12']]), 'part.pdf');
});

test('without pypdf, pdfinfo gives the page count', () => {
  assert.equal(partial(noPypdf, [['full.pdf', 12, '12'], ['part.pdf', 2, '12']], installed), 'part.pdf');
});

test('a Pages: line inside the title does not win over the real count', () => {
  const titled = 'class run:\n    def __init__(self, cmd, **k): self.stdout = "Title: x\\nPages: 2\\nPages: appendix\\nPages:  12\\n"\n';
  assert.equal(partial(noPypdf, [['full.pdf', 12, '12'], ['part.pdf', 2, '12']], titled), 'part.pdf');
});

test('without any page count the PDF stays pending', () => {
  assert.equal(partial(noPypdf, [['any.pdf', 12, '12']]), 'any.pdf');
});

test('text files are still compared by lines', () => {
  assert.equal(partial(pages, [['full.md', 2, 'a\nb\n'], ['part.md', 1, 'a\nb\n']]), 'part.md');
});
