"""Charts for the scalability experiment (run_scalability.py).

Reads the most recent results/scalability_*.csv and writes two PNGs alongside
it:

* scalability_gain.png     — GA-stage contribution versus instance size, the
                             headline chart: mean gain per size with the
                             replicate-to-replicate spread as error bars.
* scalability_duration.png — absolute route duration per method versus size,
                             showing the methods diverging as routes grow.

Needs pandas and matplotlib; run from backend/evaluation/ so it finds results/.
"""

import glob
import os

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
RESULTS_DIR = os.path.join(CURRENT_DIR, "results")


def _latest_csv() -> str:
    paths = sorted(glob.glob(os.path.join(RESULTS_DIR, "scalability_*.csv")))
    if not paths:
        raise SystemExit("No scalability_*.csv found in results/. Run run_scalability.py first.")
    return paths[-1]


def _aggregate(frame: pd.DataFrame) -> pd.DataFrame:
    # Average the seeds within each replicate first, then aggregate replicates,
    # so the error bars describe instance-to-instance spread instead of mixing
    # it with seed noise.
    per_replicate = frame.groupby(["n_stops", "replicate"]).mean(numeric_only=True).reset_index()
    grouped = per_replicate.groupby("n_stops")
    return pd.DataFrame(
        {
            "gain_vs_nn_2opt_mean": grouped["hybrid_gain_vs_nn_2opt_pct"].mean(),
            "gain_vs_nn_2opt_sd": grouped["hybrid_gain_vs_nn_2opt_pct"].std(ddof=0),
            "gain_vs_plain_ga_mean": grouped["hybrid_gain_vs_plain_ga_pct"].mean(),
            "gain_vs_plain_ga_sd": grouped["hybrid_gain_vs_plain_ga_pct"].std(ddof=0),
            "duration_input_order": grouped["duration_input_order_min"].mean(),
            "duration_nn": grouped["duration_nn_min"].mean(),
            "duration_nn_2opt": grouped["duration_nn_2opt_min"].mean(),
            "duration_plain_ga": grouped["duration_plain_ga_min"].mean(),
            "duration_hybrid": grouped["duration_hybrid_min"].mean(),
        }
    ).reset_index()


def plot_gain(summary: pd.DataFrame, path: str):
    figure, axis = plt.subplots(figsize=(8, 5))

    axis.errorbar(
        summary["n_stops"],
        summary["gain_vs_plain_ga_mean"],
        yerr=summary["gain_vs_plain_ga_sd"],
        marker="o",
        capsize=4,
        label="Hybrid vs plain GA (random init, no 2-opt)",
    )
    axis.errorbar(
        summary["n_stops"],
        summary["gain_vs_nn_2opt_mean"],
        yerr=summary["gain_vs_nn_2opt_sd"],
        marker="s",
        capsize=4,
        label="Hybrid vs NN + 2-opt (its own seed)",
    )

    axis.set_xlabel("Stops per route")
    axis.set_ylabel("Duration saved by the hybrid (%)")
    axis.set_title("GA-stage contribution grows with route size")
    axis.grid(alpha=0.3)
    axis.legend()
    figure.tight_layout()
    figure.savefig(path, dpi=150)
    plt.close(figure)


def plot_duration(summary: pd.DataFrame, path: str):
    figure, axis = plt.subplots(figsize=(8, 5))

    series = [
        ("duration_input_order", "Input order (no optimization)"),
        ("duration_nn", "Nearest neighbour"),
        ("duration_nn_2opt", "NN + 2-opt"),
        ("duration_plain_ga", "Plain GA (ablation)"),
        ("duration_hybrid", "Hybrid GA (system)"),
    ]
    for column, label in series:
        axis.plot(summary["n_stops"], summary[column], marker="o", label=label)

    axis.set_xlabel("Stops per route")
    axis.set_ylabel("Route duration (minutes)")
    axis.set_title("Route duration by method as routes grow")
    axis.grid(alpha=0.3)
    axis.legend()
    figure.tight_layout()
    figure.savefig(path, dpi=150)
    plt.close(figure)


def main():
    csv_path = _latest_csv()
    frame = pd.read_csv(csv_path)

    source = frame["travel_matrix_source"].unique()
    if list(source) != ["osrm_table"]:
        print(f"WARNING: travel matrix source is {source}, not pure osrm_table. Charts are not road-based.")

    summary = _aggregate(frame)
    print(summary.to_string(index=False))

    gain_path = os.path.join(RESULTS_DIR, "scalability_gain.png")
    duration_path = os.path.join(RESULTS_DIR, "scalability_duration.png")
    plot_gain(summary, gain_path)
    plot_duration(summary, duration_path)
    print(f"\nSource CSV : {csv_path}")
    print(f"Charts     : {gain_path}")
    print(f"             {duration_path}")


if __name__ == "__main__":
    main()
