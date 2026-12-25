import { lstat, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const designDirectory = fileURLToPath(new URL('../docs/design/', import.meta.url));
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const statuses = new Set(['proposed', 'accepted', 'superseded']);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

async function readRegularFile(filename) {
    if (!(await lstat(filename)).isFile()) {
        throw new Error(`Expected a regular file: ${filename}`);
    }
    return readFile(filename, 'utf8');
}

export async function validateDesign(directory = designDirectory) {
    let manifest;
    try {
        manifest = JSON.parse(await readRegularFile(path.join(directory, 'index.json')));
    } catch (error) {
        throw new Error(`Cannot read valid design index.json: ${error.message}`, { cause: error });
    }
    if (!isObject(manifest) || manifest.schemaVersion !== 1 ||
        !Array.isArray(manifest.documents) || manifest.documents.length === 0) {
        throw new Error('Design index requires schemaVersion 1 and a nonempty documents array');
    }
    const ids = new Set();
    const paths = new Set();
    for (const entry of manifest.documents) {
        if (!isObject(entry) || typeof entry.id !== 'string' || !idPattern.test(entry.id) ||
            entry.path !== `${entry.id}.md` ||
            typeof entry.title !== 'string' || !entry.title.trim() || entry.title !== entry.title.trim() ||
            /[\r\n]/.test(entry.title) ||
            !statuses.has(entry.status)) {
            throw new Error('Invalid design index entry (id, filename, title or status)');
        }
        if (ids.has(entry.id) || paths.has(entry.path)) {
            throw new Error(`Duplicate design entry: ${entry.id}`);
        }
        ids.add(entry.id);
        paths.add(entry.path);
        const markdown = await readRegularFile(path.join(directory, entry.path));
        const lines = markdown.trim().split(/\r?\n/);
        if (lines[0] !== `# ${entry.title}` || !lines.slice(1).join('\n').trim()) {
            throw new Error(`Missing matching H1 or document content: ${entry.path}`);
        }
    }
    if (!ids.has('floating-homestead-mvp')) {
        throw new Error('Required floating-homestead-mvp design is missing from index');
    }
    const files = await readdir(directory, { withFileTypes: true });
    for (const file of files) {
        if (file.isDirectory()) {
            throw new Error(`Nested design directories are not supported by schemaVersion 1: ${file.name}`);
        }
        if (/\.md$/i.test(file.name) && !paths.has(file.name)) {
            throw new Error(`Unregistered design Markdown: ${file.name}`);
        }
    }
    return ids.size;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    try {
        const count = await validateDesign();
        console.log(`Validated ${count} design document(s)`);
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
