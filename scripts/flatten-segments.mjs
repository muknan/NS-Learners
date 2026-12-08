// Next 16's static export writes a page's prefetch data as out/exam/__next.exam/__PAGE__.txt, but the
// browser asks for out/exam/__next.exam.__PAGE__.txt. Without the flat copy every link to that page
// gets a 404 and falls back to a full page load. Copy each nested segment file to its flat name.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'out');
let copied = 0;

function filesUnder(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(full) : [full];
  });
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    if (entry.name.startsWith('__next.')) {
      for (const file of filesUnder(full)) {
        const rest = path.relative(full, file).split(path.sep).join('.');
        const flat = path.join(dir, `${entry.name}.${rest}`);
        if (!fs.existsSync(flat)) {
          fs.copyFileSync(file, flat);
          copied += 1;
        }
      }
    } else {
      walk(full);
    }
  }
}

if (!fs.existsSync(root)) {
  console.error(`flatten-segments: ${root} does not exist`);
  process.exit(1);
}
walk(root);
console.log(`flatten-segments: ${copied} prefetch file(s) copied`);
