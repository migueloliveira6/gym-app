// Downloads the photos of the exercises in assets/exercises.json from yuhonas/free-exercise-db (public
// domain), shrinks them and writes assets/photos/<id>.webp: start and end of the movement side by side.
// Also writes src/ui/photoFiles.ts, which lists them for Metro. Only needed to change the photos:
// the results are in the repo, and photos already there are kept.
//
//   npm install --prefix <some folder> sharp
//   node scripts/fetch-exercise-photos.js <that folder>
//
// sharp is not a dependency of the app: nothing else needs it.
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const SOURCE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';
const FRAME = { width: 480, height: 320 };
const QUALITY = 50;
const AT_ONCE = 12;

const root = path.join(__dirname, '..');
const out = path.join(root, 'assets/photos');

/** One of the two photos of an exercise, shrunk; null when the exercise has none. */
async function frame(sharp, id, n) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${SOURCE}/${encodeURIComponent(id)}/${n}.jpg`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await sharp(Buffer.from(await res.arrayBuffer())).resize({ ...FRAME, fit: 'cover' }).toBuffer();
    } catch (e) {
      if (attempt === 4) throw new Error(`${id}/${n}: ${e.message}`);
      await new Promise((done) => setTimeout(done, attempt * 500));
    }
  }
}

async function makePhoto(sharp, id) {
  const file = path.join(out, `${id}.webp`);
  if (fs.existsSync(file)) return;
  const [start, end] = await Promise.all([frame(sharp, id, 0), frame(sharp, id, 1)]);
  if (!start || !end) return console.log(`no photos: ${id}`);
  await sharp({ create: { width: 2 * FRAME.width, height: FRAME.height, channels: 3, background: '#000' } })
    .composite([
      { input: start, left: 0, top: 0 },
      { input: end, left: FRAME.width, top: 0 },
    ])
    .webp({ quality: QUALITY, effort: 6 })
    .toFile(file);
}

/** Each require sits in its own function, so a photo is only looked up when it is shown. */
function writeList(ids) {
  const lines = ids.map((id) => `  '${id}': () => require('../../assets/photos/${id}.webp'),`);
  fs.writeFileSync(
    path.join(root, 'src/ui/photoFiles.ts'),
    `// Written by scripts/fetch-exercise-photos.js. Don't edit by hand.
import type { ImageSourcePropType } from 'react-native';

/** The photos of each bundled exercise: start on the left half, end on the right half. */
export const EXERCISE_PHOTOS: Record<string, () => ImageSourcePropType> = {
${lines.join('\n')}
};
`,
  );
}

async function main(toolsDir) {
  const sharp = createRequire(path.join(path.resolve(toolsDir), 'package.json'))('sharp');
  const ids = JSON.parse(fs.readFileSync(path.join(root, 'assets/exercises.json'), 'utf8')).map((e) => e.id);
  fs.mkdirSync(out, { recursive: true });

  const queue = [...ids];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (queue.length) await makePhoto(sharp, queue.shift());
    }),
  );
  const done = ids.filter((id) => fs.existsSync(path.join(out, `${id}.webp`)));
  writeList(done);
  const bytes = done.reduce((sum, id) => sum + fs.statSync(path.join(out, `${id}.webp`)).size, 0);
  console.log(`${done.length} of ${ids.length} exercises with photos, ${(bytes / 1e6).toFixed(1)} MB`);
}

main(process.argv[2] ?? '.').catch((e) => {
  console.error(e);
  process.exit(1);
});
