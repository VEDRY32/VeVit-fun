# XP a levely

Zkušenosti jsou hodnotná měna, takže se musí dát vydělat jen hraním.
Cíl: **level 100 za zhruba 7 let průměrného hraní** (820 000 XP).
Pravidla jsou v `packages/rules/src/xp` (čistá, testovaná logika),
připisování v `apps/api/src/routes/xp.ts`, tabulky v `migrations/0002_xp.sql`.
Rozhodnutí a zdůvodnění: D-021 v `DECISIONS.md`.

## Jak se XP počítají

Klient XP nikdy neposílá, jen dostane odpověď serveru. XP se počítá až
po uznaném odeslání hodnoceného běhu přihlášeného hráče:

```
odehraný čas  = min(čas z klienta, čas změřený serverem + 3 s, strop běhu hry)
                − překryv s už započítaným časem
XP za čas     = váha hry × 10 XP × minuty
+ bonus první hry (100 XP, jednou na hru)
+ bonus denní výzvy (50 XP, jednou za hru a den)
→ strop hry za den (300 XP na plné rychlosti, dalších 200 jen za 15 %)
→ celkový strop za den (600 XP na plné rychlosti, dalších 500 jen za 20 %)
→ tvrdý strop 700 XP za den
```

Čas měří server (od `runs/start` po `runs/submit`), takže hráč nemůže tvrdit
delší partii, než kolik uplynulo.

## Proti farmení

Vrstvy, které se doplňují:

| Vrstva | Co brání |
| --- | --- |
| Čas měří server | falešné `durationMs` od klienta |
| `credited_until` na hráči | víc karet / her naráz sčítá čas jednou |
| Denní strop hry (300 XP) | hraní jedné snadné hry dokola |
| Globální denní strop (700 XP) | střídání her, nonstop provoz |
| Minimální doba a minimální skóre | okamžité restarty, prázdné partie |
| Strop délky běhu (`maxRunMinutes`) | nechaná běžící partie |
| Bonusy jednou (`xp_claims`) | opakování první hry / denní výzvy |
| Běh se připíše jednou (`run_id` unikátní) | opakované odeslání téhož výsledku |
| Zámek na hráči při výpočtu | souběžná odeslání čtoucí starý stav stropu |
| Režimy bez XP (`editor`, `trenink`) | vlastní úrovně, trénink |
| Označený / zamítnutý běh | podvržené skóre (viz sanity limity v `runs.ts`) |

Nezvládá to **víc účtů jednoho člověka** — každý účet má vlastní stropy.
Zatím se neřeší.

## Nečinnost: 20 minut = prohra

Klient posílá `POST /api/runs/ping` jednou za minutu, ale jen když hráč
v mezidobí něco udělal (klik, klávesa, dotek). Otevřená karta bez ovládání
se nepočítá. Když od poslední aktivity uplyne víc než 20 minut:

- odeslání výsledku se vezme jako prohra: běh se uzavře bez skóre, bez zápisu
  do žebříčku a **bez XP**,
- pozdní ping prohraný běh neoživí,
- další start hry slot uvolní (běh se uzavře jako „Prohra: nečinnost“).

Migrace `0003_run_activity.sql` přidá `score_runs.last_seen_at`. Bez ní
(`last_seen_at` chybí) API selže při pingu — nasadit migraci dřív než API.

## Přihlášení přes vevit.cz

Cookie `__Host-vvsession` se mezi doménami nepřenese, proto:

1. portál odkáže na `/api/auth/sso/start`; API uloží náhodný `state` do cookie
   `__Host-vvfstate` (10 min) a přesměruje na `…/account/api/games-sso?state=…`,
2. vevit.cz (přihlášenému) vydá ticket `base64url(JSON{uid,nick,exp,n,s}).HMAC`,
   kde `s` je ten `state`, a přesměruje na `GAMES_URL/api/auth/sso?ticket=…`
   (nepřihlášeného pošle na `/account/login`),
3. API her ticket ověří (podpis, platnost 60 s, jednorázový) a hlavně že `s`
   odpovídá cookie z prohlížeče, který přihlášení začal. Pak založí hráče
   `vevit:<uid>`, nastaví `__Host-vvfsession` a state cookie smaže.

Vazba na prohlížeč brání podstrčení cizího ticketu (login CSRF) a znehodnotí
ukradený ticket i v jiném procesu API. Adresa s ticketem se do logů neukládá.

Obě strany sdílejí `GAMES_SSO_SECRET` (aspoň 32 znaků). Bez něj je SSO
vypnuté a v produkci nejde přihlásit nikdo. Přezdívku z webu proženeme
filtrem her; když neprojde, hráč dostane `Hráč xxxx`.

## Kalibrace

Simulace v `apps/portal/src/__tests__/xp.test.ts` (běží v `pnpm test`):

| Hráč | Doba do levelu 100 |
| --- | --- |
| Průměrný (5 dní v týdnu, 40 min denně, všechny hry) | ≈ 7,0 roku |
| Náruživý (víc hodin denně) | > 3 roky, vždy rychleji než průměrný |
| Farmář na všech hrách 24/7 | ≥ 3,2 roku (strop 700 XP/den) |
| Farmář na jedné hře | > 6 let, dlouhodobě pomalejší než střídání |

Nový hráč dosáhne levelu 2 hned první den (čtyři nové hry po deseti minutách).

Chceš-li změnit tempo, stačí posunout `XP_TO_MAX_LEVEL` v `curve.ts`
a znovu spustit test — simulace sama ukáže, kolik let to nově dává.

## Křivka levelů

Úroveň L stojí `round(820 000 · ((L − 1) / 99)^1,6)` XP celkem.

| Level | XP celkem | XP za tenhle level |
| --- | --- | --- |
| 2 | 526 | 526 |
| 3 | 1 594 | 1 068 |
| 5 | 4 832 | 1 783 |
| 10 | 17 684 | 3 037 |
| 15 | 35 859 | 4 009 |
| 20 | 58 453 | 4 845 |
| 25 | 84 945 | 5 592 |
| 30 | 114 983 | 6 278 |
| 40 | 184 714 | 7 519 |
| 50 | 266 141 | 8 637 |
| 60 | 358 229 | 9 665 |
| 70 | 460 210 | 10 625 |
| 75 | 514 717 | 11 084 |
| 80 | 571 480 | 11 530 |
| 90 | 691 547 | 12 391 |
| 95 | 754 748 | 12 805 |
| 99 | 806 788 | 13 132 |
| 100 | 820 000 | 13 212 |

## Hry

`weight` násobí XP za minutu (1,0 = 10 XP/min). Těžší a soustředěné hry
mají víc, nenáročné a snadno automatizovatelné méně. Změna je jediný řádek
v `packages/rules/src/xp/games.ts`.

| Hra | váha | min. sekund | min. skóre | max. minut běhu | násobek stropu |
| --- | --- | --- | --- | --- | --- |
| najezdnik | 1.3 | 30 | 1 | 25 | 1 |
| ozvena | 1.3 | 30 | 0 | 25 | 1 |
| panacci | 1.3 | 45 | 1 | 25 | 1 |
| tocenka | 1.3 | 30 | 0 | 25 | 1 |
| cara | 1.2 | 20 | 0 | 25 | 1 |
| mosty | 1.2 | 45 | 0 | 40 | 1 |
| obrana-veze | 1.2 | 60 | 1 | 25 | 1 |
| paprsek | 1.2 | 30 | 0 | 25 | 1 |
| podzemi | 1.2 | 45 | 1 | 25 | 1 |
| posledni-obrana | 1.2 | 45 | 1 | 25 | 1 |
| poulicni-bitka | 1.2 | 30 | 1 | 25 | 1 |
| pruchody | 1.2 | 20 | 1 | 25 | 1 |
| skladnik | 1.2 | 30 | 0 | 25 | 1 |
| sudoku | 1.2 | 60 | 0 | 40 | 1 |
| super-skokan | 1.2 | 30 | 1 | 25 | 1 |
| tri-pohledy | 1.2 | 30 | 1 | 25 | 1 |
| cihlobijec | 1.1 | 30 | 1 | 25 | 1 |
| dama | 1.1 | 90 | 1 | 40 | 1 |
| hladovec | 1.1 | 30 | 1 | 25 | 1 |
| invaze | 1.1 | 30 | 1 | 25 | 1 |
| jezci-delostrelci | 1.1 | 60 | 1 | 40 | 1 |
| kostka | 1.1 | 20 | 0 | 25 | 1 |
| lovec-uzemi | 1.1 | 30 | 1 | 25 | 1 |
| malovane-krizovky | 1.1 | 60 | 0 | 40 | 1 |
| ohen-a-voda | 1.1 | 30 | 1 | 25 | 1 |
| reversi | 1.1 | 60 | 1 | 40 | 1 |
| sopka | 1.1 | 45 | 1 | 25 | 1 |
| bezec | 1 | 8 | 10 | 25 | 1 |
| bublinar | 1 | 30 | 1 | 25 | 1 |
| ctyri-v-rade | 1 | 45 | 1 | 25 | 1 |
| had | 1 | 10 | 1 | 25 | 1 |
| hledac-min | 1 | 15 | 0 | 25 | 1 |
| kostkopad | 1 | 20 | 0 | 25 | 1 |
| kulickodraha | 1 | 15 | 1 | 25 | 1 |
| mahjong-paskovani | 1 | 60 | 0 | 40 | 1 |
| mavnik | 1 | 8 | 1 | 25 | 1 |
| minigolf | 1 | 60 | 0 | 25 | 1 |
| mlyn | 1 | 90 | 1 | 40 | 1 |
| naklon | 1 | 20 | 1 | 25 | 1 |
| obrana-mesta | 1 | 30 | 1 | 25 | 1 |
| odpal | 1 | 20 | 1 | 25 | 1 |
| okruh | 1 | 30 | 0 | 25 | 1 |
| ovcak | 1 | 30 | 0 | 25 | 1 |
| pasiansy | 1 | 60 | 0 | 40 | 1 |
| petipismenka | 1 | 20 | 0 | 25 | 1 |
| piskvorky | 1 | 45 | 1 | 25 | 1 |
| planetky | 1 | 20 | 1 | 25 | 1 |
| pres-silnici | 1 | 10 | 1 | 25 | 1 |
| rytmoskok | 1 | 20 | 1 | 25 | 1 |
| semafor | 1 | 45 | 1 | 25 | 1 |
| stastna-opice | 1 | 30 | 1 | 25 | 1 |
| utek | 1 | 10 | 1 | 25 | 1 |
| vlastovka | 1 | 15 | 1 | 25 | 1 |
| vodovod | 1 | 30 | 1 | 25 | 1 |
| zdvojka | 1 | 20 | 1 | 25 | 1 |
| zoliky | 1 | 90 | 1 | 40 | 1 |
| lode | 0.9 | 60 | 0 | 40 | 1 |
| osmismerka | 0.9 | 45 | 0 | 25 | 1 |
| spojovacka | 0.9 | 30 | 0 | 25 | 1 |
| clovece | 0.8 | 90 | 1 | 40 | 1 |
| pexeso | 0.8 | 30 | 0 | 25 | 1 |
| prsi | 0.8 | 60 | 1 | 25 | 1 |
| oko-bere | 0.7 | 45 | 1 | 25 | 1 |
| buchtarna | 0.5 | 60 | 1 | 10 | 0.5 |
