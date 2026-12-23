# Fenyőm – közösségi kattintásszámláló

A Fenyőm eredményképén látható szám a **Megosztás a Fenyőm csoportban** gomb elindításainak hozzávetőleges összesített száma.

- Egy elkészült eredményképen a gomb legfeljebb egyszer számít.
- Új eredménykép készítésekor a gomb egyszer újra használható.
- Nem egyedi felhasználókat és nem bizonyított Facebook-közzétételeket számolunk.
- A böngésző nem kap GitHub-írási jogosultságot.

A tényleges, folyamatos értéket a Cloudflare Worker és a D1 adatbázis `counter` táblája tárolja. Ez a fájl dokumentáció, nem a böngésző által módosított adatforrás.

Kezdőérték: **0** (az éles D1 számláló induló értéke).
