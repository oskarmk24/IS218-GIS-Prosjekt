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
  center: [7.99, 58.14], // Innledende kartmidte [lengdegrad, breddegrad] - Kristiansand, Agder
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
  // Velger fra visningen "tilfluktsrom_dekning_geojson" opprettet av SQL-skriptet
  // Denne inneholder ferdig beregnet dekningsgrad for hvert rom
  const response = await supabaseClient
    .from("tilfluktsrom_dekning_geojson")
    .select("id, name, category, geometry, antall_plasser, befolkning_i_naeromraadet, dekningsgrad_prosent");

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
    features.push({
      type: "Feature",
      geometry: row.geometry,
      properties: {
        id: row.id,
        name: row.name,
        category: row.category,
        antall_plasser: row.antall_plasser,
        befolkning_i_naeromraadet: row.befolkning_i_naeromraadet,
        dekningsgrad_prosent: row.dekningsgrad_prosent,
      },
    });
  }

  // Returnerer en komplett GeoJSON FeatureCollection
  return {
    type: "FeatureCollection",
    features: features,
  };
}

// ============================================
// SEKSJON 4: LEGGER TIL DATALAG PÅ KARTET
// ============================================
// Denne koden kjører når kartet er ferdig med å laste
// Vi legger til alle våre datakilder og lag

map.on("load", async () => {
  // ==========================================
  // LAG A: Statisk GeoJSON-fil (Tilfluktsrom)
  // ==========================================
  // Dette laster en GeoJSON-fil fra ditt lokale filsystem

  // Legger til datakilden (hvor dataene kommer fra)
  map.addSource("static-source", {
    type: "geojson", // Vi laster GeoJSON-format
    data: "data/tilfluktsrom_4326.geojson", // Sti til GeoJSON-filen (konvertert til WGS84)
  });

  // Legger til et visuelt lag som viser dataene
  map.addLayer({
    id: "static-layer", 
    type: "circle", 
    source: "static-source", 
    paint: {
      "circle-radius": 6, // Størrelse på sirklene i piksler

      // Fast farge for tilfluktsrom (blå)
      "circle-color": "#1f78b4",
      "circle-opacity": 0.85,
      "circle-stroke-width": 1, // Kantbredde for bedre synlighet
      "circle-stroke-color": "#fff", // Hvit kant for kontrast
    },
  });

  // Legger til klikkinteraksjon: vis en popup når brukeren klikker på en feature
  map.on("click", "static-layer", (e) => {
    // Henter egenskapene (attributtene) til den klikkede featuren
    const props = e.features[0].properties;

    // Oppretter og viser en popup
    new maplibregl.Popup()
      .setLngLat(e.lngLat) 
      .setHTML(
        `<b>Tilfluktsrom: ${props.romnr ? props.romnr : "Ukjent"}</b><br>
         <i>${props.adresse ? props.adresse : "Ingen adresse"}</i><br>
         Kapasitet: <b>${props.plasser ? props.plasser + " plasser" : "Ukjent"}</b>`
      )
      .addTo(map); 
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
        "circle-radius": 8, // Litt større sirkler for bedre klikkbarhet
        // DATADREVET STYLING FRA NOTEBOOK-LOGIKKEN:
        // Farge basert på dekningsgrad (Plasser ift. befolkning)
        // Rød: Lav dekning (< 50%)
        // Gul: Middels dekning (50% - 100%)
        // Grønn: God dekning (>= 100%)
        "circle-color": [
          "case",
          ["==", ["typeof", ["get", "dekningsgrad_prosent"]], "null"], "#808080", // Grå hvis manglende data
          ["<", ["get", "dekningsgrad_prosent"], 50], "#a50026", // Rød
          ["<", ["get", "dekningsgrad_prosent"], 100], "#fdae61", // Gul
          "#006837" // Grønn
        ],
        "circle-opacity": 0.85,
        "circle-stroke-width": 1, // Kantbredde
        "circle-stroke-color": "#111", // Mørk kantfarge
      },
    });

    // Legger til klikkinteraksjon for Supabase-lag
    map.on("click", "supabase-layer", (e) => {
      const props = e.features[0].properties;
      
      const dekningsgrad = props.dekningsgrad_prosent ? props.dekningsgrad_prosent.toFixed(1) + "%" : "Ikke beregnet";

      // Viser popup med detaljert informasjon om dekningsgrad
      new maplibregl.Popup()
        .setLngLat(e.lngLat)
        .setHTML(
          `<b>Tilfluktsrom: ${props.id ? props.id : "N/A"}</b><br>
           ${props.name ? props.name : ""}<br>
           <hr style="margin: 5px 0;">
           Antall plasser: <b>${props.antall_plasser || "Ukjent"}</b><br>
           Befolkning i nærheten (500m): <b>${props.befolkning_i_naeromraadet || "Ukjent"}</b><br>
           Dekningsgrad: <b>${dekningsgrad}</b>`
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

  // Filtrerer tilfluktsrom (statisk GeoJSON-lag)
  if (window._originalShelterData) {
    const shelterSource = map.getSource("static-source");
    if (shelterSource) {
      const filteredShelters = window._originalShelterData.features.filter((feature) => {
        const coords = feature.geometry.coordinates; // [lng, lat]
        const distance = haversineDistance(centerLat, centerLng, coords[1], coords[0]);
        return distance <= radiusKm;
      });
      shelterSource.setData({
        type: "FeatureCollection",
        features: filteredShelters,
      });
    }
  }

  // Filtrerer skoler/tilfluktsrom (Supabase-lag)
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

// Laster og lagrer de originale tilfluktsromdataene for filtrering
fetch("data/tilfluktsrom_4326.geojson")
  .then((res) => res.json())
  .then((data) => {
    window._originalShelterData = data;
  });

// Kobler radius-slideren til filterfunksjonen
document.getElementById("radiusSlider").addEventListener("input", () => {
  updateRadiusFilter();
});

// Oppdaterer filteret når kartet flyttes (nytt sentrum)
map.on("moveend", () => {
  updateRadiusFilter();
});

// ============================================
// SEKSJON 7: KLIKK-BASERT ROMLIG SPØRRING (PostGIS)
// ============================================
// Når brukeren klikker i kartet:
// 1. Plasser en markør på klikkstedet
// 2. Tegn en sirkel som viser søkeradiusen
// 3. Send koordinatene til en Supabase SQL-funksjon (ST_DWithin)
// 4. Vis resultatene på kartet med utheving

// Variabel for å holde klikkmarkøren (slik at vi kan fjerne den når brukeren klikker et nytt sted)
let clickMarker = null;

/**
 * Oppretter en GeoJSON-sirkel rundt et punkt
 * Brukes for å visualisere søkeradiusen på kartet
 * @param {Array} center - [lengdegrad, breddegrad]
 * @param {number} radiusKm - Radius i kilometer
 * @param {number} points - Antall punkter i sirkelen (for glatthet)
 * @returns {Object} GeoJSON Polygon
 */
function createCircleGeoJSON(center, radiusKm, points = 64) {
  const coords = [];
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * 2 * Math.PI;
    // Beregn offset i grader (tilnærming som tar hensyn til breddegrad)
    const dx = (radiusKm / 111.32) * Math.cos(angle) / Math.cos((center[1] * Math.PI) / 180);
    const dy = (radiusKm / 110.574) * Math.sin(angle);
    coords.push([center[0] + dx, center[1] + dy]);
  }
  coords.push(coords[0]); // Lukk sirkelen
  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [coords],
    },
  };
}

/**
 * Hovedfunksjon for klikk-basert romlig spørring
 * Kaller Supabase RPC-funksjonen nearby_places med ST_DWithin
 * @param {number} lng - Lengdegrad der brukeren klikket
 * @param {number} lat - Breddegrad der brukeren klikket
 * @param {number} radiusM - Søkeradius i meter
 */
async function queryNearbyPlaces(lng, lat, radiusM) {
  const resultInfo = document.getElementById("clickResultInfo");
  resultInfo.textContent = "Søker...";
  resultInfo.className = "click-result-info loading";

  // Kaller Supabase RPC-funksjonen som bruker PostGIS ST_DWithin
  // Denne funksjonen må opprettes i Supabase SQL Editor (se README/dokumentasjon)
  const { data, error } = await supabaseClient.rpc("nearby_places", {
    click_lng: lng,
    click_lat: lat,
    radius_m: radiusM,
  });

  if (error) {
    console.error("Supabase RPC error:", error);
    resultInfo.textContent = "Feil ved spørring: " + error.message;
    resultInfo.className = "click-result-info no-results";
    return;
  }

  // Konverterer resultatene til GeoJSON FeatureCollection
  const features = [];
  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    features.push({
      type: "Feature",
      geometry: typeof row.geojson === "string" ? JSON.parse(row.geojson) : row.geojson,
      properties: {
        id: row.id,
        name: row.name,
        category: row.category,
        distance_m: row.distance_m,
        antall_plasser: row.antall_plasser,
        befolkning_i_naeromraadet: row.befolkning_i_naeromraadet,
        dekningsgrad_prosent: row.dekningsgrad_prosent,
      },
    });
  }

  const resultGeoJSON = {
    type: "FeatureCollection",
    features: features,
  };

  // Oppdater eller opprett resultatlaget på kartet
  if (map.getSource("nearby-results-source")) {
    map.getSource("nearby-results-source").setData(resultGeoJSON);
  } else {
    map.addSource("nearby-results-source", {
      type: "geojson",
      data: resultGeoJSON,
    });

    // Lag for uthevede resultat-sirkler (større, lysere enn vanlige)
    map.addLayer({
      id: "nearby-results-layer",
      type: "circle",
      source: "nearby-results-source",
      paint: {
        "circle-radius": 10,
        "circle-color": "#ff3d00",
        "circle-opacity": 0.8,
        "circle-stroke-width": 2,
        "circle-stroke-color": "#ffffff",
      },
    });

    // Popup ved klikk på et resultat
    map.on("click", "nearby-results-layer", (e) => {
      const props = e.features[0].properties;
      const dekningsgrad = props.dekningsgrad_prosent ? Number(props.dekningsgrad_prosent).toFixed(1) + "%" : "Ukjent";
      new maplibregl.Popup()
        .setLngLat(e.lngLat)
        .setHTML(
          `<b>Tilfluktsrom: ${props.id || "N/A"}</b><br>
           ${props.name ? props.name : ""}<br>
           <hr style="margin: 5px 0;">
           Antall plasser: <b>${props.antall_plasser || "Ukjent"}</b><br>
           Dekningsgrad: <b>${dekningsgrad}</b><br>
           Avstand fra klikk: <b>${Math.round(props.distance_m)} meter</b>`
        )
        .addTo(map);
    });

    // Endre musepeker ved hover over resultater
    map.on("mouseenter", "nearby-results-layer", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "nearby-results-layer", () => {
      map.getCanvas().style.cursor = "";
    });
  }

  // Oppdater resultat-info i kontrollpanelet
  if (features.length > 0) {
    resultInfo.textContent = `Fant ${features.length} sted(er) innenfor ${radiusM} m`;
    resultInfo.className = "click-result-info has-results";
  } else {
    resultInfo.textContent = `Ingen steder funnet innenfor ${radiusM} m`;
    resultInfo.className = "click-result-info no-results";
  }
}

// Oppdater radius-etikett når slideren endres
document.getElementById("clickRadiusSlider").addEventListener("input", (e) => {
  const val = e.target.value;
  document.getElementById("clickRadiusLabel").innerHTML =
    `Søkeradius: <strong>${val} m</strong>`;
});

// Hovedklikk-handler for kartet
map.on("click", (e) => {
  // Ikke kjør spørringen dersom brukeren klikket på et eksisterende lag (popup-håndtert separat)
  const nearbyFeatures = map.queryRenderedFeatures(e.point, {
    layers: ["static-layer", "supabase-layer", "nearby-results-layer"].filter(
      (id) => map.getLayer(id)
    ),
  });
  if (nearbyFeatures.length > 0) return;

  const lng = e.lngLat.lng;
  const lat = e.lngLat.lat;
  const radiusM = parseInt(document.getElementById("clickRadiusSlider").value);

  // 1. Fjern gammel markør og sett ny
  if (clickMarker) clickMarker.remove();
  const markerEl = document.createElement("div");
  markerEl.className = "click-marker";
  clickMarker = new maplibregl.Marker({ element: markerEl })
    .setLngLat([lng, lat])
    .addTo(map);

  // 2. Tegn radius-sirkel
  const circleGeoJSON = createCircleGeoJSON([lng, lat], radiusM / 1000);
  if (map.getSource("click-radius-source")) {
    map.getSource("click-radius-source").setData(circleGeoJSON);
  } else {
    map.addSource("click-radius-source", {
      type: "geojson",
      data: circleGeoJSON,
    });
    map.addLayer({
      id: "click-radius-layer",
      type: "fill",
      source: "click-radius-source",
      paint: {
        "fill-color": "#ff3d00",
        "fill-opacity": 0.1,
      },
    });
    map.addLayer({
      id: "click-radius-outline",
      type: "line",
      source: "click-radius-source",
      paint: {
        "line-color": "#ff3d00",
        "line-width": 2,
        "line-dasharray": [3, 2],
      },
    });
  }

  // 3. Utfør den dynamiske SQL-spørringen via Supabase RPC
  queryNearbyPlaces(lng, lat, radiusM);
});

