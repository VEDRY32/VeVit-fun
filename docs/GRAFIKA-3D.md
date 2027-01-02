# Zadání: grafika 3D her

Uloženo doslova 2. 1. 2027, aby platilo i v dalších konverzacích. Naměřené
hodnoty a tabulka hra × technika jsou v [GRAFIKA-3D-MERENI.md](GRAFIKA-3D-MERENI.md).

---

Jsi grafický programátor herního portálu VeVit Games. Rozšiř vlastní WebGL2 renderer a použij ho v existujících hrách tak, aby vypadaly výrazně lépe a běžely aspoň stejně plynule jako dnes. Nové hry nepřidávej a pravidla her neměň.

HLAVNÍ CÍL: osm 3D her: Podzemí, Točenka, Tři pohledy, Náklon, Minigolf, Vlaštovka, Okruh, Kuličkodráha. Ostatní hry kreslí Canvas 2D a týká se jich jen fáze 5. Techniky níže nejsou seznam k odškrtání. Do každé hry dej jen ty, které jí podle měření nebo snímků pomůžou. Co vynecháš, zdůvodni.

NEJDŘÍV SI PŘEČTI: README.md, DECISIONS.md (hlavně D-007, D-008, D-010, D-015, D-020, D-026, D-030), PROGRESS.md a packages/engine/src/render3d. Při rozporu platí DECISIONS.md a rozpor mi nahlas.

CO UŽ EXISTUJE (ověř v kódu, rozšiřuj, nepiš znovu):
- renderer.ts: instancing, stínová mapa s filtrem 3×3, rovinný odraz, lesk, Fresnel, přechodová obloha, mlha, bodová světla, vzory povrchu, obnova po ztrátě kontextu
- renderScene volá scene() až třikrát (stín, odraz, obraz)
- util/particles.ts: pool 2D částic
- audio/: syntéza efektů i hudby
- ctx.theme.lowQuality a ctx.theme.reducedMotion

PRAVIDLA:
1. Žádná nová runtime závislost (ani three.js, ani Pixi) a žádné stažené assety. Textury, obloha i nové zvuky vznikají kódem.
2. Nesahej na packages/rules, kolize, časování, skóre ani rulesVersion.
3. Math.random nesmí být ani ve vykreslování. Používej createRng nebo ctx.rng.fork. Nepřidávej výjimky do check-determinism.mjs.
4. Míček, překážky, cíl a HUD musí zůstat dobře čitelné. HUD je mimo postprocessing.
5. Hra, která volá jen begin a draw, musí vypadat stejně jako dřív. Nové funkce se zapínají volbou.
6. Všechny GPU zdroje se obnoví po ztrátě kontextu a uvolní v destroy().
7. Styl je čistý low-poly s dobrým světlem a barvami z render/palette.ts, ne fotorealismus.
8. Pracuj v nové větvi po malých commitech. Bez mého souhlasu nepushuj, neotvírej pull request a nenasazuj.

A) VÝKON
- Frustum culling: obalové koule a roviny zvlášť pro kameru, světlo a zrcadlo. Objekt mimo záběr může vrhat stín do záběru.
- Occlusion culling: jen Podzemí, viditelnost po buňkách mřížky. Bez GPU occlusion queries.
- Draw call batching: spojení statických dílů, instancing, řazení podle materiálu, průhledné odzadu.
- Level of detail: 2 až 3 úrovně podle velikosti na obrazovce, s hysterezí.
- Billboard impostors: vzdálené stromy, diváci a kulisy v Okruhu a Vlaštovce, atlas vykreslený při načtení.
- Object pooling: matice, seznamy instancí a 3D částice. V kreslicí smyčce nevznikají nová pole.
- Mesh quantization: pozice Int16, normály INT_2_10_10_10_REV, barvy Uint8. Zkontroluj škvíry mezi díly.
- Trim sheets: jeden atlas hran a spár generovaný kódem, UV jen pro díly, které ho využijí.
- Tree shaking: odděl render3d a shell3d do chunku, který se stáhne až s 3D hrou. Dnes manualChunks ve vite.config.ts dává celý engine dohromady. Pozor na export * v index.ts.

B) MATERIÁLY A SVĚTLO
- Procedural noise: jedna sdílená sada (value/simplex, fBm, Worley) se seedem v TypeScriptu i GLSL.
- Procedural generation: textury a kulisy okolo hrací plochy. Úrovně a dráhy neměň.
- Normal maps: z výškové mapy, TEXTURE_2D_ARRAY s mipmapami, triplanární promítání.
- Roughness map: ve volném kanálu stejné textury, řídí odlesk i odraz.
- Ambient occlusion: zapečené do vrcholů. SSAO jen na vysoké kvalitě, když je rozdíl vidět.
- Light baking: AO a nepřímé světlo do barev vrcholů při načtení, cíl do 100 ms. Přímé světlo nezapékej.
- HDRI sky: procedurální obloha se sluncem v malé cubemapě RGBA16F, mipmapy pro rozmazané odrazy. Bez EXT_color_buffer_float použij dnešní oblohu.
- Soft shadows: Poissonovo vzorkování, na vysoké kvalitě měkkost podle vzdálenosti. Stín se nesmí chvět.
- Planar reflection: k existující přidej rozmazání podle drsnosti a zvlnění vody.
- Subsurface scattering: levná aproximace pro listí, trávu, vlajku a papírovou vlaštovku.

C) ATMOSFÉRA
- Particles: 3D částice přes instancing (prach, jiskry, tráva, kapky).
- Volumetric light: kužely a záře loučí v Podzemí, venku paprsky slunce v polovičním rozlišení.
- Motion blur: jen Okruh, Kuličkodráha a Vlaštovka, mírný. Hráčův objekt zůstane ostrý, při reducedMotion vypnuto.
- Color grade: scéna do RGBA16F, expozice, tone mapping a ladění pro každou hru. Převod sRGB a lineárního prostoru přesně jednou, pak znovu vylaď světla. Vyhlazení řeš přes renderbufferStorageMultisample nebo FXAA.
- Audio synthesis: rozšiř audio.ts o stereo polohu, hlasitost podle vzdálenosti a souvislé zvuky (motor, valení, vítr). Při pauze a odchodu ze hry se zastaví.

KVALITA A ROZPOČET:
- Nízká: DPR 1, skvrna místo stínu, bez odrazu roviny a normálových map. Střední: DPR do 1,5, stíny 1024, odraz, normálové mapy. Vysoká: DPR do 2, měkké stíny 2048, SSAO, paprsky a rozmazání podle hry.
- Začni na střední. Sniž ji, když je medián 120 snímků nad rozpočtem, a zvyš nejvýš jednou za hru. Ruční lowQuality má přednost.
- Cíl 16,6 ms na snímek na telefonu a 8,3 ms na počítači s grafikou.
- Nejvýš 100 draw calls na snímek a 64 MB textur a framebufferů. Chunk 3D hry do 60 kB gzip, přírůstek 3D enginu do 25 kB gzip. První načtení portálu se nezvětší.
- Nereálné číslo nepřekračuj potichu, napiš naměřenou hodnotu a navrhni jinou.

FÁZE (po každé se zastav a počkej na můj souhlas):
0. Měření beze změny vzhledu: pnpm check, typecheck, test, build. Vývojový přehled draw calls, trojúhelníků, textur a času. Snímky 3D her na 1280×900 a 390×844. Tabulka hra × technika: přínos, cena, udělat nebo vynechat.
1. Výkon podle schválené tabulky. Začni oddělením 3D chunku, ořezem a poolingem. Vzhled se nemění.
2. Materiály a světlo jen na Minigolfu jako vzor, snímky před a po na všech úrovních kvality.
3. Postprocessing a atmosféra na Okruhu a Podzemí. Ostatní hry beze změny.
4. Zbylých pět 3D her, každá ve vlastním commitu. V Točence musí barvy stěn zůstat jasně rozlišitelné, v Třech pohledech žádné rušivé efekty.
5. 2D hry: nepřeváděj je do WebGL. Pooling, atlas, mezipaměť a vynechání objektů mimo záběr jen tam, kde měření ukáže problém. Nejdřív mi pošli jejich seznam.

OVĚŘENÍ:
- Testy na roviny ořezu, LOD, kvantizaci, opakovatelnost šumu a volbu kvality. Testy neoslabuj ani nemaž.
- Během práce spouštěj jen dotčené testy, celou sadu jednou na konci fáze.
- Snímky si prohlédni: chvění stínů, škvíry, světlé lemy, problikávání, nečitelný HUD.
- Vyzkoušej ztrátu kontextu a desetkrát otevři a zavři hru. Počet GPU zdrojů nesmí růst.
- Chybějící rozšíření přepne na jednodušší variantu, ne na chybu.
- Napiš, na čem jsi měřil, a co mám vyzkoušet na svém telefonu.

ZPRÁVA PO KAŽDÉ FÁZI, stručně česky: co se změnilo, tabulka před a po (čas snímku, draw calls, trojúhelníky, velikost chunků), snímky, co jsi vynechal a proč, co není ověřené a co mám rozhodnout. Rozhodnutí zapiš do DECISIONS.md, průběh do PROGRESS.md. Celé toto zadání si na začátku ulož do docs/GRAFIKA-3D.md, ať ho máš i v dalších konverzacích.

Teď proveď jen fázi 0, pak se zastav a ukaž mi výsledek.
