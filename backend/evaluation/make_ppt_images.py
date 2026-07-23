"""Generate presentation-ready PNGs for the capstone Evaluation slide."""

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

OUT = "/private/tmp/claude-501/-Users-mels-Documents-Uni-My-Project-logistic-system/9246255c-490b-4c78-82a4-64131ce6d562/scratchpad"

# Validated categorical palette (see references/palette.md workflow)
RED, BLUE, VIOLET, AQUA, YELLOW = "#e34948", "#2a78d6", "#4a3aa7", "#1baf7a", "#eda100"
INK, MUTED, GRID, SURFACE = "#0b0b0b", "#6b6a66", "#e1e0d9", "#fcfcfb"

plt.rcParams.update({
    "figure.facecolor": SURFACE, "axes.facecolor": SURFACE,
    "axes.edgecolor": GRID, "axes.labelcolor": MUTED, "axes.titlecolor": INK,
    "axes.grid": True, "axes.axisbelow": True,
    "axes.spines.top": False, "axes.spines.right": False,
    "grid.color": GRID, "grid.linewidth": 0.8,
    "xtick.color": MUTED, "ytick.color": MUTED, "font.size": 13,
})


# ---------------------------------------------------------------- image 1
def pipeline():
    fig, ax = plt.subplots(figsize=(16, 9))
    ax.set_xlim(0, 100); ax.set_ylim(0, 100); ax.axis("off")

    ax.text(4, 93, "Pipeline Evaluasi", fontsize=34, weight="bold", color=INK)
    ax.text(4, 87.5, "Dari basis data sampai grafik — read-only, memakai algoritma produksi",
            fontsize=17, color=MUTED)

    stages = [
        ("1  BASIS DATA", BLUE, ["84 service date", "4.197 pickup job", "6 kendaraan + depot"]),
        ("2  BACA", AQUA, ["SELECT saja", "nol operasi tulis", "status job diabaikan"]),
        ("3  HITUNG", VIOLET, ["K-Means clustering", "Assignment GA", "Routing GA hybrid"]),
        ("4  RINGKAS", RED, ["840 baris hasil", "rata-rata 10 seed", "jumlah 84 hari"]),
        ("5  HASIL", YELLOW, ["CSV bertimestamp", "notebook 7 grafik", "siap dibandingkan"]),
    ]

    x, w, gap = 4.0, 16.6, 2.6
    for i, (title, color, lines) in enumerate(stages):
        left = x + i * (w + gap)
        ax.add_patch(FancyBboxPatch((left, 40), w, 30, boxstyle="round,pad=0.6,rounding_size=1.6",
                                    linewidth=0, facecolor=color, alpha=0.13, zorder=1))
        ax.add_patch(FancyBboxPatch((left, 65.6), w, 4.4, boxstyle="round,pad=0.3,rounding_size=1.0",
                                    linewidth=0, facecolor=color, zorder=2))
        ax.text(left + w / 2, 67.8, title, fontsize=15, weight="bold",
                color="white", ha="center", va="center", zorder=3)
        for j, line in enumerate(lines):
            ax.text(left + w / 2, 60.5 - j * 5.4, line, fontsize=14,
                    color=INK, ha="center", va="center", zorder=3)
        if i < len(stages) - 1:
            ax.add_patch(FancyArrowPatch((left + w + 0.4, 55), (left + w + gap - 0.4, 55),
                                         arrowstyle="-|>", mutation_scale=22,
                                         linewidth=2.4, color=MUTED, zorder=4))

    # footer band
    ax.add_patch(FancyBboxPatch((4, 14), 92, 18, boxstyle="round,pad=0.6,rounding_size=1.6",
                                linewidth=0, facecolor=AQUA, alpha=0.10))
    ax.text(6.5, 28.2, "Mengapa hasilnya sahih", fontsize=16, weight="bold", color=INK)
    ax.text(6.5, 24.6,
            "Tahap 3 memanggil fungsi produksi yang sama persis dengan yang melayani sm4ils.com — bukan tiruan.\n"
            "Tiap hari dijalankan 10x karena GA bersifat stokastik, lalu dirata-rata sebelum dijumlahkan, sehingga\n"
            "total menggambarkan satu kali pass operasional. Tidak ada satu pun operasi tulis ke basis data.",
            fontsize=13.5, color=INK, va="top", linespacing=1.7)

    fig.tight_layout()
    fig.savefig(f"{OUT}/ppt_pipeline.png", dpi=150, facecolor=SURFACE)
    plt.close(fig)


# ---------------------------------------------------------------- image 2
def results():
    fig = plt.figure(figsize=(16, 9))
    gs = fig.add_gridspec(2, 2, height_ratios=[1, 2.5], width_ratios=[1, 1.55],
                          hspace=0.42, wspace=0.20, left=0.085, right=0.965, top=0.83, bottom=0.09)

    fig.text(0.085, 0.93, "Hasil Evaluasi", fontsize=34, weight="bold", color=INK)
    fig.text(0.085, 0.885, "84 hari operasional · 4.197 pickup · matriks jalan OSRM · objective = durasi tempuh",
             fontsize=16, color=MUTED)

    # KPI strip
    kpi = fig.add_subplot(gs[0, :]); kpi.axis("off")
    kpi.set_xlim(0, 100); kpi.set_ylim(0, 100)
    tiles = [("54,0%", "durasi dipangkas\nvs urutan sembarang", YELLOW),
             ("2,90", "kendaraan per hari\n(dari 4,96)", VIOLET),
             ("56,5%", "utilisasi kendaraan\n(dari 33,8%)", AQUA),
             ("0", "pelanggaran\nkapasitas", BLUE),
             ("100%", "pickup\nter-assign", RED)]
    tw, tgap = 17.4, 3.2
    for i, (big, small, color) in enumerate(tiles):
        left = i * (tw + tgap)
        kpi.add_patch(FancyBboxPatch((left, 2), tw, 92, boxstyle="round,pad=0.8,rounding_size=2.5",
                                     linewidth=0, facecolor=color, alpha=0.13))
        kpi.text(left + tw / 2, 62, big, fontsize=30, weight="bold", color=INK, ha="center", va="center")
        kpi.text(left + tw / 2, 24, small, fontsize=12.5, color=MUTED, ha="center", va="center")

    def bars(ax, labels, values, colors, ref, title):
        b = ax.bar(range(len(labels)), values, color=colors, width=0.56, zorder=3)
        ax.set_xticks(range(len(labels)))
        ax.set_xticklabels(labels, fontsize=13)
        ax.set_ylabel("menit", fontsize=13)
        ax.set_title(title, loc="left", pad=16, fontsize=17, weight="medium")
        ax.grid(axis="x", visible=False)
        ax.set_ylim(0, max(values) * 1.24)
        for i, (bar, v) in enumerate(zip(b, values)):
            lab = f"{v:,.0f}".replace(",", ".")
            if i > 0:
                lab += f"\n(−{(ref - v) / ref * 100:.1f}%)"
            ax.text(bar.get_x() + bar.get_width() / 2, v, lab, ha="center", va="bottom",
                    fontsize=13.5, weight="medium", color=INK)

    ax1 = fig.add_subplot(gs[1, 0])
    bars(ax1, ["blok berurutan\n(ablation)", "K-Means"], [88561, 54199],
         [RED, BLUE], 88561, "Tahap 1 — pembagian kendaraan")

    ax2 = fig.add_subplot(gs[1, 1])
    bars(ax2, ["urutan\nnomor job", "plain GA\n(ablation)", "NN + 2-opt", "hybrid GA\n(sistem)"],
         [54199, 32747, 25604, 24933], [BLUE, VIOLET, AQUA, YELLOW], 54199,
         "Tahap 2 — urutan kunjungan (cluster identik)")

    fig.savefig(f"{OUT}/ppt_hasil.png", dpi=150, facecolor=SURFACE)
    plt.close(fig)


pipeline()
results()
print("ok")
