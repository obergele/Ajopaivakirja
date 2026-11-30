# Ajopäiväkirja — käyttöohje

[← README (English)](../README.md)

Yksityinen ajopäiväkirja yhdelle autolle ja yhdelle käyttäjälle. Ajot kirjataan
matkan jälkeen: mittarilukema matkan alussa tulee valmiiksi edellisestä ajosta,
sinä annat loppulukeman, ja matkan pituus lasketaan siitä.

Käyttöliittymä on suomeksi. Koodi, kommentit ja tietokantaskeema ovat englanniksi.

## Sisältö

- [Käyttö](#käyttö)
- [Kirjautuminen](#kirjautuminen)
- [Lisääminen puhelimen kotivalikkoon](#lisääminen-puhelimen-kotivalikkoon)
- [Mittarilukeman alkuarvon muuttaminen](#mittarilukeman-alkuarvon-muuttaminen)
- [Työmatkan reitti](#työmatkan-reitti)
- [Salasanan vaihtaminen](#salasanan-vaihtaminen)
- [Tunnettu rajoitus: yksityisajojen jälkikirjaus](#tunnettu-rajoitus-yksityisajojen-jälkikirjaus)
- [Mitä sovellus ei tee](#mitä-sovellus-ei-tee)
- [Kehitys](#kehitys)

## Käyttö

Sovelluksessa on neljä näkymää:

**Kirjaa** — yksittäinen ajo. Päivämäärä ja paluuaika ovat valmiina, lähtöaika
annetaan itse. Mittarilukema matkan alussa on lukittu; sitä pääsee muuttamaan
*Muokkaa*-painikkeesta. Matka ja kesto päivittyvät sitä mukaa kun kirjoitat.

Matkan tarkoitus on **Työajo**, **Työmatka** tai **Yksityisajo**. Työmatkaan
täyttyy valmiiksi oma työmatkasi, esimerkiksi Koti → Työpaikka (ks.
[Työmatkan reitti](#työmatkan-reitti)), ja *Käännä suunta* vaihtaa suunnan
päinvastaiseksi yhdellä napautuksella.

Jos matka alkaa illalla ja päättyy puolenyön jälkeen, anna paluuajaksi vain
kellonaika — sovellus päättelee itse, että ajo päättyi seuraavana päivänä, ja
näyttää siitä huomautuksen. Ajo tilastoituu sille vuodelle, jona se **alkoi**.

Työajoista kysytään lisäksi, kävitkö matkan aikana kotona tai vastaanotolla.
Tästä kertyy Tilastot-sivun seurattava luku.

**Yksityisajot** — lomille ja viikonlopuille, eli jaksoille joilla ei ole yhtään
työhön liittyvää ajoa. Anna jakson viimeinen päivä ja mittarilukema sinä päivänä.
Jakso alkaa oletuksena seuraavasta päivästä edellisen kirjatun ajon jälkeen, ja
alkupäivää voi muuttaa.

Koko jakso tallentuu **yhtenä kirjauksena**, ei päiväkohtaisina riveinä. Jos ajat
viikonlopun aikana 1 000 km, tietokantaan menee yksi rivi: 1 000 km välillä
lauantai–sunnuntai. Kilometrejä ei jaeta päiville, koska sitä jakoa ei ole
kirjattu mistään — mittarilukema kertoo vain matkan kahden lukeman välillä.
Tilastoissa jakso näkyy muodossa `1.–2.8. · Yksityisajo · 1 000 km`.

**Tilastot** — kuluvan vuoden kilometrit tarkoituksittain, yhteissumma, yli 6 h
kestäneet työajot ilman käyntiä kotona tai vastaanotolla, ja kymmenen viimeisintä
ajoa. Jos kirjauksia on useammalta vuodelta, ylhäällä näkyy vuosivalitsin.

**Historia** — kaikki kirjaukset kuukausittain, uusin ensin. Uusin kuukausi on
auki, muut avautuvat napautuksella, ja kuukauden otsikossa näkyy sen kilometrit.
Hakukenttä löytää paikan, päivämäärän (`12.3.2026`, `3.2026`), tarkoituksen tai
kilometrimäärän; useampi sana rajaa haun ajoihin, joissa ne kaikki esiintyvät.
Suodatinpainikkeesta voi rajata tarkoituksen ja aikavälin; valittu tarkoitus
poistuu napauttamalla sitä uudelleen. Haun aikana kaikki kuukaudet, joissa on
osumia, ovat auki.

Yksityisajojakso näkyy sen kuukauden alla, jona se **päättyi**, samoin kuin se
tilastoituu päättymisvuodelleen. Vuosivalinta noudattaa samaa sääntöä, mutta
oma aikaväli löytää jakson, jos yksikin sen päivistä osuu välille.

Päivämäärät näkyvät kaikissa näkymissä muodossa `5.10.2026`, vaikka puhelimen
kieli olisi muu kuin suomi. Päivämäärävalitsin itse on puhelimen omalla kielellä.

Kirjauksia ei voi muokata eikä poistaa. Lomake on rakennettu niin, että virheitä
on hankala tehdä.

## Kirjautuminen

Sovelluksessa on yksi salasana eikä lainkaan käyttäjätiliä. Kirjautuminen kestää
90 päivää ja säilyy, vaikka selain suljetaan välillä.

Viisi väärää salasanaa samasta osoitteesta 15 minuutin sisällä estää yritykset
siksi ajaksi.

## Lisääminen puhelimen kotivalikkoon

1. Avaa sovelluksen osoite Safarissa
2. Jaa-painike (neliö ja nuoli ylös)
3. **Lisää Koti-valikkoon**

Tämän jälkeen sovellus avautuu omana sovelluksenaan ilman selaimen palkkeja.

Sovellus **ei toimi offline-tilassa** — kirjaaminen vaatii verkkoyhteyden.

## Mittarilukeman alkuarvon muuttaminen

Alkuarvo on tallessa `settings`-taulussa, joten sen muuttaminen ei vaadi
skeemamuutosta. Supabase → SQL Editor:

```sql
update settings
set setting_value = '125000', updated_at = now()
where setting_key = 'initial_odometer';
```

**Tämä vaikuttaa vain niin kauan kuin `trips`-taulu on tyhjä.** Heti kun yksikin
ajo on kirjattu, mittarilukema seuraa korkeinta tallennettua loppulukemaa.

## Työmatkan reitti

Työmatkan valmiiksi täyttyvä reitti tulee ympäristömuuttujista, ei koodista:

| Muuttuja | Mikä |
|---|---|
| `COMMUTE_DESTINATION` | työpaikan nimi sellaisena kuin se kirjoitetaan kohteeksi |
| `COMMUTE_ORIGIN` | lähtöpaikka, oletuksena `Koti` |

Lisää ne Vercelin ympäristömuuttujiin ja `.env.local`-tiedostoon, ja käynnistä
uusi julkaisu. Jos `COMMUTE_DESTINATION` puuttuu, Työmatka valitaan kuten muutkin
tarkoitukset eikä reittiä täytetä.

## Salasanan vaihtaminen

1. Luo uusi tiiviste projektin kansiossa:

   ```bash
   node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 12))" 'UUSI_SALASANA'
   ```

2. Päivitä `APP_PASSWORD_HASH` Vercelin ympäristömuuttujiin **sellaisenaan**,
   ilman kenoviivoja.

3. Käynnistä uusi julkaisu (Vercel → Deployments → Redeploy).

Vanhat istunnot pysyvät voimassa, koska ne on allekirjoitettu
`SESSION_SECRET`-avaimella. Jos haluat katkaista kaikki istunnot, vaihda myös se.

> **Huomio `.env.local`-tiedostossa.** Next lukee ympäristötiedostot
> dotenv-expandin läpi, joka tulkitsee `$12`:n muuttujaviittaukseksi ja katkaisee
> bcrypt-tiivisteen. Lainausmerkit eivät auta. Paikallisesti jokainen `$` on
> kirjoitettava muodossa `\$`. Vercelin lomakkeeseen liitetään tiiviste
> sellaisenaan.

## Tunnettu rajoitus: yksityisajojen jälkikirjaus

Mittarilukema ketjutetaan aina korkeimmasta tallennetusta lukemasta. Siksi
yksityisajojakso on kirjattava **ennen** niitä myöhempiä ajoja, joiden lukema on
jo suurempi. Jos yrität täydentää mennyttä jaksoa jälkikäteen sen jälkeen kun
uudempi ajo on jo tallennettu, validointi hylkää kirjauksen.

Yhdelle käyttäjälle tämä on siedettävää. Korjaus vaatisi päiväkohtaisen
lukemahistorian.

## Mitä sovellus ei tee

Nämä on jätetty tietoisesti pois. Ne ovat samalla luonteva jatkokehityslista:

- kirjausten muokkaaminen ja poistaminen
- CSV- tai PDF-vienti verotusta varten
- useampi ajoneuvo
- offline-tuki
- kartta tai GPS
- useampi käyttäjä
- yksityisajopäivien täydentäminen myöhemmän ajon jälkeen

## Kehitys

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # yksikkötestit
npm run build
npm run icons    # luo kuvakkeet uudelleen
```

Ympäristömuuttujat, ks. `.env.example`:

| Muuttuja | Mikä |
|---|---|
| `SUPABASE_URL` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | sama sivu, `service_role` — ohittaa RLS:n, vain palvelimelle |
| `APP_PASSWORD_HASH` | bcrypt-tiiviste (cost 12) |
| `SESSION_SECRET` | satunnainen avain istunnon allekirjoitukseen |
| `COMMUTE_ORIGIN`, `COMMUTE_DESTINATION` | valinnainen, ks. [Työmatkan reitti](#työmatkan-reitti) |

Migraatiot ajetaan järjestyksessä Supabasen SQL Editorissa kansiosta
`supabase/migrations/`.

### Tietoturva

Selain ei ole missään vaiheessa yhteydessä Supabaseen, eikä projektissa ole
yhtään `NEXT_PUBLIC_*`-muuttujaa. Kaikilla tauluilla on RLS päällä ilman yhtään
policyä, joten pelkkä anon-avain ei näe mitään. Kaikki luku ja kirjoitus tapahtuu
palvelimella service role -avaimella, joka on rajattu `lib/supabase.ts`-tiedostoon
ja `server-only`-tuonnin taakse.

Sovellus on merkitty `noindex, nofollow`, ja `robots.txt` estää indeksoinnin
kokonaan.
