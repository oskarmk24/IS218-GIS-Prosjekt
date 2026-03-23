-- ==========================================
-- OVERFØRING AV LOGIKK FRA JUPYTER NOTEBOOK TIL SUPABASE / POSTGIS
-- ==========================================
-- Dette skriptet viser hvordan du kan gjenskape "Buffer og Spatial Join"-logikken
-- fra Python direkte i Supabase-databasen din ved hjelp av PostGIS-funksjoner.

-- Forutsetninger:
-- Du må ha lastet opp to tabeller til Supabase:
-- 1. "tilfluktsrom" (med kolonner: romnr, plasser, adresse, geom)
-- 2. "befolkningsrutenett" (med kolonner: poptot, geom)
-- (Sørg for at geom-kolonnene har riktig SRID/projeksjon, f.eks. 4326 eller 25833)

-- 1. Slett den gamle versjonen av visningen først, fordi Postgres ikke tillater 
-- å bytte ut geometri-datatypen fra (Point, 25833) til (Generic, 4326) uten å slette den først
DROP VIEW IF EXISTS tilfluktsrom_dekning_geojson CASCADE;

-- 2. Lag en ny visning (visning) som gjør den romlige koblingen og aggregeringen:
CREATE OR REPLACE VIEW tilfluktsrom_dekning_geojson AS
SELECT 
  t.romnr AS id,
  COALESCE(t.adresse, 'Ukjent adresse') AS name,
  'tilfluktsrom' AS category,
  t.plasser AS antall_plasser,
  SUM(b.poptot) AS befolkning_i_naeromraadet,
  -- Beregner dekningsgrad i prosent: (plasser / befolkning) * 100
  (t.plasser::numeric / NULLIF(SUM(b.poptot), 0)) * 100 AS dekningsgrad_prosent,
  -- For at nettleseren skal forså kartet, transformerer vi punktet fra UTM33 (meter) til WGS84 (lengdekontroll/breddegrad)
  ST_Transform(t.geometry, 4326) AS geometry
FROM tilfluktsrom t
LEFT JOIN befolkningsrutenett b 
  -- Siden datasettene våre ligger i EPSG:25833 (som er målt i METER), kan vi bruke ST_DWithin direkte 
  -- uten ::geography-trikset som bare fungerer på vanlige lengde-/breddegrader.
  ON ST_DWithin(t.geometry, b.geometry, 500)
GROUP BY t.romnr, t.plasser, t.adresse, t.geometry;

-- For at den offentlige API-en skal kunne lese fra denne viewen,
-- må du gi tilgang til anonyme brukere:
GRANT SELECT ON tilfluktsrom_dekning_geojson TO anon;
GRANT SELECT ON tilfluktsrom_dekning_geojson TO authenticated;

-- MERK: Etter du har kjørt dette i Supabase SQL Editor,
-- vil main.js nå hente dataene fra denne visningen med beregnet dekningsgrad!
