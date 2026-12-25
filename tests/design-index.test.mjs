import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { validateDesign } from '../scripts/validate-design.mjs';

const document = {
    id: 'floating-homestead-mvp',
    title: 'Floating homestead MVP',
    path: 'floating-homestead-mvp.md',
    status: 'proposed',
};
const valid = { schemaVersion: 1, documents: [document] };

async function fixture(t) {
    const dir = await mkdtemp(path.join(tmpdir(), 'world-design-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const writeIndex = (value) => writeFile(path.join(dir, 'index.json'), JSON.stringify(value));
    await writeIndex(valid);
    await writeFile(path.join(dir, document.path), '# Floating homestead MVP\n\nDesign content.\n');
    return { dir, writeIndex };
}

test('actual repository design index and Markdown are valid', async () => {
    assert.ok(await validateDesign() >= 1);
});
test('valid fixture succeeds', async (t) => {
    const { dir } = await fixture(t);
    assert.equal(await validateDesign(dir), 1);
});
test('missing index fails', async (t) => {
    const { dir } = await fixture(t);
    await rm(path.join(dir, 'index.json'));
    await assert.rejects(validateDesign(dir), /index\.json/);
});
test('malformed JSON fails', async (t) => {
    const { dir } = await fixture(t);
    await writeFile(path.join(dir, 'index.json'), '{not json');
    await assert.rejects(validateDesign(dir), /valid design index/);
});
test('invalid schema and empty manifest fail', async (t) => {
    const { dir, writeIndex } = await fixture(t);
    for (const value of [null, {}, { schemaVersion: 2, documents: [document] },
        { schemaVersion: 1, documents: [] }]) {
        await writeIndex(value);
        await assert.rejects(validateDesign(dir), /schemaVersion/);
    }
});
test('invalid entry shapes, escaped paths and statuses fail', async (t) => {
    const { dir, writeIndex } = await fixture(t);
    for (const entry of [null, { ...document, path: '../outside.md' },
        { ...document, id: '..' }, { ...document, title: '' },
        { ...document, status: 'unknown' }]) {
        await writeIndex({ schemaVersion: 1, documents: [entry] });
        await assert.rejects(validateDesign(dir), /Invalid design index entry/);
    }
});
test('duplicate entries fail', async (t) => {
    const { dir, writeIndex } = await fixture(t);
    await writeIndex({ schemaVersion: 1, documents: [document, document] });
    await assert.rejects(validateDesign(dir), /Duplicate/);
});
test('missing Markdown fails', async (t) => {
    const { dir } = await fixture(t);
    await rm(path.join(dir, document.path));
    await assert.rejects(validateDesign(dir), /ENOENT/);
});
test('mismatched H1 and empty body fail', async (t) => {
    const { dir } = await fixture(t);
    for (const content of ['# Wrong heading\nMore text', '# Floating homestead MVP\n']) {
        await writeFile(path.join(dir, document.path), content);
        await assert.rejects(validateDesign(dir), /Missing matching H1 or document content/);
    }
});
test('unregistered design Markdown fails', async (t) => {
    const { dir } = await fixture(t);
    await writeFile(path.join(dir, 'orphan.md'), '# Orphan\n\nContent');
    await assert.rejects(validateDesign(dir), /Unregistered/);
});
test('removing the required design from the index fails', async (t) => {
    const { dir, writeIndex } = await fixture(t);
    await writeIndex({ schemaVersion: 1, documents: [{
        id: 'other', path: 'other.md', title: 'Other', status: 'proposed',
    }] });
    await writeFile(path.join(dir, 'other.md'), '# Other\n\nContent');
    await assert.rejects(validateDesign(dir), /Required floating-homestead-mvp/);
});
test('nested directories are not silently ignored', async (t) => {
    const { dir } = await fixture(t);
    await mkdir(path.join(dir, 'nested'));
    await assert.rejects(validateDesign(dir), /Nested design directories/);
});
test('symlink cannot stand in for a registered Markdown file', async (t) => {
    const { dir } = await fixture(t);
    await rm(path.join(dir, document.path));
    await writeFile(path.join(dir, 'other.txt'), '# Floating homestead MVP\n\nContent');
    await symlink('other.txt', path.join(dir, document.path));
    await assert.rejects(validateDesign(dir), /Expected a regular file/);
});
