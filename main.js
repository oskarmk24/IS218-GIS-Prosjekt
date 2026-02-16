/* 
  ============================================
  WEBKART-APPLIKASJON - HOVED-JAVASCRIPT-FIL
  ============================================
  Denne filen inneholder all logikken for:
  - Å koble til Supabase-databasen
  - Å opprette og konfigurere kartet
  - Å laste forskjellige datakilder (GeoJSON, WMS, PostGIS)
  - Å legge til interaktivitet (popups, romlige spørringer, lagkontroller)
*/

// ============================================
// SEKSJON 1: SUPABASE-KLIENTOPPSETT
// ============================================
// Supabase er en databasetjeneste som inkluderer PostGIS for geografiske data
// Vi må koble til den ved hjelp av en URL og en API-nøkkel

// Supabase-prosjekt-URL
const SUPABASE_URL = "https://kbbxssxbhngtxcrwhxrz.supabase.co";

// Supabase anonyme/offentlige API-nøkkel
const SUPABASE_ANON_KEY = "sb_publishable_klJRk2qkrODo8hr_gZSAeA_sqCKV35W";

// Oppretter et Supabase-klientobjekt som vi vil bruke til å gjøre databasespørringer
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ============================================
// SEKSJON 2: OPPRETTER KARTET
// ============================================
// MapLibre GL JS er biblioteket vi bruker for å vise interaktive kart
// Vi oppretter en ny kartinstans og konfigurerer dens innledende innstillinger

const map = new maplibregl.Map({
  container: "map", // HTML-element-ID-en hvor kartet vil bli rendret
  style: "https://demotiles.maplibre.org/style.json", // Grunnkartstil (bakgrunnsfliser)
  center: [5.32, 60.39], // Innledende kartmidte [lengdegrad, breddegrad] - Bergen, Norge
  zoom: 11, // Innledende zoomnivå (høyere tall = mer zoomet inn)
});

// Legger til navigasjonskontroller (zoom inn/ut-knapper, kompass) i øvre høyre hjørne
map.addControl(new maplibregl.NavigationControl(), "top-right");

// ============================================
// SEKSJON 3: HJELPEFUNKSJONER
// ============================================
// Gjenbrukbare funksjoner som vi vil kalle fra forskjellige deler av koden

/**
 * Skrur synligheten til et kartlag av eller på
 * @param {string} layerId - ID-en til laget som skal vises/skjules
 * @param {boolean} isVisible - true for å vise laget, false for å skjule det
 */
function setLayerVisibility(layerId, isVisible) {
  // Sjekker først om laget faktisk eksisterer på kartet
  if (!map.getLayer(layerId)) {
    return; // Avslutter tidlig hvis laget ikke eksisterer
  }

  // Konverterer boolsk verdi til MapLibre synlighetsverdi
  // "visible" betyr at laget vises, "none" betyr at det er skjult
  const visibility = isVisible ? "visible" : "none";

  // Oppdaterer lagets synlighetsegenskap
  map.setLayoutProperty(layerId, "visibility", visibility);
}

/**
 * Laster geografiske data fra Supabase-databasen og konverterer dem til GeoJSON-format
 * @returns {Object|null} En GeoJSON FeatureCollection, eller null hvis det er en feil
 * 
 * Denne funksjonen:
 * 1. Spørrer Supabase-databasen etter geografiske data
 * 2. Konverterer hver databaserad til en GeoJSON Feature
 * 3. Returnerer en komplett GeoJSON FeatureCollection
 */
async function loadSupabaseGeoJSON() {
  // Spørre Supabase-databasen
  // Velger fra en visning/tabell som heter "places_geojson"
  // Denne visningen skal ha kolonnene: id, name, category og geometry (som GeoJSON)
  const response = await supabaseClient
    .from("places_geojson")
    .select("id, name, category, geometry");

  // Sjekker om det var en feil med databasespørringen
  if (response.error) {
    console.log("Supabase error:", response.error);
    alert("Supabase query failed. Check RLS/policies and view name.");
    return null; // Returner null for å indikere feil
  }

  // Oppretter en tom array for å lagre våre GeoJSON-features
  const features = [];

  // Går gjennom hver rad returnert fra databasen
  for (let i = 0; i < response.data.length; i = i + 1) {
    const row = response.data[i]; // Hent den nåværende raden

    // Konverterer databaseraden til en GeoJSON Feature
    // En Feature er et enkelt geografisk objekt med geometri og egenskaper
    features.push({
      type: "Feature", // GeoJSON type-identifikator
      geometry: row.geometry, // Den geografiske formen (punkt, linje, polygon) - allerede i GeoJSON-format
      properties: {
        // Tilleggsdata om denne featuren (attributter)
        id: row.id,
        name: row.name,
        category: row.category,
      },
    });
  }

  // Returnerer en komplett GeoJSON FeatureCollection
  // En FeatureCollection er en beholder som holder flere Features
  return {
    type: "FeatureCollection",
    features: features, // Array med alle våre features
  };
}

// ============================================
// SEKSJON 4: LEGGER TIL DATALAG PÅ KARTET
// ============================================
// Denne koden kjører når kartet er ferdig med å laste
// Vi legger til alle våre datakilder og lag

map.on("load", async () => {
  // ==========================================
  // LAG A: Statisk GeoJSON-fil
  // ==========================================
  // Dette laster en GeoJSON-fil fra ditt lokale filsystem
  // Filen bør være i data/-mappen og inneholde geografiske features

  // Legger til datakilden (hvor dataene kommer fra)
  map.addSource("static-source", {
    type: "geojson", // Vi laster GeoJSON-format
    data: "data/static.geojson", // Sti til GeoJSON-filen
  });

  // Legger til et visuelt lag som viser dataene
  map.addLayer({
    id: "static-layer", // Unik identifikator for dette laget
    type: "circle", // Vis som sirkler (kan også være "fill", "line", "symbol", etc.)
    source: "static-source", // Bruk datakilden vi nettopp opprettet
    paint: {
      // Stylingegenskaper for sirklene
      "circle-radius": 6, // Størrelse på sirklene i piksler

      // DATADREVET STYLING: Farge endres basert på "cuisine"-egenskapen fra OSM
      // Dette er et MapLibre-uttrykk som fungerer som en switch/case-setning
      "circle-color": [
        "match", // Match-uttrykk (som switch/case)
        ["get", "cuisine"], // Hent "cuisine"-egenskapen fra hver feature
        "coffee_shop", "#8B4513", // Brun for kaffebarer
        "coffee;cake", "#D2691E", // Lysere brun for kaffe og kake
        "ice_cream", "#FF69B4", // Rosa for iskrem
        "#ff7f0e", // Standardfarge (oransje) for kafeer uten spesifisert cuisine
      ],
      "circle-opacity": 0.85,
      "circle-stroke-width": 1, // Kantbredde for bedre synlighet
      "circle-stroke-color": "#333", // Mørk kantfarge
    },
  });

  // Legger til klikkinteraksjon: vis en popup når brukeren klikker på en feature
  map.on("click", "static-layer", (e) => {
    // Henter egenskapene (attributtene) til den klikkede featuren
    const props = e.features[0].properties;

    // Oppretter og viser en popup med informasjon om den klikkede featuren
    new maplibregl.Popup()
      .setLngLat(e.lngLat) // Plasser popup-en ved klikkstedet
      .setHTML(
        // HTML-innhold som skal vises i popup-en
        `<b>${props.name ? props.name : "Ukjent kafé"}</b><br>
         <i>${props.amenity ? props.amenity : ""}</i><br>
         ${props.cuisine ? "Cuisine: " + props.cuisine + "<br>" : ""}
         ${props.opening_hours ? "🕐 " + props.opening_hours : ""}`
      )
      .addTo(map); // Legg popup-en til kartet
  });

  // ==========================================
  // LAG B: Ekstern WMS (Web Map Service)
  // ==========================================
  // WMS er en OGC (Open Geospatial Consortium) standard for å servere kartbilder
  // Dette laster et topografisk kart fra GeoNorge (norsk kartmyndighet)

  // Legger til WMS-en som en rasterkilde (bildefliser)
  map.addSource("wms-source", {
    type: "raster", // Raster betyr at det er et bildebasert lag (ikke vektordata)
    tiles: [
      // WMS URL-mal - MapLibre vil erstatte {bbox-epsg-3857} med de nåværende kartgrensene
      "https://wms.geonorge.no/skwms1/wms.topo?SERVICE=WMS&REQUEST=GetMap&LAYERS=topo&STYLES=&FORMAT=image/png&TRANSPARENT=true&VERSION=1.3.0&WIDTH=256&HEIGHT=256&CRS=EPSG:3857&BBOX={bbox-epsg-3857}",
    ],
    tileSize: 256, // Størrelse på hver bildeflis i piksler
  });

  // Legger til WMS-laget på kartet
  map.addLayer({
    id: "wms-layer", // Unik identifikator
    type: "raster", // Vis som raster (bilde) lag
    source: "wms-source", // Bruk WMS-kilden vi nettopp opprettet
    paint: {
      "raster-opacity": 0.6, // Gjør det semi-transparent (60% ugjennomsiktig)
      // Dette lar andre lag under være synlige
    },
  });

  // ==========================================
  // LAG C: Supabase PostGIS-lag
  // ==========================================
  // Dette laster geografiske data dynamisk fra en Supabase-database
  // Dataene er lagret i PostGIS-format (PostgreSQL med geografiske utvidelser)

  // Laster dataene fra Supabase og konverterer til GeoJSON
  const supaGeoJson = await loadSupabaseGeoJSON();

  // Legger bare til laget hvis vi lastet dataene vellykket
  if (supaGeoJson) {
    // Lagrer originale skoledata for romlig filtrering
    window._originalSchoolData = supaGeoJson;

    // Legger til Supabase-dataene som en kilde
    map.addSource("supabase-source", {
      type: "geojson",
      data: supaGeoJson, // Bruk GeoJSON-en vi lastet fra Supabase
    });

    // Legger til et visuelt lag for Supabase-dataene
    map.addLayer({
      id: "supabase-layer",
      type: "circle",
      source: "supabase-source",
      paint: {
        "circle-radius": 7, // Litt større sirkler enn statisk lag
        // DATADREVET STYLING: Forskjellige farger for forskjellige kategorier
        "circle-color": [
          "match",
          ["get", "category"], // Hent kategori-egenskapen
          "school", "#9467bd", // Lilla for skoler
          "hospital", "#ff7f0e", // Oransje for sykehus
          "#17becf", // Standard cyan-farge for andre kategorier
        ],
        "circle-opacity": 0.85,
        "circle-stroke-width": 1, // Kantbredde
        "circle-stroke-color": "#111", // Mørk kantfarge
      },
    });

    // Legger til klikkinteraksjon for Supabase-lag
    map.on("click", "supabase-layer", (e) => {
      const props = e.features[0].properties;

      // Viser popup med mer detaljert informasjon
      new maplibregl.Popup()
        .setLngLat(e.lngLat)
        .setHTML(
          `<b>Supabase PostGIS</b><br>
           ${props.name ? props.name : "No name"}<br>
           Category: ${props.category ? props.category : "N/A"}<br>
           ID: ${props.id ? props.id : "N/A"}`
        )
        .addTo(map);
    });
  }


});

// ============================================
// SEKSJON 5: LAG-VISIBILITETSKONTROLLER
// ============================================
// Kobler avkrysningsboksene i HTML-en til lag-synlighetsfunksjonene
// Når en bruker krysser av/fjerner kryss i en boks, vises/skjules det tilsvarende laget

// Toggle for statisk GeoJSON-lag
document.getElementById("toggleStatic").addEventListener("change", (e) => {
  // e.target.checked er true hvis avkrysningsboksen er krysset av, false hvis ikke
  setLayerVisibility("static-layer", e.target.checked);
});

// Toggle for WMS-lag
document.getElementById("toggleWms").addEventListener("change", (e) => {
  setLayerVisibility("wms-layer", e.target.checked);
});

// Toggle for Supabase-lag
document.getElementById("toggleSupabase").addEventListener("change", (e) => {
  setLayerVisibility("supabase-layer", e.target.checked);
});

// ============================================
// SEKSJON 6: ROMLIG FILTRERING
// ============================================
// Filtrerer kafeer basert på avstand fra kartets sentrum
// Bruker Haversine-formelen for å beregne avstand mellom to koordinater

/**
 * Beregner avstanden mellom to geografiske punkter (i kilometer)
 * Bruker Haversine-formelen for nøyaktig avstandsberegning på jordoverflaten
 * @param {number} lat1 - Breddegrad punkt 1
 * @param {number} lon1 - Lengdegrad punkt 1
 * @param {number} lat2 - Breddegrad punkt 2
 * @param {number} lon2 - Lengdegrad punkt 2
 * @returns {number} Avstand i kilometer
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Jordens radius i kilometer
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Oppdaterer filteret på kafé-laget basert på valgt radius
 * Viser kun kafeer som er innenfor den angitte avstanden fra kartets sentrum
 */
function updateRadiusFilter() {
  // Henter valgt radius fra slideren
  const radiusKm = parseInt(document.getElementById("radiusSlider").value);

  // Oppdaterer etiketten som viser valgt radius
  document.getElementById("radiusLabel").innerHTML =
    `Vis innenfor: <strong>${radiusKm} km</strong> fra kartsentrum`;

  // Henter kartets nåværende sentrum
  const center = map.getCenter();
  const centerLng = center.lng;
  const centerLat = center.lat;

  // Filtrerer kafeer (statisk GeoJSON-lag)
  if (window._originalCafeData) {
    const cafeSource = map.getSource("static-source");
    if (cafeSource) {
      const filteredCafes = window._originalCafeData.features.filter((feature) => {
        const coords = feature.geometry.coordinates; // [lng, lat]
        const distance = haversineDistance(centerLat, centerLng, coords[1], coords[0]);
        return distance <= radiusKm;
      });
      cafeSource.setData({
        type: "FeatureCollection",
        features: filteredCafes,
      });
    }
  }

  // Filtrerer skoler (Supabase-lag)
  if (window._originalSchoolData) {
    const schoolSource = map.getSource("supabase-source");
    if (schoolSource) {
      const filteredSchools = window._originalSchoolData.features.filter((feature) => {
        const coords = feature.geometry.coordinates; // [lng, lat]
        const distance = haversineDistance(centerLat, centerLng, coords[1], coords[0]);
        return distance <= radiusKm;
      });
      schoolSource.setData({
        type: "FeatureCollection",
        features: filteredSchools,
      });
    }
  }
}

// Laster og lagrer de originale kafédataene for filtrering
fetch("data/static.geojson")
  .then((res) => res.json())
  .then((data) => {
    window._originalCafeData = data;
  });

// Kobler radius-slideren til filterfunksjonen
document.getElementById("radiusSlider").addEventListener("input", () => {
  updateRadiusFilter();
});

// Oppdaterer filteret når kartet flyttes (nytt sentrum)
map.on("moveend", () => {
  updateRadiusFilter();
});
