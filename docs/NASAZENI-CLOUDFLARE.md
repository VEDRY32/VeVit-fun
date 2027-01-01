# Nasazení na Cloudflare Workers

Jeden Worker obslouží portál (statické soubory z `apps/portal/dist`) i API
(`apps/api/src/cloudflare.ts`, cesty `/api/*`). Nastavení je ve `wrangler.jsonc`.
Adresa je **https://games.vevit.cz**.

Realtime (multiplayer) a worker (zálohy, přepočty) tu neběží, stejně jako na Vercelu.

## Nastavení buildu

| Volba | Hodnota |
| --- | --- |
| Root directory | kořen repa |
| Build command | `npm run build:cloudflare` |
| Deploy command | `npx wrangler deploy` |

Název Workeru v Cloudflare musí odpovídat `name` ve `wrangler.jsonc`.

## Databáze (Hyperdrive)

Workers nevěří certifikátu Supabase, přímé spojení proto skončí na
`UnknownIssuer`. Do databáze se chodí přes Hyperdrive:

1. Supabase → Connect → **Direct connection**, zkopírovat adresu s heslem.
2. V kořeni repa:
   `npx wrangler hyperdrive create vevit-fun-db --caching-disabled --connection-string="postgresql://…"`
3. Vypsané ID vložit do `wrangler.jsonc` a odkomentovat blok `hyperdrive`.

**Cache musí být vypnutá.** Jinak by API až minutu vracelo stará data
(odhlášená session, žebříček bez nového výsledku).

## Secrets

Worker → Settings → Variables and Secrets, typ **Secret** (ne proměnné buildu):

| Název | Hodnota |
| --- | --- |
| `SESSION_SECRET` | povinné, `openssl rand -hex 64` |
| `RT_TICKET_SECRET` | povinné, `openssl rand -hex 32` |
| `GAMES_SSO_SECRET` | pro přihlášení; stejné jako ve vevit.cz, aspoň 32 znaků |

`PORTAL_URL` a `DATABASE_SCHEMA` jsou ve `wrangler.jsonc`. Nepovinné:
`GAMES_SSO_ISSUER_URL`, `SESSION_TTL_DAYS`, `RT_PUBLIC_URL`.
`DATABASE_URL`, `NODE_ENV` ani `REDIS_URL` se tu nepoužívají.

Na straně vevit.cz musí být `GAMES_URL=https://games.vevit.cz` a stejné
`GAMES_SSO_SECRET`, jinak přihlášení skončí chybou 401.

Bez povinných secrets nebo Hyperdrive vrací `/api/*` 503 a portál běží
v lokálním režimu.

## Na co si dát pozor

- Tarif Workers Free dává 10 ms CPU na požadavek. Ověřování skóre přehráním
  se do toho nemusí vejít; pak pomůže Workers Paid.
- Omezovač požadavků je v paměti jedné instance, limit na IP je jen orientační.
- Migrace databáze se nespouští samy, viz konec [NASAZENI-VERCEL.md](NASAZENI-VERCEL.md).
