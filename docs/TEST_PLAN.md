# FenyőŐr – kézi elfogadási teszt

## Mobilböngésző
- [ ] HTTPS-en megnyílik az oldal, nincs vízszintes görgetés.
- [ ] A kamera előnézete a képernyő legnagyobb területét foglalja el.
- [ ] Kameraengedély megadása után az élő kép megjelenik.
- [ ] Kameraengedély megtagadásakor érthető hibaüzenet jelenik meg.
- [ ] Előlapi és hátlapi kamera között lehet váltani.
- [ ] A kamera leállításakor vagy sikertelen újraindításakor visszatér a kamera placeholder.

## Szenzor és mérés
- [ ] A mozgásérzékelő engedélyezése külön, felhasználói művelettel történik.
- [ ] A szenzor állapota és a telefon dőlése látható.
- [ ] Két érintési pont kijelöli a fatörzs alsó és felső pontját.
- [ ] A mérés fokban és bal/jobb irányban jelenik meg.
- [ ] Újramérés törli az előző kijelölést és eredményt.
- [ ] Eredmény megosztása támogatott, ha a böngésző biztosít ilyen API-t.

## Ismert elfogadási korlát
Az első verzió csak a képernyő képsíkjában mér. A második, előre/hátra tengely és a teljes 3D dőlésmérés még nincs implementálva. A gamma/beta alapú roll korrekció eszközönkénti kalibrációt igényel, ezért gyártási pontosságú mérésnek még nem tekinthető.
