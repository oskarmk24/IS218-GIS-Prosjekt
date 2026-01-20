# IS218-GIS-Prosjekt

## Prosjektnavn & TLDR

Dette kartet visualiserer geografiske steder fra flere datakilder med interaktive funksjoner for utforskning og analyse. Systemet løser behovet for å kombinere statiske GeoJSON-data, eksterne WMS-tjenester og dynamiske PostGIS-spørringer i én interaktiv webkartløsning. Brukere kan utføre romlige spørringer ved å høyreklikke på kartet for å finne punkter innenfor en spesifisert radius.

## Demo av system

_Demo video/GIF kommer her (ikke implementert)_

## Teknisk Stack

| Bibliotek | Versjon | Beskrivelse |
|-----------|---------|-------------|
| MapLibre GL JS | 4.7.1 | Kartbibliotek for rendering av interaktive kart |
| Supabase JS | 2 | JavaScript-klient for å kommunisere med Supabase (PostGIS) |

## Datakatalog

| Datasett | Kilde | Format | Bearbeiding |
|----------|-------|--------|-------------|
| Static GeoJSON | Lokal fil (ekstrahert via QGIS/Overture) | GeoJSON | Lastes direkte fra `data/static.geojson`. Inneholder punkter med attributter som `name` og `category`. |
| Topografisk kart (WMS) | GeoNorge (`wms.geonorge.no`) | WMS (Web Map Service) | Ekstern OGC WMS-tjeneste som leverer topografiske kartbilder. Lastes som rasterlag med semi-transparent overlay. |
| Places (PostGIS) | Supabase database | GeoJSON (via PostGIS) | Dynamisk hentet fra Supabase via `places_geojson` view. Data inneholder `id`, `name`, `category` og `geometry` (GeoJSON). |
| Spatial Query Results | Supabase PostGIS RPC | GeoJSON | Resultater fra romlige spørringer via `get_points_within_radius` funksjon. Beregner avstand og returnerer punkter innenfor spesifisert radius (standard 1km). |

## Arkitekturskisse

```
┌─────────────────┐
│  Static GeoJSON │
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
1. Statisk GeoJSON lastes direkte fra filsystemet ved kartinitialisering
2. WMS-tjeneste fra GeoNorge lastes som rasterlag via tile-requests
3. Supabase-data hentes dynamisk via JavaScript-klient og konverteres til GeoJSON
4. Romlige spørringer utføres via PostGIS RPC-funksjoner i Supabase
5. Alle lag vises i MapLibre GL JS med datadrevet styling basert på attributter
6. Brukerinteraksjoner (klikk, høyreklikk) trigger popups og spørringer

## Refleksjon

Nåværende løsning oppfyller alle minimumskrav, men flere forbedringer kunne gjøres. For eksempel kunne det være nyttig å legge til søkefunksjonalitet for å finne spesifikke steder ved navn eller kategori, i stedet for kun romlig spørring. Ytelsesoptimalisering kunne også vurderes ved å implementere clustering for områder med mange punkter, slik at kartet forblir responsivt selv med store datasett. En forbedring av brukeropplevelsen kunne være å legge til en informasjonspanel som viser statistikk over synlige objekter, eller mulighet for å eksportere spørringsresultater. Til slutt kunne det være verdifullt å legge til støtte for flere kartstiler eller et mørkt tema for bedre brukervennlighet i ulike lysforhold.
