import math
import random

from app.services.optimization_service import get_route_detail


def haversine(lat1, lon1, lat2, lon2):
    earth_radius_km = 6371
    delta_lat = math.radians(lat2 - lat1)
    delta_lon = math.radians(lon2 - lon1)

    a = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(delta_lon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return earth_radius_km * c


def total_distance(route_points):
    total = 0.0
    if len(route_points) < 2:
        return total

    for index in range(len(route_points) - 1):
        point_a = route_points[index]
        point_b = route_points[index + 1]

        total += haversine(
            point_a["latitude"],
            point_a["longitude"],
            point_b["latitude"],
            point_b["longitude"],
        )

    return total


def total_distance_with_depot(route_points, depot):
    valid_points = [
        {
            "latitude": point.get("latitude"),
            "longitude": point.get("longitude"),
        }
        for point in route_points
        if point.get("latitude") is not None and point.get("longitude") is not None
    ]
    if not valid_points:
        return 0.0

    return total_distance([depot, *valid_points, depot])


def nearest_neighbor(jobs):
    if not jobs:
        return []

    unvisited = jobs.copy()
    route = [unvisited.pop(0)]

    while unvisited:
        last = route[-1]
        next_job = min(
            unvisited,
            key=lambda job: haversine(
                last["latitude"],
                last["longitude"],
                job["latitude"],
                job["longitude"],
            ),
        )
        route.append(next_job)
        unvisited.remove(next_job)

    return route


def cluster_radius(cluster):
    jobs = [job for job in cluster["jobs"] if job.get("latitude") is not None and job.get("longitude") is not None]
    if not jobs:
        return 0.0

    center_lat = sum(job["latitude"] for job in jobs) / len(jobs)
    center_lon = sum(job["longitude"] for job in jobs) / len(jobs)

    distances = [
        haversine(center_lat, center_lon, job["latitude"], job["longitude"])
        for job in jobs
    ]

    return sum(distances) / len(distances) if distances else 0.0


def _clean_points(items):
    return [
        {
            "latitude": item.get("latitude"),
            "longitude": item.get("longitude"),
        }
        for item in items
        if item.get("latitude") is not None and item.get("longitude") is not None
    ]


def evaluate(run):
    print("\n==============================")
    print("EVALUATION RESULT")
    print("==============================\n")

    print("CLUSTER QUALITY\n")
    overloaded_clusters = 0

    for cluster in run["clusters"]:
        radius = cluster_radius(cluster)
        capacity = cluster.get("estimated_capacity_usage", 0)

        print(f"Cluster {cluster['cluster_code']}")
        print(f" - Jobs              : {len(cluster['jobs'])}")
        print(f" - Capacity Usage    : {capacity}%")
        print(f" - Avg Radius (km)   : {round(radius, 2)}")

        if capacity > 100:
            overloaded_clusters += 1
            print(" - Warning           : OVER CAPACITY")

        print("")

    print("\nROUTE QUALITY (GA vs BASELINE)\n")
    ga_better_count = 0
    ga_equal_count = 0
    ga_worse_count = 0

    for index, route in enumerate(run["routes"]):
        print(f"Route {route['route_code']}")
        print(f" - Routing Method         : {route.get('routing_method', 'unknown')}")

        cluster = run["clusters"][index]
        jobs = _clean_points(cluster["jobs"])

        if len(jobs) < 2:
            print(" - Skipped           : Not enough points for comparison\n")
            continue

        random_route = jobs.copy()
        random.Random(route["route_id"]).shuffle(random_route)
        random_dist = total_distance(random_route)

        nn_route = nearest_neighbor(jobs)
        nn_dist = total_distance(nn_route)

        try:
            route_detail = get_route_detail(route["route_id"])
            ga_route = _clean_points(route_detail["stops"])
            route_path = route_detail.get("route_path", [])
            depot_points = [point for point in route_path if point.get("type") == "depot"]
            depot = depot_points[0] if depot_points else None
            print(f" - Stops                  : {len(route_detail.get('stops', []))}")
            if len(ga_route) < 2:
                raise ValueError("Not enough valid GA stops")
            if depot and depot.get("latitude") is not None and depot.get("longitude") is not None:
                ga_dist = total_distance_with_depot(ga_route, depot)
                random_dist = total_distance_with_depot(random_route, depot)
                nn_dist = total_distance_with_depot(nn_route, depot)
            else:
                ga_dist = total_distance(ga_route)
        except Exception as error:
            print(f" - GA Error          : {error}\n")
            continue

        imp_random = ((random_dist - ga_dist) / random_dist * 100) if random_dist else 0.0
        imp_nn = ((nn_dist - ga_dist) / nn_dist * 100) if nn_dist else 0.0

        print(f" - Random Distance        : {round(random_dist, 2)} km")
        print(f" - Nearest Neighbor       : {round(nn_dist, 2)} km")
        print(f" - GA Distance            : {round(ga_dist, 2)} km")
        print(f" - Improvement vs Random  : {round(imp_random, 2)}%")
        print(f" - Improvement vs NN      : {round(imp_nn, 2)}%")

        if math.isclose(ga_dist, nn_dist, abs_tol=0.01):
            ga_equal_count += 1
            print(" - Result                 : GA equal to NN")
        elif ga_dist < nn_dist:
            ga_better_count += 1
            print(" - Result                 : GA better than NN")
        else:
            ga_worse_count += 1
            print(" - Result                 : GA worse than NN")

        print("")

    print("SUMMARY\n")
    print(f" - Total Clusters         : {len(run['clusters'])}")
    print(f" - Overloaded Clusters    : {overloaded_clusters}")
    print(f" - Total Routes           : {len(run['routes'])}")
    print(f" - GA Better than NN      : {ga_better_count}")
    print(f" - GA Equal to NN         : {ga_equal_count}")
    print(f" - GA Worse than NN       : {ga_worse_count}")

    print("==============================\n")


def evaluate_with_stops(run):
    evaluate(run)

    print("ROUTE STOP DETAILS\n")
    for route in run["routes"]:
        print(f"{route['route_code']} ({route.get('routing_method', 'unknown')})")
        route_detail = get_route_detail(route["route_id"])
        for stop in route_detail.get("stops", []):
            print(
                f" - #{stop['stop_order']:02d} {stop['job_code']} | "
                f"{stop['node_code']} | {stop['node_name']} | "
                f"{round(stop.get('distance_from_prev_km', 0), 2)} km"
            )
        print("")
