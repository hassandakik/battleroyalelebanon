# Geographic inputs · 26 December 2026

## Road network and landmarks

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via the [Geofabrik Lebanon extract](https://download.geofabrik.de/asia/lebanon.html). The adapted OSM database is distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The offline district selector provides a machine-readable download. src/lebanon.json stores local samples. src/geo.js contains the two landmark centers. OSM IDs are retained. No live tile server is queried by the game.

The input was lebanon-latest.osm.pbf. SHA-256 e26f213eaa3443e665c488fc1441e4eef5d9a4ce6e7127d9afffe5c00edb99d4. The latest download changes over time. The checked-in extract is sufficient to build, test and run the game.

For the two Downtown anchors, extract named multipolygons from the same PBF with GDAL. Filter the Beirut core and take the WGS84 geometry centroids of الساعة (33.89668425, 35.5045628) and جامع محمد الأمين (33.8952519184452, 35.5060132270223). The silhouettes are original stylized models. District centers were selected by hand. The airport location is the public road approach, without airport interiors.

Ways are arrays of OSM way ID, class, grade, then alternating east and south offsets in decimetres. Class order follows tools/districts.py. Link roads share their parent class. The grade field separates tagged bridges and tunnels from surface graph nodes. Only surface and bridge strokes appear on the playable ground. Tunnels appear dashed on the atlas. The graph represents undirected local adjacency, not turn restrictions or a driving network. Centerlines remain at source coordinates apart from decimetre rounding. Stroke widths are illustrative. Bridges have no elevated driving deck. Exterior blocks are generated around the roads, not imported building footprints.

### South Lebanon towns

Nabatieh, Jezzine, Marjayoun, Khiam, Bint Jbeil, Tibnine, Naqoura, Hasbaya, Qana and Sarafand use the [Overture Maps](https://overturemaps.org/) transportation release 2026-12-16.0, whose road segments come from OpenStreetMap under the same ODbL 1.0 licence. OSM way IDs are retained. Overture splits ways at junctions, so one ID can appear in several strokes. Bridges and tunnels count when they cover over half of a segment.

Run `python3 tools/fetch-roads.py /path/to/inputs` then `python3 tools/south.py /path/to/inputs` with pyarrow and N33E035.hgt.gz from the table below. The first saves every road in Lebanon, 389,069 segments. The second leaves the first 17 districts unchanged and appends the towns. It rebuilds Sidon as a control. All of its road points and heights match the original extract. Town positions and names come from Overture divisions, then move up to 1.2 km to the densest streets.

### Connected South Lebanon

public/south.bin holds the connected map. Roads come from the same Overture release, without tunnels, clipped to Lebanon's land outline from Overture divisions (OpenStreetMap, ODbL 1.0). Strokes are simplified to within 1.6 m for main roads and 2.6 m for smaller ones, then rounded to a metre. OSM way IDs are not retained in this file. Heights average the elevation tile below around each point of a 96 m grid. Coordinates are metres east and south of 33.61° N, 35.085° E at a fixed scale for 33.35° N. **Save map data** on that map exports everything as JSON.

Run `python3 tools/fetch-border.py /path/to/inputs`, then `python3 tools/region.py /path/to/inputs` with pyarrow, pillow, the roads from tools/fetch-roads.py and N33E035.hgt.gz.

## Elevation

[Mapzen terrain tiles](https://registry.opendata.aws/terrain-tiles/) via AWS Open Data. SRTM and GMTED2010 data courtesy of the U.S. Geological Survey. See [Tilezen credits and data terms](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Download Skadi HGT gzip files under https://s3.amazonaws.com/elevation-tiles-prod/skadi/ using the first three characters for the folder. Original compressed SHA-256 values follow.

| Input | SHA-256 |
| --- | --- |
| N33E035.hgt.gz | 0fa1708320d25ebc6b0ee7041892d40746071b983e68f774f715d70c90adac57 |
| N33E036.hgt.gz | 76b26a3a890fa7411029b1916ba196af1a06a915fa86f9b823284ae34451dadd |
| N34E035.hgt.gz | 7ae6a3ef6bab58db0648df3c7fa5f9e3543a62709d5754b8aed843da988cec65 |
| N34E036.hgt.gz | 5b0fdfd8a563d772b270ad9537c3f9b59c1d90a8c9c4f607a5eb555920fa59b3 |

Run `sh tools/prepare-roads.sh /path/to/inputs` in the repository with a fresh input directory. Then run `python3 tools/districts.py /path/to/inputs` with GDAL Python bindings. It replaces src/lebanon.json. Verify hashes before comparing to this snapshot.

Each patch stores 19 × 19 terrain samples at 32 m spacing, north to south, west to east. Geographic conversion uses local equirectangular offsets. Negative bathymetry along the coast is clamped to sea level. The sea reference checks that conversion. The independent [Qurnat as Sawda reference](https://mapcarta.com/12881882) is 3,088 m. The sample at 34.30128, 36.11513 is 3,080 m. The summit is a control outside the playable patches.

Mesh generation smooths local height spikes, interpolates to a 4 m grid and levels the spawn lot, feathering the pad over 45 m. Each district has 16 tiles covering 512 × 512 m. Walkable bounds are 444 × 444 m around the selected lot. The districts are not a continuous national model. Downtown and Hamra are connected. The other selections load individually, including all southern towns. Only the featured building in each district has a full playable interior. Other buildings are scenery with solid exterior colliders.

## Beirut practice route

Run `python3 tools/corridor.py /path/to/inputs` after preparing the same roads and heights. The ODbL download includes src/corridor.json with 222 road fragments and 53 × 17 elevation samples. Coordinates use the Downtown frame. The connector spans 13 × 4 cells with blended ends. Use the district of entry as the fixed origin for both ends of a trip. This bounds coordinates without recentering during travel.

The orange practice lane, scenery and parking pads are original gameplay additions. The lane crosses real streets and ignores traffic rules. Roads are painted on the terrain. Grade separation, full national continuity and real driving directions are outside this model.

## National data build

The optional public/lebanon.bin uses a 96 m grid and metres east and south of 35.06° E, 34.72° N at a 33.86° reference latitude. Terrain samples use the same four Mapzen Skadi inputs described above. Heights average nine samples unless the centre is at sea level. The 27 original town patches are blended into the surrounding grid. Road coordinates use 32-bit storage where the national extent exceeds 65,535 m. South retains the 16-bit layout.

Use Python 3.12 with osmium 4.4.0 and Pillow 13.0.0. Put the following in a single input directory and run `python tools/national.py INPUT_DIR` from the repository root. Rebuild both client and server resources together.

- [Lebanon OSM extract](https://download.geofabrik.de/asia/lebanon-latest.osm.pbf) as lebanon.pbf, SHA-256 8724fb964cffe780691ecb059d2cf1ecfa602287a19a7078ea60eff5ee9bc6c8. This rolling URL changes. Retain the matching source for exact reproduction. © OpenStreetMap contributors via Geofabrik, adapted database under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The in-game source export includes the adapted national lines. Links inherit their principal road type. Tunnels marked yes are omitted. Bridges are painted at surface grade.
- [geoBoundaries gbOpen LBN ADM0](https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/LBN/ADM0/geoBoundaries-LBN-ADM0.geojson) as border.json, SHA-256 9ea8706ed7bcdee453f4adab6dde9bf2929b73e87a735d99260a2a744c34c5c8. Public domain, geoBoundaries and Wikimedia Commons, 2010 outline. Rasterized as a gameplay boundary. It can differ from roads near the coast or border.
- N33E035.hgt.gz, N33E036.hgt.gz, N34E035.hgt.gz and N34E036.hgt.gz from Skadi.

This build contains 116,054 lines and 835,808 points. Gzip reduces 5,339,248 payload bytes plus header to 2,758,290 bytes. The browser requests this file only when opening a national start. It currently downloads the full index in one request. No background map service, API key or external tile requests are needed.
