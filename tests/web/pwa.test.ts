import fs from 'fs';
import path from 'path';

import { colors } from '@/ui/theme';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');

test('the page and the manifest use the new palette', () => {
  const html = read('public/index.html');
  const manifest = JSON.parse(read('public/manifest.json'));
  const { expo } = JSON.parse(read('app.json'));

  // The status bar continues the sage half; what shows before the app loads is ink.
  expect(manifest).toMatchObject({ theme_color: colors.sage, background_color: colors.ink });
  expect(expo.web).toMatchObject({ themeColor: colors.sage, backgroundColor: colors.ink });
  expect(expo.backgroundColor).toBe(colors.ink);
  expect(html).toContain(`background-color: ${colors.ink};`);
});

test('the page reaches the edges of the screen and gives way to the keyboard', () => {
  const viewport = /<meta name="viewport" content="([^"]*)"/.exec(read('public/index.html'))?.[1];
  expect(viewport?.split(', ')).toEqual(expect.arrayContaining(['width=device-width', 'viewport-fit=cover', 'interactive-widget=resizes-content']));
});
