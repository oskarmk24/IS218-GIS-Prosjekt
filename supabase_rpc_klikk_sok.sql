-- =========================================================================
-- OPPDATERT RPC-FUNKSJON FOR KLIKK-SØK PÅ TILFLUKTSROM
-- =========================================================================

-- Denne funksjonen ("Remote Procedure Call") gjør det mulig for main.js 
-- å be databasen finne alle tilfluktsrom innenfor en radius, regnet fra der du klikker.
-- Slett den gamle versjonen først for sikkerhets skyld, i tilfelle du har andre datatyper fra kafè-demoen
DROP FUNCTION IF EXISTS nearby_places(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION);

CREATE OR REPLACE FUNCTION nearby_places(click_lng DOUBLE PRECISION, click_lat DOUBLE PRECISION, radius_m DOUBLE PRECISION)
RETURNS TABLE (
  id INTEGER,
  name TEXT,
  category TEXT,
  antall_plasser INTEGER,
  befolkning_i_naeromraadet BIGINT,
  dekningsgrad_prosent NUMERIC,
  distance_m NUMERIC,
  geojson TEXT
)
LANGUAGE sql
AS $$
  SELECT 
    t.id,
    t.name,
    t.category,
    t.antall_plasser,
    t.befolkning_i_naeromraadet,
    t.dekningsgrad_prosent,
    -- Regner ut nøyaktig distanse i meter
    ST_Distance(t.geometry::geography, ST_SetSRID(ST_MakePoint(click_lng, click_lat), 4326)::geography) AS distance_m,
    -- Konverterer geometrien om til GeoJSON-tekst for nettleseren
    ST_AsGeoJSON(t.geometry) AS geojson
  FROM tilfluktsrom_dekning_geojson t
  -- Finner kun de tilfluktsrommene som ligger innenfor 'radius_m'-meter
  WHERE ST_DWithin(t.geometry::geography, ST_SetSRID(ST_MakePoint(click_lng, click_lat), 4326)::geography, radius_m)
  ORDER BY distance_m ASC;
$$;

-- Gi nettstedet lov til å kjøre funksjonen
GRANT EXECUTE ON FUNCTION nearby_places(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) TO anon;
GRANT EXECUTE ON FUNCTION nearby_places(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) TO authenticated;
