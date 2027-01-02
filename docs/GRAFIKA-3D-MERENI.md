# Měření 3D her před úpravou grafiky (fáze 0)

Naměřeno 2. 1. 2027 na větvi `feat/grafika-3d`, než se cokoli změnilo na vzhledu.
Zadání je v [GRAFIKA-3D.md](GRAFIKA-3D.md).

## Na čem a jak se měřilo

- Intel i5-7500, integrovaná grafika Intel HD 630, Linux, Mesa, Chromium 153.
- **Na skutečném telefonu se neměřilo.** „Okno telefonu“ je rozlišení 390×844 s DPR 2
  na stejném počítači. O rychlosti telefonu nic neříká.
- Okno počítače je 1280×900, jednou s DPR 1 a jednou s DPR 2. Plátno hry je menší než
  okno, například Minigolf má 905×679 bodů. Vyhlazení je všude 4× MSAA.
- GPU čas je medián z časovače grafiky. CPU čas je medián práce v jednom snímku.
- Na počítači běžely i jiné programy, takže CPU časy jsou jen orientační. Počty draw
  calls a trojúhelníků na zátěži nezávisí.
- Každá hra běží s pevným seedem. Minigolf se měří na jamce Ostrov, která má vodu.

Zopakování: `pnpm mereni:build` a pak `pnpm mereni cas`, `pnpm mereni snimky` nebo
`pnpm mereni zdroje`. `ONLY=okruh,podzemi` omezí hry, `OKNA=pocitac,pocitac2x,telefon`
rozlišení, `OUT` složku. Ve vývoji přehled zapne `?prehled` v adrese.

## Výchozí hodnoty

Sloupce od CPU dál platí pro počítač s DPR 1.

| hra | GPU ms: počítač | počítač, DPR 2 | okno telefonu | CPU ms | draw calls | trojúhelníky (tis.) | textury a cíle MB | nahráno kB/snímek | chunk hry kB gzip |
|---|---|---|---|---|---|---|---|---|---|
| Podzemí | 3,9 | 15,2 | 2,9 | 1,7 | 137 | 17 | 0,0 | 20 | 9,29 |
| Točenka | 0,7 | 2,4 | 0,7 | 0,5 | 80 | 1 | 0,0 | 0 | 3,55 |
| Tři pohledy | 4,7 | 11,7 | 4,7 | 2,6 | 23 | 1 | 16,8 | 5 | 4,30 |
| Náklon | 4,2 | 12,2 | 3,9 | 1,5 | 32 | 7 | 16,0 | 21 | 5,91 |
| Minigolf | 5,4 | 15,2 | 4,6 | 2,6 | 90 | 114 | 16,9 | 30 | 9,88 |
| Vlaštovka | 3,3 | 9,7 | 2,9 | 2,7 | 52 | 52 | 16,0 | 61 | 6,51 |
| Okruh | 3,3 | 9,9 | 2,8 | 1,5 | 114 | 206 | 16,0 | 213 | 8,37 |
| Kuličkodráha | 1,3 | 4,4 | 1,1 | 1,2 | 27 | 28 | 4,7 | 47 | 4,80 |

Ostatní chunky (gzip): `engine` 27,38 kB, `main` 24,66 kB, `react` 45,68 kB,
`katalog` 12,37 kB. Z enginu je `render3d` 9,6 kB, spolu se `shell3d` 12,0 kB (měřeno
samostatným sbalením, skutečná úspora bude trochu jiná).

Samotné plátno zabere podle odhadu dalších 18 až 21 MB při DPR 1 a 70 až 84 MB při DPR 2.

| hra | obraz: trojúhelníky celkem → v záběru (tis.) | z toho pod 12 px (tis.) | stín: celkem → v záběru světla (tis.) | zrcadlo: celkem → v záběru (tis.) |
|---|---|---|---|---|
| Podzemí | 17,1 → 13,8 | 6,4 | – | – |
| Točenka | 1,0 → 1,0 | 0,0 | – | – |
| Tři pohledy | 0,8 → 0,8 | 0,0 | 0,2 → 0,2 | 0,6 → 0,6 |
| Náklon | 3,5 → 3,5 | 0,0 | 3,1 → 3,1 | – |
| Minigolf | 40,8 → 14,8 | 1,6 | 32,5 → 22,5 | 40,7 → 18,9 |
| Vlaštovka | 37,1 → 31,7 | 19,8 | 21,8 → 3,9 | – |
| Okruh | 120,9 → 15,2 | 4,4 | 86,3 → 3,8 | – |
| Kuličkodráha | 14,2 → 13,0 | 0,5 | 1,1 → 1,1 | 11,7 → 10,8 |

## Co z toho plyne

1. **Brzdí počet bodů, ne trojúhelníky.** Čtyřikrát víc bodů zvedne GPU čas 2,5× až
   3,9×. Tři pohledy mají tisíc trojúhelníků a stojí skoro tolik co Minigolf se 114 tisíci.
   Nejvíc proto pomůže levnější shader, strop DPR a kreslení odpředu dozadu.
2. **Nad limitem 100 draw calls jsou dvě hry:** Podzemí (137) a Okruh (114).
   V Okruhu je jen šachovnice a startovní brána 72 volání (46 v obrazu, 26 ve stínu).
3. **Ořez pomůže hlavně Okruhu**, kde je v záběru osmina trojúhelníků, pak Minigolfu
   a stínům ve Vlaštovce. Ostatním hrám skoro nic.
4. **DPR 2 je na této grafice nad 8,3 ms** u šesti her z osmi. Nové efekty se tam
   nevejdou bez úrovní kvality.

## Zdroje grafiky

- Desetkrát otevřít a zavřít: u všech osmi her je počet zdrojů pokaždé stejný a po
  zavření nezůstane žádný kontext.
- Ztráta a obnova kontextu: všechny hry kreslí dál, bez chyby WebGL.
- `destroy()` neuvolňuje výslovně 2 textury, 1 VAO a 6 shaderů. Zmizí až s kontextem.
  Pravidlo 6 chce výslovné uvolnění, oprava patří do fáze 1.

## Tabulka hra × technika

**A** = udělat, **Z** = vyzkoušet a nechat, jen když je rozdíl vidět nebo naměřený,
**O** = odloženo, **–** = vynechat. Přínos a cena jsou odhad z měření a z kódu, ne naměřený výsledek.

| technika | Podz. | Toč. | Tři p. | Nákl. | Mini. | Vlaš. | Okruh | Kul. |
|---|---|---|---|---|---|---|---|---|
| Ořez podle záběru | A | – | – | – | A | A | A | – |
| Viditelnost po buňkách | A | – | – | – | – | – | – | – |
| Slučování a řazení | A | A | A | A | A | A | A | A |
| LOD | – | – | – | – | – | A | – | – |
| Impostory | – | – | – | – | – | O | O | – |
| Pooling | A | A | A | A | A | A | A | A |
| Kvantizace geometrie | O | O | O | O | O | O | O | O |
| Trim sheets | – | – | – | – | – | – | – | – |
| Oddělený 3D chunk | A | A | A | A | A | A | A | A |
| Sdílený šum | A | – | – | A | A | A | A | – |
| Procedurální kulisy | – | – | – | – | Z | Z | Z | Z |
| Normálové mapy | A | – | – | A | A | – | A | – |
| Drsnost | A | A | – | A | A | – | A | A |
| Zapečené AO | A | – | A | A | A | A | A | – |
| SSAO | – | – | – | – | – | – | – | – |
| Zapečené nepřímé světlo | A | – | – | Z | Z | – | – | – |
| Obloha v cubemapě | – | Z | – | Z | A | A | A | Z |
| Měkké stíny | – | – | A | A | A | A | A | A |
| Rozmazaný odraz a vlnění | – | – | – | – | A | – | – | A |
| Prosvítání | – | – | – | – | A | A | Z | – |
| 3D částice | A | – | – | Z | A | A | A | A |
| Objemové světlo | A | – | – | – | – | Z | Z | – |
| Rozmazání pohybem | – | – | – | – | – | Z | A | Z |
| Ladění barev a HDR | A | – | – | A | A | A | A | A |
| Prostorový a souvislý zvuk | A | – | – | A | A | A | A | A |

### Přínos, cena a důvody

| technika | přínos | cena | proč takto |
|---|---|---|---|
| Ořez | Okruh 207 → asi 19 tis. trojúhelníků za snímek, Minigolf 114 → asi 56 | střední | u ostatních je skoro vše v záběru |
| Viditelnost po buňkách | méně volání a překreslování za zdmi | malá | mřížka už existuje |
| Slučování a řazení | Podzemí a Okruh pod 100 volání, méně zbytečně počítaných bodů | malá | nejlevnější zisk fáze 1 |
| LOD | ve Vlaštovce je 20 z 32 tis. trojúhelníků v objektech pod 12 px | malá | jinde je drobných objektů málo |
| Impostory | žádný měřitelný | velká | po ořezu zbude v Okruhu 15 tis. trojúhelníků a Vlaštovce stačí LOD |
| Pooling | méně úklidu paměti, Okruh teď nahrává 213 kB za snímek | střední | v každém snímku vznikají matice a pole |
| Kvantizace | úspora pod 0,5 MB | střední, riziko škvír | celá geometrie má nejvýš 0,5 MB |
| Trim sheets | malý | velká | hrany zvládne AO a normálová mapa |
| Oddělený 3D chunk | první načtení asi o 10 kB gzip menší | malá | menu ho po 4 s stáhne na pozadí, aby hry šly offline |
| Sdílený šum v textuře | levnější bod, nahradí výpočet vzorů ve shaderu | střední | body jsou hlavní brzda |
| Normálové mapy a drsnost | cihly, dřevo, tráva a asfalt dostanou hloubku | střední | u Točenky, Tří pohledů a papírové Vlaštovky by rušily |
| Zapečené AO | ukotví předměty, za běhu skoro zdarma | střední | počítá se jednou při načtení |
| SSAO | malý navíc k zapečenému AO | velká | Minigolf má při DPR 2 už teď 15,2 ms |
| Obloha v cubemapě | odlesky na kovu a vodě | střední | Podzemí a Tři pohledy oblohu nemají |
| Měkké stíny | přirozenější okraj stínu | střední | Podzemí a Točenka stíny nemají |
| Objemové světlo | atmosféra loučí v Podzemí | střední | venku jen na vysoké kvalitě |
| Rozmazání pohybem | pocit rychlosti | střední | nejvíc ho využije Okruh |
| Ladění barev a HDR | největší změna celkového dojmu | velká | v Točence a Třech pohledech by posunulo barvy, které jsou součástí hry |
| Zvuk | motor, valení, vítr a směr | střední | Točenka a Tři pohledy nemají co ozvučit |

### Schváleno 2. 1. 2027

Tabulka platí. Trim sheets a SSAO se vynechají. Impostory a kvantizace jsou odložené,
ne zamítnuté: chystají se větší 3D hry s rozsáhlým světem a tam se změří znovu.

## Čísla ze zadání, která nevycházejí

- **64 MB textur a cílů s HDR a 4× MSAA.** Minigolf by při DPR 1,5 potřeboval asi 77 MB
  a při DPR 2 asi 138 MB. S FXAA místo MSAA je to asi 22 a 39 MB plus stínová mapa.
  Schváleno: po zapnutí HDR se použije FXAA,
  hry bez HDR zůstanou na dnešním vyhlazení. Ve fázi 3 se ukáže detail tenkých hran před a po.
- **8,3 ms na počítači** zadání vztahuje na počítač s grafikou. Schváleno: pro integrovanou
  grafiku, jako je HD 630, stačí 16,6 ms. Žádná hra se na ní ale nesmí proti výchozímu
  měření zpomalit.
