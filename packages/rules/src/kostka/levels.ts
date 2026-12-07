/**
 * Úrovně Kostky.
 *
 * Vlastní rozvržení, žádná kopie cizí hry. Každý řádek má stejnou délku;
 * kontroluje to `validateLevel` i test.
 *
 * Legenda:
 *   ` ` prázdno (pád dolů)   `#` pevná dlaždice
 *   `k` křehká dlaždice — praskne, když na ní kostka stojí nastojato
 *   `s` spínač — přepne mosty, když na něj kostka šlápne
 *   `m` most vypnutý na začátku   `M` most zapnutý na začátku
 *   `o` cíl — kostka do něj musí spadnout nastojato
 *   `@` start kostky (stojí)
 */

export interface LevelSpec {
  name: string;
  rows: string[];
  /** Doporučený počet tahů; pod ním je řešení „čisté". */
  par: number;
}

export const LEVELS: LevelSpec[] = [
  {
    name: 'Rozcvička',
    par: 6,
    rows: [
      '          ',
      '  ######  ',
      '  #@####  ',
      '  ######  ',
      '   ####   ',
      '    #o#   ',
      '    ###   ',
      '          ',
    ],
  },
  {
    name: 'Úzká lávka',
    par: 12,
    rows: [
      '          ',
      ' ###      ',
      ' #@#      ',
      ' ###      ',
      '  ##      ',
      '  #####   ',
      '     ###  ',
      '     #o#  ',
      '     ###  ',
      '          ',
    ],
  },
  {
    name: 'Křehké dno',
    par: 14,
    rows: [
      '           ',
      '  ####     ',
      '  #@##     ',
      '  ####     ',
      '   kkk     ',
      '   ####    ',
      '    ####   ',
      '    #o##   ',
      '    ####   ',
      '           ',
    ],
  },
  {
    name: 'Spínač',
    par: 16,
    rows: [
      '            ',
      '  ####      ',
      '  #@#s      ',
      '  ####      ',
      '  ####      ',
      '  ##mm##    ',
      '      ###   ',
      '      #o#   ',
      '      ###   ',
      '            ',
    ],
  },
  {
    name: 'Dvě cesty',
    par: 20,
    rows: [
      '             ',
      '  ###        ',
      '  #@#        ',
      '  ###        ',
      '  ##kkk##    ',
      '  #s    m#   ',
      '  ####  M#   ',
      '     #####   ',
      '     #o###   ',
      '     #####   ',
      '             ',
    ],
  },
  {
    name: 'Ostrovy',
    par: 20,
    rows: [
      '              ',
      '  #####       ',
      '  #@###       ',
      '  #####       ',
      '  ##s##       ',
      '    mm        ',
      '    #####     ',
      '    #o###     ',
      '    #####     ',
      '              ',
    ],
  },
  // --- Generované úrovně (scripts/gen/kostka.mjs), ověřené řešičem. ---
  {
    name: 'Schody',
    par: 9,
    rows: [
      '        ',
      '      @ ',
      '  k#  k ',
      '  k#  # ',
      ' k###o# ',
      '        ',
    ],
  },
  {
    name: 'Klikatka',
    par: 9,
    rows: [
      '        ',
      '   #k#  ',
      '   k#k  ',
      '  kk##o ',
      ' k@#    ',
      '  #k    ',
      '  kk    ',
      '        ',
    ],
  },
  {
    name: 'Přívoz',
    par: 9,
    rows: [
      '          ',
      ' #k#      ',
      ' ks#ok    ',
      ' ##k      ',
      '  k##k@kk ',
      '          ',
    ],
  },
  {
    name: 'Okno',
    par: 10,
    rows: [
      '        ',
      ' o      ',
      ' k      ',
      ' k      ',
      ' ##k##k ',
      '   kk@  ',
      '    #k  ',
      '        ',
    ],
  },
  {
    name: 'Hrad',
    par: 10,
    rows: [
      '       ',
      '   @   ',
      '   #   ',
      ' ###   ',
      ' ###   ',
      '  ##   ',
      '  ###o ',
      '       ',
    ],
  },
  {
    name: 'Vlnolam',
    par: 11,
    rows: [
      '       ',
      '  @#k# ',
      '    kk ',
      '   ##k ',
      '  kk#  ',
      ' #ko#  ',
      '       ',
    ],
  },
  {
    name: 'Most přes nic',
    par: 11,
    rows: [
      '      ',
      '  ### ',
      ' #o## ',
      ' ##   ',
      ' ###  ',
      '  ##  ',
      '  ##  ',
      ' @##  ',
      '      ',
    ],
  },
  {
    name: 'Ostruha',
    par: 11,
    rows: [
      '           ',
      ' k######k@ ',
      ' kkk#   k# ',
      '  o#k      ',
      '           ',
    ],
  },
  {
    name: 'Pastička',
    par: 12,
    rows: [
      '           ',
      ' o#######  ',
      '    ##  ## ',
      '    ##  ## ',
      '      @### ',
      '           ',
    ],
  },
  {
    name: 'Kolotoč',
    par: 12,
    rows: [
      '           ',
      ' ########  ',
      ' ###   ##o ',
      ' #@#       ',
      '           ',
    ],
  },
  {
    name: 'Úžlabina',
    par: 13,
    rows: [
      '          ',
      ' o  ##    ',
      ' # #####@ ',
      ' #####    ',
      ' ###      ',
      '          ',
    ],
  },
  {
    name: 'Dvojí dno',
    par: 13,
    rows: [
      '           ',
      ' ###       ',
      ' k#k@      ',
      ' kkkk  okk ',
      '    #k###k ',
      '           ',
    ],
  },
  {
    name: 'Šachovnice',
    par: 13,
    rows: [
      '        ',
      '  ms@   ',
      ' omk#   ',
      '   k#   ',
      '    #k# ',
      '    ### ',
      '        ',
    ],
  },
  {
    name: 'Hřeben',
    par: 14,
    rows: [
      '     ',
      '  ## ',
      ' ok# ',
      ' ### ',
      ' ##  ',
      ' kk  ',
      ' #k@ ',
      '     ',
    ],
  },
  {
    name: 'Brod',
    par: 14,
    rows: [
      '          ',
      ' #k##ks   ',
      ' kk k#omm ',
      ' k#       ',
      ' k#k      ',
      ' ##k      ',
      ' @k#      ',
      '          ',
    ],
  },
  {
    name: 'Labyrint',
    par: 15,
    rows: [
      '        ',
      '  ##    ',
      '  ####  ',
      ' @####  ',
      '    ##o ',
      '        ',
    ],
  },
  {
    name: 'Kladivo',
    par: 16,
    rows: [
      '         ',
      '  @k# #k ',
      ' ##   ## ',
      ' kk#s#mm ',
      ' #ko     ',
      '         ',
    ],
  },
  {
    name: 'Poloostrov',
    par: 17,
    rows: [
      '           ',
      '       kko ',
      ' #k#     # ',
      ' @##kk#k#k ',
      ' kkk   k## ',
      '         k ',
      '         k ',
      '           ',
    ],
  },
  {
    name: 'Výhybka',
    par: 18,
    rows: [
      '       ',
      ' ##    ',
      ' @##   ',
      ' ###   ',
      '  ##   ',
      '  ###  ',
      '   ##o ',
      '       ',
    ],
  },
  {
    name: 'Rozcestí',
    par: 20,
    rows: [
      '          ',
      ' kko      ',
      ' #k       ',
      ' #k       ',
      ' kk#k#  @ ',
      '   k### k ',
      '     kk k ',
      '     #kk# ',
      '          ',
    ],
  },
  {
    name: 'Kotva',
    par: 21,
    rows: [
      '         ',
      '   s##   ',
      '  o ###@ ',
      ' ## mm## ',
      ' ## # ## ',
      ' ####    ',
      '         ',
    ],
  },
  {
    name: 'Střecha',
    par: 22,
    rows: [
      '            ',
      '         @  ',
      ' ###### ### ',
      ' o##  ##### ',
      ' ###  ###   ',
      '            ',
    ],
  },
  {
    name: 'Mělčina',
    par: 25,
    rows: [
      '          ',
      ' k##k@#   ',
      ' kk   k   ',
      ' ###kmk   ',
      ' ##k m#kk ',
      '  kk kosk ',
      '          ',
    ],
  },
  {
    name: 'Přístav',
    par: 31,
    rows: [
      '            ',
      '    kk      ',
      ' #kk##k     ',
      ' o  kkm   s ',
      ' k  #kmk  # ',
      ' #kk  k#  k ',
      ' #kk   @kk# ',
      '            ',
    ],
  },
];

/** Kontrola tvaru úrovně; prázdný seznam znamená, že je v pořádku. */
export function validateLevel(level: LevelSpec): string[] {
  const problems: string[] = [];
  const width = level.rows[0]?.length ?? 0;
  if (width === 0) problems.push('Úroveň nemá žádné řádky.');

  level.rows.forEach((row, i) => {
    if (row.length !== width) {
      problems.push(`Řádek ${i} má ${row.length} znaků místo ${width}.`);
    }
    for (const char of row) {
      if (!' #ksmMo@'.includes(char)) problems.push(`Neznámý znak „${char}" na řádku ${i}.`);
    }
  });

  const count = (char: string): number =>
    level.rows.reduce((sum, row) => sum + [...row].filter((c) => c === char).length, 0);

  if (count('@') !== 1) problems.push(`Startů je ${count('@')}, musí být právě jeden.`);
  if (count('o') !== 1) problems.push(`Cílů je ${count('o')}, musí být právě jeden.`);
  if (count('s') === 0 && (count('m') > 0 || count('M') > 0)) {
    problems.push('Úroveň má mosty, ale žádný spínač, kterým by šly přepnout.');
  }
  return problems;
}
