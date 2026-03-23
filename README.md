# IS218-GIS-Prosjekt

## Gruppe 2

Oskar Kirkbride, Elise Fjeldstad, Emma Wolden, Helle Aanonsen, Karoline Aas-Mehren, Milana Dubkova.

For denne oppgaven har vi valgt at hver av oss på gruppen skulle opprette hver sin løsning slik at vi alle kan lære av hverandre og forbedre våre egne versjoner. Etter å ha presentert prosjektene våres i et gruppemøte ble vi enige om at dette prosjektet skulle bli sendt inn som oppgavebesvarelsen. Dette er grunnen til at det kun er 1 contributor i dette prosjektet selv om alle har bidratt likt.


## Beskrivelse og formål

Prosjektet er et webkart som utforsker temaet "Totalforsvarets år". Hovedfokuset er rettet mot tilfluktsrom og befolkningstetthet i Agder. Formålet er å visuelt analysere forholdet mellom antall tilgjengelige plasser i tilfluktsrom og befolkningen som bor i nærområdet (innen en 500-meters buffersone). Systemet kombinerer statiske GeoJSON-data (direkte fra filsystemet), et WMS-lag (topografisk kart fra GeoNorge) og dynamiske PostGIS-spørringer mot en Supabase-database for å koble befolkningstall med tilfluktsrommene og fargelegge dekningsgraden.

## Demo av system

![Demo av webkart-applikasjonen](GIS%20oppgave%201%20demo.gif)

https://youtu.be/z-b0EQ2n3b8

*(NB: Demo/video kan vise en tidligere utgave av kartet fra et annet tema før det ble oppdatert til Totalforsvarets år)*

## Teknisk Stack

| Bibliotek | Versjon | Beskrivelse |
|-----------|---------|-------------|
| MapLibre GL JS | 4.7.1 | Kartbibliotek for rendering av interaktive kart |
| Supabase JS | 2 | JavaScript-klient for å kommunisere med Supabase (PostGIS) |

## Datakatalog

| Datasett | Kilde | Format | Bearbeiding |
|----------|-------|--------|-------------|
| Tilfluktsrom (Lokal) | Direktoratet for samfunnssikkerhet og beredskap (DSB) | GeoJSON | Rådata (EPSG:25833) ble konvertert til EPSG:4326 via Python/GeoPandas. Inneholder attributter som `romnr`, `adresse` og `plasser`. Lastes fra `data/tilfluktsrom_4326.geojson`. |
| Topografisk kart | GeoNorge (`wms.geonorge.no`) | WMS | Ekstern OGC WMS-tjeneste som leverer topografiske kartbilder i bakgrunnen. |
| Tilfluktsrom & Dekning | DSB + Statistisk sentralbyrå (Befolkningsrutenett) | GeoJSON (PostGIS) | Skoledata er byttet ut med tilfluktsrom importert til Supabase. Bygget en SQL-View (`tilfluktsrom_dekning_geojson`) som regner ut antall innbyggere innen 500 meter fra hvert punkt, og regner ut prosentvis `dekningsgrad`. |
| Spatial Query Results | Supabase PostGIS RPC | GeoJSON | Resultater fra romlige spørringer via `nearby_places` RPC-funksjon i Supabase. Beregner sanntidsavstand og returnerer steder og dekningsgrad innenfor et brukerspesifisert klikk-radius. |

## Arkitekturskisse

```mermaid
flowchart TD
    A[" Tilfluktsrom (GeoJSON)"] --> D[" MapLibre GL"]
    B[" GeoNorge WMS"] --> D
    C[" Supabase (PostGIS)"] --> D
    D --> E[" Popups"]
    D --> F[" Layer Control"]
    D --> G[" Romlig filtrering"]
    D --> H[" Datadrevet styling"]
```

**Datastrøm:**
1. Tilfluktsrom-data lastes direkte fra filsystemet ved initialisering.
2. WMS-tjeneste fra GeoNorge lastes som rasterbakgrunn.
3. Dekningsgrads-data hentes dynamisk fra Supabase der databasen slår sammen befolkning og tilfluktsrom automatisk ("Spatial Join").
4. Romlige spørringer (radius) utføres via PostGIS Remote Procedure Calls i Supabase når brukeren klikker i kartet.
5. Alle lag vises i MapLibre med popups og fargekoding.

## Datadrevet styling

Prosjektet bruker **datadrevet styling** i MapLibre GL JS. Utseendet avgjøres underveis av objektets underliggende attributter fra databasen.

### Brukt i prosjektet

| Lag | Attributt | Eksempel | Resultat |
|-----|-----------|----------|----------|
| Tilfluktsrom (Lokal) | *Fast Styling* | N/A | Vises fast som tydelige, blå punkter over kartet for maksimal ytelse. |
| Dekningsgrad (Supabase) | `dekningsgrad_prosent` | `< 50` → Rød, `50-100` → Gul, `> 100` → Grønn | Tilfluktsrommene får farge som indikerer om kapasiteten er underdimensjonert for nærområdet (rød) eller trygg (grønn). |

## Refleksjon

Nåværende løsning oppfyller temaet på en svært relevant måte (Totalforsvarets år), og viser god utnyttelse av romlige PostGIS-koblinger (`ST_DWithin`, `ST_Transform`). Det å bytte fra manuelle analyser i Python (Jupyter Notebook) til et sømløst Supabase/Javascript-oppsett viser den sanne styrken i moderne web-GIS applikasjoner for å gjøre tunge analyser tilgjengelig interaktivt for brukere.

Forbedringer for fremtiden: Det kunne vært lagt til en informasjonsboks ("Legend" / tegnforklaring) som direkte forklarer fargekodene for dekningsgraden, samt et verktøy som lar deg filtrere kartet visuelt via MapLibre GL (f.eks. "Vis kun dårlig dekning").

## Prosjektflyt

### Oversikt
Prosjektet består av tre hovedfiler som samarbeider for å lage en interaktiv webkartløsning.

### 1. Startpunkt: `index.html`
- **Rolle:** HTML-rammen og oppsett
- **Hva den gjør:**
  - Laster biblioteker (MapLibre GL JS, Supabase JS)
  - Setter opp HTML-strukturen, kartbeholderen for visning, samt lag-kontroller (checkboxer og slidere).
  - Kobler til `main.js`.

### 2. Hovedlogikken: `main.js`
Hjernen i applikasjonen som kjører i fire hovedsteg:

#### Steg 1: Initialisering
- Kobler til Supabase-databasen med API-nøkkel.
- Oppretter kartet med startposisjon i Agder (Kristiansand).

#### Steg 2: Laglasting (når kartet er ferdig lastet)
Data legges til på kartet fra tre hovedkilder:

**Lag A: Tilfluktsrom (GeoJSON)**
- Leser `data/tilfluktsrom_4326.geojson` fra filsystemet (originalt fra DSB).

**Lag B: WMS (GeoNorge)**
- Henter topografisk kart.

**Lag C: Dekningsgrad av tilfluktsrom (Supabase)**
- Henter utregnede dekningstall fra PostGIS (krysset med befolkning).
- Implementerer datadrevet fargekoding.

**Lag D: Romlig filtrering**
- Klientsidefilter (`haversineDistance`) som kutter ut punkter som er langt unna midten av datamaskinens synsfelt.

#### Steg 3: Interaktivitet
- **Klikk på punkter:** Viser popup med oppdatert antall plasser, og andel i befolkningen som dekkes.
- **Avkrysningsbokser:** Bruker kan skru av/på de to kartlagene for å rydde displayet.
- **Klikk-søk (PostGIS RPC):** Bruker klikker på skjermen → det sendes en "nearby places"-forespørsel til Supabase backend som ved bruk av PostGIS-matte returenerer tilfluktstoner bare innenfor 10,000 meter.

### 3. Styling: `style.css`
- **Rolle:** Visuell presentasjon
- Stiler fullskjerm-kart og flytende paneler (`controls`) så det minner om moderne verktøy.

### Hvordan alt henger sammen
- **`index.html`** = Applikasjonsflyt og ui.
- **`main.js`** = Logikk, layers og radius-søk.
- **`style.css`** = Utseende.
- **`data/tilfluktsrom_4326.geojson`** = En kjapp "lokalkopi" for trygg visning.
- **Supabase** = Kraftig nettsky-database som gjør reelle, romlige bufferutregninger (Geo-Analytics).

## Deklarasjon av KI-bruk

I dette prosjektet har følgende KI-verktøy blitt brukt som støtte i utviklingsprosessen:

| Verktøy | Formål | Bearbeiding |
|---------|--------|-------------|
| Google Antigravity (Gemini) | Feilsøking av Javascript, overføring av Python/Jupyter-logikk (buffer og spatial join) til avansert PostGIS SQL, koordinat-transformering (`EPSG:25833` til `4326`), og restrukturering av tidligere Web-GIS frontend over til å handle om tilfluktsrom. | KI-genererte kodesnutter og arkitekturforslag ble testet i miljøet, evaluert opp mot datasettet (Agder/DSB), og integrert under veiledning. |

### Omfang og påvirkning
KI ble brukt som et **støtteverktøy** og sparringpartner for å forstå tekniske konsepter, feilsøke kode og bygge de tunge SQL-databasestrukturene i skyen. All logikk ble opprinnelig basert på en Python-notebook som senere ble portet over til systemet. Faglige påstander er basert på [MapLibre](https://maplibre.org) eller [Supabase/PostGIS dokumentasjonen](https://supabase.com/docs).