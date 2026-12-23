# Fenyőm közösségi számláló – jelenlegi bekötés

A GitHub Pages statikus frontend önmagában nem tud biztonságosan központi, írható számlálót tárolni. A jelenlegi megoldás a CountAPI nyilvános REST szolgáltatását használja, külön szerver vagy Cloudflare-fiók nélkül.

- API: https://countapi.mileshilliard.com/api/v1
- Lekérdezés: `GET /get/{key}`
- Növelés: `GET /hit/{key}`
- A böngésző csak a nyilvános számlálókulcsot használja; GitHub-token vagy más titok nincs a frontendben.
- Az eredményképen a számláló lekérdezése a kép összeállítása előtt történik.
- A megosztásgomb eredményképenként egyszer engedélyezett, majd letiltódik. Új méréskor újra használható.
- A szám a gomb megnyomását, nem a Facebookon ténylegesen közzétett posztot vagy egyedi fát számolja.

## Korlátok

A szolgáltatás publikus és kulcsalapú. Aki ismeri a kulcsot, közvetlenül is növelheti a számlálót; a kliensoldali egyszeri gombzár nem jelent szerveroldali, manipulációbiztos deduplikációt. A szolgáltatás rendelkezésre állása külső szolgáltatótól függ. A CountAPI dokumentációja: https://countapi.mileshilliard.com/

A korábbi Cloudflare Worker és D1 fájlok megmaradhatnak későbbi, saját backendhez, de a jelenlegi frontend nem használja őket.
