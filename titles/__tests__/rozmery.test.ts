/**
 * Poměr stran v manifestu určuje velikost plátna i přepočet ukazatele.
 * Když se od rozměrů ve hře liší, hra se zdeformuje a klik míří vedle.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => (existsSync(path) ? readFileSync(path, 'utf8') : '');
const games = readdirSync(root).filter((g) => existsSync(join(root, g, 'src/manifest.ts')));

describe('rozměry plátna', () => {
  it.each(games)('%s: manifest sedí s rozměry ve hře', (game) => {
    const src = join(root, game, 'src');
    const code = read(join(src, 'index.ts'));
    const mounted = /mount(?:Canvas|3D)Game\(el, ctx, \{ width: (\w+), height: (\w+) \}/.exec(code);
    if (!mounted) return; // Hra s vlastní smyčkou bere rozměry přímo z manifestu.
    const rules = join(root, '../packages/rules/src', game);
    const all = [src, rules].filter(existsSync)
      .flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => read(join(dir, f)))).join('\n');
    const value = (token: string): number => (/^\d+$/.test(token) ? Number(token) : Number(new RegExp(`\\b${token} = (\\d+)`).exec(all)?.[1]));
    const aspect = /aspect: \{ width: (\d+), height: (\d+) \}/.exec(read(join(src, 'manifest.ts')))!;
    const size = [value(mounted[1]!), value(mounted[2]!)];
    expect(size.every(Number.isFinite)).toBe(true);
    expect(size).toEqual([Number(aspect[1]), Number(aspect[2])]);
  });
});
