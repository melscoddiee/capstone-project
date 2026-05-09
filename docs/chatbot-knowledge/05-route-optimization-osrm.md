# Route Optimization And OSRM

Keywords: route optimization, OSRM, OSRM Table API, OSRM Route API, route geometry, route_geometry_source, osrm, mock_straight_line, haversine, fallback, clusters.

## Simple Explanation

Route optimization creates efficient pickup routes from pickup jobs. It groups jobs into clusters, assigns vehicles, orders stops, calculates distance/duration, stores route stops, and produces route geometry for maps.

Indonesian: Route optimization membantu menyusun urutan pickup point agar driver punya rute yang lebih efisien.

## Current Optimization Flow

1. Pickup jobs are generated and validated for a service date.
2. Jobs are sent/queued for optimization.
3. Optimization run is created or loaded.
4. Clusters are generated.
5. Route optimization runs.
6. Routes and route stops are stored.
7. Route detail shows geometry and stop order.
8. Admin assigns driver.

## OSRM In Simple Language

OSRM is a routing engine that calculates road-network-based distance, travel time, and route shape.

Without OSRM, a system might connect points with straight lines. With OSRM, the route can follow actual roads if local map data is available.

## OSRM Table API Concept

The app can use OSRM Table API to build travel matrices:

- Distance matrix: distance between depot and pickup jobs.
- Duration matrix: travel time between depot and pickup jobs.
- Objective matrix: when OSRM is used, duration can be the optimization objective.

In code, OSRM table mode returns source `osrm_table`.

Used for:

- Route optimization decisions.
- Estimating road-network travel cost.

## OSRM Route API Concept

The app can use OSRM Route API to build route geometry.

Route geometry means the list of latitude/longitude points drawn on the map.

When OSRM is available:

- Route geometry source is `osrm`.
- Points are road geometry points.
- Distance and duration come from OSRM route response.

When OSRM is unavailable:

- Route geometry source is `mock_straight_line`.
- Points are depot and stop coordinates connected directly.
- It is a fallback, not road-accurate geometry.

## Configuration

Important environment variables:

- `ROUTE_GEOMETRY_MODE`: controls route geometry mode.
- `ROUTE_TRAVEL_MATRIX_MODE`: controls travel matrix mode.
- `OSRM_BASE_URL`: OSRM server base URL.
- `OSRM_PROFILE`: defaults to `driving`.
- `OSRM_TIMEOUT_SECONDS`: request timeout.

Do not put private credentials in documentation. OSRM local URLs are okay only as generic examples.

## Fallback Behavior

The system falls back to haversine/straight-line when:

- OSRM mode is disabled.
- `OSRM_BASE_URL` is not configured.
- OSRM server is not reachable.
- OSRM request times out.
- OSRM returns invalid or empty data.
- Coordinates are missing/invalid.

Fallback sources:

- Travel matrix fallback source: `haversine`.
- Route geometry fallback source: `mock_straight_line`.

Indonesian: Jika OSRM bermasalah, aplikasi tetap bisa jalan dengan fallback. Tapi map bisa terlihat seperti garis lurus dan estimasi tidak seakurat jaringan jalan.

## Why OSRM Needs Local Map Data

OSRM requires prepared map data to calculate road routes. Usually this means:

- Download map extract such as `.osm.pbf`.
- Prepare OSRM dataset with OSRM tools.
- Run OSRM server locally or in infrastructure.
- Point app config to the OSRM service.

Without prepared map data, OSRM cannot calculate road-network routes.

## Route Geometry Fields

Database migration adds route geometry fields to `routes`:

- `route_geometry_json`
- `route_geometry_source`
- `route_navigation_url`

The frontend map reads route geometry points and draws the route.

## Driver Map vs OSRM

Driver route map can display OSRM geometry if route geometry exists.

But driver progress marker is manual/event-based:

- It starts at depot/start point.
- It moves after Confirm Pickup.
- It highlights segment to next pending stop.
- It does not use live GPS in the current driver demo.
