# IS218-GIS-Prosjekt

## Prosjektnavn & TLDR

Dette kartet visualiserer kafeer og skoler i Bergen fra flere datakilder med interaktive funksjoner for utforskning og analyse. Systemet kombinerer statiske GeoJSON-data (kafeer fra OpenStreetMap), et eksternt WMS-lag (topografisk kart fra GeoNorge) og dynamiske PostGIS-spørringer (skoler fra Supabase) i én interaktiv webkartløsning.

## Demo av system

![Demo av webkart-applikasjonen](GIS%20oppgave%201%20demo.gif)

## Teknisk Stack

| Bibliotek | Versjon | Beskrivelse |
|-----------|---------|-------------|
| MapLibre GL JS | 4.7.1 | Kartbibliotek for rendering av interaktive kart |
| Supabase JS | 2 | JavaScript-klient for å kommunisere med Supabase (PostGIS) |

## Datakatalog

| Datasett | Kilde | Format | Bearbeiding |
|----------|-------|--------|-------------|
| Kafeer (GeoJSON) | OpenStreetMap via QuickOSM (QGIS) | GeoJSON | Hentet med QuickOSM-plugin i QGIS (`amenity=cafe` i Bergen). Eksportert som GeoJSON (EPSG:4326). Inneholder attributter som `name`, `amenity`, `cuisine` og `opening_hours`. Lastes fra `data/static.geojson`. |
| Topografisk kart (WMS) | GeoNorge (`wms.geonorge.no`) | WMS (Web Map Service) | Ekstern OGC WMS-tjeneste som leverer topografiske kartbilder. Lastes som rasterlag med semi-transparent overlay. |
| Skoler (PostGIS) | OpenStreetMap via QuickOSM (QGIS) → Supabase | GeoJSON (via PostGIS) | Skoledata hentet fra OSM, importert til Supabase med PostGIS. Dynamisk hentet via `places_geojson` view. Data inneholder `id`, `name`, `category` og `geometry`. |
| Spatial Query Results | Supabase PostGIS RPC | GeoJSON | Resultater fra romlige spørringer via `get_points_within_radius` funksjon. Beregner avstand og returnerer punkter innenfor spesifisert radius (standard 1km). |

## Arkitekturskisse

```
┌─────────────────┐
│  Kafeer (GeoJSON)│
│  (data/static.  │
│   geojson)      │
└────────┬────────┘
         │
         ├─────────────────┐
         │                 │
┌────────▼────────┐   ┌───▼──────────────┐
│                 │   │                  │
│  MapLibre GL JS │   │  GeoNorge WMS    │
│     (Map)       │   │  (OGC API)       │
│                 │   │                  │
└────────┬────────┘   └──────────────────┘
         │
         │
┌────────▼────────┐
│                 │
│   Supabase      │
│   (PostGIS)     │
│                 │
│  - places_geo-  │
│    json view    │
│  - get_points_  │
│    within_radius│
│    RPC          │
│                 │
└─────────────────┘
         │
         │
┌────────▼────────┐
│                 │
│  Interaktivitet │
│  - Popups       │
│  - Layer Control│
│  - Spatial Query│
│  - Styling      │
│                 │
└─────────────────┘
```

**Datastrøm:**
1. Kafé-data (GeoJSON fra OpenStreetMap) lastes direkte fra filsystemet ved kartinitialisering
2. WMS-tjeneste fra GeoNorge lastes som rasterlag via tile-requests
3. Skoledata hentes dynamisk fra Supabase via JavaScript-klient og konverteres til GeoJSON
4. Romlige spørringer utføres via PostGIS RPC-funksjoner i Supabase
5. Alle lag vises i MapLibre GL JS med datadrevet styling basert på attributter
6. Brukerinteraksjoner (klikk, høyreklikk) trigger popups og spørringer

## Datadrevet styling

Prosjektet bruker **datadrevet styling** i MapLibre GL JS. Dette betyr at utseendet til hvert kartelement (farge, størrelse osv.) bestemmes av elementets egne dataattributter, i stedet for at alle punkter ser like ut.

### Brukt i prosjektet

| Lag | Attributt | Eksempel | Resultat |
|-----|-----------|----------|----------|
| Kafeer (GeoJSON) | `cuisine` | `"coffee_shop"` → brun, `"ice_cream"` → rosa | Hver kafé får farge etter type |
| Skoler (Supabase) | `category` | `"school"` → lilla, `"hospital"` → oransje | Hvert sted får farge etter kategori |

## Refleksjon

Nåværende løsning oppfyller alle minimumskrav, men flere forbedringer kunne gjøres. For eksempel kunne det være nyttig å legge til søkefunksjonalitet for å finne spesifikke steder ved navn eller kategori, i stedet for kun romlig spørring. Ytelsesoptimalisering kunne også vurderes ved å implementere clustering for områder med mange punkter, slik at kartet forblir responsivt selv med store datasett. En forbedring av brukeropplevelsen kunne være å legge til en informasjonspanel som viser statistikk over synlige objekter, eller mulighet for å eksportere spørringsresultater. Til slutt kunne det være verdifullt å legge til støtte for flere kartstiler eller et mørkt tema for bedre brukervennlighet i ulike lysforhold.


## Prosjektflyt

### Oversikt
Prosjektet består av tre hovedfiler som samarbeider for å lage en interaktiv webkartløsning. Her er en enkel forklaring på hvordan alt henger sammen.

### 1. Startpunkt: `index.html`
- **Rolle:** HTML-rammen og oppsett
- **Hva den gjør:**
  - Laster nødvendige biblioteker (MapLibre GL JS for kart, Supabase JS for database)
  - Setter opp HTML-strukturen med kartbeholder (`<div id="map">`) og kontrollpanel
  - Kobler til `main.js` som inneholder all logikken

### 2. Hovedlogikken: `main.js`
Dette er hjernen i applikasjonen og kjører i fire hovedsteg:

#### Steg 1: Initialisering
- Kobler til Supabase-databasen med URL og API-nøkkel
- Oppretter kartet med startposisjon (Bergen, zoom 11)
- Legger til navigasjonskontroller (zoom-knapper)

#### Steg 2: Laglasting (når kartet er ferdig lastet)
Fire lag legges til på kartet:

**Lag A: Kafeer (GeoJSON)**
- Leser `data/static.geojson` fra lokalt filsystem (kafeer fra OpenStreetMap)
- Viser punkter som sirkler med farger basert på `cuisine`-attributt

**Lag B: WMS (GeoNorge)**
- Henter topografisk kart fra GeoNorge via WMS-tjeneste
- Fungerer som bakgrunnskart med semi-transparent overlay

**Lag C: Skoler (Supabase PostGIS)**
- Henter skoledata dynamisk fra Supabase-databasen
- Konverterer PostGIS-data til GeoJSON-format
- Viser skoler med kategoribasert styling

**Lag D: Romlig spørring (tomt til å begynne med)**
- Viser resultater fra romlige spørringer
- Fylles når brukeren utfører spørringer

#### Steg 3: Interaktivitet
- **Klikk på punkter:** Viser popup med informasjon om det klikkede objektet
- **Høyreklikk:** Utfører romlig spørring for å finne punkter innenfor 1 km radius
- **Avkrysningsbokser:** Lar brukeren skru lag av/på individuelt

#### Steg 4: Lagkontroller
- Kobler HTML-avkrysningsbokser til synlighetsfunksjoner
- Oppdaterer kartet i sanntid når lag vises/skjules

### 3. Styling: `style.css`
- **Rolle:** Visuell presentasjon
- **Hva den gjør:**
  - Gjør kartet fullskjerm (100% høyde)
  - Styler kontrollpanelet som flyter over kartet
  - Definerer utseende på alle UI-elementer

### Datastrøm (forenklet)
```
1. HTML lastes → Laster biblioteker (MapLibre, Supabase)
2. JavaScript starter → Kobler til Supabase-database
3. Kart opprettes → Viser Bergen som startposisjon
4. Lag lastes:
   ├─ Kafeer (fra data/static.geojson)
   ├─ Topografisk kart (fra GeoNorge WMS)
   └─ Skoler (fra Supabase via PostGIS)
5. Bruker interagerer:
   ├─ Klikk → Viser popup med info
   └─ Høyreklikk → Utfører romlig spørring
```

### Hvordan alt henger sammen
- **`index.html`** = Ramme og oppsett (HTML-struktur + eksterne biblioteker)
- **`main.js`** = Logikk og interaktivitet (kartoppsett, lag, spørringer)
- **`style.css`** = Utseende (styling av kart og kontroller)
- **`data/static.geojson`** = Lokal datakilde (kafeer i Bergen fra OpenStreetMap)
- **Supabase** = Database i skyen (skoler i Bergen via PostGIS)

Alt samles i **MapLibre GL JS**, som rendrer kartet og håndterer alle brukerinteraksjoner.
