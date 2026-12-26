#!/bin/sh
set -eu
# Use a dedicated local input directory. No downloads or network requests.
cd "${1:?provide the directory containing lebanon.osm.pbf}"
ogr2ogr -f GPKG roads.gpkg lebanon.osm.pbf -sql "SELECT osm_id,name,highway,other_tags FROM lines WHERE highway IN ('motorway','trunk','primary','secondary','tertiary','residential','unclassified','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','living_street','pedestrian')" -nln roads
