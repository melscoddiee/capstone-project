// Port JavaScript dari langkah inti algoritma backend untuk ilustrasi sintetis.
// Sumber: backend/app/services/optimization/algorithms.py
// Tujuannya menjaga operator dan urutan keputusan tetap dekat dengan implementasi.
//
// Perbedaan yang disengaja: generator acak memakai mulberry32, data bersifat
// sintetis, dan routing memakai matriks Haversine offline alih-alih OSRM.

(function (global) {
  "use strict";

  const H = global.Illus.haversineKm;
  const averageCoordinate = global.Illus.averageCoordinate;

  // constants.py
  const KMEANS_MAX_ITERATIONS = 25;
  const MIN_TARGET_CLUSTER_RADIUS_KM = 2.5;
  const MAX_TARGET_DISTANCE_MULTIPLIER = 1.45;
  const MAX_RADIUS_GROWTH_MULTIPLIER = 1.4;
  const MAX_CENTROID_CROSSOVER_MULTIPLIER = 1.35;
  const CAPACITY_SOFT_TARGET_RATIO = 0.90;
  const MIN_CLUSTER_JOBS = 4;
  const OVERSIZED_CLUSTER_FACTOR = 1.15;
  const UNDERSIZED_CLUSTER_FACTOR = 0.6;
  const OUTLIER_RADIUS_MULTIPLIER = 1.8;
  const OUTLIER_MIN_DISTANCE_KM = 3.0;
  const OUTLIER_IMPROVEMENT_RATIO = 0.78;
  const MAX_CLUSTER_MERGE_DISTANCE_KM = 10.0;
  const GA_POPULATION_SIZE = 42;
  const GA_GENERATIONS = 90;
  const GA_MUTATION_RATE = 0.18;
  const GA_ELITISM_COUNT = 4;
  const GA_TOURNAMENT_SIZE = 4;
  const GA_EARLY_STOPPING_PATIENCE = 20;
  const GA_TWO_OPT_MAX_PASSES = 12;
  const GA_LOCAL_SEARCH_MAX_ROUNDS = 4;
  const GA_OR_OPT_MAX_BLOCK_SIZE = 3;
  const GA_OR_OPT_MAX_PASSES = 12;
  const GA_WINDOW_PERMUTATION_SIZE = 6;
  const GA_WINDOW_PERMUTATION_MAX_PASSES = 3;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- helper cluster (common.py) ----------

  function totalBagCount(jobs) {
    return jobs.reduce(function (sum, job) { return sum + (job.estimated_bag_count || 0); }, 0);
  }

  function capacityOverload(jobs, vehicle) {
    return Math.max(totalBagCount(jobs) - vehicle.capacity_bag, 0);
  }

  function clusterDistanceScore(job, cluster) {
    return H(job.latitude, job.longitude, cluster.centroid[0], cluster.centroid[1]);
  }

  function clusterRadiusKm(jobs) {
    if (!jobs.length) return 0;
    const c = averageCoordinate(jobs);
    const total = jobs.reduce(function (sum, job) {
      return sum + H(job.latitude, job.longitude, c[0], c[1]);
    }, 0);
    return total / jobs.length;
  }

  function clusterMaxDistanceKm(jobs) {
    if (!jobs.length) return 0;
    const c = averageCoordinate(jobs);
    return Math.max.apply(null, jobs.map(function (job) {
      return H(job.latitude, job.longitude, c[0], c[1]);
    }));
  }

  function dominantAreaLabel(jobs) {
    if (!jobs.length) return "Unassigned Area";
    const counts = {};
    jobs.forEach(function (job) {
      const label = job.service_area || "Unassigned Area";
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.keys(counts).sort(function (a, b) {
      return counts[b] - counts[a] || a.localeCompare(b);
    })[0];
  }

  function targetJobsPerCluster(totalJobs, clusterCount) {
    if (clusterCount <= 0) return totalJobs;
    return Math.max(1, Math.ceil(totalJobs / clusterCount));
  }

  // ---------- K-Means ----------

  // _select_initial_centroids (algorithms.py:51)
  // Centroid pertama = job dengan job_code terkecil. Berikutnya selalu job yang
  // paling jauh dari centroid terdekat yang sudah ada. Deterministik, tanpa acak.
  function selectInitialCentroids(jobs, clusterCount, onPick) {
    const first = jobs.slice().sort(function (a, b) {
      return a.job_code.localeCompare(b.job_code);
    })[0];
    const centroids = [[first.latitude, first.longitude]];
    if (onPick) onPick(centroids.slice(), first, null);

    while (centroids.length < clusterCount) {
      let best = null;
      let bestScore = -Infinity;
      jobs.forEach(function (job) {
        const score = Math.min.apply(null, centroids.map(function (c) {
          return H(job.latitude, job.longitude, c[0], c[1]);
        }));
        if (score > bestScore) {
          bestScore = score;
          best = job;
        }
      });
      const candidate = [best.latitude, best.longitude];
      const exists = centroids.some(function (c) {
        return c[0] === candidate[0] && c[1] === candidate[1];
      });
      if (exists) break;
      centroids.push(candidate);
      if (onPick) onPick(centroids.slice(), best, bestScore);
    }

    while (centroids.length < clusterCount) {
      centroids.push(centroids[centroids.length - 1]);
    }
    return centroids;
  }

  // _assign_jobs_to_nearest_centroid (algorithms.py:78)
  function assignJobsToNearestCentroid(jobs, centroids) {
    return jobs.map(function (job) {
      let bestIndex = 0;
      let bestDistance = Infinity;
      centroids.forEach(function (centroid, index) {
        const distance = H(job.latitude, job.longitude, centroid[0], centroid[1]);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      });
      return bestIndex;
    });
  }

  // _recompute_centroids (algorithms.py:96)
  function recomputeCentroids(jobs, assignment, previousCentroids) {
    return previousCentroids.map(function (previous, index) {
      const group = jobs.filter(function (_, i) { return assignment[i] === index; });
      if (!group.length) return previous;
      return averageCoordinate(group);
    });
  }

  function averageAssignedDistance(jobs, assignment, centroids) {
    if (!jobs.length) return 0;
    let total = 0;
    jobs.forEach(function (job, index) {
      const centroid = centroids[assignment[index]];
      total += H(job.latitude, job.longitude, centroid[0], centroid[1]);
    });
    return total / jobs.length;
  }

  // _run_raw_kmeans (algorithms.py:110), direkam per langkah
  function buildKmeansFrames(jobs, clusterCount) {
    const frames = [];
    const idle = jobs.map(function () { return -1; });

    frames.push({
      kind: "start",
      centroids: [],
      assignment: idle.slice(),
      iteration: 0,
      caption:
        "<strong>" + jobs.length + " pickup</strong> belum dikelompokkan. K-Means butuh titik awal, " +
        "dan titik awal itu dipilih secara deterministik, bukan acak.",
      stats: { iterasi: "0", pindah: "-", "rata-rata jarak": "-" },
      code: {
        snippet: "kmeans_entry",
        mark: ["_run_raw_kmeans(coordinate_jobs, cluster_count)", "cluster_count = min("],
        why:
          "<strong>K ditentukan di sini.</strong> Jumlah cluster bukan dipilih manusia, " +
          "melainkan sebanyak kendaraan yang tersedia. Pickup tanpa koordinat disisihkan dulu " +
          "karena tidak bisa diukur jaraknya.",
      },
    });

    let seedStep = 0;
    const centroids = selectInitialCentroids(jobs, clusterCount, function (snapshot, job, distance) {
      seedStep += 1;
      const padded = snapshot.slice();
      frames.push({
        kind: "seed",
        centroids: padded,
        assignment: idle.slice(),
        iteration: 0,
        seedJob: job,
        caption:
          seedStep === 1
            ? "Centroid 1 diambil dari pickup dengan <code>job_code</code> terkecil, yaitu <strong>" +
              job.job_code + "</strong>. Bukan acak, supaya hasilnya bisa diulang."
            : "Centroid " + seedStep + " = pickup yang <strong>paling jauh</strong> dari centroid " +
              "yang sudah ada (" + distance.toFixed(1) + " km). Di sinilah haversine mulai dipakai.",
        stats: { iterasi: "0", pindah: "-", "rata-rata jarak": "-" },
        code: {
          snippet: "seed_centroids",
          mark: seedStep === 1
            ? ['first_job = min(jobs, key=lambda item: item["job_code"])']
            : ["_haversine_distance_km(item", "next_job = max("],
          why: seedStep === 1
            ? "<strong>Titik awal bukan acak.</strong> <code>min()</code> pada " +
              "<code>job_code</code> membuat centroid pertama selalu sama, sehingga seluruh " +
              "hasil clustering bisa direproduksi."
            : "<strong>max dari min.</strong> Untuk tiap pickup dihitung jarak ke centroid " +
              "terdekat, lalu diambil pickup yang nilainya paling besar. Artinya: cari yang " +
              "paling terpencil, jadikan centroid berikutnya.",
        },
      });
    });

    let assignment = null;
    let currentCentroids = centroids;
    let converged = false;

    for (let iteration = 1; iteration <= KMEANS_MAX_ITERATIONS; iteration += 1) {
      const previousAssignment = assignment;
      const nextAssignment = assignJobsToNearestCentroid(jobs, currentCentroids);
      let moved = 0;
      if (previousAssignment) {
        nextAssignment.forEach(function (value, index) {
          if (value !== previousAssignment[index]) moved += 1;
        });
      } else {
        moved = nextAssignment.length;
      }
      assignment = nextAssignment;

      const avg = averageAssignedDistance(jobs, assignment, currentCentroids);
      frames.push({
        kind: "assign",
        centroids: currentCentroids.map(function (c) { return c.slice(); }),
        assignment: assignment.slice(),
        iteration: iteration,
        caption:
          "<strong>Iterasi " + iteration + " — tahap assign.</strong> Setiap pickup mengukur " +
          "jaraknya ke semua centroid dengan haversine, lalu ikut yang terdekat. " +
          (previousAssignment
            ? moved === 0
              ? "Kali ini <strong>tidak ada</strong> pickup yang pindah warna."
              : "<strong>" + moved + " pickup</strong> berpindah cluster."
            : "Semua pickup mendapat cluster pertamanya."),
        stats: {
          iterasi: String(iteration),
          pindah: String(moved),
          "rata-rata jarak": avg.toFixed(2) + " km",
        },
        code: {
          snippet: "assign",
          mark: ["_haversine_distance_km(", "nearest_index = min("],
          why:
            "<strong>Inti K-Means.</strong> <code>min()</code> yang memutuskan, tetapi " +
            "<code>_haversine_distance_km</code> yang memberi angkanya. Dengan " + jobs.length +
            " pickup dan " + clusterCount + " centroid, satu tahap ini memanggil haversine " +
            (jobs.length * clusterCount) + " kali.",
        },
      });

      const updated = recomputeCentroids(jobs, assignment, currentCentroids);
      const shift = Math.max.apply(null, updated.map(function (c, i) {
        return H(c[0], c[1], currentCentroids[i][0], currentCentroids[i][1]);
      }));
      const stable = updated.every(function (c, i) {
        return (
          Math.abs(c[0] - currentCentroids[i][0]) < 1e-6 &&
          Math.abs(c[1] - currentCentroids[i][1]) < 1e-6
        );
      });

      currentCentroids = updated;
      frames.push({
        kind: "recompute",
        centroids: currentCentroids.map(function (c) { return c.slice(); }),
        assignment: assignment.slice(),
        iteration: iteration,
        caption:
          "<strong>Iterasi " + iteration + " — tahap recompute.</strong> Centroid pindah ke " +
          "titik rata-rata anggotanya. Pergeseran terjauh " + shift.toFixed(2) + " km. " +
          (stable
            ? "Sudah tidak bergerak lagi, jadi loop berhenti."
            : "Karena masih bergerak, loop berlanjut ke iterasi berikutnya."),
        stats: {
          iterasi: String(iteration),
          pindah: String(moved),
          "rata-rata jarak": averageAssignedDistance(jobs, assignment, currentCentroids).toFixed(2) + " km",
        },
        code: {
          snippet: stable ? "kmeans_loop" : "recompute",
          mark: stable
            ? ["math.isclose(", "break"]
            : ["latitude = sum(", "longitude = sum("],
          why: stable
            ? "<strong>Syarat berhenti.</strong> <code>math.isclose</code> dengan toleransi " +
              "<code>1e-6</code> memeriksa apakah semua centroid sudah diam. Kalau ya, loop " +
              "berhenti sebelum mencapai batas 25 iterasi."
            : "<strong>Rata-rata aritmetika biasa</strong>, bukan haversine. Centroid boleh " +
              "jatuh di tempat yang tidak ada pickup-nya, bahkan di laut. Karena itu untuk " +
              "marker peta dipakai medoid, bukan centroid ini.",
        },
      });

      if (stable) {
        converged = true;
        break;
      }
    }

    const finalAssignment = assignJobsToNearestCentroid(jobs, currentCentroids);
    frames.push({
      kind: "done",
      centroids: currentCentroids.map(function (c) { return c.slice(); }),
      assignment: finalAssignment,
      iteration: frames[frames.length - 1].iteration,
      hold: 1400,
      caption:
        "<strong>Selesai.</strong> Centroid berhenti bergerak, jadi pembagian cluster sudah stabil. " +
        (converged
          ? "Loop berhenti sendiri sebelum batas 25 iterasi."
          : "Loop berhenti karena mencapai batas KMEANS_MAX_ITERATIONS.") +
        " Hasil ini baru mempertimbangkan jarak, belum kapasitas kendaraan.",
      stats: {
        iterasi: String(frames[frames.length - 1].iteration),
        pindah: "0",
        "rata-rata jarak":
          averageAssignedDistance(jobs, finalAssignment, currentCentroids).toFixed(2) + " km",
      },
      code: {
        snippet: "kmeans_loop",
        mark: ["return _assign_jobs_to_nearest_centroid(coordinate_jobs, centroids), centroids"],
        why:
          "<strong>Assign sekali lagi sebelum keluar.</strong> Centroid terakhir hasil " +
          "recompute belum pernah dipakai untuk membagi pickup, jadi pembagiannya diulang " +
          "supaya konsisten dengan centroid yang dikembalikan.",
      },
    });

    return { frames: frames, centroids: currentCentroids, assignment: finalAssignment };
  }

  // ---------- Capacity rebalance ----------

  // _target_cluster_distance_limit_km (algorithms.py:159)
  function targetClusterDistanceLimitKm(cluster) {
    return Math.max(
      MIN_TARGET_CLUSTER_RADIUS_KM,
      clusterMaxDistanceKm(cluster.jobs) * MAX_TARGET_DISTANCE_MULTIPLIER
    );
  }

  // _would_break_geographic_guardrails (algorithms.py:163)
  function wouldBreakGuardrails(job, sourceCluster, targetCluster) {
    const sourceDistance = clusterDistanceScore(job, sourceCluster);
    const targetDistance = clusterDistanceScore(job, targetCluster);
    const targetLimit = targetClusterDistanceLimitKm(targetCluster);
    if (targetDistance > targetLimit) return "terlalu jauh dari cluster tujuan";
    if (sourceDistance > 0 && targetDistance > sourceDistance * MAX_CENTROID_CROSSOVER_MULTIPLIER) {
      return "lebih jauh dari cluster asalnya";
    }
    const simulated = targetCluster.jobs.concat([job]);
    const currentRadius = clusterRadiusKm(targetCluster.jobs);
    const nextRadius = clusterRadiusKm(simulated);
    const allowedRadius = Math.max(MIN_TARGET_CLUSTER_RADIUS_KM, currentRadius * MAX_RADIUS_GROWTH_MULTIPLIER);
    if (nextRadius > allowedRadius) return "membuat cluster tujuan melebar";
    return null;
  }

  function compareScore(a, b) {
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] < b[i]) return -1;
      if (a[i] > b[i]) return 1;
    }
    return 0;
  }

  // run_kmeans_clustering (algorithms.py:546-564), direkam sampai akhir
  function buildRebalanceFrames(jobs, assignment, centroids, vehicles) {
    const clusters = centroids.map(function (centroid, index) {
      const members = jobs.filter(function (_, i) { return assignment[i] === index; });
      return {
        cluster_id: "CL-" + String(index + 1).padStart(3, "0"),
        jobs: members,
        centroid: members.length ? averageCoordinate(members) : centroid.slice(),
        vehicle: null,
        area_label: dominantAreaLabel(members),
      };
    });

    const sortedVehicles = vehicles.slice().sort(function (a, b) {
      if (a.capacity_bag !== b.capacity_bag) return b.capacity_bag - a.capacity_bag;
      return b.vehicle_code.localeCompare(a.vehicle_code);
    });

    const frames = [];
    const jobIndexByCode = {};
    jobs.forEach(function (job, index) { jobIndexByCode[job.job_code] = index; });
    let movedTotal = 0;
    let currentPhase = "setup";

    function recomputeCluster(cluster) {
      cluster.centroid = averageCoordinate(cluster.jobs);
      cluster.area_label = dominantAreaLabel(cluster.jobs);
    }

    function sortAndAssignVehicles() {
      clusters.sort(function (a, b) { return totalBagCount(b.jobs) - totalBagCount(a.jobs); });
      clusters.forEach(function (cluster, index) {
        cluster.vehicle = sortedVehicles[Math.min(index, sortedVehicles.length - 1)];
        recomputeCluster(cluster);
      });
    }

    function moveJob(job, sourceCluster, targetCluster) {
      sourceCluster.jobs = sourceCluster.jobs.filter(function (item) {
        return item.job_code !== job.job_code;
      });
      targetCluster.jobs = targetCluster.jobs.concat([job]);
      recomputeCluster(sourceCluster);
      recomputeCluster(targetCluster);
      movedTotal += 1;
    }

    sortAndAssignVehicles();

    function snapshot(extra) {
      const nextAssignment = new Array(jobs.length);
      clusters.forEach(function (cluster, index) {
        cluster.jobs.forEach(function (job) {
          nextAssignment[jobIndexByCode[job.job_code]] = index;
        });
      });
      const overloaded = clusters.filter(function (c) {
        return capacityOverload(c.jobs, c.vehicle) > 0;
      }).length;
      const frame = {
        assignment: nextAssignment,
        centroids: clusters.map(function (c) { return c.centroid.slice(); }),
        loads: clusters.map(function (c) {
          return {
            code: c.vehicle.vehicle_code,
            bags: totalBagCount(c.jobs),
            capacity: c.vehicle.capacity_bag,
            jobs: c.jobs.length,
            area: c.area_label,
          };
        }),
        stats: {
          "tahap": extra.phase || currentPhase,
          "cluster kelebihan": String(overloaded),
          "total dipindah": String(extra.movedTotal || 0),
          "kelebihan wadah": String(clusters.reduce(function (sum, c) {
            return sum + capacityOverload(c.jobs, c.vehicle);
          }, 0)),
        },
      };
      Object.keys(extra).forEach(function (key) { frame[key] = extra[key]; });
      return frame;
    }

    frames.push(snapshot({
      kind: "start",
      movedTotal: 0,
      phase: "setup",
      caption:
        "Setelah raw K-Means, sistem <strong>mengurutkan cluster dari muatan terbesar</strong> lalu " +
        "memasangkan kendaraan terbesar ke cluster terberat. Setelah itu barulah rangkaian " +
        "post-processing dimulai.",
      code: {
        snippet: "kmeans_postprocess",
        mark: [
          'cluster_shells.sort(key=lambda cluster: _calculate_total_bag_count(cluster["jobs"]), reverse=True)',
          'cluster["vehicle"] = vehicle',
        ],
        why:
          "<strong>Ini bukan lagi raw K-Means.</strong> Cluster diberi kendaraan dulu supaya " +
          "langkah berikutnya bisa mengecek kapasitas.",
      },
    }));

    function addMilestone(phase, caption, code) {
      currentPhase = phase;
      frames.push(snapshot({
        kind: "milestone",
        movedTotal: movedTotal,
        phase: phase,
        hold: 900,
        caption: caption,
        code: code,
      }));
    }

    function pushMoveFrame(kind, phase, job, fromCode, toCode, caption, code) {
      frames.push(snapshot({
        kind: kind,
        phase: phase,
        movedTotal: movedTotal,
        movedJob: job.job_code,
        fromVehicle: fromCode,
        toVehicle: toCode,
        caption: caption,
        code: code,
      }));
    }

    function rebalanceCapacityPass(phase, label) {
      currentPhase = phase;
      const target = targetJobsPerCluster(
        clusters.reduce(function (sum, c) { return sum + c.jobs.length; }, 0),
        clusters.length
      );

      for (let round = 0; round < 75; round += 1) {
        let moved = false;
        const overloadedClusters = clusters
          .filter(function (c) { return capacityOverload(c.jobs, c.vehicle) > 0; })
          .sort(function (a, b) {
            return capacityOverload(b.jobs, b.vehicle) - capacityOverload(a.jobs, a.vehicle);
          });

        if (!overloadedClusters.length) break;

        for (const sourceCluster of overloadedClusters) {
          const sourceOverload = capacityOverload(sourceCluster.jobs, sourceCluster.vehicle);
          if (sourceOverload <= 0) continue;
          const candidateJobs = sourceCluster.jobs.slice().sort(function (a, b) {
            const da = clusterDistanceScore(a, sourceCluster);
            const db = clusterDistanceScore(b, sourceCluster);
            if (da !== db) return db - da;
            return (b.estimated_bag_count || 0) - (a.estimated_bag_count || 0);
          });

          for (const job of candidateJobs) {
            let bestTarget = null;
            let bestScore = null;
            const rejected = [];
            const sourceBags = job.estimated_bag_count || 0;

            for (const targetCluster of clusters) {
              if (targetCluster.cluster_id === sourceCluster.cluster_id) continue;
              const reason = wouldBreakGuardrails(job, sourceCluster, targetCluster);
              if (reason) {
                rejected.push({ code: targetCluster.vehicle.vehicle_code, reason: reason });
                continue;
              }

              const targetJobs = targetCluster.jobs.concat([job]);
              const nextOverload = capacityOverload(targetJobs, targetCluster.vehicle);
              const sizePenalty = Math.max(targetJobs.length - target, 0);
              const areaPenalty =
                targetCluster.area_label === (job.service_area || "Unassigned Area") ? 0 : 1;
              const totalPenalty = nextOverload + Math.max(sourceOverload - sourceBags, 0) + sizePenalty;
              const distanceScore = clusterDistanceScore(job, targetCluster);
              const score = [totalPenalty, areaPenalty, distanceScore, targetCluster.jobs.length];

              if (bestScore === null || compareScore(score, bestScore) < 0) {
                bestScore = score;
                bestTarget = targetCluster;
              }
            }

            if (!bestTarget) continue;

            const fromCode = sourceCluster.vehicle.vehicle_code;
            const toCode = bestTarget.vehicle.vehicle_code;
            moveJob(job, sourceCluster, bestTarget);
            moved = true;
            pushMoveFrame(
              "move",
              phase,
              job,
              fromCode,
              toCode,
              "<strong>" + label + ".</strong> " + job.job_code + " (" + sourceBags +
                " wadah) pindah dari " + fromCode + " ke " + toCode +
                ". Kandidatnya dipilih dari pickup terjauh dari centroid asal." +
                (rejected.length ? " " + rejected.length +
                  " target ditolak pagar geografis (" + rejected[0].reason + ")." : ""),
              (rejected.length && movedTotal % 3 === 2)
                ? {
                    snippet: "guardrails",
                    mark: ["if target_distance > target_limit:", "return True"],
                    why:
                      "<strong>Pagar geografis tetap aktif.</strong> Kandidat target dibuang " +
                      "kalau terlalu jauh, lebih cocok ke cluster asal, atau membuat radius melebar.",
                  }
                : {
                    snippet: "rebalance",
                    mark: [
                      "candidate_jobs = sorted(",
                      'source_cluster["jobs"].remove(job)',
                      'best_target["jobs"].append(job)',
                    ],
                    why:
                      "<strong>Pass kapasitas.</strong> Tujuannya menurunkan overload tanpa " +
                      "mengorbankan area dan jarak centroid.",
                  }
            );
            break;
          }
        }

        if (!moved) break;
      }
    }

    function rebalanceSizeAndCapacityPass(phase) {
      currentPhase = phase;
      const target = targetJobsPerCluster(
        clusters.reduce(function (sum, c) { return sum + c.jobs.length; }, 0),
        clusters.length
      );
      const oversizedThreshold = Math.max(target + 1, Math.ceil(target * OVERSIZED_CLUSTER_FACTOR));
      const undersizedThreshold = Math.max(1, Math.floor(target * UNDERSIZED_CLUSTER_FACTOR));

      for (let round = 0; round < 100; round += 1) {
        let moved = false;
        const sourceClusters = clusters
          .filter(function (c) {
            return c.jobs.length > oversizedThreshold || capacityOverload(c.jobs, c.vehicle) > 0;
          })
          .sort(function (a, b) {
            const ao = capacityOverload(a.jobs, a.vehicle);
            const bo = capacityOverload(b.jobs, b.vehicle);
            if (ao !== bo) return bo - ao;
            return (b.jobs.length - target) - (a.jobs.length - target);
          });
        if (!sourceClusters.length) break;

        const targetClusters = clusters.filter(function (c) {
          return c.jobs.length < target || (totalBagCount(c.jobs) / c.vehicle.capacity_bag) * 100 < 100;
        });
        if (!targetClusters.length) break;

        for (const sourceCluster of sourceClusters) {
          const sourceOverload = capacityOverload(sourceCluster.jobs, sourceCluster.vehicle);
          const sourceSizeGap = sourceCluster.jobs.length - target;
          const candidateJobs = sourceCluster.jobs.slice().sort(function (a, b) {
            const da = clusterDistanceScore(a, sourceCluster);
            const db = clusterDistanceScore(b, sourceCluster);
            if (da !== db) return db - da;
            return (b.estimated_bag_count || 0) - (a.estimated_bag_count || 0);
          });

          for (const job of candidateJobs) {
            let bestTarget = null;
            let bestScore = null;
            const jobBags = job.estimated_bag_count || 0;

            for (const targetCluster of targetClusters) {
              if (targetCluster.cluster_id === sourceCluster.cluster_id) continue;
              if (wouldBreakGuardrails(job, sourceCluster, targetCluster)) continue;

              const projected = targetCluster.jobs.concat([job]);
              const targetOverload = capacityOverload(projected, targetCluster.vehicle);
              const targetSizeGap = Math.abs(projected.length - target);
              const sourceOverloadAfter = Math.max(sourceOverload - jobBags, 0);
              const sourceSizeGapAfter = Math.abs((sourceCluster.jobs.length - 1) - target);
              const areaPenalty =
                targetCluster.area_label === (job.service_area || "Unassigned Area") ? 0 : 1;
              const spatialPenalty = clusterDistanceScore(job, targetCluster);
              const score = [
                sourceOverloadAfter + targetOverload,
                sourceSizeGapAfter + targetSizeGap,
                targetCluster.jobs.length < undersizedThreshold ? 0 : 1,
                areaPenalty,
                spatialPenalty,
              ];

              if (bestScore === null || compareScore(score, bestScore) < 0) {
                bestScore = score;
                bestTarget = targetCluster;
              }
            }

            if (!bestTarget) continue;
            if (bestScore && bestScore[0] > sourceOverload && bestScore[1] >= Math.abs(sourceSizeGap)) {
              continue;
            }

            const fromCode = sourceCluster.vehicle.vehicle_code;
            const toCode = bestTarget.vehicle.vehicle_code;
            moveJob(job, sourceCluster, bestTarget);
            moved = true;
            pushMoveFrame(
              "move",
              phase,
              job,
              fromCode,
              toCode,
              "<strong>Rebalance ukuran + kapasitas.</strong> " + job.job_code +
                " dipindah dari " + fromCode + " ke " + toCode +
                " supaya jumlah pickup dan overload lebih seimbang.",
              {
                snippet: "rebalance_size",
                mark: ["source_clusters = sorted(", "score = (", 'source_cluster["jobs"].remove(job)'],
                why:
                  "<strong>Pass ini lebih luas dari capacity-only.</strong> Skornya melihat " +
                  "overload, selisih ukuran cluster, cluster yang terlalu kecil, area, dan jarak.",
              }
            );
            break;
          }
          if (moved) break;
        }
        if (!moved) break;
      }
    }

    function mergeSmallClustersPass(phase) {
      currentPhase = phase;
      if (clusters.length <= 1) return;
      let changed = true;
      while (changed) {
        changed = false;
        const smallClusters = clusters.filter(function (c) {
          return c.jobs.length > 0 && c.jobs.length <= MIN_CLUSTER_JOBS;
        });
        if (!smallClusters.length) break;

        for (const sourceCluster of smallClusters) {
          if (clusters.indexOf(sourceCluster) < 0 || !sourceCluster.jobs.length) continue;
          const candidates = [];
          for (const targetCluster of clusters) {
            if (targetCluster.cluster_id === sourceCluster.cluster_id) continue;
            const centroidDistance = H(
              sourceCluster.centroid[0], sourceCluster.centroid[1],
              targetCluster.centroid[0], targetCluster.centroid[1]
            );
            if (centroidDistance > MAX_CLUSTER_MERGE_DISTANCE_KM) continue;
            const combined = targetCluster.jobs.concat(sourceCluster.jobs);
            const candidateVehicle =
              targetCluster.vehicle.capacity_bag >= sourceCluster.vehicle.capacity_bag
                ? targetCluster.vehicle
                : sourceCluster.vehicle;
            const combinedBags = totalBagCount(combined);
            const hardCapacity = candidateVehicle.capacity_bag;
            if (combinedBags > hardCapacity) continue;
            if (clusterMaxDistanceKm(combined) > MAX_CLUSTER_MERGE_DISTANCE_KM) continue;
            const softCapacity = hardCapacity * CAPACITY_SOFT_TARGET_RATIO;
            candidates.push([
              combinedBags <= softCapacity ? 0 : 1,
              targetCluster.area_label === sourceCluster.area_label ? 0 : 1,
              centroidDistance,
              clusterRadiusKm(combined),
              targetCluster,
              candidateVehicle,
            ]);
          }
          if (!candidates.length) continue;
          candidates.sort(function (a, b) { return compareScore(a.slice(0, 4), b.slice(0, 4)); });
          const bestTarget = candidates[0][4];
          const candidateVehicle = candidates[0][5];
          const movedJobs = sourceCluster.jobs.slice();
          const fromCode = sourceCluster.vehicle.vehicle_code;
          bestTarget.jobs = bestTarget.jobs.concat(movedJobs);
          bestTarget.vehicle = candidateVehicle;
          recomputeCluster(bestTarget);
          sourceCluster.jobs = [];
          sourceCluster.centroid = [0, 0];
          changed = true;
          movedTotal += movedJobs.length;
          pushMoveFrame(
            "merge",
            phase,
            movedJobs[0],
            fromCode,
            bestTarget.vehicle.vehicle_code,
            "<strong>Merge cluster kecil.</strong> " + movedJobs.length + " pickup dari " +
              fromCode + " digabung ke " + bestTarget.vehicle.vehicle_code +
              " karena cluster asal terlalu kecil dan masih lolos kapasitas serta radius.",
            {
              snippet: "merge_small",
              mark: ["small_clusters = [", "best_target[\"jobs\"].extend(source_cluster[\"jobs\"])", "clusters[:] ="],
              why:
                "<strong>Cluster berisi 1-4 pickup tidak langsung dipublikasikan.</strong> " +
                "Sistem mencoba menggabungkannya ke cluster terdekat yang masih muat.",
            }
          );
        }
        clusters.splice(0, clusters.length, ...clusters.filter(function (c) { return c.jobs.length; }));
      }
    }

    function reassignOutliersPass(phase) {
      currentPhase = phase;
      for (let pass = 0; pass < 3; pass += 1) {
        let movedInPass = false;
        for (const sourceCluster of clusters) {
          const sourceJobs = sourceCluster.jobs.filter(function (job) { return job.has_coordinates !== false; });
          if (!sourceJobs.length) continue;
          const currentRadius = clusterRadiusKm(sourceCluster.jobs);
          const ordered = sourceJobs.slice().sort(function (a, b) {
            return clusterDistanceScore(b, sourceCluster) - clusterDistanceScore(a, sourceCluster);
          });
          for (const job of ordered) {
            const ownDistance = clusterDistanceScore(job, sourceCluster);
            if (ownDistance <= Math.max(OUTLIER_MIN_DISTANCE_KM, currentRadius * OUTLIER_RADIUS_MULTIPLIER)) {
              continue;
            }
            let bestTarget = null;
            let bestScore = null;
            for (const targetCluster of clusters) {
              if (targetCluster.cluster_id === sourceCluster.cluster_id) continue;
              if (wouldBreakGuardrails(job, sourceCluster, targetCluster)) continue;
              const targetDistance = clusterDistanceScore(job, targetCluster);
              if (targetDistance >= ownDistance * OUTLIER_IMPROVEMENT_RATIO) continue;
              const score = [
                targetCluster.area_label === (job.service_area || "Unassigned Area") ? 0 : 1,
                targetDistance,
                targetCluster.jobs.length,
              ];
              if (bestScore === null || compareScore(score, bestScore) < 0) {
                bestScore = score;
                bestTarget = targetCluster;
              }
            }
            if (!bestTarget) continue;
            const fromCode = sourceCluster.vehicle.vehicle_code;
            const toCode = bestTarget.vehicle.vehicle_code;
            moveJob(job, sourceCluster, bestTarget);
            movedInPass = true;
            pushMoveFrame(
              "move",
              phase,
              job,
              fromCode,
              toCode,
              "<strong>Outlier repair.</strong> " + job.job_code +
                " jauh dari pusat cluster asal dan lebih cocok ke " + toCode + ".",
              {
                snippet: "outliers",
                mark: ["own_distance <= max(", "target_distance >= own_distance * OUTLIER_IMPROVEMENT_RATIO", 'best_target["jobs"].append(job)'],
                why:
                  "<strong>Outlier dipindah hanya kalau perbaikannya jelas.</strong> " +
                  "Target harus lebih dekat secara signifikan dan tetap lolos pagar geografis.",
              }
            );
            break;
          }
        }
        if (!movedInPass) break;
      }
    }

    addMilestone("capacity 1", "<strong>Pass 1: capacity rebalance.</strong> " +
      "Sistem mengurangi overload dari cluster terberat terlebih dahulu.",
      { snippet: "rebalance", mark: ["for _ in range(75):", "overloaded_clusters = sorted("],
        why: "Pass kapasitas pertama berjalan langsung setelah kendaraan dipasang." });
    rebalanceCapacityPass("capacity 1", "Capacity pass pertama");

    addMilestone("size 1", "<strong>Pass 2: rebalance ukuran + kapasitas.</strong> " +
      "Setelah overload mulai turun, sistem juga mengecek cluster yang terlalu besar/kecil.",
      { snippet: "rebalance_size", mark: ["oversized_threshold =", "source_clusters = sorted("],
        why: "Pass ini tidak hanya melihat wadah, tetapi juga jumlah pickup per cluster." });
    rebalanceSizeAndCapacityPass("size 1");

    addMilestone("merge 1", "<strong>Pass 3: merge cluster kecil.</strong> " +
      "Cluster berisi 1-4 pickup dicoba digabung jika masih muat dan dekat.",
      { snippet: "merge_small", mark: ["small_clusters = [", "combined_bags > hard_capacity"],
        why: "Merge dilakukan sebelum Assignment GA supaya slot rute kecil tidak terlalu rapuh." });
    mergeSmallClustersPass("merge 1");

    addMilestone("vehicle reassignment", "<strong>Pass 4: pasang ulang kendaraan.</strong> " +
      "Setelah merge, cluster diurutkan ulang dari muatan terbesar dan kendaraan dipasang ulang.",
      { snippet: "kmeans_postprocess", mark: [
          'cluster_shells.sort(key=lambda cluster: _calculate_total_bag_count(cluster["jobs"]), reverse=True)',
          'cluster["vehicle"] = sorted_vehicles[min(index, len(sorted_vehicles) - 1)]',
        ],
        why: "Kalau muatan berubah banyak, kendaraan juga dipasangkan ulang agar kapasitas terbesar tetap menangani beban terbesar." });
    sortAndAssignVehicles();
    frames.push(snapshot({
      kind: "reassign",
      phase: "vehicle reassignment",
      movedTotal: movedTotal,
      hold: 900,
      caption: "<strong>Kendaraan sudah dipasang ulang.</strong> Warna/urutan cluster mengikuti urutan operasional baru.",
      code: {
        snippet: "kmeans_postprocess",
        mark: ['cluster["vehicle"] = sorted_vehicles[min(index, len(sorted_vehicles) - 1)]'],
        why: "Ini membuat cluster terberat kembali mendapat kendaraan terbesar.",
      },
    }));

    addMilestone("capacity 2", "<strong>Pass 5: capacity rebalance lagi.</strong> " +
      "Setelah kendaraan dipasang ulang, overload dicek lagi.",
      { snippet: "kmeans_postprocess", mark: ["_rebalance_clusters_for_capacity(cluster_shells)"],
        why: "Di backend, fungsi capacity rebalance dipanggil lagi setelah reassignment kendaraan." });
    rebalanceCapacityPass("capacity 2", "Capacity pass kedua");

    addMilestone("size 2", "<strong>Pass 6: size + capacity lagi.</strong> " +
      "Sistem melakukan pass ukuran kedua untuk merapikan efek samping dari pass sebelumnya.",
      { snippet: "rebalance_size", mark: ["for _ in range(100):", "if not moved:"],
        why: "Pass kedua membantu setelah kapasitas dan kendaraan berubah." });
    rebalanceSizeAndCapacityPass("size 2");

    addMilestone("outlier", "<strong>Pass 7: outlier repair.</strong> " +
      "Pickup yang sangat jauh dari centroid asal dicoba dipindah jika target jauh lebih cocok.",
      { snippet: "outliers", mark: ["for _ in range(3):", "OUTLIER_IMPROVEMENT_RATIO"],
        why: "Outlier repair fokus pada kewajaran geografis, bukan hanya kapasitas." });
    reassignOutliersPass("outlier");

    addMilestone("merge 2", "<strong>Pass 8: merge kecil sekali lagi.</strong> " +
      "Outlier repair bisa membuat cluster kembali kecil, jadi merge diulang sebelum publish.",
      { snippet: "kmeans_postprocess", mark: ["_merge_small_clusters(cluster_shells)", "_rebalance_clusters_for_capacity(cluster_shells)"],
        why: "Komentar backend menjelaskan alasan merge terakhir: outlier/rebalance bisa mengecilkan cluster lagi." });
    mergeSmallClustersPass("merge 2");

    addMilestone("capacity final", "<strong>Pass 9: capacity final.</strong> " +
      "Merge bisa menambah muatan cluster tujuan, jadi kapasitas dicek satu kali terakhir.",
      { snippet: "kmeans_postprocess", mark: ["_merge_small_clusters(cluster_shells)", "_rebalance_clusters_for_capacity(cluster_shells)"],
        why: "Ini rem terakhir sebelum cluster dipublikasikan." });
    rebalanceCapacityPass("capacity final", "Capacity pass final");

    const stillOver = clusters.filter(function (c) {
      return capacityOverload(c.jobs, c.vehicle) > 0;
    }).length;

    frames.push(snapshot({
      kind: "done",
      movedTotal: movedTotal,
      hold: 1400,
      caption:
        "<strong>Post-processing K-Means selesai setelah " + movedTotal + " pickup terdampak.</strong> " +
        (stillOver === 0
          ? "Semua kendaraan sekarang muat."
          : "Masih ada " + stillOver + " cluster kelebihan, tetapi tidak ada perpindahan yang " +
            "lolos pagar geografis. Loop berhenti daripada merusak kedekatan lokasi.") +
        " Setelah halaman ini, sistem masih menjalankan Assignment GA untuk menata ulang membership rute.",
      code: {
        snippet: "kmeans_postprocess",
        mark: [
          "_reassign_cluster_outliers(cluster_shells)",
          "_merge_small_clusters(cluster_shells)",
          "_rebalance_clusters_for_capacity(cluster_shells)",
        ],
        why:
          "<strong>Ini akhir run_kmeans_clustering, bukan akhir seluruh optimasi.</strong> " +
          "Tahap besar setelahnya adalah Assignment GA.",
      },
    }));

    return { frames: frames, clusters: clusters };
  }

  // ---------- Routing GA ----------

  // _build_haversine_distance_matrix (algorithms.py:595)
  function buildDistanceMatrix(depot, jobs) {
    const locations = [depot].concat(jobs);
    const matrix = locations.map(function () {
      return new Array(locations.length).fill(0);
    });
    for (let row = 0; row < locations.length; row += 1) {
      for (let col = row + 1; col < locations.length; col += 1) {
        const distance = H(
          locations[row].latitude, locations[row].longitude,
          locations[col].latitude, locations[col].longitude
        );
        matrix[row][col] = distance;
        matrix[col][row] = distance;
      }
    }
    return matrix;
  }

  // _route_cost_for_sequence (algorithms.py:629)
  function routeCost(sequence, matrix) {
    if (!sequence.length) return 0;
    let total = matrix[0][sequence[0] + 1];
    for (let i = 0; i < sequence.length - 1; i += 1) {
      total += matrix[sequence[i] + 1][sequence[i + 1] + 1];
    }
    total += matrix[sequence[sequence.length - 1] + 1][0];
    return total;
  }

  // _nearest_neighbor_sequence (algorithms.py:640)
  function nearestNeighborSequence(matrix, jobCount) {
    if (jobCount <= 1) return jobCount === 1 ? [0] : [];
    const remaining = new Set();
    for (let i = 0; i < jobCount; i += 1) remaining.add(i);
    let current = 0;
    const sequence = [];
    while (remaining.size) {
      let best = null;
      let bestDistance = Infinity;
      remaining.forEach(function (item) {
        const distance = matrix[current][item + 1];
        if (distance < bestDistance) {
          bestDistance = distance;
          best = item;
        }
      });
      sequence.push(best);
      remaining.delete(best);
      current = best + 1;
    }
    return sequence;
  }

  // _two_opt_improve_sequence (algorithms.py:690)
  function twoOptImprove(sequence, matrix, onImprove) {
    if (sequence.length < 4) return [sequence.slice(), routeCost(sequence, matrix)];
    let best = sequence.slice();
    let bestCost = routeCost(best, matrix);

    for (let pass = 0; pass < GA_TWO_OPT_MAX_PASSES; pass += 1) {
      let improved = false;
      for (let start = 0; start < best.length - 2; start += 1) {
        for (let end = start + 2; end < best.length; end += 1) {
          const candidate = best.slice(0, start)
            .concat(best.slice(start, end + 1).reverse())
            .concat(best.slice(end + 1));
          const candidateCost = routeCost(candidate, matrix);
          if (candidateCost + 1e-9 < bestCost) {
            best = candidate;
            bestCost = candidateCost;
            improved = true;
            if (onImprove) onImprove(best.slice(), bestCost, start, end);
            break;
          }
        }
        if (improved) break;
      }
      if (!improved) break;
    }
    return [best, bestCost];
  }

  // _or_opt_improve_sequence (algorithms.py:720)
  // Memindahkan blok 1-3 pickup ke posisi lain TANPA membalik urutan dalamnya.
  // Ini yang tidak bisa dilakukan 2-opt.
  function orOptImprove(sequence, matrix, onImprove) {
    if (sequence.length < 2) return [sequence.slice(), routeCost(sequence, matrix), 0];

    let best = sequence.slice();
    let bestCost = routeCost(best, matrix);
    let accepted = 0;

    for (let pass = 0; pass < GA_OR_OPT_MAX_PASSES; pass += 1) {
      let passSequence = best;
      let passCost = bestCost;
      const length = best.length;
      let passBlock = null;

      const maxBlock = Math.min(GA_OR_OPT_MAX_BLOCK_SIZE, length - 1);
      for (let blockSize = 1; blockSize <= maxBlock; blockSize += 1) {
        for (let start = 0; start <= length - blockSize; start += 1) {
          const block = best.slice(start, start + blockSize);
          const remaining = best.slice(0, start).concat(best.slice(start + blockSize));

          for (let insertAt = 0; insertAt <= remaining.length; insertAt += 1) {
            const candidate = remaining.slice(0, insertAt).concat(block, remaining.slice(insertAt));
            if (candidate.join(",") === best.join(",")) continue;

            const candidateCost = routeCost(candidate, matrix);
            if (candidateCost + 1e-9 < passCost) {
              passSequence = candidate;
              passCost = candidateCost;
              passBlock = { size: blockSize, from: start, to: insertAt };
            }
          }
        }
      }

      if (passCost + 1e-9 >= bestCost) break;

      best = passSequence;
      bestCost = passCost;
      accepted += 1;
      if (onImprove) onImprove(best.slice(), bestCost, passBlock);
    }

    return [best, bestCost, accepted];
  }

  // _bounded_sequence_cost (algorithms.py:769)
  function boundedCost(leftJob, window, rightJob, matrix) {
    const leftIndex = leftJob === null ? 0 : leftJob + 1;
    const rightIndex = rightJob === null ? 0 : rightJob + 1;
    if (!window.length) return matrix[leftIndex][rightIndex];

    let cost = matrix[leftIndex][window[0] + 1];
    for (let i = 0; i < window.length - 1; i += 1) {
      cost += matrix[window[i] + 1][window[i + 1] + 1];
    }
    cost += matrix[window[window.length - 1] + 1][rightIndex];
    return cost;
  }

  function permutations(items) {
    if (items.length <= 1) return [items.slice()];
    const output = [];
    items.forEach(function (item, index) {
      const rest = items.slice(0, index).concat(items.slice(index + 1));
      permutations(rest).forEach(function (tail) {
        output.push([item].concat(tail));
      });
    });
    return output;
  }

  // _window_permutation_improve_sequence (algorithms.py:790)
  // Setiap jendela berisi 6 pickup dicoba SELURUH permutasinya (6! = 720),
  // dengan tetangga kiri-kanan dikunci. Eksak di dalam jendela, heuristik secara keseluruhan.
  function windowPermutationImprove(sequence, matrix, onImprove) {
    if (sequence.length < 2) return [sequence.slice(), routeCost(sequence, matrix), 0];

    let best = sequence.slice();
    let bestCost = routeCost(best, matrix);
    const windowSize = Math.min(Math.max(2, GA_WINDOW_PERMUTATION_SIZE), best.length);
    let accepted = 0;

    for (let pass = 0; pass < GA_WINDOW_PERMUTATION_MAX_PASSES; pass += 1) {
      let improved = false;

      for (let start = 0; start <= best.length - windowSize; start += 1) {
        const end = start + windowSize;
        const currentWindow = best.slice(start, end);
        const leftJob = start > 0 ? best[start - 1] : null;
        const rightJob = end < best.length ? best[end] : null;
        const currentCost = boundedCost(leftJob, currentWindow, rightJob, matrix);

        let bestWindow = currentWindow;
        let bestWindowCost = currentCost;

        permutations(currentWindow).forEach(function (candidate) {
          const candidateCost = boundedCost(leftJob, candidate, rightJob, matrix);
          if (candidateCost + 1e-9 < bestWindowCost) {
            bestWindow = candidate;
            bestWindowCost = candidateCost;
          }
        });

        if (bestWindowCost + 1e-9 < currentCost) {
          best = best.slice(0, start).concat(bestWindow, best.slice(end));
          bestCost += bestWindowCost - currentCost;
          accepted += 1;
          improved = true;
          if (onImprove) onImprove(best.slice(), routeCost(best, matrix), start, end);
        }
      }

      if (!improved) break;
    }

    bestCost = routeCost(best, matrix);
    return [best, bestCost, accepted];
  }

  // _ordered_crossover (algorithms.py:657)
  function orderedCrossover(parentA, parentB, random) {
    if (parentA.length < 2) return parentA.slice();
    let start = Math.floor(random() * parentA.length);
    let end = Math.floor(random() * parentA.length);
    if (start > end) { const tmp = start; start = end; end = tmp; }

    const child = new Array(parentA.length).fill(null);
    for (let i = start; i <= end; i += 1) child[i] = parentA[i];

    let cursor = 0;
    for (let i = 0; i < child.length; i += 1) {
      if (child[i] !== null) continue;
      while (child.indexOf(parentB[cursor]) !== -1) cursor += 1;
      child[i] = parentB[cursor];
    }
    return child;
  }

  // _mutate_sequence (algorithms.py:676)
  function mutateSequence(sequence, mutationRate, random) {
    const mutated = sequence.slice();
    for (let i = 0; i < mutated.length; i += 1) {
      if (random() < mutationRate && mutated.length > 1) {
        const swap = Math.floor(random() * mutated.length);
        const tmp = mutated[i];
        mutated[i] = mutated[swap];
        mutated[swap] = tmp;
      }
    }
    return mutated;
  }

  // _tournament_selection (algorithms.py:685)
  function tournamentSelection(population, matrix, random) {
    const size = Math.min(GA_TOURNAMENT_SIZE, population.length);
    const pool = population.slice();
    const competitors = [];
    for (let i = 0; i < size; i += 1) {
      const pick = Math.floor(random() * pool.length);
      competitors.push(pool.splice(pick, 1)[0]);
    }
    return competitors.reduce(function (best, candidate) {
      return routeCost(candidate, matrix) < routeCost(best, matrix) ? candidate : best;
    });
  }

  // run_ga_routing (algorithms.py:894), direkam per tahap
  function buildRoutingFrames(depot, jobs) {
    const matrix = buildDistanceMatrix(depot, jobs);
    const jobCount = jobs.length;
    const random = mulberry32(20260722);
    const frames = [];

    function frame(sequence, cost, extra) {
      const item = {
        sequence: sequence.slice(),
        cost: cost,
        stats: {
          "jarak rute": cost.toFixed(2) + " km",
          tahap: extra.phase,
          generasi: extra.generation === undefined ? "-" : String(extra.generation),
        },
      };
      Object.keys(extra).forEach(function (key) { item[key] = extra[key]; });
      return item;
    }

    const naive = jobs.map(function (_, index) { return index; });
    frames.push(frame(naive, routeCost(naive, matrix), {
      phase: "urutan awal",
      caption:
        "Sebelum dioptimasi, urutan kunjungan hanya mengikuti <code>job_code</code>. " +
        "Rutenya bolak-balik tidak karuan. Ini pembanding, bukan hasil algoritma.",
      hold: 1200,
      code: {
        snippet: "route_cost",
        mark: ["total_distance = objective_matrix[0][sequence[0] + 1]", "total_distance += objective_matrix[sequence[-1] + 1][0]"],
        why:
          "<strong>Inilah fungsi penilainya.</strong> Semua tahap berikutnya hanya berusaha " +
          "membuat angka ini mengecil. Perhatikan <code>+ 1</code>: indeks 0 pada matriks " +
          "adalah depot, jadi pickup ke-n ada di baris n+1. Baris terakhir menambahkan " +
          "perjalanan pulang ke depot.",
      },
    }));

    let sequence = nearestNeighborSequence(matrix, jobCount);
    let cost = routeCost(sequence, matrix);
    frames.push(frame(sequence, cost, {
      phase: "nearest neighbor",
      caption:
        "<strong>Nearest neighbor.</strong> Mulai dari depot, selalu ambil titik terdekat " +
        "yang belum dikunjungi. Cepat dan lumayan, tapi biasanya menyisakan satu lompatan panjang di akhir.",
      hold: 1200,
      code: {
        snippet: "nearest_neighbor",
        mark: ["next_job = min(remaining", "current = next_job + 1"],
        why:
          "<strong>Rakus dan tidak pernah menyesal.</strong> Tiap langkah mengambil yang " +
          "terdekat saat itu juga, tanpa memikirkan akibatnya di akhir. Karena itu titik yang " +
          "terlewat di awal harus disambangi belakangan dengan jarak jauh.",
      },
    }));

    let twoOptSteps = 0;
    const twoOptResult = twoOptImprove(sequence, matrix, function (best, bestCost, start, end) {
      twoOptSteps += 1;
      if (twoOptSteps <= 8) {
        frames.push(frame(best, bestCost, {
          phase: "2-opt",
          caption:
            "<strong>2-opt.</strong> Potongan rute antara posisi " + (start + 1) + " dan " +
            (end + 1) + " dibalik arahnya. Kalau total jaraknya turun, perubahan dipertahankan. " +
            "Operasi ini yang menghapus garis-garis yang saling menyilang.",
          code: {
            snippet: "two_opt",
            mark: ["list(reversed(best_sequence[start : end + 1]))", "if candidate_cost + 1e-9 < best_cost:"],
            why:
              "<strong>Balik satu potongan, lalu ukur ulang.</strong> Perubahan hanya disimpan " +
              "kalau benar-benar lebih pendek. <code>1e-9</code> mencegah pertukaran sia-sia " +
              "akibat pembulatan bilangan desimal.",
          },
        }));
      }
    });
    sequence = twoOptResult[0];
    cost = twoOptResult[1];
    const nnCost = cost;

    frames.push(frame(sequence, cost, {
      phase: "2-opt selesai",
      caption:
        "2-opt berhenti karena tidak ada pembalikan yang memperbaiki lagi. Hasil ini jadi " +
        "<strong>seed</strong> untuk GA, sekaligus pembanding: kalau GA tidak bisa mengalahkannya, " +
        "hasil inilah yang dipakai.",
      hold: 1200,
      code: {
        snippet: "two_opt",
        mark: ["for _ in range(GA_TWO_OPT_MAX_PASSES):", "if not improved:"],
        why:
          "<strong>Berhenti saat mentok.</strong> Kalau satu putaran penuh tidak menemukan " +
          "perbaikan, 2-opt keluar. Batas <code>GA_TWO_OPT_MAX_PASSES</code> jadi pengaman " +
          "supaya tidak berputar terlalu lama pada cluster besar.",
      },
    }));

    let population = [sequence.slice()];
    while (population.length < GA_POPULATION_SIZE) {
      const candidate = sequence.slice();
      for (let i = candidate.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        const tmp = candidate[i];
        candidate[i] = candidate[j];
        candidate[j] = tmp;
      }
      population.push(candidate);
    }

    let bestSequence = population.reduce(function (best, candidate) {
      return routeCost(candidate, matrix) < routeCost(best, matrix) ? candidate : best;
    });
    let bestCost = routeCost(bestSequence, matrix);
    let stagnant = 0;

    frames.push(frame(bestSequence, bestCost, {
      phase: "populasi awal",
      generation: 0,
      caption:
        "<strong>GA dimulai.</strong> Populasi berisi 42 urutan: satu hasil 2-opt tadi, " +
        "sisanya acak. Yang ditampilkan adalah anggota terbaik saat ini.",
      hold: 1100,
      code: {
        snippet: "ga_seed",
        mark: ["population = [base_sequence]", "randomizer.shuffle(candidate)"],
        why:
          "<strong>Satu anggota pintar, sisanya acak.</strong> Hasil 2-opt dimasukkan sebagai " +
          "anggota pertama supaya GA tidak mulai dari nol. <code>random.Random(seed_value)</code> " +
          "membuat keacakannya bisa diulang, jadi run yang sama menghasilkan rute yang sama.",
      },
    }));

    for (let generation = 1; generation <= GA_GENERATIONS; generation += 1) {
      const ranked = population.slice().sort(function (a, b) {
        return routeCost(a, matrix) - routeCost(b, matrix);
      });
      const next = ranked.slice(0, GA_ELITISM_COUNT).map(function (item) { return item.slice(); });

      while (next.length < GA_POPULATION_SIZE) {
        const parentA = tournamentSelection(ranked, matrix, random);
        const parentB = tournamentSelection(ranked, matrix, random);
        let child = orderedCrossover(parentA, parentB, random);
        child = mutateSequence(child, GA_MUTATION_RATE, random);
        next.push(child);
      }

      population = next;
      const generationBest = population.reduce(function (best, candidate) {
        return routeCost(candidate, matrix) < routeCost(best, matrix) ? candidate : best;
      });
      const generationBestCost = routeCost(generationBest, matrix);

      if (generationBestCost < bestCost) {
        bestSequence = generationBest.slice();
        bestCost = generationBestCost;
        stagnant = 0;
        frames.push(frame(bestSequence, bestCost, {
          phase: "GA generasi " + generation,
          generation: generation,
          caption:
            "<strong>Generasi " + generation + ".</strong> Dua induk dipilih lewat turnamen, " +
            "anak dibentuk dengan ordered crossover lalu dimutasi. Rekor baru: " +
            bestCost.toFixed(2) + " km.",
          code: {
            snippet: "ga_loop",
            mark: [
              "next_population = [sequence[:] for sequence in ranked_population[:GA_ELITISM_COUNT]]",
              "child = _ordered_crossover(parent_a, parent_b, randomizer)",
              "child = _mutate_sequence(child, GA_MUTATION_RATE, randomizer)",
            ],
            why:
              "<strong>Empat terbaik lolos otomatis</strong> (elitism), sisanya hasil " +
              "perkawinan. Ordered crossover menjaga tiap pickup tetap muncul sekali, karena " +
              "urutan rute tidak boleh punya duplikat atau ada yang hilang.",
          },
        }));
      } else {
        stagnant += 1;
      }

      if (stagnant >= GA_EARLY_STOPPING_PATIENCE) {
        frames.push(frame(bestSequence, bestCost, {
          phase: "early stopping",
          generation: generation,
          caption:
            "<strong>Early stopping.</strong> Sudah " + GA_EARLY_STOPPING_PATIENCE +
            " generasi berturut-turut tanpa perbaikan, jadi GA berhenti di generasi " +
            generation + " tanpa menunggu sampai 90.",
          hold: 1300,
          code: {
            snippet: "ga_loop",
            mark: ["stagnant_generations += 1", "if stagnant_generations >= GA_EARLY_STOPPING_PATIENCE:"],
            why:
              "<strong>Hemat waktu.</strong> Kalau rekor tidak pecah selama 20 generasi, " +
              "kemungkinan besar sudah mentok. Berhenti lebih awal membuat satu run optimasi " +
              "tidak menghabiskan waktu untuk generasi yang tidak menghasilkan apa-apa.",
          },
        }));
        break;
      }
    }

    const finalResult = twoOptImprove(bestSequence, matrix);
    bestSequence = finalResult[0];
    bestCost = finalResult[1];

    let closing =
      "<strong>2-opt terakhir</strong> dijalankan lagi pada pemenang GA untuk merapikan sisa silangan.";
    if (nnCost + 1e-9 < bestCost) {
      bestSequence = sequence.slice();
      bestCost = nnCost;
      closing =
        "<strong>GA kalah dari nearest neighbor + 2-opt</strong>, jadi kode memilih hasil yang lebih " +
        "pendek. Ini fallback yang memang ada di <code>run_ga_routing</code>.";
    }

    const preLocalSearchCost = bestCost;
    frames.push(frame(bestSequence, bestCost, {
      phase: "pemenang GA",
      caption:
        closing + " Tapi <strong>belum selesai</strong>: hasil ini masih masuk ke tahap " +
        "hybrid local search.",
      code: {
        snippet: "ga_fallback",
        mark: ["if nn_cost + 1e-9 < best_cost:", "pre_local_search_method = "],
        why:
          "<strong>Jaring pengaman.</strong> Hasil GA dibandingkan dengan hasil nearest " +
          "neighbor + 2-opt, lalu yang lebih pendek yang dipakai. Jadi hasil akhir tidak " +
          "mungkin lebih buruk daripada metode sederhananya, walaupun GA sedang sial.",
      },
    }));

    // _hybrid_local_search_sequence (algorithms.py:852): sampai 4 putaran
    // Or-opt -> window permutation -> 2-opt, berhenti kalau satu putaran tidak
    // memperbaiki apa pun.
    let orOptMoves = 0;
    let windowMoves = 0;

    for (let round = 1; round <= GA_LOCAL_SEARCH_MAX_ROUNDS; round += 1) {
      const roundStartCost = bestCost;

      const orOptResult = orOptImprove(bestSequence, matrix, function (best, cost, block) {
        orOptMoves += 1;
        if (orOptMoves <= 4) {
          frames.push(frame(best, cost, {
            phase: "Or-opt putaran " + round,
            caption:
              "<strong>Or-opt.</strong> Satu blok berisi " + (block ? block.size : 1) +
              " pickup dipindah utuh ke posisi lain, <strong>tanpa dibalik urutannya</strong>. " +
              "Inilah perbaikan yang tidak mungkin ditemukan 2-opt, karena 2-opt selalu membalik.",
            code: {
              snippet: "or_opt",
              mark: ["candidate = remaining[:insert_at] + block + remaining[insert_at:]", "for block_size in range(1,"],
              why:
                "<strong>Pindah kantong jalan.</strong> Blok 1 sampai 3 pickup dicoba pada " +
                "semua posisi sisipan. Berguna saat beberapa pickup berdekatan salah tempat " +
                "tapi urutan internalnya sudah benar.",
            },
          }));
        }
      });
      bestSequence = orOptResult[0];
      bestCost = orOptResult[1];

      const windowResult = windowPermutationImprove(bestSequence, matrix, function (best, cost, start, end) {
        windowMoves += 1;
        if (windowMoves <= 3) {
          frames.push(frame(best, cost, {
            phase: "window permutation putaran " + round,
            caption:
              "<strong>Window permutation.</strong> Jendela posisi " + (start + 1) + " sampai " +
              end + " dicoba <strong>seluruh permutasinya</strong>, dengan tetangga kiri dan " +
              "kanan dikunci. Enam pickup berarti 720 kemungkinan, semuanya dievaluasi.",
            code: {
              snippet: "window_permutation",
              mark: ["for candidate_window in permutations(current_window):", "best_sequence[start:end] = best_window"],
              why:
                "<strong>Eksak di dalam jendela.</strong> Karena jendelanya kecil, seluruh " +
                "kemungkinan bisa dicoba tanpa perlu heuristik. Semua evaluasi memakai matriks " +
                "yang sudah ada di memori, jadi tidak ada panggilan OSRM tambahan.",
            },
          }));
        }
      });
      bestSequence = windowResult[0];
      bestCost = windowResult[1];

      const twoOptRound = twoOptImprove(bestSequence, matrix);
      bestSequence = twoOptRound[0];
      bestCost = twoOptRound[1];

      if (bestCost + 1e-9 >= roundStartCost) {
        frames.push(frame(bestSequence, bestCost, {
          phase: "local search berhenti",
          caption:
            "<strong>Putaran " + round + " tidak menghasilkan perbaikan</strong>, jadi hybrid " +
            "local search berhenti tanpa menunggu batas 4 putaran.",
          code: {
            snippet: "hybrid_local_search",
            mark: ["if best_cost + 1e-9 >= round_start_cost:", "for _ in range(GA_LOCAL_SEARCH_MAX_ROUNDS):"],
            why:
              "<strong>Tiga operator, satu putaran.</strong> Or-opt, window permutation, lalu " +
              "2-opt dijalankan berurutan. Kalau satu putaran penuh tidak memperbaiki apa pun, " +
              "loop keluar.",
          },
        }));
        break;
      }
    }

    const improvement = preLocalSearchCost - bestCost;
    frames.push(frame(bestSequence, bestCost, {
      phase: "hasil akhir",
      caption:
        "<strong>Selesai.</strong> Jarak akhir <strong>" + bestCost.toFixed(2) + " km</strong>, " +
        "turun dari " + routeCost(naive, matrix).toFixed(2) + " km pada urutan awal. " +
        (improvement > 0.005
          ? "Hybrid local search sendiri menyumbang " + improvement.toFixed(2) + " km terakhir."
          : "Pada rute ini hybrid local search tidak menemukan perbaikan lagi, jadi hasil GA sudah yang terbaik.") +
        " Nama metode yang dicatat sistem: <code>ga_plus_hybrid_local_search</code>.",
      hold: 1800,
      code: {
        snippet: "hybrid_local_search",
        mark: ["return best_sequence, best_cost, {", '"objective_improvement": max(0.0, initial_cost - best_cost),'],
        why:
          "<strong>Statistiknya ikut disimpan.</strong> Jumlah langkah Or-opt, jendela yang " +
          "diperbaiki, dan besar perbaikan dicatat, sehingga saat evaluasi bisa dilihat operator " +
          "mana yang benar-benar berkontribusi.",
      },
    }));

    return { frames: frames, matrix: matrix };
  }

  global.IllusAlgo = {
    totalBagCount: totalBagCount,
    capacityOverload: capacityOverload,
    dominantAreaLabel: dominantAreaLabel,
    selectInitialCentroids: selectInitialCentroids,
    assignJobsToNearestCentroid: assignJobsToNearestCentroid,
    recomputeCentroids: recomputeCentroids,
    buildKmeansFrames: buildKmeansFrames,
    buildRebalanceFrames: buildRebalanceFrames,
    buildRoutingFrames: buildRoutingFrames,
    buildDistanceMatrix: buildDistanceMatrix,
    routeCost: routeCost,
  };
})(window);
