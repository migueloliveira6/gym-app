// Runs after `npx expo export -p web` (see vercel.json). Lists every file in dist/ in
// dist/precache.json, for the service worker (public/sw.js) to save when it installs, so every
// screen opens offline after the first visit. Also stamps dist/sw.js with a build id: a changed
// sw.js is how browsers notice a new version and save its files.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const NOT_SAVED = new Set(['/sw.js', '/precache.json', '/metadata.json', '/index.html']);

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

const files = walk(dist)
  .map((file) => '/' + path.relative(dist, file).split(path.sep).join('/'))
  .filter((url) => !NOT_SAVED.has(url))
  .sort();
const urls = ['/', ...files]; // '/' is index.html: every route shows it

const buildId = crypto
  .createHash('sha256')
  .update(urls.join('\n'))
  .update(fs.readFileSync(path.join(dist, 'index.html')))
  .digest('hex')
  .slice(0, 12);

fs.writeFileSync(path.join(dist, 'precache.json'), JSON.stringify(urls));
const sw = path.join(dist, 'sw.js');
const source = fs.readFileSync(sw, 'utf8');
const stamped = source.replace("const CACHE = 'treino-files';", `const CACHE = 'treino-files-${buildId}';`);
if (stamped === source) throw new Error('sw.js: CACHE line not found');
fs.writeFileSync(sw, stamped);
console.log(`precache.json: ${urls.length} files, build ${buildId}`);
