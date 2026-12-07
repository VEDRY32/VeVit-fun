# Plán: vylepšení her a nové hry

Datum: 7. 12. 2026 · navazuje na [PLAN.md](../PLAN.md) a [PROGRESS.md](../PROGRESS.md)

Cíl: z 28 her udělat katalog, ke kterému se lidé vracejí (postup, obsah,
zvuk, pocit ze hry), a přidat **36 nových her**, z toho 7 ve 3D.
Celkem by katalog skončil na 64 hrách.

Pořadí je postavené tak, aby se nejdřív udělalo to, co zlepší všechny hry
najednou, a až pak se katalog rozšiřoval.

---

## Stav plnění

Katalog má **64 her** — všech 36 nových je hotových a v portálu.

| Část | Stav |
|---|---|
| S1 hudba, S2 šťáva, S3 postup a hvězdičky | hotovo |
| S4 duch nejlepšího běhu | hotovo: `engine/ghost.ts` ukládá stopu polohy; duch v Super skokanovi a Náklonu (po úrovních), praporek REKORD v Běžci a zlatý sloup v Mávníkovi |
| S5 ověřování úrovní | hotovo po hrách: Kostka (řešič), Průchody (všechny dvojice ústí), Oheň a Voda (robot), Šťastná opice, Čára (nalezená řešení), Ozvěna, Hladovec |
| S6 editor úrovní | Průchody: režim „Vlastní úroveň" — kreslení, zkouška, ověření řešičem a sdílení odkazem `?rezim=editor&uroven=…`; ostatní dlaždicové hry zbývají |
| Obsah | Kostka 30, Super skokan 12, Nájezdník 10, Cihlobijec 20, Hladovec 6, Průchody 10, Šťastná opice 8, Oheň a Voda 6, Pětipísmenka 735 slov |
| Režimy | denní výzva u Kostky, Útěku, Běžce, Lovce území, Hledače min a Pasiánsů; Zdvojka 3×3–6×6; Had pro dva; Sudoku se součtovou (killer) variantou |
| Kuličkodráha | vlastní generátor (D-019 uzavřené) a 3D vykreslení |
| 3D | Náklon, Točenka, Minigolf, Vlaštovka, Tři pohledy, Podzemí, Okruh |

Odchylky od plánu:

- **Čára** — nakreslené čáry jsou pevné, nepadají jako těleso. Padající
  čára se v testech ukázala jako nespolehlivě řešitelná; pevná čára dává
  hlavolam, který jde ověřit a hrát na mobilu.
- **Sudoku** dostalo navíc součtovou variantu (přání během práce).
- Cílové počty úrovní (Průchody 20, Oheň a Voda 15, opice 10) nejsou
  splněné; každá přidaná úroveň má test řešitelnosti, takže přibývají
  pomaleji, ale žádná není nedohratelná.

---

## 1. Co jsem zjistil (výchozí stav)

| Zjištění | Důsledek |
|---|---|
| Engine umí hudbu (`ctx.audio.playMusic`, procedurální sekvencer), **žádná hra ji nepouští** | katalog je potichu, mimo zvukové efekty |
| Engine má ukládání s verzemi a migracemi (`ctx.storage`), **žádná hra ho nepoužívá** | po prohře se začíná od 1. úrovně, žádný výběr úrovní, žádné hvězdičky |
| Částice používají jen 3 hry (Kostkopád, Cihlobijec, Invaze), otřes obrazu žádná | akční a arkádové hry působí „suše" |
| Hry s úrovněmi mají málo obsahu: Kostka 6, Průchody 4, Šťastná opice 4, Super skokan 4, Nájezdník 3, Oheň a Voda 3, Cihlobijec 3, Hladovec 2 bludiště | hra se dohraje za pár minut |
| Pětipísmenka má 210 slov místo cílových ~2 500 | nekonečný režim se rychle opakuje |
| Denní režim má jen 6 her | denní výzvy se točí v malém okruhu |
| Kategorie Karty má jedinou hru (Pasiánsy) | prázdná police na domovské stránce |
| Renderer je jen Canvas 2D; jediné „3D" je pseudo-3D projekce Kuličkodráhy | pro 3D hry chybí základ |
| Kuličkodráha stojí na kódu s neověřenou licencí (D-019) | otevřené riziko, které jde zavřít přepisem |
| Portál běží na Vercelu bez API (lokální režim) | online žebříčky, validace replaye a multiplayer zatím nemají smysl stavět dál |

---

## 2. Vlna 0 — sdílené systémy (zlepší všech 28 her)

Všechno patří do `packages/engine` nebo portálu, ne do jednotlivých her —
stejně jako plošinovková fyzika a `input2` (D-018).

| # | Co | Kde | Velikost |
|---|---|---|---|
| S1 | **Hudba.** 8 procedurálních skladeb jako data (menu, klidná logika, arkáda, akce, napětí, výhra, prohra, boss). Výchozí skladba podle kategorie, hra si může říct o vlastní. Hlasitost hudby už je oddělená. | `packages/engine/src/audio/songs/` | M |
| S2 | **„Šťáva" (game feel).** Sdílené pomůcky: otřes obrazu, krátké zamrznutí při zásahu (hit-stop), záblesk, létající čísla skóre, pružné tweeny. Vše respektuje `reducedMotion` a `lowQuality`. | `packages/engine/src/render/juice.ts` | S |
| S3 | **Postup a výběr úrovní.** Sdílený model `LevelProgress` nad `ctx.storage`: odemčené úrovně, 1–3 hvězdičky, nejlepší čas/tahy. Komponenta výběru úrovní v `packages/ui`. Po prohře „Znovu tuto úroveň", ne od začátku. | engine + ui | M |
| S4 | **Duch nejlepšího běhu.** Hry už nahrávají replay (bitová maska akcí, deterministická logika). Uložit lokálně replay rekordu a přehrávat ho jako poloprůhledného ducha. Běžecké hry: Kuličkodráha, Útěk, Běžec, Mávník, Super skokan. | engine (`replay.ts`) + hry | M |
| S5 | **Formát úrovní + validátor.** Jednotný textový formát dlaždicových úrovní a test, který každou úroveň projde řešičem (Kostka už řešič má a odhalil 2 nedohratelné úrovně). | `packages/rules/src/levels` | S |
| S6 | **Editor úrovní se sdílením odkazem.** Pro dlaždicové hry (Super skokan, Nájezdník, Oheň a Voda, Kostka, Průchody). Úroveň se zakóduje do URL — bez serveru, bez moderace, protože nic se neveřejní na portálu. | portál | L |

Kontrola po vlně 0: kouřový test všech her, žádná hra nesmí ztratit zvuk
po opakovaném restartu (už se to jednou stalo, viz ZPRAVA-OPRAVY 2.8).

---

## 3. Vlna 1 — vylepšení stávajících her

### 3.1 Obsah (největší mezera)

| Hra | Teď | Cíl | Jak |
|---|---|---|---|
| Kostka | 6 úrovní | 30 + denní | generátor úrovní ověřený existujícím řešičem, hvězdičky za počet tahů |
| Průchody | 4 | 20 | ručně, každou projde validátor S5 |
| Šťastná opice | 4 scény | 10 | nové scény (zahrada, půda, loď, hvězdárna…) |
| Super skokan | 4 | 12 ve 3 světech | nové dlaždice: pohyblivé plošiny, pružiny, led |
| Nájezdník | 3 | 10 + boss | druhá zbraň, boss na konci světa |
| Oheň a Voda | 3 | 15 | páky, výtahy, zrcadla světla; dotykové ovládání pro tablet (rozdělená obrazovka) |
| Cihlobijec | 3 | 25 | generátor vzorů cihel + ručně kreslené |
| Hladovec | 2 bludiště | 6 | nová bludiště ověřená na dosažitelnost (test už existuje) |
| Pětipísmenka | 210 slov | ~2 500 | rozšíření slovníku (pipeline ve workeru nebo ručně kurátorovaný seznam) |

### 3.2 Nové režimy

- **Denní režim** pro Útěk, Běžec, Lovec území, Hledač min, Pasiánsy
  (denní rozdání), Kostka (denní úroveň). Seed z data už portál umí.
- **Had:** režim pro dva na jedné klávesnici (`input2` existuje).
- **Lovec území:** úrovně s rostoucím počtem nepřátel místo jediného režimu.
- **Poslední obrana / Pouliční bitka:** obchod mezi vlnami (vylepšení).
- **Panáčci:** kampaň 10 bitev s odemykáním jednotek.
- **Zdvojka:** mřížky 3×3, 5×5, 6×6 (logika velikost už umí, chybí jen režimy).

### 3.3 Pocit ze hry (po S1 a S2)

Průchod všemi akčními a arkádovými hrami: hudba, otřes při zásahu,
částice při zničení, létající skóre. Logické hry jen jemně (animace
vyřešení, zvuk). Měřítko: každá hra má aspoň jednu „odměňující" animaci.

### 3.4 Kuličkodráha bez licenčního rizika

Přepsat generátor dráhy na vlastní algoritmus a tím zavřít D-019. Hned
potom ji převést na skutečné 3D (vlna 2) — stejná logika, nový renderer.

---

## 4. 3D základ

### Rozhodnutí: vlastní malý WebGL2 renderer, ne three.js

| Varianta | Pro | Proti |
|---|---|---|
| **Vlastní WebGL2 renderer** (doporučuji) | ~10–15 kB gzip, stejná filozofie jako zbytek enginu („vlastní engine"), plná kontrola, paleta z `palette.ts` | víc práce na začátku (~1 500 řádků) |
| three.js jako líný chunk | hotové stíny, materiály, rychlý start | ~150 kB gzip na hru, tedy 7× víc než dnešní největší hra (21 kB) |
| Pseudo-3D v Canvas 2D (jako Kuličkodráha) | žádná nová technologie | nejde volně otáčet kamerou, nehodí se na minigolf ani kostku |

Styl: **low-poly s plochým stínováním**, barvy z palety portálu, mlha do
tmavého pozadí `#08090C`. Žádné textury ani modely zvenku — geometrie se
generuje kódem, stejně jako dnešní 2D grafika.

### Co renderer umí (`packages/engine/src/render3d`)

- WebGL2 kontext, ztráta kontextu se ošetří
- generátory sítí: kvádr, válec, koule, rovina, vytažení 2D tvaru, rotační těleso
- perspektivní kamera, sledování cíle, orbit pro hlavolamy
- jedno směrové světlo + okolní světlo, lineární mlha
- instancing (stovky stejných dlaždic jedním voláním)
- kruhové stíny pod objekty místo stínových map (levné, čitelné)
- HUD dál kreslí 2D vrstva nad 3D plátnem
- `lowQuality` → nižší rozlišení, bez vyhlazování

### Pravidla pro 3D hry

- Logika zůstává v `packages/rules`, renderer jen kreslí. Výběr objektu
  myší řeší logika paprskem v čistém kódu, ne GPU.
- **Hodnocené a denní 3D hry počítají goniometrii přes tabulky
  z `fixed.ts`**, ne `Math.sin`/`Math.cos` — ty se mezi prohlížeči
  liší v posledních bitech a replay by se rozešel (D-010).
- **Dlaždice v katalogu:** prohlížeč dovolí jen ~16 WebGL kontextů.
  3D hry proto nekreslí ukázku každá vlastním kontextem — jeden sdílený
  skrytý kontext vykreslí snímek do bitmapy a dlaždice ji animuje ve 2D.
- Mobil: náklon zařízení (DeviceOrientation) jen jako volitelné ovládání;
  iOS chce povolení po kliknutí, takže tlačítko „Ovládat náklonem".
- Rozpočet: chunk 3D hry ≤ 60 kB gzip (limit je 250, ale držíme se
  dnešní štíhlosti).

---

## 5. Nové hry (36)

Názvy jsou česká obecná slova; žádná hra nekopíruje konkrétní titul,
jen žánr nebo vlastní nápad. Každá prochází `scripts/check-ip.mjs`.

### 5.1 Hry ve 3D (7)

| Hra | Kategorie | O čem to je | Velikost |
|---|---|---|---|
| **Náklon** | Logika | nakláníš desku s bludištěm a kutálíš kuličku do jamky; díry, rampy, pohyblivé zdi; na mobilu náklonem telefonu | M |
| **Točenka** | Logika | otočná kostka 2×2, 3×3, 4×4; zamíchání ze seedu, denní zamíchání, nápověda „vrstva po vrstvě" | M |
| **Minigolf** | Spolu | 18 vlastních jamek + generované, horka a dolíky, až 4 hráči u jednoho zařízení | L |
| **Vlaštovka** | Arkády | papírová vlaštovka letí kaňonem, sbírá kruhy, poryvy větru; nekonečný i denní let | M |
| **Podzemí** | Akce | tahové procházení bludiště z pohledu první osoby po polích: klíče, pasti, mapa se kreslí sama | L |
| **Tři pohledy** | Logika | ze tří průmětů (zepředu, z boku, shora) postavíš těleso z kostek — technické kreslení jako hádanka | M |
| **Okruh** | Arkády | závody low-poly autíček proti AI na generovaných tratích, dva hráči na rozdělené obrazovce | L |

Plus **Kuličkodráha 3D** — převod stávající hry (není v počtu nových).

### 5.2 Originály VeVit (8)

| Hra | Kategorie | Nápad | Velikost |
|---|---|---|---|
| **Ozvěna** | Logika | časová smyčka: každý pokus se přehraje jako duch a s minulými já musíš spolupracovat (tlačítka, dveře). Staví přímo na determinismu a replayi enginu | L |
| **Sopka** | Arkády | láva teče ze svahu, kopeš koryta a stavíš hráze, aby obešla vesnici | M |
| **Ovčák** | Arkády | pes nahání stádo do ohrady; ovce se chovají jako hejno (prostorová hash mapa z enginu) | M |
| **Paprsek** | Logika | zrcadla, hranoly a filtry vedou barevné paprsky do cílů | M |
| **Vodovod** | Logika | otáčíš trubky, voda už teče — stihni spojit cestu včas | S |
| **Mosty** | Logika | spojuješ ostrovy mosty podle čísel; generátor s jednoznačným řešením (jako Sudoku) | M |
| **Semafor** | Arkády | řídíš světla na křižovatce, auta nesmí bourat ani stát v koloně | M |
| **Čára** | Logika | nakreslíš čáru, ta spadne jako fyzikální těleso a má dostat míček do koše | L |

### 5.3 Žánrovky ze zbytku původního katalogu (13)

| Hra | Kategorie | Žánr | Velikost |
|---|---|---|---|
| **Malované křížovky** | Logika | obrázkové křížovky, generované i ručně kreslené motivy | M |
| **Osmisměrka** | Logika | hledání českých slov v mřížce, tajenka | S |
| **Skladník** | Logika | tlačení beden na místa, vlastní úrovně ověřené řešičem | M |
| **Spojovačka** | Logika | spojit dvojice barev čarami tak, aby vyplnily celou plochu | S |
| **Mahjong páskování** | Logika | odebírání volných dvojic kamenů z hromady | M |
| **Planetky** | Arkády | loď s setrvačností rozstřeluje balvany na menší | S |
| **Přes silnici** | Arkády | postavička přebíhá silnice a řeky, nekonečný svět | M |
| **Bublinář** | Arkády | střílení barevných bublin, trojice padají | M |
| **Obrana města** | Arkády | sestřeluješ padající rakety, než dopadnou na město | S |
| **Rytmoskok** | Arkády | skákání do rytmu hudby — využije sekvencer z S1 | L |
| **Ježčí dělostřelci** | Spolu | tahové dělostřelectvo na zničitelném terénu, vítr, 2–4 hráči | L |
| **Obrana věže** | Akce | stavíš věže podél cesty, vlny nepřátel, vylepšování | L |
| **Buchtárna** | Arkády | pekárna na klikání s vylepšeními, postup se ukládá (S3) | M |

Vypouštím **Trojky**, **Balónky** a **Válku panáčků**: jsou příliš blízko
konkrétním hrám a jejich žánr pokryje Zdvojka, Obrana věže a Panáčci.
**Přihořívá** zůstává blokované, dokud nepoběží server (PLAN.md §6).

### 5.4 Karty a deskovky (8)

Kategorie Karty má teď jedinou hru. České lidové hry jsou volné a portál
s doménou `.fun` pro české publikum je má mít.

| Hra | Kategorie | Popis | Velikost |
|---|---|---|---|
| **Prší** | Karty | mariášové karty, sedmy, esa, svršek mění barvu; AI ve 3 obtížnostech | M |
| **Oko bere** | Karty | sbírej k 21, bankéř hraje podle pravidel | S |
| **Žolíky** | Karty | vykládání postupek a skupin proti AI | L |
| **Člověče, nezlob se** | Spolu | 2–4 hráči, kombinace lidí a AI u jednoho zařízení | M |
| **Lodě** | Spolu | rozmísti lodě, střílej naslepo; proti AI i dva hráči s přepínací obrazovkou | S |
| **Dáma** | Spolu | česká pravidla, povinné braní, AI s minimaxem (z Čtyř v řadě) | M |
| **Reversi** | Spolu | otáčení kamenů, AI s minimaxem | S |
| **Mlýn** | Spolu | tři fáze hry, AI | S |

Karetní grafika se kreslí procedurálně jako u Pasiáns; sdílený balíček
karet (mariášové i francouzské) do `packages/engine/src/render/cards.ts`,
aby si ho Pasiánsy, Prší, Oko bere a Žolíky nevyráběly každá zvlášť.

---

## 6. Pořadí práce

| Vlna | Obsah | Proč v tomhle pořadí |
|---|---|---|
| **0** | S1–S5 (editor S6 až na konci) | zlepší všech 28 her najednou a každá nová hra je dostane zadarmo |
| **1** | obsah stávajících her, denní režimy, pocit ze hry, Kuličkodráha bez D-019 | stávající hry jsou nejkratší cesta ke spokojenému hráči |
| **2** | 3D renderer + Kuličkodráha 3D, Náklon, Točenka | renderer se ověří na jednoduchých scénách, než přijdou velké hry |
| **3** | rychlé logické hry: Vodovod, Osmisměrka, Spojovačka, Mosty, Malované křížovky, Skladník, Paprsek, Mahjong páskování | diskrétní logika, generátor + řešič, malé riziko; zaplní kategorii Logika |
| **4** | karty a deskovky (8) + Planetky, Obrana města, Bublinář, Přes silnici | zaplní prázdnou kategorii Karty; sdílený balíček karet a minimax |
| **5** | velké 3D: Minigolf, Vlaštovka, Tři pohledy, Podzemí, Okruh | renderer už je ověřený |
| **6** | originály: Ozvěna, Sopka, Ovčák, Semafor, Čára + Rytmoskok, Obrana věže, Ježčí dělostřelci, Buchtárna | nejvíc nejistoty v herním designu — prototyp → ověření → obsah (jako F4) |
| **7** | editor úrovní (S6) | potřebuje ustálený formát úrovní z vln 1–6 |

### Blokované přístupy (ne prací)

Čekají na hostování API a realtime serveru, ne na kód:

- online žebříčky a validace replaye u dalších 8 deterministických her
  (seznam v ZPRAVA-NOVE-HRY §6)
- online multiplayer (souboj v Kostkopádu, deskovky přes síť)
- Přihořívá, Šachy (Stockfish jako izolovaný GPL worker)

---

## 7. Hotovo znamená (každá hra, nová i upravená)

Podle zvyklostí projektu:

- logika v `packages/rules/src/<slug>` s testy, žádné `Math.random`/`Date.now`
- `pnpm check` (IP + determinismus), `pnpm typecheck`, `pnpm test` projdou
- kouřový test: desktop i mobil, 0 chyb v konzoli, poměr stran sedí na manifest
- `renderAttract` pro dlaždici, nápověda ovládání, dotykový overlay kde dává smysl
- vlastní chunk, 2D hra ≤ 30 kB gzip, 3D hra ≤ 60 kB gzip
- úrovně prošly řešičem (S5)
- zápis do PROGRESS.md, rozhodnutí do DECISIONS.md

---

## 8. Rozhodnutí, která jsem udělal za tebe

Opravíš je jedním slovem:

1. **3D přes vlastní WebGL2 renderer**, ne three.js — kvůli velikosti a stylu projektu.
2. **Nejdřív sdílené systémy a stávající hry**, nové hry až od vlny 2.
3. **Vypuštěné Trojky, Balónky, Válka panáčků** — blízko konkrétním hrám.
4. **České karetní a deskové hry** jako nová priorita (prázdná kategorie Karty).
5. **Editor úrovní jen se sdílením odkazem**, žádná veřejná galerie (odpadá moderace).
6. **Multiplayer přes síť mimo plán**, dokud nepoběží server.
