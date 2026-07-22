// Primitif gambar bersama untuk halaman modul vendor.
//
// Modul route menggambar peta, jadi mesinnya penuh proyeksi koordinat. Modul
// vendor tidak punya peta sama sekali: yang perlu digambar berulang-ulang cuma
// batang skor, kartu dokumen, dan panel angka. Semuanya dikumpulkan di sini
// supaya lima halaman vendor tidak menyalin fungsi yang sama.

(function (global) {
  "use strict";

  const Illus = global.Illus;
  const SANS = "-apple-system, BlinkMacSystemFont, Segoe UI, Inter, sans-serif";
  const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

  function font(size, weight, mono) {
    return (weight ? weight + " " : "") + size + "px " + (mono ? MONO : SANS);
  }

  function frames() {
    const store = global.VENDOR_FRAMES;
    if (!store) {
      throw new Error(
        'assets/vendor_frames.js belum dibuat. Jalankan "../../backend/.venv/bin/python tools/build_vendor_frames.py".'
      );
    }
    return store;
  }

  function stamp() {
    const store = global.VENDOR_FRAMES;
    if (!store) return "";
    return (
      "Angka pada halaman ini dihitung ulang oleh fungsi dan model produksi pada " +
      store.generatedAt + ", commit " + store.revision + "."
    );
  }

  function vendorByKey(key) {
    const found = frames().vendors.filter(function (item) { return item.key === key; })[0];
    if (!found) throw new Error("vendor contoh tidak ditemukan: " + key);
    return found;
  }

  // Bilangan pecahan ditulis dengan koma supaya konsisten dengan bahasa halaman.
  function num(value, digits) {
    const fixed = Number(value).toFixed(digits === undefined ? 2 : digits);
    return fixed.replace(".", ",");
  }

  function rupiah(value) {
    return "Rp " + Math.round(value).toLocaleString("id-ID");
  }

  function percent(value, digits) {
    return num(Number(value) * 100, digits === undefined ? 1 : digits) + "%";
  }

  function wrap(ctx, text, maxWidth) {
    const words = String(text).split(" ");
    const lines = [];
    let line = "";
    words.forEach(function (word) {
      const candidate = line ? line + " " + word : word;
      if (ctx.measureText(candidate).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  // Potong teks yang tidak muat, supaya label panjang tidak menabrak kolom di
  // sebelahnya ketika kanvasnya menyempit. Font harus sudah diset sebelum dipanggil.
  function fit(ctx, text, maxWidth) {
    let value = String(text);
    if (ctx.measureText(value).width <= maxWidth) return value;
    while (value.length > 1 && ctx.measureText(value + "…").width > maxWidth) {
      value = value.slice(0, -1);
    }
    return value.replace(/[\s·]+$/, "") + "…";
  }

  // Judul kecil bertuliskan huruf kapital, dipakai sebagai penanda bagian.
  function sectionLabel(ctx, x, y, text) {
    ctx.save();
    ctx.font = font(10, "600");
    ctx.fillStyle = Illus.cssVar("--text-muted");
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(String(text).toUpperCase(), x, y);
    ctx.restore();
  }

  // Batang mendatar 0..max. ratio dipakai untuk animasi tumbuh: 0 berarti
  // batangnya belum digambar sama sekali, 1 berarti sudah penuh sesuai value.
  function bar(ctx, options) {
    const x = options.x;
    const y = options.y;
    const w = options.w;
    const h = options.h === undefined ? 16 : options.h;
    const max = options.max === undefined ? 100 : options.max;
    const grow = options.grow === undefined ? 1 : options.grow;
    const value = Number(options.value) || 0;
    const filled = Math.max(0, Math.min(1, value / max)) * w * grow;

    ctx.save();
    ctx.fillStyle = options.track || Illus.cssVar("--surface-2");
    Illus.roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    if (options.trackBorder !== false) {
      ctx.strokeStyle = Illus.cssVar("--border");
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (filled > 0.5) {
      ctx.fillStyle = options.color || Illus.cssVar("--accent");
      Illus.roundRect(ctx, x, y, Math.max(filled, h), h, h / 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Batang bertumpuk: dipakai untuk qualification score yang terdiri dari tiga
  // komponen berbobot tetap (dokumen 50, profil 30, kepatuhan 20).
  function stackedBar(ctx, options) {
    const x = options.x;
    const y = options.y;
    const w = options.w;
    const h = options.h === undefined ? 22 : options.h;
    const max = options.max === undefined ? 100 : options.max;

    ctx.save();
    ctx.fillStyle = Illus.cssVar("--surface-2");
    Illus.roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.strokeStyle = Illus.cssVar("--border");
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.save();
    Illus.roundRect(ctx, x, y, w, h, h / 2);
    ctx.clip();
    let cursor = 0;
    options.segments.forEach(function (segment) {
      const width = (Number(segment.value) || 0) / max * w * (segment.grow === undefined ? 1 : segment.grow);
      if (width <= 0) return;
      ctx.fillStyle = segment.color;
      ctx.fillRect(x + cursor, y, width, h);
      cursor += width;
    });
    ctx.restore();
    ctx.restore();
    return cursor;
  }

  // Garis ambang beserta labelnya, misal batas 85 / 70 / 50 pada qualification
  // score atau batas 80 / 60 pada status KPI.
  function threshold(ctx, options) {
    const x = options.x + (options.value / (options.max || 100)) * options.w;
    ctx.save();
    ctx.strokeStyle = options.color || Illus.cssVar("--border-strong");
    ctx.setLineDash(options.dash === false ? [] : [3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, options.y);
    ctx.lineTo(x + 0.5, options.y + options.h);
    ctx.stroke();
    ctx.setLineDash([]);
    if (options.label) {
      ctx.font = font(9.5, "500");
      ctx.fillStyle = options.color || Illus.cssVar("--text-muted");
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(options.label, x, options.y + options.h + 3);
    }
    ctx.restore();
  }

  // Kotak berlabel: satu baris nilai besar dengan keterangan kecil di atasnya.
  function statBox(ctx, options) {
    const x = options.x;
    const y = options.y;
    const w = options.w;
    const h = options.h === undefined ? 52 : options.h;
    const accent = options.accent;

    ctx.save();
    ctx.fillStyle = options.fill || Illus.cssVar("--surface-1");
    ctx.strokeStyle = accent || Illus.cssVar("--border");
    ctx.lineWidth = accent ? 1.6 : 1;
    Illus.roundRect(ctx, x, y, w, h, 9);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = font(9.5, "600");
    ctx.fillStyle = Illus.cssVar("--text-muted");
    ctx.fillText(String(options.label).toUpperCase(), x + 10, y + 8);

    // Ketiga baris ditumpuk berurutan dari atas, bukan dipatok ke tepi bawah.
    // Kalau dipatok, nilai berukuran besar akan menimpa baris keterangannya.
    const valueSize = options.valueSize || 17;
    ctx.font = font(valueSize, "600", options.mono);
    ctx.fillStyle = accent || Illus.cssVar("--text-primary");
    ctx.fillText(fit(ctx, options.value, w - 20), x + 10, y + 21);

    if (options.sub) {
      ctx.font = font(10.5);
      ctx.fillStyle = Illus.cssVar("--text-muted");
      ctx.fillText(fit(ctx, options.sub, w - 20), x + 10, y + 24 + valueSize);
    }
    ctx.restore();
  }

  // Kartu dokumen. Warnanya mengikuti status di database: verified, pending,
  // rejected, atau belum diunggah sama sekali.
  const DOCUMENT_COLORS = {
    verified: "--teal",
    approved: "--teal",
    pending: "--amber",
    rejected: "--danger",
    missing: "--idle",
  };

  const DOCUMENT_LABELS = {
    NIB_OSS: "NIB / OSS",
    NPWP: "NPWP",
    COMPANY_PROFILE: "Company profile",
    LOGISTICS_CAPABILITY: "Logistics capability",
    IZIN_ANGKUT_SAMPAH_DLH: "Izin angkut DLH",
    SERTIFIKASI_PENGELOLAAN_LIMBAH: "Sertifikasi limbah",
  };

  const DOCUMENT_STATUS_LABELS = {
    verified: "terverifikasi",
    approved: "terverifikasi",
    pending: "menunggu",
    rejected: "ditolak",
    missing: "belum diunggah",
  };

  function documentCard(ctx, options) {
    const x = options.x;
    const y = options.y;
    const w = options.w;
    const h = options.h === undefined ? 56 : options.h;
    const status = options.status || "missing";
    const color = Illus.cssVar(DOCUMENT_COLORS[status] || "--idle");
    const alpha = options.alpha === undefined ? 1 : options.alpha;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = options.active
      ? Illus.mixColor(Illus.cssVar("--surface-1"), color, 0.18)
      : Illus.cssVar("--surface-1");
    ctx.strokeStyle = options.active ? color : Illus.cssVar("--border");
    ctx.lineWidth = options.active ? 1.8 : 1;
    Illus.roundRect(ctx, x, y, w, h, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    Illus.roundRect(ctx, x, y, 3.5, h, 2);
    ctx.fill();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = Illus.cssVar("--text-primary");
    ctx.font = font(11.5, "600");
    const label = DOCUMENT_LABELS[options.type] || options.type;
    wrap(ctx, label, w - 22).slice(0, 2).forEach(function (line, index) {
      ctx.fillText(line, x + 11, y + 9 + index * 14);
    });

    ctx.fillStyle = color;
    ctx.font = font(10.5, "500");
    ctx.fillText(DOCUMENT_STATUS_LABELS[status] || status, x + 11, y + h - 17);

    // Penanda dokumen kondisional ditaruh sebaris dengan status, bukan di sudut
    // atas, supaya tidak menabrak judul dokumen pada kartu yang sempit.
    if (options.conditional) {
      ctx.textAlign = "right";
      ctx.fillStyle = Illus.cssVar("--text-muted");
      ctx.font = font(9, "600");
      ctx.fillText("KONDISIONAL", x + w - 9, y + h - 16);
    }
    ctx.restore();
  }

  // Satu baris "label — batang — nilai". Bentuk yang paling sering dipakai di
  // halaman selection dan evaluation.
  function scoreRow(ctx, options) {
    const x = options.x;
    const y = options.y;
    const w = options.w;
    const labelWidth = options.labelWidth === undefined ? 150 : options.labelWidth;
    const height = options.height === undefined ? 14 : options.height;
    const alpha = options.alpha === undefined ? 1 : options.alpha;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Lebar kolom nilai diukur dari teksnya sendiri, bukan dipatok. Kalau
    // dipatok, teks yang lebih panjang akan menumpuk di atas batangnya.
    ctx.font = font(11.5, "600", true);
    const valueWidth = Math.max(
      options.valueWidth === undefined ? 96 : options.valueWidth,
      ctx.measureText(options.valueText).width + 14
    );
    const barWidth = Math.max(24, w - labelWidth - valueWidth);

    if (options.active) {
      ctx.fillStyle = Illus.cssVar("--accent-soft");
      Illus.roundRect(ctx, x - 7, y - 6, w + 14, height + 12, 7);
      ctx.fill();
    }

    // Sublabel diukur lebih dulu supaya label utama tahu berapa ruang yang
    // tersisa. Tanpa ini keduanya bertabrakan begitu kanvasnya menyempit.
    let sublabelWidth = 0;
    if (options.sublabel) {
      ctx.font = font(9.5, "500", true);
      sublabelWidth = ctx.measureText(options.sublabel).width + 12;
      ctx.fillStyle = Illus.cssVar("--text-muted");
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(options.sublabel, x + labelWidth - 12, y + height / 2);
    }

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = font(11.5, options.active ? "600" : "500");
    ctx.fillStyle = options.active ? Illus.cssVar("--text-primary") : Illus.cssVar("--text-secondary");
    ctx.fillText(fit(ctx, options.label, labelWidth - 14 - sublabelWidth), x, y + height / 2);

    bar(ctx, {
      x: x + labelWidth,
      y: y,
      w: barWidth,
      h: height,
      value: options.value,
      max: options.max,
      grow: options.grow,
      color: options.color,
    });

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.font = font(11.5, "600", true);
    ctx.fillStyle = options.active ? Illus.cssVar("--text-primary") : Illus.cssVar("--text-secondary");
    ctx.fillText(options.valueText, x + w, y + height / 2);
    ctx.restore();

    return { barX: x + labelWidth, barW: barWidth };
  }

  // Pita kategori 0-69 / 70-84 / 85-100 dengan penanda posisi skor. Dipakai
  // halaman evaluasi untuk menunjukkan validasi rentang kategori.
  function categoryStrip(ctx, options) {
    const x = options.x;
    const y = options.y;
    const w = options.w;
    const h = options.h === undefined ? 12 : options.h;
    const bands = [
      { to: 69, color: Illus.cssVar("--danger"), key: "follow_up" },
      { to: 84, color: Illus.cssVar("--amber"), key: "acceptable" },
      { to: 100, color: Illus.cssVar("--teal"), key: "strong" },
    ];

    ctx.save();
    Illus.roundRect(ctx, x, y, w, h, h / 2);
    ctx.save();
    ctx.clip();
    let from = 0;
    bands.forEach(function (band) {
      const start = x + (from / 100) * w;
      const end = x + (band.to / 100) * w;
      ctx.globalAlpha = options.highlight === band.key ? 0.85 : 0.22;
      ctx.fillStyle = band.color;
      ctx.fillRect(start, y, end - start, h);
      from = band.to;
    });
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = Illus.cssVar("--border");
    ctx.lineWidth = 1;
    ctx.stroke();

    if (options.value !== undefined && options.value !== null) {
      const markerX = x + (Math.max(0, Math.min(100, options.value)) / 100) * w;
      ctx.fillStyle = Illus.cssVar("--text-primary");
      ctx.beginPath();
      ctx.moveTo(markerX, y - 4);
      ctx.lineTo(markerX - 4.5, y - 10);
      ctx.lineTo(markerX + 4.5, y - 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(markerX - 1, y - 4, 2, h + 4);
    }
    ctx.restore();
  }

  // Panel angka di dalam kanvas: judul plus daftar baris "kunci : nilai".
  function keyValuePanel(ctx, options) {
    const x = options.x;
    const y = options.y;
    const w = options.w;
    const rows = options.rows;
    const rowHeight = options.rowHeight === undefined ? 17 : options.rowHeight;
    const h = 26 + rows.length * rowHeight + 8;

    ctx.save();
    ctx.fillStyle = options.fill || Illus.cssVar("--surface-1");
    ctx.strokeStyle = Illus.cssVar("--border");
    ctx.lineWidth = 1;
    Illus.roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = font(9.5, "600");
    ctx.fillStyle = Illus.cssVar("--text-muted");
    ctx.fillText(String(options.title).toUpperCase(), x + 11, y + 9);

    rows.forEach(function (row, index) {
      const rowY = y + 26 + index * rowHeight;
      const highlighted = Boolean(row.highlight);
      if (highlighted) {
        ctx.fillStyle = Illus.cssVar("--accent-soft");
        Illus.roundRect(ctx, x + 5, rowY - 1, w - 10, rowHeight - 1, 4);
        ctx.fill();
      }
      ctx.font = font(10.5, highlighted ? "600" : "400", true);
      ctx.fillStyle = highlighted ? Illus.cssVar("--text-primary") : Illus.cssVar("--text-secondary");
      ctx.textAlign = "left";
      ctx.fillText(row.key, x + 11, rowY + 1);
      ctx.textAlign = "right";
      ctx.fillStyle = row.color || (highlighted ? Illus.cssVar("--accent") : Illus.cssVar("--text-primary"));
      ctx.fillText(String(row.value), x + w - 11, rowY + 1);
    });
    ctx.restore();
    return h;
  }

  global.VendorIllus = {
    SANS: SANS,
    MONO: MONO,
    font: font,
    fit: fit,
    frames: frames,
    stamp: stamp,
    vendorByKey: vendorByKey,
    num: num,
    rupiah: rupiah,
    percent: percent,
    wrap: wrap,
    sectionLabel: sectionLabel,
    bar: bar,
    stackedBar: stackedBar,
    threshold: threshold,
    statBox: statBox,
    documentCard: documentCard,
    documentLabels: DOCUMENT_LABELS,
    documentColors: DOCUMENT_COLORS,
    scoreRow: scoreRow,
    categoryStrip: categoryStrip,
    keyValuePanel: keyValuePanel,
  };
})(window);
