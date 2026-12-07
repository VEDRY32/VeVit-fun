import { describe, expect, it } from 'vitest';
import { catalog } from '../lib/catalog.js';
import { LEVELS as skokan } from '@vevit-games/rules/super-skokan';
import { LEVELS as kostka } from '@vevit-games/rules/kostka';
import { LEVELS as pruchody } from '@vevit-games/rules/pruchody';
import { LEVELS as najezdnik } from '@vevit-games/rules/najezdnik';
import { LEVELS as ohen } from '@vevit-games/rules/ohen-a-voda';
import { SCENES as opice } from '@vevit-games/rules/stastna-opice';
import { LEVELS as naklon } from '@vevit-games/rules/naklon';
import { MOTIFS } from '@vevit-games/rules/malovane-krizovky';
import { LEVELS as skladnik } from '@vevit-games/rules/skladnik';
import { PAPRSEK_LEVELS } from '@vevit-games/rules/paprsek';
import { CIHLOBIJEC_LEVEL_COUNT } from '@vevit-games/rules/cihlobijec';

/**
 * Počet úrovní v manifestu je zapsaný natvrdo (manifest se načítá staticky
 * a nesmí táhnout data úrovní do vstupního balíku). Test hlídá, že sedí.
 */
import { HOLES as minigolf } from '@vevit-games/rules/minigolf';
import { LEVEL_COUNT as TRI_POHLEDY } from '@vevit-games/rules/tri-pohledy';
import { LEVEL_COUNT as SOPKA } from '@vevit-games/rules/sopka';
import { LEVELS as OZVENA_LEVELS } from '@vevit-games/rules/ozvena';
import { LEVELS as CARA_LEVELS } from '@vevit-games/rules/cara';
import { MAPS as OBRANA_MAPS } from '@vevit-games/rules/obrana-veze';

const ACTUAL: Record<string, number> = {
  'super-skokan': skokan.length,
  kostka: kostka.length,
  pruchody: pruchody.length,
  najezdnik: najezdnik.length,
  'ohen-a-voda': ohen.length,
  'stastna-opice': opice.length,
  cihlobijec: CIHLOBIJEC_LEVEL_COUNT,
  naklon: naklon.length,
  'malovane-krizovky': MOTIFS.length,
  skladnik: skladnik.length,
  paprsek: PAPRSEK_LEVELS,
  minigolf: minigolf.length,
  'tri-pohledy': TRI_POHLEDY,
  ovcak: 10,
  sopka: SOPKA,
  ozvena: OZVENA_LEVELS.length,
  cara: CARA_LEVELS.length,
  'obrana-veze': OBRANA_MAPS.length,
};

describe('manifest.levels', () => {
  it('počet úrovní odpovídá datům', () => {
    for (const entry of catalog) {
      const levels = entry.manifest.levels;
      if (!levels) continue;
      const actual = ACTUAL[entry.manifest.slug];
      expect(actual, `${entry.manifest.slug} chybí v ACTUAL`).toBeDefined();
      expect(levels.count, entry.manifest.slug).toBe(actual);
    }
  });
});
