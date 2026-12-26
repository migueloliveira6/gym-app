// Runs after `npx expo export -p web` (see vercel.json). Lists every file in dist/ in
// dist/precache.json, for the service worker (public/sw.js) to save when it installs, so every
// screen opens offline after the first visit. The exercise photos go to dist/photos.json instead:
// they are many, and are saved later, a few at a time. Also stamps dist/sw.js with a build id: a changed
// sw.js is how browsers notice a new version and save its files.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const NOT_SAVED = new Set(['/sw.js', '/precache.json', '/photos.json', '/metadata.json', '/index.html']);
const PHOTO_FOLDER = '/assets/assets/photos/'; // also in public/sw.js

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

const files = walk(dist)
  .map((file) => '/' + path.relative(dist, file).split(path.sep).join('/'))
  .filter((url) => !NOT_SAVED.has(url))
  .sort();
const photos = files.filter((url) => url.startsWith(PHOTO_FOLDER));
if (photos.length === 0) throw new Error(`no photos in ${PHOTO_FOLDER}: did the export put them somewhere else?`);
const urls = ['/', ...files.filter((url) => !photos.includes(url))]; // '/' is index.html: every route shows it

const buildId = crypto
  .createHash('sha256')
  .update(urls.join('\n'))
  .update(fs.readFileSync(path.join(dist, 'index.html')))
  .digest('hex')
  .slice(0, 12);

fs.writeFileSync(path.join(dist, 'precache.json'), JSON.stringify(urls));
fs.writeFileSync(path.join(dist, 'photos.json'), JSON.stringify(photos));
const sw = path.join(dist, 'sw.js');
const source = fs.readFileSync(sw, 'utf8');
const stamped = source.replace("const CACHE = 'treino-files';", `const CACHE = 'treino-files-${buildId}';`);
if (stamped === source) throw new Error('sw.js: CACHE line not found');
fs.writeFileSync(sw, stamped);
console.log(`precache.json: ${urls.length} files, photos.json: ${photos.length}, build ${buildId}`);
