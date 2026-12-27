# Guild Master (https://svoby93cz.github.io/Guild_Master/)

Idle/manažerská RPG hra v češtině. Spravuješ gildu dobrodruhů: najímáš hrdiny,
vybavuješ je, posíláš na výpravy, zpracováváš suroviny a v kovárně kuješ a
vylepšuješ výbavu.

Hra běží i bez tebe: hrdinové se dají přepnout na automatické opakování výpravy
a po návratu do hry se dopočítá až osm hodin nepřítomnosti. Jde nainstalovat
do telefonu jako aplikace a hraje se i bez internetu.

## Co ve hře je

- **Povolání a typy výprav.** Výpravy jsou bojové ⚔️, lstivé 🗡️ a magické ✨.
  Válečník, tulák a mág mají každý „svůj“ typ (+25 % síly) a vlastní výhodu:
  válečník při neúspěchu ztrácí méně zdraví, tulák přináší víc zlata, mág
  častěji najde magický krystal.
- **Šance na úspěch** u každého tlačítka „Vyslat“, takže je vidět, koho
  poslat. Lebka upozorní, když by hrdina neúspěch nepřežil.
- **Družiny** 2–3 hrdinů na těžké výpravy. Síly se sčítají a pestrá družina
  (různá povolání) dostane bonus.
- **Denní smlouvy**: tři štědré zakázky, které platí jen do půlnoci.
- **Příhody na cestách** (poklad, svitek, skrýš, svatyně) a **úspěchy** –
  každý odemčený úspěch trvale přidá 2 % zlata a XP.
- **Zdraví a odpočinek**: hrdina v gildě se sám léčí, s opakováním vyrazí
  znovu, až by případný neúspěch přežil. Léčivé lektvary (a elixír síly)
  se vaří v alchymii.
- **Kovárna** se čtyřmi dílnami: výroba výbavy (15 % šance na mistrovský
  kus), zpracování surovin, alchymie a vylepšování předmětů až na +10.
  Kořist má úroveň podle výpravy, takže výbava roste s gildou.
- **Síň gildy**: vylepšení, sláva za rozpuštění gildy, úspěchy a statistiky.
- **Truhla** pojme 100 předmětů. Když se při dlouhé nepřítomnosti zaplní,
  nejlevnější nevylepšená kořist se sama prodá. Tlačítko „Prodat nepotřebné“
  nechá jen tolik kusů, kolik hrdinové opravdu využijí.

## Spuštění

Potřebuješ Node.js 20 nebo novější.

```bash
npm install
npm run dev
```

Hra pak běží na <http://localhost:3000>. Vývojový server poslouchá i na
síti, takže si ji rovnou otevřeš v mobilu na adrese `http://<IP-počítače>:3000`
(Vite ji po spuštění vypíše jako „Network"). Na Pop!_OS zjistíš IP příkazem
`hostname -I`.

Další příkazy:

```bash
npm run lint     # typová kontrola (tsc --noEmit, strict)
npm test         # testy herních pravidel (vitest)
npm run build    # produkční build do dist/ včetně service workeru
npm run preview  # náhled produkčního buildu na http://localhost:4173
```

Oba servery (`dev` i `preview`) poslouchají i na síti, takže hra jde
otevřít v mobilu bez dalšího nastavování.

## Hraní na telefonu

Na telefonu má hra spodní lištu se záložkami (Hrdinové, Výpravy, Kovárna,
Sklad, Síň, Kronika), okna se vysouvají zespodu a potvrzení jsou vlastní
dialogy místo systémových.

**Instalace jako aplikace.** Produkční build (`npm run build`, GitHub Pages)
je PWA: v Chrome na Androidu zvol v nabídce ⋮ „Nainstalovat aplikaci“ (nebo
tlačítko v Nastavení hry), v Safari Sdílet → „Přidat na plochu“. Hra se pak
spouští přes celou obrazovku a díky service workeru i bez internetu. Když
vyjde nová verze, hra nabídne tlačítko „Aktualizovat“.

**Přenos postupu** mezi počítačem a telefonem je v Nastavení (ozubené kolo):

- *Kopírovat kód* – zkopíruje kód postupu (`GM2.…`), který stačí vložit na
  druhém zařízení do pole „Nahrát kód“,
- *Sdílet odkaz* – odkaz s postupem (`…#import=GM2.…`); po otevření se hra
  zeptá, jestli postup nahrát,
- *Stáhnout / Nahrát soubor* – celý save jako JSON, třeba na zálohu.

> Service worker se registruje jen v produkčním buildu. Při `npm run dev`
> se nic neukládá do mezipaměti, takže změny jsou vidět hned.

## Sdílení

Hra je čistě statická – nepotřebuje žádný server ani databázi a postup si
ukládá do prohlížeče. Dá se proto vystavit kdekoli.

**GitHub Pages** je nastavená v `.github/workflows/deploy.yml`. Stačí
jednorázově zapnout Settings → Pages → Source: **GitHub Actions**. Potom se
hra nasadí při každém pushi do `main` (nebo ručně tlačítkem *Run workflow*)
na adresu `https://<uživatel>.github.io/Guild_Master/`.

**Jiný hosting** (Netlify, Vercel, vlastní web): stačí nahrát obsah složky
`dist` po `npm run build`. Pokud hra poběží v podadresáři, nastav při buildu
cestu proměnnou `BASE_PATH`, například `BASE_PATH=/hry/guild-master/ npm run build`.
Manifest i service worker pracují s relativními cestami, takže fungují
v kořeni i v podadresáři.

## Struktura

| Cesta | Obsah |
| --- | --- |
| `src/game/rules.ts` | čisté výpočty: úrovně, souboj, šance, zdraví, ceny, vylepšení, sláva, truhla |
| `src/game/quests.ts` | vyhodnocení výpravy, kořist, příhody, generování nekonečné vývěsky |
| `src/game/simulation.ts` | plynutí času – stejné pro běžící hru i offline dopočet |
| `src/game/offline.ts` | dopočet nepřítomnosti (strop 8 h) a přehled „Vítejte zpět“ |
| `src/game/engine.ts` | jeden krok hry: čas, vývěska, denní smlouvy, úspěchy |
| `src/game/actions.ts` | herní akce hráče (vyslat, vybavit, prodat, najmout, rozpustit gildu…) |
| `src/game/crafting.ts` | výroba, zpracování, alchymie a vylepšování předmětů |
| `src/game/daily.ts` | denní smlouvy |
| `src/game/achievements.ts` | úspěchy a jejich bonus |
| `src/game/journal.ts` | zápisy do deníku a knihy výprav (s českým skloňováním) |
| `src/game/save.ts` | migrace starších savů, export a import postupu |
| `src/game/state.ts`, `text.ts` | výchozí stav nové hry, české texty a formát čísel |
| `src/game/__tests__/` | testy herních pravidel |
| `src/hooks/useGameEngine.ts` | React obal: herní smyčka, ukládání, napojení akcí |
| `src/data/constants.ts` | herní obsah – úkoly, výpravy družin, předměty, jména |
| `src/data/recipes.ts` | recepty kovárny a alchymie |
| `src/data/labels.ts` | názvy, ikony a barvy (rarity, suroviny, povolání, lektvary) |
| `src/components/` | uživatelské rozhraní; `ui/` obsahuje okna, dialogy a styly tlačítek |
| `src/pwa.ts`, `src/service-worker.js` | instalace aplikace, offline režim a aktualizace |
| `public/` | ikony a manifest aplikace |
| `scripts/generate-icons.mjs` | vygeneruje PNG ikony (potřebuje Playwright) |
| `src/types.ts` | datové typy včetně podoby uloženého postupu |

### Kde co přidávat

Všechny výpočty patří do `src/game/` jako čisté funkce s předávaným
generátorem náhody (`rng`). Komponenty jen volají akce z `useGameEngine` a
nic samy nepočítají. Stejnou logikou se pak vyhodnocuje běžící hra i offline
dopočet a dá se otestovat bez prohlížeče.

- Nový úkol nebo předmět: `src/data/constants.ts`. Vývěska se skládá z těchto
  úkolů plus generovaných smluv kolem úrovní hrdinů, takže se nový obsah
  objeví i rozehraným gildám.
- Nový recept: `src/data/recipes.ts` – kovárna si ho sama zobrazí.
- Nový úspěch: `src/game/achievements.ts`.

## Uložený postup

Hra se ukládá do `localStorage` pod klíčem `guild_master_save` (průběžně a
při zavření stránky). Do savu jde pouze postup hráče – katalog úkolů a
předmětů se vždy načítá z `src/data/`, takže nově přidaný obsah se objeví
i rozehraným gildám. Starší savy převádí funkce `migrateSave` v
`src/game/save.ts`; když budeš měnit podobu stavu, doplň migraci tam a zvyš
`SAVE_VERSION`.

Součástí savu je i čas zápisu (`savedAt`), ze kterého se při načtení počítá
offline postup (strop osm hodin). Pauza delší než minuta se stejně dopočítá
i ve chvíli, kdy se uspaný telefon nebo karta probudí.

Kód pro přenos (`GM2.`) je save zkomprimovaný gzipem v base64url, bez deníku
a jen s posledními výpravami, aby se vešel do zprávy. Import přijme i starší
`GM1.`, čistý JSON nebo celý odkaz s `#import=`.
