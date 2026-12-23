# Fenyőm

Kamera-központú, mobilra és asztali böngészőre optimalizált karácsonyfa-dőlésmérő és játékos díszítésértékelő.

## Fő funkciók
- Élő kamera, kétujjas nagyítás és kicsinyítés (1,0×–3,5×).
- Két tengelyes DeviceOrientation-alapú dőlésadat, kézi kalibrálás nélkül.
- Adaptív aluláteresztő szűrés a remegés csillapítására.
- Köríves, −15°…+15° skála és külön előre/hátra, balra/jobbra adatok.
- Helyi képelemzésen alapuló 1–10 szépségpontszám, rövid indoklással.
- Az értékelés gomb elkészíti az eredményképet, leállítja a kamerát, majd a rögzített kép veszi át a kameranézet helyét.
- A fotó külön, nagy képfelületen marad; az arany Fenyőm wordmark és az áttetsző, karácsonyfa alakú értékelőpanel a kép jobb oldalán jelenik meg, a fotó fő témáját szabadon hagyva.
- Külön megosztás/letöltés gomb.

## Használat
1. HTTPS-en nyisd meg az oldalt.
2. Indítsd el a kamerát; a mozgásérzékelő engedélyét a böngésző kérheti.
3. Két ujjal csippentve nagyíts vagy kicsinyíts a kameraképen.
4. Nyomd meg az „Értékelés és kép rögzítése” gombot. A kamera leáll, a kész kép megjelenik.
5. A „Megosztás / letöltés” gombbal oszd meg a PNG-t, vagy mentsd le.

## Szenzormérés korlátai
A rendszer a DeviceOrientation beta/gamma értékeiből becsüli a gravitációs irányt. Az adaptív aluláteresztő szűrés a rövid szenzorzajt csillapítja. A böngésző API és a gyártói szenzor-fúzió eszközönként eltérhet; a „minden telefonon azonos pontosság” nem garantálható pusztán az azonos szenzortípus miatt. A mérés tájékoztató jellegű, nem hitelesített műszer.

## Szépségpontszám
A kamera aktuális képkockáját a böngésző helyben elemzi színtelítettség, fényesség, színváltozatosság és térbeli eloszlás szerint. Ez játékos képi becslés, nem objektív esztétikai ítélet és nem automatikus dísztárgy-felismerés.

## Adatvédelem
A kamera képe és az elemzés alapértelmezetten a böngészőben marad. A PNG csak a felhasználó által indított megosztáskor vagy letöltéskor kerül átadásra.

## Tesztstátusz
- [x] Hárompontos törzskijelölés teljes eltávolítása.
- [x] Kétujjas pinch zoom.
- [x] Rögzítés után kamera leállítása és az eredménykép megjelenítése.
- [x] Külön megosztás/letöltés művelet.
- [ ] Valós Android/iOS eszközön érintéses zoom, kamera és megosztás ellenőrzése.


## Közösségi sorszám
- A sikeres első értékelés egyedi, böngészőhöz kötött anonim azonosítóval kér sorszámot a központi API-tól.
- A böngésző nem küld képet, nevet, e-mail-címet vagy eszköz-ujjlenyomatot.
- A sorszámot az `api/worker.js` Cloudflare Worker + D1 szolgáltatás adja; a DB sémája `api/schema.sql`.
- Telepítés után a `counter-config.js` fájlban a Worker publikus URL-jét kell megadni. Amíg ez nincs beállítva, az értékelés továbbra is működik, de sorszám nem jelenik meg.
- A sorszám böngészőnként egyedi; másik böngésző/eszköz külön nevezőként jelenik meg. A localStorage törlése új sorszámot eredményezhet.


## Backend telepítése
A központi sorszámkiosztás Cloudflare Worker + D1 backenddel működik. A teljes telepítési útmutató: `api/DEPLOY.md`. A `wrangler.toml.example` fájlt másold `wrangler.toml` néven, és add meg a Cloudflare D1 adatbázis-azonosítóját. A Worker telepítése után állítsd be a publikus URL-t a `counter-config.js` fájlban.
