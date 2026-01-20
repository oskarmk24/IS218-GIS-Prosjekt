// --------------------
// 1) Supabase client
// --------------------
const SUPABASE_URL = "https://kbbxssxbhngtxcrwhxrz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_klJRk2qkrODo8hr_gZSAeA_sqCKV35W";

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// --------------------
// 2) Create map
// --------------------
const map = new maplibregl.Map({
  container: "map",
  style: "https://demotiles.maplibre.org/style.json",
  center: [5.32, 60.39], // Bergen-ish
  zoom: 11,
});

map.addControl(new maplibregl.NavigationControl(), "top-right");

// --------------------
// 3) Helpers
// --------------------
function setLayerVisibility(layerId, isVisible) {
  if (!map.getLayer(layerId)) {
    return;
  }

  const visibility = isVisible ? "visible" : "none";
  map.setLayoutProperty(layerId, "visibility", visibility);
}

async function loadSupabaseGeoJSON() {
  // IMPORTANT:
  // Create a table/view in Supabase that has:
  // id, name, category, geometry (GeoJSON as JSON)
  //
  // Example view name: places_geojson
  //
  // We'll fetch from that view and build a FeatureCollection.

  const response = await supabaseClient
    .from("places_geojson")
    .select("id, name, category, geometry");

  if (response.error) {
    console.log("Supabase error:", response.error);
    alert("Supabase query failed. Check RLS/policies and view name.");
    return null;
  }

  const features = [];

  for (let i = 0; i < response.data.length; i = i + 1) {
    const row = response.data[i];

    features.push({
      type: "Feature",
      geometry: row.geometry, // already GeoJSON
      properties: {
        id: row.id,
        name: row.name,
        category: row.category,
      },
    });
  }

  return {
    type: "FeatureCollection",
    features: features,
  };
}

// --------------------
// 4) Spatial Query Function
// --------------------
async function performSpatialQuery(centerLng, centerLat, radiusMeters = 1000) {
  // Query Supabase for points within radius using PostGIS RPC function
  try {
    const { data, error } = await supabaseClient.rpc("get_points_within_radius", {
      center_lng: centerLng,
      center_lat: centerLat,
      radius_meters: radiusMeters,
    });

    if (error) {
      console.log("Spatial query error:", error);
      return null;
    }

    return data;
  } catch (err) {
    console.log("Spatial query exception:", err);
    return null;
  }
}

// --------------------
// 5) Add layers on load
// --------------------
map.on("load", async () => {
  // ---------- A) Static GeoJSON (from QGIS) ----------
  map.addSource("static-source", {
    type: "geojson",
    data: "data/static.geojson",
  });

  map.addLayer({
    id: "static-layer",
    type: "circle",
    source: "static-source",
    paint: {
      // Data-driven styling example (change property name to match your GeoJSON)
      "circle-radius": 6,
      "circle-color": [
        "match",
        ["get", "category"],
        "A",
        "#1f77b4",
        "B",
        "#d62728",
        "#2ca02c",
      ],
      "circle-opacity": 0.8,
    },
  });

  // Popup on click
  map.on("click", "static-layer", (e) => {
    const props = e.features[0].properties;

    new maplibregl.Popup()
      .setLngLat(e.lngLat)
      .setHTML(
        `<b>Static GeoJSON</b><br>
         ${props.name ? props.name : "No name"}<br>
         ${props.category ? props.category : ""}`
      )
      .addTo(map);
  });

  // ---------- B) External OGC WMS ----------
  // Example uses GeoNorge topo WMS-ish pattern.
  // If your lecturer provided a specific WMS, paste it here.
  map.addSource("wms-source", {
    type: "raster",
    tiles: [
      "https://wms.geonorge.no/skwms1/wms.topo?SERVICE=WMS&REQUEST=GetMap&LAYERS=topo&STYLES=&FORMAT=image/png&TRANSPARENT=true&VERSION=1.3.0&WIDTH=256&HEIGHT=256&CRS=EPSG:3857&BBOX={bbox-epsg-3857}",
    ],
    tileSize: 256,
  });

  map.addLayer({
    id: "wms-layer",
    type: "raster",
    source: "wms-source",
    paint: {
      "raster-opacity": 0.6, // Make it semi-transparent so other layers are visible
    },
  });

  // ---------- C) Supabase (dynamic PostGIS layer) ----------
  const supaGeoJson = await loadSupabaseGeoJSON();

  if (supaGeoJson) {
    map.addSource("supabase-source", {
      type: "geojson",
      data: supaGeoJson,
    });

    map.addLayer({
      id: "supabase-layer",
      type: "circle",
      source: "supabase-source",
      paint: {
        // Data-driven styling by category
        "circle-radius": 7,
        "circle-color": [
          "match",
          ["get", "category"],
          "school",
          "#9467bd",
          "hospital",
          "#ff7f0e",
          "#17becf",
        ],
        "circle-opacity": 0.85,
        "circle-stroke-width": 1,
        "circle-stroke-color": "#111",
      },
    });

    // Popup on click
    map.on("click", "supabase-layer", (e) => {
      const props = e.features[0].properties;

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

  // ---------- D) Spatial Query Layer (results) ----------
  map.addSource("spatial-query-source", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: [],
    },
  });

  map.addLayer({
    id: "spatial-query-layer",
    type: "circle",
    source: "spatial-query-source",
    paint: {
      "circle-radius": 8,
      "circle-color": "#ff0000",
      "circle-opacity": 0.7,
      "circle-stroke-width": 2,
      "circle-stroke-color": "#ffffff",
    },
  });

  // Popup for spatial query results
  map.on("click", "spatial-query-layer", (e) => {
    const props = e.features[0].properties;

    new maplibregl.Popup()
      .setLngLat(e.lngLat)
      .setHTML(
        `<b>Spatial Query Result</b><br>
         ${props.name ? props.name : "No name"}<br>
         Distance: ${props.distance ? props.distance.toFixed(0) + "m" : "N/A"}`
      )
      .addTo(map);
  });

  // ---------- E) Spatial Query Interaction ----------
  // Right-click to perform spatial query
  map.on("contextmenu", async (e) => {
    const lng = e.lngLat.lng;
    const lat = e.lngLat.lat;
    const radiusMeters = 1000; // 1km radius

    // Show loading indicator
    const popup = new maplibregl.Popup()
      .setLngLat(e.lngLat)
      .setHTML("Querying points within 1km...")
      .addTo(map);

    // Perform spatial query
    const results = await performSpatialQuery(lng, lat, radiusMeters);

    if (results && results.length > 0) {
      // Convert results to GeoJSON
      const features = results.map((row) => ({
        type: "Feature",
        geometry: row.geometry,
        properties: {
          name: row.name || "Unnamed",
          category: row.category || "N/A",
          distance: row.distance || null,
        },
      }));

      // Update the spatial query source
      map.getSource("spatial-query-source").setData({
        type: "FeatureCollection",
        features: features,
      });

      // Show results
      popup.setHTML(
        `<b>Spatial Query Results</b><br>
         Found ${results.length} point(s) within ${radiusMeters}m<br>
         <small>Right-click again to query a new location</small>`
      );
    } else {
      popup.setHTML(
        `<b>No Results</b><br>
         No points found within ${radiusMeters}m<br>
         <small>Right-click again to query a new location</small>`
      );
    }
  });
});

// --------------------
// 6) Layer Toggle Controls
// --------------------
document.getElementById("toggleStatic").addEventListener("change", (e) => {
  setLayerVisibility("static-layer", e.target.checked);
});

document.getElementById("toggleWms").addEventListener("change", (e) => {
  setLayerVisibility("wms-layer", e.target.checked);
});

document.getElementById("toggleSupabase").addEventListener("change", (e) => {
  setLayerVisibility("supabase-layer", e.target.checked);
});

// Add toggle for spatial query layer
const controlsDiv = document.getElementById("controls");
const spatialQueryLabel = document.createElement("label");
spatialQueryLabel.innerHTML = `
  <input type="checkbox" id="toggleSpatialQuery" checked />
  Spatial Query Results
`;
controlsDiv.appendChild(spatialQueryLabel);

document.getElementById("toggleSpatialQuery").addEventListener("change", (e) => {
  setLayerVisibility("spatial-query-layer", e.target.checked);
});
