# AGENTS.md — poznámky pro další sezení

Tento soubor je určený tobě (dalšímu AI agentovi), který bude na projektu pracovat. Cílem je
rychle pochopit, jak je aplikace postavená, co se nesmí rozbít a jak ji otestovat.

## Co je to za projekt

Statická webová aplikace pro procvičování matematiky (zlomky + geometrie) v češtině, angličtině
a vietnamštině. Běží čistě v prohlížeči, offline, bez serveru, bez buildu a bez závislostí.

**Tvrdá pravidla:**

- žádný build krok, žádné `npm`, žádné CDN knihovny, žádné externí fonty;
- aplikace musí jít otevřít dvojklikem na `index.html`;
- veškeré UI texty patří do překladových souborů, ne do JS/HTML napevno;
- výchozí jazyk je čeština (`<html lang="cs">`), ale aktuální jazyk řídí i18n engine;
- veřejná rozhraní (`window.MatikaArithmetic`, `window.MatikaGeometry`, `window.MatikaI18n`)
  udržuj kompatibilní – `js/app.js` je volá;

## Rychlý start

1. Otevři `index.html` v prohlížeči (nebo použij browser tool v OpenCode).
2. Pro reálné testování `localStorage` je lepší spustit statický server:
   `py -3 -m http.server 8000` a otevřít `http://localhost:8000/`.
3. Všechny změny se projeví po reloadu, žádný watcher není potřeba.

## Mapa souborů

| Soubor | Co dělá |
| --- | --- |
| `index.html` | kompletní DOM obou sekcí, hlavička s přepínačem jazyka a motivu, fullscreen tlačítko, `data-i18n` atributy |
| `styles.css` | všechny styly; světlá i tmavá paleta přes CSS proměnné, responzivita, fullscreen, plátno |
| `js/lang-cs.js` | český slovník (`window.MatikaTranslations.cs`) |
| `js/lang-en.js` | anglický slovník (`window.MatikaTranslations.en`) |
| `js/lang-de.js` | německý slovník (`window.MatikaTranslations.de`) |
| `js/lang-es.js` | španělský slovník (`window.MatikaTranslations.es`) |
| `js/lang-vi.js` | vietnamský slovník (`window.MatikaTranslations.vi`) |
| `js/i18n.js` | engine překladů, detekce jazyka, `t`, `tp`, `apply`, `set`, persistence |
| `js/arithmetic.js` | výpočet zlomků, generování kroků, výsledek, historie |
| `js/geometry.js` | plátno, kreslení, výpočty geometrie, transformace, historie, fullscreen |
| `js/app.js` | start: záložky, jazyk, motiv, napojení modulů |
| `README.md` | uživatelská dokumentace (čeština) |

## Načítání a bootstrap

V `index.html` na konci body, všechno s `defer`, v tomto pořadí:

```
lang-cs.js → lang-en.js → lang-de.js → lang-es.js → lang-vi.js → i18n.js → arithmetic.js → geometry.js → app.js
```

`js/app.js` na `DOMContentLoaded`:

1. naváže klikání na `.tab[data-page]` a přepíná `.page.active`;
2. zavolá `MatikaI18n.init()`;
3. zavolá `initTheme()`;
4. zavolá `MatikaArithmetic.init()` a `MatikaGeometry.init()`;
5. poslouchá `document` událost `matika:lang` a při změně jazyka volá
   `MatikaArithmetic.refresh()`, `MatikaGeometry.refresh()` a `syncThemeLabels()`.

Při přepnutí na geometrii se volá `MatikaGeometry.resize()` (synchronně i v `requestAnimationFrame`),
protože canvas v hidden sekci nemá rozměry.

## i18n — jak přidat nebo změnit text

Slovník je objekt `window.MatikaTranslations.<kód>` s plochými klíči typu `geo.stat.area`.
Engine drží aktuální jazyk v `MatikaI18n.get()`.

**API:**

- `t(key, params)` – vrátí text, `{placeholders}` nahradí z `params`; když klíč chybí, zkusí
  češtinu, pak vrátí samotný klíč;
- `tp(base, n)` – plurál; čeština používá `base.one` / `base.few` / `base.many`,
  angličtina, němčina a španělština `base.one` / `base.other`, vietnamština vždy `base.other`;
- `set(code)` – nastaví jazyk, uloží do `localStorage` (`matika-lang`), zavolá `apply()`
  a vyhodí `CustomEvent('matika:lang', { detail: { lang } })` na `document`;
- `apply()` – projde DOM a přeloží atributy (viz níže), nastaví `document.title`,
  `meta[name=description]`, `<html lang>` a synchronizuje vlastní přepínač jazyků;
- `init()` – detekce z `localStorage` → `navigator.language` → `cs`, sestaví nabídku
  `#lang-menu` s vlaječkami a naváže klikání i klávesnicovou navigaci.

**Atributy v HTML:**

- `data-i18n` – `textContent` (používej jen na listových prvcích bez dětí!);
- `data-i18n-html` – `innerHTML` (např. `arith.emptyHtml`, `geo.emptyInfo`);
- `data-i18n-title` – atribut `title`;
- `data-i18n-aria` – atribut `aria-label`;
- `data-i18n-placeholder` – atribut `placeholder`.

**Postup při novém textu:**

1. přidej klíč do všech souborů `js/lang-*.js` (cs, en, de, es, vi — stejné klíče, stejné placeholdery);
2. použij ho v HTML atributem, nebo v JS přes `t('...')` / `tp('...', n)`;
3. ověř, že v žádném jazyce nechybí (chybějící klíč tiše spadne do češtiny).

Klíčové skupiny: `app.*`, `nav.*`, `tab.*`, `lang.*`, `theme.*`, `arith.*`, `op.*`, `error.*`,
`step.*`, `geo.*`, `geo.stat.*`, `geo.sub.*`, `geo.transform.*`, `geo.history.*`, `geo.hint.*`, `geo.toast.*`.

**Pozor na jazykově závislé formátování čísel:** `fmt()` v geometrii a `decimalInfo()`
v aritmetice volí desetinný separátor podle `MatikaI18n.get()` – angličtina `.`, ostatní `,`.
Nikdy nehardcoduj čárku ani tečku. Záporná čísla používají typografické mínus `−` (`MINUS`).

## Motiv (světlý / tmavý)

- `<html data-theme="light|dark">`; v `<head>` je malý inline skript, který načte
  `localStorage['matika-theme']`, jinak `prefers-color-scheme` – brání bliknutí.
- Všechny barvy jsou CSS proměnné v `:root` a přepisují se v `:root[data-theme="dark"]`.
- Přepínač `#theme-toggle` je v `js/app.js`; po přepnutí ukládá, volá `syncThemeLabels()`
  a `MatikaGeometry.refresh()`, aby se plátno překreslilo novou paletou.
- Plátno nesmí mít natvrdo zapsané barvy pozadí/mřížky/os. `draw()` volá `readPalette()`,
  která čte `--canvas-bg`, `--grid-line`, `--axis-line`, `--axis-label`, `--label-halo`,
  `--shape-fill`, `--selected-fill` do objektu `P`. Barvy útvarů a pomocných konstrukcí jsou
  v konstantě `COLORS` a jsou záměrně stejné v obou motivech.
- Po změně motivu mimo `#theme-toggle` je potřeba zavolat `MatikaGeometry.refresh()`.

## Geometrie (`js/geometry.js`)

Export: `window.MatikaGeometry = { init, resize, refresh }`.

**Souřadnice:** 1 jednotka = 40 px (`UNIT`). `origin` je střed plátna, `toScreen`/`toWorld`
převádějí mezi světem a pixely. Kreslení vždy přes `draw()`.

**Stav (`state`):** `shapes`, `selected`, `mode`, `grid`, `snap`, `features`, `draft`,
`circleDraft`, `pointer`, `hoverVertex`, `hoverShapeId`, `drag`, `ghost`, `lastTransform`,
`history`, `nextId`.
Tvar je mnohoúhelník `{ id, pts: [{x,y}] }`, nebo kružnice `{ id, type: 'circle', center: {x,y}, radius }`.
Vždy používej `isCircle()`, `cloneShape()`, `shapeCenter()`, `transformState()`, `translateShape()`,
`rotateShape()` a `scaleShape()`; nikdy nepředpokládej, že každý tvar má `pts`.

**Režimy:** `select`, `draw`, `circle`, `translate`, `rotate`, `scale`. Názvy se berou z `t('geo.' + mode)`,
hinty z `t('geo.hint.' + mode)`. `setMode()` odmítne neznámý režim pomocí toho, že `t()` vrátí
klíč – při refaktoru tuto pojistku aktualizuj.

**Kružnice:** v režimu `circle` drží `state.circleDraft = { center, radius }`; `pointerdown` nastaví
střed, `pointermove` mění poloměr (`circleRadius()`, při zapnutém snapu celá čísla) a `pointerup`
zavolá `finishCircle()`. Příliš malý poloměr se odmítne toastem. `Escape` draft zruší. Kružnice se
kreslí přes `drawCircleShape()` (střed, poloměr, výplň), náhled přes `drawCircleDraft()` a vybraná
kružnice má navíc vyznačený střed `S` a poloměr. `renderInfo()` má pro kružnici samostatnou větev
(obvod, obsah, průměr, rovnice); `drawFeatures()` se pro kružnici rovnou vrací.

**Historie:** `pushHistory(action)` před každou mutací uloží snapshot `{ before, after, action }` (tvary a výběr), max 60 položek; `after` doplní `commitHistory(action)` po dokončení změny (u tažení až v `onPointerUp`). Když tah skončí bez pohybu (`d.moved === false`), `onPointerUp` poslední položku odebere (`state.history.pop()`) a zavolá `renderHistory()`. `undo()` obnoví `entry.before` přes `restoreSnapshot()` (deep copy) a vyčistí `ghost`/`lastTransform`/`draft`. `renderHistory()` kreslí seznam do `#geo-history-list` (nejnovější první, číslované kroky); klik na položku zavolá `restoreHistory(i)`, který obnoví `entry.after`, zkrátí historii na `i + 1` a ukáže toast. Popisky kroků jsou překladové klíče `geo.history.*` s parametry; čísla formátuj až při renderu přes `fmt()`, ať se mění desetinný separátor podle jazyka. `refresh()` musí kromě `renderInfo()` volat i `renderHistory()`.

**Interakce s plátnem (důležité invarianty):**

- `findVertexAt()` hledá vrchol ve všech tvarech od nejvyššího; používá se ve všech režimech
  kromě `draw` a `circle`, takže body lze přetahovat i v režimu Posunout/Otočit/Změnit velikost;
  `hitVertex()` i `findEdgeAt()` kružnice přeskakují;
- `hitShape()` u kružnice vybírá bod uvnitř kruhu (s tolerancí k obvodu), u mnohoúhelníku testuje
  `pointInPolygon()`;
- `Alt` + klik na vrchol jej smaže (`deleteVertexAt`), minimum jsou 3 vrcholy;
- dvojklik na hranu přidá vrchol (`onDoubleClick` → `findEdgeAt` → `addVertexOnEdge`);
- přichytávání je `snapPoint()` = zaokrouhlení na celé jednotky; při tažení vrcholu drží
  `Shift` přichytávání vypnuté (volné souřadnice);
- tažení vrcholu nesmí být aktivní v režimu `draw` (tam klikání přidává body do `draft`);
- transformace tažením ukládají `d.snapshot = cloneShape(...)`; v `onPointerMove` je aplikuj přes
  `translateShape/rotateShape/scaleShape` a `state.ghost = cloneShape(d.snapshot)`;
- po každé mutaci volej `renderInfo()`, `updateUI()` (kde to dává smysl) a `draw()`;
- `lastTransform` se nastavuje jen u skutečných transformací, jinak ho vyčisti; u kružnice nese
  `circle: true` a `before/after = { center, radius }`, u mnohoúhelníku pole bodů;
- `renderInfo()` skládá panel výpočtů; používá `VERTEX_NAMES`, `fmt()` a překladové klíče
  `geo.stat.*`, `geo.sub.*`, `geo.formula` (placeholdery `{x1}`…`{ty}`), pro kružnici
  `geo.formula.circle`;
- `transformHTML()` překládá popisy posunutí/otočení/stejnolehlosti; pro kružnici používá
  `geo.mapping.circle`.

**Fullscreen:** cílem je `.canvas-wrap` (rodič canvasu). Tlačítko `#toggle-fullscreen`,
klávesa `F` (mimo input/select/textarea). `fullscreenchange` aktualizuje popisek/ikonu
(`geo.fullscreen` vs `geo.exitFullscreen`) a v `requestAnimationFrame` zavolá `resize()`.
`ResizeObserver` sleduje přímo canvas, ne rodiče.

**Resize:** `resize()` bere `getBoundingClientRect()`, násobí `devicePixelRatio`, nastaví
`canvas.width/height` a střed. Když je canvas skrytý (0×0), nic nedělá.

`init()` vždy přidá ukázkový trojúhelník (`addDemoShape()`); tvary se mezi reloady neukládají.

## Aritmetika (`js/arithmetic.js`)

Export: `window.MatikaArithmetic = { init, refresh }`.

- `currentOp` je aktuální operace (`+`, `−`, `×`, `÷`); operátory jsou `.op[data-op]`.
- `compute()` přečte vstupy, zavolá `buildSteps()`, vykreslí výsledek a kroky a přidá historii.
- Chyby se vyhazují přes `fail(key)` – vytvoří `Error` s vlastností `matikaKey`, aby šly
  po změně jazyka znovu přeložit. `lastCalc` a `lastError` drží poslední stav.
- `refresh()` po změně jazyka znovu vykreslí historii, případně chybu, nebo znovu spočítá
  poslední příklad (bez přidání do historie). Prázdný stav používá `arith.emptyHtml`.
- Historie je uložená v `localStorage` pod klíčem `matika-arith-history` (max 6 položek, nejnovější první); při startu ji načte `loadHistory()` s validací a `addHistory()` ji ukládá přes `saveHistory()`. Stejný příklad se před vložením deduplikuje. Kliknutím na `.history-item` se příklad načte.
- Kroky jsou objekty `{ title, body, math }`; `renderSteps()` sestaví DOM a badge přes
  `tp('arith.steps', n)`.

## Užitečné selektory a ID

- stránky: `#page-arithmetic`, `#page-geometry`, `.page.active`, `.tab[data-page]`;
- hlavička: `#lang-picker`, `#lang-toggle`, `#lang-menu`, `#lang-current`, `#lang-flag`, `#theme-toggle`;
- aritmetika: `#fraction-form`, `#a-num`, `#a-den`, `#b-num`, `#b-den`, `#arith-error`,
  `#arith-result`, `#result-frac`, `#result-decimal`, `#result-mixed`, `#history-list`,
  `#steps-badge`, `#arith-steps`, `.op[data-op]`, `.example[data-a][data-b][data-op]`, `.step`;
- geometrie: `#geo-canvas`, `#canvas-badge`, `#canvas-hint`, `#shape-badge`, `#geo-info`,
  `#geo-history-list`, `#toggle-fullscreen`, `#draw-actions`, `#finish-shape`, `#undo-point`, `#cancel-draw`,
  `#toggle-grid`, `#toggle-snap`, `#f-centroid`, `#f-altitudes`, `#f-circum`, `#f-incircle`,
  `#f-sidebis`, `#f-anglebis`, `#dx`, `#dy`, `#apply-translate`, `#angle`, `#scale-k`,
  `#center-mode`, `#apply-rotate`, `#apply-scale`, `#delete-shape`, `#clear-canvas`,
  `#undo`, `#mode-hint`, `#toast`; nástroje `.tool[data-mode]`.

## Časté chyby a pitfally

- **`position: fixed` uvnitř `.page`**: `.page.active` má animaci `fadeUp` s transformací,
  takže vytváří containing block. `#toast` proto musí zůstat přímým dítětem `<body>`,
  jinak se pozicuje vůči stránce a zmizí z viewportu.
- **`[hidden]`**: v CSS je `[hidden] { display: none !important; }` – neodstraňuj, jinak
  přestanou fungovat `.hidden = true` u výsledku/chyby.
- **i18n a `textContent`**: `data-i18n` nesmí být na prvku, který obsahuje SVG/ikonu nebo
  další potomky – přepíše je. Ikony nech v samostatných elementech nebo použij `data-i18n-title`.
- **Chybějící překlad**: klíč se tiše vezme z češtiny. Testuj ve všech jazycích (EN/DE/ES/VI) a kontroluj klíče.
- **Přepínač jazyků není `<select>`**: `#lang-menu` je vlastní seznam s vlaječkami (inline SVG), protože
  nativní `<option>` neumí vykreslit vlaječky offline na všech platformách. Položky se generují
  v `js/i18n.js` z `LANGS` a `FLAGS`; nový jazyk přidej na obě místa a nezapomeň na `js/lang-*.js`
  a `<script>` v `index.html`.
- **Fullscreen v automatizovaném prohlížeči**: `requestFullscreen()` může tiše selhat
  (chybí user activation / Electron). Ověř, že handler volá API, stubem:
  `wrap.requestFullscreen = () => { calls++; return Promise.resolve(); };`.
- **`localStorage` v automatizovaném prohlížeči**: při reloadu se někdy profil resetuje
  a klíče zmizí. Persistenci ověř tak, že nastavíš `localStorage`, zavoláš
  `MatikaI18n.init()` znovu a zkontroluješ `document.documentElement.lang`.
- **Testování ukazatele**: syntetické události musí mít `pointerId`, `pointerType: 'mouse'`,
  `button: 0`, `buttons: 1` (down/move) a `buttons: 0` (up). Pro dvojklik použij
  `new MouseEvent('dblclick', ...)`. Pro `Alt` přidej `altKey: true`.
- **Klávesové zkratky**: handler ignoruje `input`, `select`, `textarea`; při testu volej
  `document.activeElement.blur()`, jinak `F`/`Enter` nic neudělá.
- **Dlouhé zápisy**: velké soubory zapisuj po částech (write + edit), jinak může tool
  oříznout výstup.
- **PowerShell**: nepoužívej `<<'PY'`; funguje `@' ... '@ | py -3 -`. Nezávislé příkazy spouštěj
  jako samostatné tool cally, neřetězení přes `;` dělá nepřehledný výstup.

## Rychlé testovací recepty

**Přepnutí jazyka a motivu:**

```js
// přes API (spolehlivé i bez otevřené nabídky)
MatikaI18n.set('de');

// přes UI: otevřít nabídku a kliknout na položku
document.getElementById('lang-toggle').click();
document.querySelector('#lang-menu [data-lang="es"]').click();
document.getElementById('theme-toggle').click();
```

**Kreslení a tažení na plátně:**

```js
const c = document.getElementById('geo-canvas');
const r = c.getBoundingClientRect();
const pt = (x, y) => ({ x: r.left + r.width / 2 + x * 40, y: r.top + r.height / 2 - y * 40 });
const ev = (type, p, extra) => c.dispatchEvent(new PointerEvent(type, Object.assign({
  clientX: p.x, clientY: p.y, bubbles: true, pointerId: 1,
  pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1
}, extra || {})));
ev('pointerdown', pt(0, 0)); ev('pointerup', pt(0, 0)); // klik = bod
ev('pointerdown', pt(4, 0)); ev('pointermove', pt(5, 0)); ev('pointerup', pt(5, 0)); // tah
```

**Kružnice:**

```js
document.querySelector('.tool[data-mode="circle"]').click();
ev('pointerdown', pt(2, 1));  // střed
ev('pointermove', pt(6, 1));  // poloměr (se snapem celá čísla)
ev('pointerup', pt(6, 1));    // vznikne kružnice, režim se přepne na select
// výběr, posun tažením středu, změna velikosti v režimu scale, otočení kolem počátku
```

**Kontrola překladových klíčů (Python):**

```py
import re, pathlib
html = pathlib.Path('index.html').read_text(encoding='utf-8')
js = ''.join(pathlib.Path(f'js/{n}.js').read_text(encoding='utf-8')
             for n in ('arithmetic', 'geometry', 'app'))
used = set(re.findall(r'data-i18n(?:-html|-title|-aria|-placeholder)?="([^"]+)"', html))
used |= set(re.findall(r"\b(?:t|tp)\(\s*'([a-zA-Z0-9_.]+)'", js))
used |= set(re.findall(r"'([a-zA-Z0-9_]+\.[a-zA-Z0-9_.]+)'", js))
used |= {'geo.' + m for m in ('select', 'draw', 'circle', 'translate', 'rotate', 'scale')}
used |= {'geo.hint.' + m for m in ('select', 'draw', 'circle', 'translate', 'rotate', 'scale')}
for code in ('cs', 'en', 'de', 'es', 'vi'):
    txt = pathlib.Path(f'js/lang-{code}.js').read_text(encoding='utf-8')
    keys = set(re.findall(r"'([a-zA-Z0-9_.]+)':", txt))
    missing = sorted(k for k in used - keys
                     if not k.endswith('.') and k + '.one' not in keys and k + '.other' not in keys)
    print(code, missing)
```

**Validace před dokončením:**

- zkontroluj konzoli prohlížeče (žádné `error`),
- projdi cs/en/de/es/vi × light/dark,
- vyzkoušej oba typy chyb v aritmetice (prázdné pole, dělení nulou) a jejich překlad,
- nakresli tvar, přetáhni vrchol, přidej vrchol dvojklikem, smaž `Alt`+klikem, zkus `Shift`,
- otestuj posun/otočení/změnu velikosti, undo, delete, clear,
- zkontroluj přepnutí na celou obrazovku (v reálném prohlížeči) a návrat zpět.

## Definition of done

- [ ] nové texty jsou ve všech jazycích (cs/en/de/es/vi) a žádný netvrdne česky v JS,
- [ ] čísla respektují jazyk (čárka/tečka),
- [ ] světlý i tmavý motiv čitelné, plátno překreslené,
- [ ] žádné chyby v konzoli,
- [ ] `index.html` jde otevřít bez serveru a bez buildu,
- [ ] README odpovídá skutečnému chování.
