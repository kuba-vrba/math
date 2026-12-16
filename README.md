# Matika — zlomky a geometrie

Malá webová aplikace pro procvičování matematiky. Běží čistě v prohlížeči, bez instalace a bez serveru.

## Spuštění

Otevři soubor `index.html` v prohlížeči (dvojklikem). Všechno funguje i offline.

## Jazyky, motiv a celá obrazovka

- přepínač jazyků v hlavičce s vlaječkami: **čeština**, **angličtina**, **němčina**, **španělština** a **vietnamština** — volba se pamatuje v prohlížeči,
- přepínač **světlého a tmavého režimu** (ikona měsíce/slunce), volba se také pamatuje,
- plátno geometrie lze roztáhnout na **celou obrazovku** tlačítkem vpravo nahoře (nebo klávesou `F`).

## Aritmetika

- kalkulačka dvou zlomků pro `+`, `−`, `×` a `÷`,
- kompletní postup krok za krokem: společný jmenovatel, práce s čitateli, krácení, smíšené číslo a desetinné vyjádření,
- podpora záporných zlomků a nepravých zlomků,
- historie posledních výpočtů (kliknutím se příklad znovu načte) se ukládá v prohlížeči, takže zůstane i po obnovení stránky,
- připravené příklady jedním kliknutím.

## Geometrie

- kreslení trojúhelníků a mnohoúhelníků klikáním do mřížky,
- kreslení kružnic: kliknutím určíš střed a tažením poloměr, kružnice se dá vybrat, posouvat i zvětšovat a v panelu výpočtů ukáže střed, poloměr, průměr, obvod a obsah,
- přichytávání k mřížce (1 dílek = 1 jednotka),
- těžiště a těžnice (i pro obecný mnohoúhelník),
- výšky, ortocentrum a vyznačení pravých úhlů,
- kružnice opsaná, kružnice vepsaná,
- osy stran a osy úhlů,
- posunutí tahem i přesným vektorem `dx`, `dy`,
- otočení tahem i o zadaný úhel kolem těžiště, počátku nebo vrcholu,
- stejnolehlost (změna velikosti) tahem i koeficientem,
- panel výpočtů se souřadnicemi vrcholů, délkami stran, obsahem, obvodem a středem (u kružnice navíc rovnice kružnice),
- historie úprav: seznam kroků (nový tvar, vrcholy, posuny, otočení, změny velikosti), kliknutím na krok se do něj vrátíš,
- zpět krok (i `Ctrl+Z`), mazání tvaru a mazání celého plátna.

### Ovládání

| Akce | Jak |
| --- | --- |
| Výběr tvaru | kliknutí na tvar |
| Kreslení kružnice | nástroj **Kružnice**, stiskni střed a tažením nastav poloměr |
| Úprava vrcholu | tažení za vrchol (funguje ve všech režimech kromě kreslení); s `Shift` se obejde přichytávání k mřížce |
| Přidání vrcholu | dvojklik na stranu tvaru |
| Odebrání vrcholu | `Alt` + kliknutí na vrchol (tvar musí mít aspoň 3 vrcholy) |
| Posun celého tvaru | tažení za plochu v režimu **Vybrat** |
| Uzavření kresleného tvaru | kliknutí na první bod, `Enter` nebo **Dokončit tvar** |
| Zrušení kreslení | `Esc` |
| Smazání vybraného tvaru | `Delete` / `Backspace` |
| Zpět | `Ctrl+Z` nebo tlačítko **Zpět krok** |
| Návrat do kroku | kliknutí na položku v **Historii úprav** |
| Celá obrazovka | tlačítko v rohu plátna nebo `F` |

## Struktura

```
index.html        – stránka a obsah obou sekcí
styles.css        – vzhled, světlý a tmavý motiv, responzivita
js/i18n.js        – překladový engine a přepínání jazyka
js/lang-cs.js     – české texty
js/lang-en.js     – anglické texty
js/lang-de.js     – německé texty
js/lang-es.js     – španělské texty
js/lang-vi.js     – vietnamské texty
js/arithmetic.js  – výpočty zlomků a generování postupu
js/geometry.js    – plátno, rýsování, vlastnosti a transformace
js/app.js         – přepínání sekcí, motiv a start
```
