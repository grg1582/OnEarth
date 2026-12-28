import { readFile } from 'node:fs/promises';

const here = (name: string) => new URL(name, import.meta.url);
const FONT_DIR = '../../node_modules/@fontsource/ibm-plex-sans-hebrew/files/';
const RANGES = { hebrew: 'U+0590-05FF, U+20AA, U+FB1D-FB4F', latin: 'U+0000-00FF, U+2000-206F' };

/** The @font-face rules. `address` says where a font file will be. */
export async function fontFaces(address: (name: string, body: Buffer) => string): Promise<string> {
  const faces: string[] = [];
  for (const [subset, range] of Object.entries(RANGES)) {
    for (const weight of [400, 600, 700]) {
      const name = `ibm-plex-sans-hebrew-${subset}-${weight}-normal.woff2`;
      const url = address(name, await readFile(here(FONT_DIR + name)));
      faces.push(`@font-face{font-family:"IBM Plex Sans Hebrew";font-weight:${weight};font-display:swap;src:url(${url}) format("woff2");unicode-range:${range}}`);
    }
  }
  return faces.join('\n');
}

export async function stylesheet(): Promise<string> {
  return readFile(here('style.css'), 'utf8');
}

/** The named scripts as one module, each in its own scope. today.js comes first, because line.js uses it. */
export async function script(names: string[]): Promise<string> {
  const today = (await readFile(here('today.js'), 'utf8')).replaceAll('export function', 'function');
  const rest = await Promise.all(names.map(name => readFile(here(name), 'utf8')));
  return [today, ...rest.map(code => `{\n${code}}`)].join('\n');
}
