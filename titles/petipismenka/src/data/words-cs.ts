/**
 * Slovníky pro Pětipísmenku (česká verze).
 *
 * `ANSWERS` jsou slova, která hra může zvolit jako tajná: běžná, spisovná,
 * podstatná jména v 1. pádě, bez vlastních jmen a vulgarismů.
 * `ALLOWED` je širší seznam, který hra přijme jako tip — obsahuje navíc
 * přídavná jména a tvary, které by jako tajné slovo byly nefér.
 *
 * Stav: ručně kurátorovaná sada (735 odpovědí, 878 tipů).
 * Cílových ~2 500 slov doplní pipeline v apps/worker/scripts/wordlists;
 * formát dat se tím nemění.
 *
 * Písmena s diakritikou jsou samostatné znaky (á ≠ a) a „ch" se počítá
 * jako dva znaky — viz packages/rules/src/petipismenka/evaluate.ts.
 */

export const ANSWERS: readonly string[] = [
  'banán', 'barva', 'bazén', 'bedna', 'beran', 'bidlo', 'bobek', 'bodák',
  'borec', 'brzda', 'brána', 'brýle', 'bubák', 'budík', 'buřič', 'bílek',
  'cesta', 'chleb', 'cihla', 'datel', 'datum', 'dcera', 'deska', 'dieta',
  'divák', 'dlaha', 'dláto', 'dobro', 'dolar', 'domek', 'dopis', 'drama',
  'dráha', 'duben', 'dudek', 'dveře', 'dálka', 'dárek', 'dýmka', 'dřevo',
  'důlek', 'farma', 'filtr', 'forma', 'fotka', 'garáž', 'haluz', 'hasič',
  'hejno', 'heslo', 'hlava', 'hlína', 'holka', 'holub', 'honba', 'houba',
  'houby', 'hrady', 'hraní', 'hrnec', 'hrách', 'hudba', 'humor', 'jazyk',
  'jedle', 'jehla', 'jehně', 'jelen', 'jeřáb', 'ježek', 'jizva', 'jméno',
  'jádro', 'jídlo', 'kabel', 'kabát', 'kadeř', 'kaluž', 'kanoe', 'kanál',
  'kapka', 'kapsa', 'karta', 'kašna', 'klika', 'kluci', 'klíny', 'klíče',
  'kniha', 'kolej', 'kolem', 'kolík', 'komár', 'komín', 'konec', 'konev',
  'kopec', 'kopie', 'korek', 'koráb', 'korýš', 'kotel', 'kotva', 'koule',
  'kovář', 'kozel', 'košík', 'krize', 'krtek', 'kruhy', 'krása', 'kráva',
  'krčma', 'kufry', 'kvítí', 'kytka', 'kámen', 'křída', 'kůlna', 'kůzle',
  'lahev', 'lampa', 'lampy', 'lanko', 'ledek', 'lesík', 'letec', 'limit',
  'linka', 'listí', 'liška', 'loket', 'louka', 'louže', 'lovec', 'lupen',
  'lávka', 'lázně', 'lékař', 'lžíce', 'madlo', 'maják', 'malba', 'malíř',
  'maska', 'matka', 'metla', 'mince', 'mléko', 'mlýny', 'morče', 'motor',
  'mouka', 'mrazy', 'mrkev', 'mucha', 'mušle', 'mýdlo', 'měsíc', 'mříže',
  'nehet', 'nemoc', 'nitka', 'nosič', 'nožík', 'nudle', 'nábor', 'náhon',
  'nápad', 'nápoj', 'národ', 'násep', 'nůžky', 'obilí', 'objev', 'oblek',
  'obraz', 'obruč', 'oceán', 'odpad', 'okraj', 'oliva', 'opice', 'opora',
  'otisk', 'ovoce', 'ovčák', 'palec', 'palma', 'palác', 'panda', 'panel',
  'panák', 'papír', 'pasta', 'patka', 'patro', 'pecka', 'pekáč', 'penál',
  'pilot', 'pilíř', 'plech', 'plody', 'ploty', 'pluky', 'pobyt', 'podíl',
  'pohyb', 'pojem', 'pokoj', 'pokus', 'pomoc', 'popel', 'porce', 'posel',
  'potah', 'potok', 'pouta', 'pozor', 'prach', 'prkno', 'práce', 'ptáci',
  'pumpa', 'puška', 'pytel', 'pádlo', 'pásek', 'pásmo', 'pátek', 'pírko',
  'písek', 'píseň', 'půlka', 'rakev', 'rande', 'rebel', 'regál', 'rohož',
  'rosol', 'ruina', 'rukáv', 'rybíz', 'rádio', 'rámec', 'salát', 'sedlo',
  'senát', 'sever', 'sirka', 'sirup', 'sklad', 'sklep', 'skoba', 'skála',
  'skříň', 'sloup', 'slovo', 'sluha', 'sláma', 'smetí', 'smysl', 'smích',
  'směna', 'smůla', 'sobol', 'socha', 'sodík', 'sojka', 'sokol', 'sonda',
  'spisy', 'spona', 'sport', 'spěch', 'srdce', 'srnec', 'srnka', 'stopa',
  'stroj', 'strom', 'stádo', 'stěna', 'střed', 'sukno', 'sukně', 'svaly',
  'svetr', 'svíce', 'sádlo', 'sádra', 'sáček', 'síťka', 'tabák', 'tajga',
  'talíř', 'tanec', 'taška', 'tenis', 'teplo', 'terén', 'tečka', 'tlapa',
  'topol', 'torzo', 'trefa', 'trend', 'trest', 'trika', 'trnka', 'tráva',
  'tuleň', 'tulák', 'tužka', 'tvary', 'tykev', 'tyčka', 'tábor', 'tácek',
  'tíseň', 'těsto', 'ubrus', 'uhlíř', 'ulice', 'vagón', 'vazba', 'vařič',
  'vedro', 'vejce', 'verze', 'verše', 'veslo', 'vesta', 'vichr', 'vidle',
  'viník', 'vlaky', 'vlasy', 'vlnka', 'vláda', 'vláha', 'vlčák', 'vodka',
  'vodák', 'vodík', 'voják', 'vojín', 'volno', 'vozík', 'vrata', 'vrták',
  'vrána', 'vrány', 'vydra', 'válec', 'vánek', 'vážka', 'vítěz', 'výběr',
  'výhra', 'výkon', 'výmol', 'výpad', 'výtah', 'výška', 'včela', 'vědro',
  'věnec', 'větev', 'vězeň', 'věšák', 'zbraň', 'zdivo', 'zdroj', 'zebra',
  'zeleň', 'zeman', 'zlato', 'zmije', 'zrada', 'zubař', 'zvuky', 'zvíře',
  'zájem', 'zákal', 'zákon', 'zámek', 'zápas', 'zátka', 'závod', 'závěj',
  'závěs', 'únava', 'úterý', 'čapka', 'řemen', 'řetěz', 'šance', 'šatna',
  'šipka', 'šiška', 'škola', 'šperk', 'štika', 'štěrk', 'šálek', 'šátek',
  'šípek', 'šňůra', 'želva', 'žemle', 'žezlo', 'židle', 'živel', 'život',
  'žluva', 'župan',
  // Rozšíření 12/2026 — přidáno na konec, aby se pořadí starších odpovědí nezměnilo.
  'alarm', 'album', 'anděl', 'archa', 'atlas', 'autor', 'balet', 'balík',
  'balón', 'banka', 'barák', 'barel', 'batoh', 'bedla', 'beton', 'bible',
  'blána', 'blesk', 'blůza', 'bodec', 'bomba', 'botka', 'bouda', 'boule',
  'bratr', 'bridž', 'brloh', 'brouk', 'budka', 'bunda', 'burza', 'buvol',
  'cejch', 'celek', 'chata', 'chlív', 'chlup', 'chrám', 'chůze', 'civil',
  'clona', 'daněk', 'datle', 'dehet', 'dílna', 'dolík', 'doupě', 'droga',
  'drozd', 'dubec', 'dušek', 'děkan', 'džbán', 'fenka', 'fíkus', 'fúrie',
  'guláš', 'gusto', 'halda', 'hanba', 'harfa', 'hasák', 'herec', 'hobit',
  'horko', 'hovor', 'hrana', 'hrdlo', 'hrnek', 'hřbet', 'hvozd', 'hymna',
  'hájek', 'hádka', 'háček', 'hůlka', 'ikona', 'jikra', 'jitro', 'jizba',
  'kakao', 'kamna', 'kasař', 'kavka', 'kloub', 'kmotr', 'kobra', 'koláč',
  'koště', 'kořen', 'krysa', 'krůta', 'kudla', 'kukla', 'kulka', 'kupec',
  'kupka', 'kuřák', 'kánoe', 'labuť', 'laťka', 'lebka', 'lekce', 'lilie',
  'lipan', 'lišta', 'loubí', 'luňák', 'lyžař', 'mamut', 'mapka', 'marka',
  'masáž', 'metro', 'modla', 'motýl', 'mudrc', 'muška', 'myčka', 'myška',
  'místo', 'mládě', 'nafta', 'nájem', 'náplň', 'návod', 'návrh', 'notes',
  'oblak', 'obrna', 'obsah', 'odraz', 'opera', 'orloj', 'osika', 'oslík',
  'pečeť', 'pekař', 'pirát', 'plášť', 'plena', 'pokrm', 'poník', 'poušť',
  'povel', 'prase', 'páska', 'pěšák', 'rajče', 'rampa', 'robot', 'rozum',
  'rytíř', 'sauna', 'sekce', 'seník', 'sifon', 'skluz', 'stráž', 'strýc',
  'šachy', 'šavle', 'šelma', 'šerif', 'šroub', 'štěně', 'taxík', 'tesař',
  'tetka', 'tchoř', 'tlama', 'tonik', 'torba', 'týden', 'úsměv', 'vatra',
  'vikýř', 'višně', 'vozka', 'výlet', 'zajíc', 'zobák', 'žalud', 'žaket',
  'žízeň', 'aroma', 'bajka', 'bidet', 'brada', 'buben', 'bujón', 'celer',
  'deník', 'ekzém', 'email', 'fazol', 'fiala', 'firma', 'fórum', 'fotel',
  'gesto', 'hajný', 'halas', 'hanák', 'herna', 'hmota', 'hokej', 'horal',
  'hosta', 'husák', 'hůrka', 'kahan', 'kočár', 'kokos', 'kombi', 'konto',
  'korál', 'ladič', 'larva', 'legie', 'letka', 'lísek', 'loďka', 'lokaj',
  'lustr', 'luxus', 'macek', 'magie', 'manko', 'menza', 'miska', 'modem',
  'morek', 'mozek', 'nákup', 'nálev', 'nerez', 'norek', 'nosík', 'nugát',
  'obava', 'obnos', 'obora', 'obrys', 'odbor', 'okolí', 'olovo', 'orgán',
  'orkán', 'osada', 'osoba', 'otava', 'ovčín', 'padák', 'panna', 'pasák',
  'pecen', 'penze', 'perla', 'piano', 'pikle', 'pohár', 'porod', 'pošta',
  'poupě', 'pupen', 'revír', 'rodák', 'rokle', 'rorýs', 'rubín', 'rybář',
  'řepka', 'sadař', 'salám', 'samec', 'satén', 'sazba', 'sedák', 'sopka',
  'srpen', 'strop', 'svišť', 'šibal', 'škrob', 'štola', 'šunka', 'tarif',
  'tavba', 'tempo', 'tenor', 'tiket', 'titul', 'tlouk', 'toast', 'topič',
  'totem', 'trasa', 'trumf', 'tunel', 'úloha', 'úroda', 'vápno', 'vědec',
  'víčko', 'vinař', 'višeň', 'volba', 'vrkoč', 'vřesk', 'výlov', 'zadek',
  'zenit', 'zrnko', 'žabka', 'žáček', 'žeton',
];

/** Slova navíc, která hra bere jako tip, ale netipuje je jako tajná. */
const EXTRA_GUESSES: readonly string[] = [
  'blíže', 'dobrý', 'dýchá', 'hodně', 'jarní', 'kapek', 'kapot',
  'klubu', 'korun', 'kosti', 'krabí', 'lehký', 'modrý', 'mokrá',
  'mokrý', 'mysli', 'orlík', 'ovsík', 'plaza', 'stará', 'tahle', 'tehdy',
  'trpký', 'tuhle', 'ujetá', 'vážný', 'zebry', 'žehla',
  'černý', 'hnědý', 'žlutý', 'modrá', 'černá', 'hnědá', 'žlutá', 'velký',
  'mladý', 'dobrá', 'tichý', 'teplý', 'suchý', 'suchá', 'tvrdý', 'měkký',
  'hořký', 'slaný', 'čistý', 'těžký', 'lehká', 'pevný', 'slabý', 'silný',
  'drsný', 'mělký', 'nízký', 'levný', 'drahý', 'chudý', 'pilný', 'běhat',
  'chodí', 'jezdí', 'letět', 'leťme', 'mluví', 'myslí', 'čtení', 'píšeš',
  'sedět', 'stojí', 'ležet', 'snídá', 'vařit', 'pekla', 'pečou', 'pláče',
  'plave', 'skáče', 'zpívá', 'tančí', 'hraje', 'hrají', 'staví', 'bourá',
  'čistí', 'utírá', 'aspoň', 'bohům', 'dobře', 'dosud', 'možná', 'pozdě',
  'právě', 'skoro', 'venku', 'vždyť', 'zatím', 'zítra', 'domov', 'domům',
  'hlavy', 'jména', 'kluků', 'knihy', 'kočky', 'lesní', 'lidem', 'města',
  'mořem', 'nohou', 'rukou', 'řekou', 'vodou', 'zemím', 'dětem', 'holky',
  'bloky', 'hromy', 'hrudi', 'lodní', 'pérák', 'repro', 'trámy', 'blafy',
  'dráty', 'dresy', 'fleky', 'gumák', 'jabko', 'kapsy', 'kecka', 'kmeny',
  'krabi', 'lajna', 'marod', 'mechy', 'pruty', 'rafie', 'starý', 'svatý',
  'škapa', 'úkoly', 'vazák',
];

/** Vše, co hra přijme jako tip. */
export const ALLOWED: ReadonlySet<string> = new Set([...ANSWERS, ...EXTRA_GUESSES]);

/** Tajné slovo pro daný den — stejné pro všechny hráče. */
export function answerForDay(dayNumber: number): string {
  return ANSWERS[dayNumber % ANSWERS.length]!;
}
