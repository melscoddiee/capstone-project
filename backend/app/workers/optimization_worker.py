from app.services.optimization.worker import run_optimization_worker_loop
from app.services.optimization_service import (
    _generate_clusters_for_run_sync,
    _optimize_run_sync,
    get_optimization_run,
)


def main():
    run_optimization_worker_loop(get_optimization_run, _generate_clusters_for_run_sync, _optimize_run_sync)


if __name__ == "__main__":
    main()
