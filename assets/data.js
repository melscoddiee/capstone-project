// Dataset sintetis untuk ilustrasi. Sebaran meniru sub-area layanan dalam satu kota,
// bukan data pelanggan sungguhan. Deterministik supaya animasi selalu sama.
// Diverifikasi terhadap kode Python asli: pass rebalance pertama melakukan
// 11 perpindahan dan menghabiskan seluruh kelebihan muatan.

const DEPOT = {
  "name": "Depot Sm4ils",
  "latitude": -8.672,
  "longitude": 115.215
};

const VEHICLES = [
  {
    "vehicle_code": "TRK-01",
    "capacity_bag": 121
  },
  {
    "vehicle_code": "TRK-02",
    "capacity_bag": 109
  },
  {
    "vehicle_code": "TRK-03",
    "capacity_bag": 100
  },
  {
    "vehicle_code": "TRK-04",
    "capacity_bag": 95
  }
];

const JOBS = [
  {
    "job_code": "PU-001",
    "service_area": "Denpasar Barat",
    "latitude": -8.63833,
    "longitude": 115.20219,
    "estimated_bag_count": 12
  },
  {
    "job_code": "PU-002",
    "service_area": "Denpasar Barat",
    "latitude": -8.66447,
    "longitude": 115.21786,
    "estimated_bag_count": 5
  },
  {
    "job_code": "PU-003",
    "service_area": "Denpasar Barat",
    "latitude": -8.68997,
    "longitude": 115.23053,
    "estimated_bag_count": 3
  },
  {
    "job_code": "PU-004",
    "service_area": "Denpasar Barat",
    "latitude": -8.67635,
    "longitude": 115.17969,
    "estimated_bag_count": 6
  },
  {
    "job_code": "PU-005",
    "service_area": "Denpasar Barat",
    "latitude": -8.67102,
    "longitude": 115.19332,
    "estimated_bag_count": 8
  },
  {
    "job_code": "PU-006",
    "service_area": "Denpasar Barat",
    "latitude": -8.62678,
    "longitude": 115.19294,
    "estimated_bag_count": 7
  },
  {
    "job_code": "PU-007",
    "service_area": "Denpasar Barat",
    "latitude": -8.68644,
    "longitude": 115.20585,
    "estimated_bag_count": 5
  },
  {
    "job_code": "PU-008",
    "service_area": "Denpasar Barat",
    "latitude": -8.64892,
    "longitude": 115.18923,
    "estimated_bag_count": 3
  },
  {
    "job_code": "PU-009",
    "service_area": "Denpasar Barat",
    "latitude": -8.65268,
    "longitude": 115.1916,
    "estimated_bag_count": 11
  },
  {
    "job_code": "PU-010",
    "service_area": "Denpasar Barat",
    "latitude": -8.65237,
    "longitude": 115.19272,
    "estimated_bag_count": 6
  },
  {
    "job_code": "PU-011",
    "service_area": "Denpasar Barat",
    "latitude": -8.66096,
    "longitude": 115.20154,
    "estimated_bag_count": 11
  },
  {
    "job_code": "PU-012",
    "service_area": "Denpasar Utara",
    "latitude": -8.63701,
    "longitude": 115.24031,
    "estimated_bag_count": 11
  },
  {
    "job_code": "PU-013",
    "service_area": "Denpasar Utara",
    "latitude": -8.62212,
    "longitude": 115.21153,
    "estimated_bag_count": 4
  },
  {
    "job_code": "PU-014",
    "service_area": "Denpasar Utara",
    "latitude": -8.63828,
    "longitude": 115.18171,
    "estimated_bag_count": 5
  },
  {
    "job_code": "PU-015",
    "service_area": "Denpasar Utara",
    "latitude": -8.59902,
    "longitude": 115.18401,
    "estimated_bag_count": 8
  },
  {
    "job_code": "PU-016",
    "service_area": "Denpasar Utara",
    "latitude": -8.65615,
    "longitude": 115.25134,
    "estimated_bag_count": 3
  },
  {
    "job_code": "PU-017",
    "service_area": "Denpasar Utara",
    "latitude": -8.65655,
    "longitude": 115.20946,
    "estimated_bag_count": 3
  },
  {
    "job_code": "PU-018",
    "service_area": "Denpasar Utara",
    "latitude": -8.62494,
    "longitude": 115.255,
    "estimated_bag_count": 11
  },
  {
    "job_code": "PU-019",
    "service_area": "Denpasar Utara",
    "latitude": -8.58966,
    "longitude": 115.25471,
    "estimated_bag_count": 11
  },
  {
    "job_code": "PU-020",
    "service_area": "Denpasar Utara",
    "latitude": -8.63002,
    "longitude": 115.20422,
    "estimated_bag_count": 11
  },
  {
    "job_code": "PU-021",
    "service_area": "Denpasar Utara",
    "latitude": -8.62355,
    "longitude": 115.18983,
    "estimated_bag_count": 10
  },
  {
    "job_code": "PU-022",
    "service_area": "Denpasar Utara",
    "latitude": -8.64873,
    "longitude": 115.22957,
    "estimated_bag_count": 3
  },
  {
    "job_code": "PU-023",
    "service_area": "Sanur",
    "latitude": -8.68517,
    "longitude": 115.23848,
    "estimated_bag_count": 9
  },
  {
    "job_code": "PU-024",
    "service_area": "Sanur",
    "latitude": -8.681,
    "longitude": 115.23078,
    "estimated_bag_count": 5
  },
  {
    "job_code": "PU-025",
    "service_area": "Sanur",
    "latitude": -8.66048,
    "longitude": 115.2099,
    "estimated_bag_count": 5
  },
  {
    "job_code": "PU-026",
    "service_area": "Sanur",
    "latitude": -8.70495,
    "longitude": 115.25823,
    "estimated_bag_count": 4
  },
  {
    "job_code": "PU-027",
    "service_area": "Sanur",
    "latitude": -8.72323,
    "longitude": 115.23799,
    "estimated_bag_count": 5
  },
  {
    "job_code": "PU-028",
    "service_area": "Sanur",
    "latitude": -8.65897,
    "longitude": 115.24091,
    "estimated_bag_count": 5
  },
  {
    "job_code": "PU-029",
    "service_area": "Sanur",
    "latitude": -8.66626,
    "longitude": 115.24471,
    "estimated_bag_count": 12
  },
  {
    "job_code": "PU-030",
    "service_area": "Sanur",
    "latitude": -8.67293,
    "longitude": 115.27562,
    "estimated_bag_count": 4
  },
  {
    "job_code": "PU-031",
    "service_area": "Sanur",
    "latitude": -8.69674,
    "longitude": 115.25711,
    "estimated_bag_count": 7
  },
  {
    "job_code": "PU-032",
    "service_area": "Sanur",
    "latitude": -8.67999,
    "longitude": 115.21805,
    "estimated_bag_count": 3
  },
  {
    "job_code": "PU-033",
    "service_area": "Sanur",
    "latitude": -8.69439,
    "longitude": 115.23282,
    "estimated_bag_count": 7
  },
  {
    "job_code": "PU-034",
    "service_area": "Kuta",
    "latitude": -8.70453,
    "longitude": 115.18598,
    "estimated_bag_count": 3
  },
  {
    "job_code": "PU-035",
    "service_area": "Kuta",
    "latitude": -8.71524,
    "longitude": 115.18607,
    "estimated_bag_count": 8
  },
  {
    "job_code": "PU-036",
    "service_area": "Kuta",
    "latitude": -8.69306,
    "longitude": 115.18513,
    "estimated_bag_count": 12
  },
  {
    "job_code": "PU-037",
    "service_area": "Kuta",
    "latitude": -8.72128,
    "longitude": 115.16701,
    "estimated_bag_count": 7
  },
  {
    "job_code": "PU-038",
    "service_area": "Kuta",
    "latitude": -8.71289,
    "longitude": 115.20328,
    "estimated_bag_count": 8
  },
  {
    "job_code": "PU-039",
    "service_area": "Kuta",
    "latitude": -8.69029,
    "longitude": 115.15281,
    "estimated_bag_count": 12
  },
  {
    "job_code": "PU-040",
    "service_area": "Kuta",
    "latitude": -8.70684,
    "longitude": 115.18196,
    "estimated_bag_count": 4
  },
  {
    "job_code": "PU-041",
    "service_area": "Kuta",
    "latitude": -8.71397,
    "longitude": 115.18926,
    "estimated_bag_count": 9
  },
  {
    "job_code": "PU-042",
    "service_area": "Kuta",
    "latitude": -8.70491,
    "longitude": 115.15803,
    "estimated_bag_count": 12
  },
  {
    "job_code": "PU-043",
    "service_area": "Kuta",
    "latitude": -8.73908,
    "longitude": 115.19036,
    "estimated_bag_count": 4
  },
  {
    "job_code": "PU-044",
    "service_area": "Kuta",
    "latitude": -8.71819,
    "longitude": 115.17988,
    "estimated_bag_count": 8
  },
  {
    "job_code": "PU-045",
    "service_area": "Kerobokan",
    "latitude": -8.64145,
    "longitude": 115.17114,
    "estimated_bag_count": 9
  },
  {
    "job_code": "PU-046",
    "service_area": "Kerobokan",
    "latitude": -8.66224,
    "longitude": 115.16733,
    "estimated_bag_count": 12
  },
  {
    "job_code": "PU-047",
    "service_area": "Kerobokan",
    "latitude": -8.66,
    "longitude": 115.15654,
    "estimated_bag_count": 8
  },
  {
    "job_code": "PU-048",
    "service_area": "Kerobokan",
    "latitude": -8.66115,
    "longitude": 115.16769,
    "estimated_bag_count": 6
  },
  {
    "job_code": "PU-049",
    "service_area": "Kerobokan",
    "latitude": -8.68607,
    "longitude": 115.17443,
    "estimated_bag_count": 6
  },
  {
    "job_code": "PU-050",
    "service_area": "Kerobokan",
    "latitude": -8.64542,
    "longitude": 115.1597,
    "estimated_bag_count": 4
  },
  {
    "job_code": "PU-051",
    "service_area": "Kerobokan",
    "latitude": -8.66287,
    "longitude": 115.1661,
    "estimated_bag_count": 12
  },
  {
    "job_code": "PU-052",
    "service_area": "Kerobokan",
    "latitude": -8.64684,
    "longitude": 115.14462,
    "estimated_bag_count": 11
  },
  {
    "job_code": "PU-053",
    "service_area": "Kerobokan",
    "latitude": -8.67983,
    "longitude": 115.17891,
    "estimated_bag_count": 10
  },
  {
    "job_code": "PU-054",
    "service_area": "Kerobokan",
    "latitude": -8.65292,
    "longitude": 115.15074,
    "estimated_bag_count": 11
  },
  {
    "job_code": "PU-055",
    "service_area": "Kerobokan",
    "latitude": -8.69516,
    "longitude": 115.18338,
    "estimated_bag_count": 4
  }
];

window.ILLUS_DATA = { DEPOT, VEHICLES, JOBS };
