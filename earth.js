/**
 * Matleek 3D Orthographic Earth Renderer
 * Renders high-DPI spherical projection with real continental coastlines,
 * solar Terminator shading, Rayleigh atmospheric halo, drifting clouds,
 * spherical grid lines, and 3D-tracked Riyadh beacon.
 */
(function () {
  const DEG = Math.PI / 180;
  const RIYADH = { lat: 24.7473772, lon: 46.7611139 };

  // Regional landmasses [lon, lat] keeping each polygon compact for horizon clipping
  const REGIONS = [
    {
      fill: "#3a7d56",
      hi: "#52a271",
      coast: "rgba(128, 224, 198, 0.34)",
      rings: [
        // Africa
        [
          [-17.2, 14.7], [-16.0, 21.0], [-13.2, 27.5], [-6.0, 35.8], [3.0, 36.8],
          [10.8, 37.0], [12.0, 33.0], [20.0, 32.2], [25.2, 31.6], [32.3, 31.2],
          [34.3, 28.0], [37.5, 22.0], [41.2, 15.5], [43.4, 12.6], [49.0, 11.8],
          [51.3, 11.9], [48.0, 4.5], [41.0, -2.0], [40.4, -10.5], [35.4, -19.8],
          [32.9, -26.0], [27.9, -33.0], [20.0, -34.8], [17.8, -32.8], [14.5, -22.9],
          [12.2, -15.5], [12.3, -6.0], [9.4, 0.5], [9.2, 4.0], [3.5, 6.4],
          [-4.0, 5.2], [-8.0, 4.5], [-13.3, 8.5], [-16.6, 12.3],
        ],
        // Madagascar
        [[49.3, -12.0], [50.4, -15.6], [47.5, -25.0], [44.1, -25.1], [43.5, -20.5], [45.2, -15.4]],
      ],
    },
    {
      // Sahara & Arabian Desert warm sandstone tone (highlights Matleek's region naturally)
      fill: "#c5a46d",
      hi: "#dfc28c",
      coast: "rgba(244, 232, 198, 0.36)",
      rings: [
        // Arabian Peninsula + Levant
        [
          [34.4, 31.5], [35.8, 34.4], [36.2, 36.8], [41.5, 37.1], [45.0, 35.5],
          [48.5, 30.0], [48.1, 29.1], [49.8, 27.0], [50.3, 26.2], [51.5, 25.3],
          [54.4, 24.4], [56.3, 25.9], [59.8, 22.5], [57.8, 19.6], [53.8, 17.0],
          [49.1, 14.5], [45.0, 12.8], [43.4, 12.6], [42.6, 16.5], [39.1, 21.5],
          [37.2, 25.0], [34.8, 28.4],
        ],
      ],
    },
    {
      // Europe & Mediterranean Rim
      fill: "#43875f",
      hi: "#5fa87c",
      coast: "rgba(148, 226, 200, 0.3)",
      rings: [
        [
          [-9.3, 37.0], [-9.3, 43.0], [-1.8, 43.4], [-4.5, 48.4], [2.0, 51.0],
          [8.2, 54.0], [8.5, 57.1], [12.5, 56.0], [10.5, 59.5], [5.2, 61.0],
          [14.5, 68.0], [27.0, 71.0], [41.5, 67.2], [49.0, 68.5], [57.0, 68.5],
          [55.0, 55.0], [46.0, 44.5], [38.0, 44.5], [36.0, 41.2], [29.0, 41.0],
          [26.2, 39.8], [23.8, 37.8], [21.5, 38.0], [18.4, 40.2], [15.6, 38.1],
          [12.3, 41.8], [13.5, 45.2], [9.0, 44.4], [3.2, 42.8], [-0.4, 38.5],
          [-5.6, 36.0],
        ],
        // Great Britain & Ireland
        [[-5.5, 50.1], [-5.2, 54.8], [-5.8, 58.6], [-2.1, 57.6], [1.7, 52.6], [1.3, 51.2]],
        [[-10.2, 51.6], [-9.9, 55.1], [-6.0, 55.2], [-6.2, 52.2]],
      ],
    },
    {
      // Asia, India & Maritime SE Asia
      fill: "#367854",
      hi: "#4f9a6f",
      coast: "rgba(130, 222, 194, 0.3)",
      rings: [
        [
          [46.0, 44.5], [55.0, 55.0], [57.0, 68.5], [70.0, 72.5], [104.0, 77.2],
          [138.0, 72.5], [174.0, 66.2], [162.0, 59.5], [142.0, 53.5], [135.2, 44.0],
          [129.0, 38.0], [126.2, 35.1], [121.8, 38.9], [119.5, 34.5], [121.9, 31.0],
          [119.5, 25.5], [114.1, 22.3], [108.5, 21.0], [109.2, 12.8], [104.8, 9.8],
          [103.8, 1.3], [100.3, 5.4], [98.4, 10.0], [96.5, 16.5], [92.2, 21.2],
          [88.3, 22.0], [82.0, 16.5], [77.5, 8.1], [72.8, 19.0], [67.0, 24.8],
          [61.5, 25.2], [57.0, 26.6], [50.4, 29.3], [48.5, 30.0], [45.0, 35.5],
          [41.5, 37.1], [36.2, 36.8], [36.0, 41.2],
        ],
        // Japan
        [[130.5, 31.5], [136.5, 34.5], [141.0, 38.2], [145.0, 43.8], [140.2, 45.2], [136.8, 37.2]],
        // Sumatra / Java / Borneo
        [[95.5, 5.4], [105.8, -5.8], [104.0, -6.5], [97.5, 1.5]],
        [[105.5, -6.4], [114.4, -7.8], [114.2, -8.7], [105.8, -7.5]],
        [[109.2, 1.6], [117.5, 6.8], [118.8, 1.0], [114.5, -3.5], [110.2, -2.5]],
      ],
    },
    {
      // Australia & New Zealand
      fill: "#ba8f60",
      hi: "#d4ac7a",
      coast: "rgba(240, 220, 185, 0.32)",
      rings: [
        [
          [113.5, -22.2], [122.2, -17.5], [130.8, -12.3], [136.8, -12.3], [136.5, -15.5],
          [142.5, -10.8], [146.2, -18.2], [153.5, -28.0], [150.0, -37.5], [141.0, -38.3],
          [135.5, -34.8], [129.0, -31.8], [115.1, -34.3], [114.2, -27.5],
        ],
        [[172.5, -34.5], [178.5, -37.8], [174.0, -41.5], [166.5, -46.2], [170.5, -43.0]],
      ],
    },
    {
      // North America
      fill: "#3e805a",
      hi: "#58a478",
      coast: "rgba(136, 224, 194, 0.3)",
      rings: [
        [
          [-166.0, 65.5], [-156.0, 71.2], [-134.0, 69.5], [-110.0, 68.5], [-92.0, 63.0],
          [-81.0, 62.5], [-78.0, 52.5], [-64.0, 60.2], [-55.6, 52.0], [-60.5, 46.2],
          [-66.5, 44.2], [-70.2, 41.8], [-74.0, 40.5], [-80.2, 25.8], [-82.5, 29.0],
          [-90.0, 29.2], [-97.2, 26.0], [-96.0, 19.2], [-87.0, 21.4], [-83.0, 10.0],
          [-78.0, 8.6], [-85.5, 11.2], [-93.0, 15.0], [-105.4, 20.5], [-112.0, 28.0],
          [-117.1, 32.5], [-124.4, 40.4], [-124.5, 48.4], [-136.0, 58.2], [-152.0, 59.5],
          [-163.0, 55.2],
        ],
      ],
    },
    {
      // South America
      fill: "#357c4f",
      hi: "#4fa26d",
      coast: "rgba(132, 224, 188, 0.3)",
      rings: [
        [
          [-78.0, 8.6], [-71.5, 12.2], [-61.8, 10.6], [-50.0, 1.2], [-35.0, -5.8],
          [-38.5, -13.0], [-41.0, -22.2], [-48.5, -28.0], [-53.5, -33.8], [-62.0, -40.5],
          [-67.5, -54.8], [-73.5, -52.5], [-73.6, -42.0], [-71.6, -30.0], [-70.5, -18.4],
          [-81.3, -4.8], [-79.8, 2.5],
        ],
      ],
    },
    {
      // Greenland & Polar Ice Caps
      fill: "#dceef2",
      hi: "#f4fbfd",
      coast: "rgba(255, 255, 255, 0.45)",
      rings: [
        [[-44.0, 60.0], [-52.5, 68.5], [-70.0, 77.2], [-32.0, 83.2], [-17.5, 76.5], [-22.5, 70.0], [-38.5, 65.0]],
        [[-175, -72], [-120, -73], [-60, -64], [-40, -76], [0, -70], [0, -89], [-175, -89]],
        [[0, -70], [45, -68], [105, -66], [170, -72], [175, -89], [0, -89]],
      ],
    },
  ];

  // Subdivide polygon vertices along degrees so continents follow spherical curvature smoothly
  function densifyRing(ring, maxStepDeg) {
    const out = [];
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      let dLon = b[0] - a[0];
      if (dLon > 180) dLon -= 360;
      if (dLon < -180) dLon += 360;
      const dLat = b[1] - a[1];
      const dist = Math.hypot(dLon, dLat);
      const steps = Math.max(1, Math.ceil(dist / maxStepDeg));
      for (let s = 0; s < steps; s += 1) {
        const t = s / steps;
        out.push([(a[0] + dLon * t) * DEG, (a[1] + dLat * t) * DEG]);
      }
    }
    return out;
  }

  // Precompute cosLat / sinLat radians
  const PREPARED_REGIONS = REGIONS.map((reg) => ({
    fill: reg.fill,
    hi: reg.hi,
    coast: reg.coast,
    rings: reg.rings.map((ring) =>
      densifyRing(ring, 5.5).map(([lonR, latR]) => ({
        lon: lonR,
        cosLat: Math.cos(latR),
        sinLat: Math.sin(latR),
      }))
    ),
  }));

  // Procedural soft cloud blobs placed across oceans/continents (clear window over central Arabia)
  const CLOUDS = [
    { lon: -32, lat: 46, rx: 22, ry: 5.2, tilt: -0.25, alpha: 0.28 },
    { lon: -55, lat: 24, rx: 16, ry: 4.0, tilt: 0.15, alpha: 0.24 },
    { lon: -18, lat: -18, rx: 20, ry: 4.5, tilt: -0.1, alpha: 0.26 },
    { lon: 8, lat: 52, rx: 18, ry: 4.8, tilt: 0.22, alpha: 0.28 },
    { lon: 22, lat: -8, rx: 15, ry: 4.2, tilt: -0.2, alpha: 0.24 },
    { lon: 68, lat: 8, rx: 21, ry: 4.8, tilt: 0.18, alpha: 0.28 },
    { lon: 92, lat: -22, rx: 22, ry: 5.0, tilt: -0.14, alpha: 0.26 },
    { lon: 118, lat: 34, rx: 19, ry: 4.6, tilt: 0.24, alpha: 0.27 },
    { lon: 150, lat: -12, rx: 24, ry: 5.0, tilt: -0.18, alpha: 0.26 },
    { lon: -128, lat: 36, rx: 24, ry: 5.2, tilt: 0.2, alpha: 0.29 },
    { lon: -110, lat: -24, rx: 22, ry: 4.8, tilt: -0.15, alpha: 0.25 },
  ];

  // Rotate unit sphere point [lonRad, cosLat, sinLat] into view coordinates (x, y, z)
  function projectPoint(pt, rotLonR, cosPitch, sinPitch) {
    const dLon = pt.lon - rotLonR;
    const x = pt.cosLat * Math.sin(dLon);
    const y0 = pt.sinLat;
    const z0 = pt.cosLat * Math.cos(dLon);
    return {
      x,
      y: y0 * cosPitch - z0 * sinPitch,
      z: y0 * sinPitch + z0 * cosPitch,
    };
  }

  // Build Canvas 2D path for a polygon with horizon clipping & limb arc tracing
  function traceSphericalRing(ctx, pts, cx, cy, R) {
    const out = [];
    const n = pts.length;
    let avgZ = 0;
    let visCount = 0;

    const pushHorizonArc = (a, b) => {
      let ang1 = Math.atan2(a.y, a.x);
      let ang2 = Math.atan2(b.y, b.x);
      let diff = ang2 - ang1;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const steps = Math.max(2, Math.ceil(Math.abs(diff) / 0.16));
      for (let s = 1; s < steps; s += 1) {
        const ang = ang1 + (diff * s) / steps;
        out.push({ x: Math.cos(ang), y: Math.sin(ang) });
      }
    };

    // Walk segments and clip against z >= 0
    const visRuns = [];
    for (let i = 0; i < n; i += 1) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const v1 = p1.z >= 0;
      const v2 = p2.z >= 0;

      if (v1) {
        visCount += 1;
        avgZ += p1.z;
        visRuns.push({ x: p1.x, y: p1.y, isHorizon: false });
      }
      if (v1 !== v2) {
        const t = p1.z / (p1.z - p2.z);
        const hx = p1.x + (p2.x - p1.x) * t;
        const hy = p1.y + (p2.y - p1.y) * t;
        const len = Math.hypot(hx, hy) || 1;
        visRuns.push({ x: hx / len, y: hy / len, isHorizon: true });
      }
    }

    if (visCount === 0 || visRuns.length < 3) return -1;

    // Stitch horizon-exit -> horizon-entry gaps cleanly along the sphere limb
    for (let i = 0; i < visRuns.length; i += 1) {
      const curr = visRuns[i];
      const next = visRuns[(i + 1) % visRuns.length];
      out.push(curr);
      if (curr.isHorizon && next.isHorizon) {
        pushHorizonArc(curr, next);
      }
    }

    ctx.beginPath();
    for (let i = 0; i < out.length; i += 1) {
      const sx = cx + out[i].x * R;
      const sy = cy - out[i].y * R;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    return avgZ / visCount;
  }

  function createEarthGlobe(canvas, options = {}) {
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const cfg = {
      size: options.size || 180,
      showLabel: Boolean(options.showLabel),
      showAtmosphere: options.showAtmosphere !== false,
      showClouds: options.showClouds !== false,
      showGrid: options.showGrid !== false,
      interactive: Boolean(options.interactive),
      autoSpinSpeed: typeof options.autoSpinSpeed === "number" ? options.autoSpinSpeed : 0.12,
      lon: typeof options.lon === "number" ? options.lon : RIYADH.lon,
      lat: typeof options.lat === "number" ? options.lat : RIYADH.lat,
      onRotate: options.onRotate || null,
    };

    let dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    let pad = cfg.showAtmosphere ? Math.round(cfg.size * 0.14) : 2;
    let totalCss = cfg.size + pad * 2;

    const resize = (newSize) => {
      if (newSize) cfg.size = newSize;
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      pad = cfg.showAtmosphere ? Math.round(cfg.size * 0.14) : 2;
      totalCss = cfg.size + pad * 2;
      canvas.width = Math.round(totalCss * dpr);
      canvas.height = Math.round(totalCss * dpr);
      canvas.style.width = `${totalCss}px`;
      canvas.style.height = `${totalCss}px`;
    };
    resize();

    const state = {
      lon: cfg.lon,
      lat: cfg.lat,
      velLon: 0,
      velLat: 0,
      cloudOffset: 0,
      pulse: 0,
      dragging: false,
      flyTarget: null,
      paused: false,
    };

    const riyadhPt = {
      lon: RIYADH.lon * DEG,
      cosLat: Math.cos(RIYADH.lat * DEG),
      sinLat: Math.sin(RIYADH.lat * DEG),
    };

    const draw = (nowMs) => {
      const w = totalCss;
      const h = totalCss;
      const cx = w / 2;
      const cy = h / 2;
      const R = cfg.size / 2;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // 1. Outer Rayleigh Atmosphere Glow
      if (cfg.showAtmosphere) {
        const atmo = ctx.createRadialGradient(cx - R * 0.18, cy - R * 0.18, R * 0.85, cx, cy, R * 1.24);
        atmo.addColorStop(0, "rgba(72, 178, 224, 0.36)");
        atmo.addColorStop(0.45, "rgba(44, 134, 184, 0.18)");
        atmo.addColorStop(1, "rgba(10, 42, 60, 0)");
        ctx.fillStyle = atmo;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 1.24, 0, Math.PI * 2);
        ctx.fill();
      }

      // Clip interior to Earth sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();

      // 2. Ocean Sphere Base (Daylight specular highlight at upper-left, twilight lower-right)
      const ocean = ctx.createRadialGradient(cx - R * 0.34, cy - R * 0.34, R * 0.08, cx + R * 0.12, cy + R * 0.14, R * 1.38);
      ocean.addColorStop(0, "#238ab0");
      ocean.addColorStop(0.32, "#136589");
      ocean.addColorStop(0.68, "#083a56");
      ocean.addColorStop(1, "#031622");
      ctx.fillStyle = ocean;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      const rotLonR = state.lon * DEG;
      const rotLatR = state.lat * DEG;
      const cosPitch = Math.cos(rotLatR);
      const sinPitch = Math.sin(rotLatR);

      // 3. Subtle 3D Lat/Lon Graticule
      if (cfg.showGrid) {
        ctx.strokeStyle = "rgba(182, 232, 245, 0.10)";
        ctx.lineWidth = Math.max(0.5, R * 0.008);
        for (let latDeg = -60; latDeg <= 60; latDeg += 30) {
          const latR = latDeg * DEG;
          const cosL = Math.cos(latR);
          const sinL = Math.sin(latR);
          ctx.beginPath();
          let started = false;
          for (let lonDeg = -180; lonDeg <= 180; lonDeg += 8) {
            const dLon = lonDeg * DEG - rotLonR;
            const x = cosL * Math.sin(dLon);
            const y0 = sinL;
            const z0 = cosL * Math.cos(dLon);
            const y = y0 * cosPitch - z0 * sinPitch;
            const z = y0 * sinPitch + z0 * cosPitch;
            if (z >= 0) {
              const sx = cx + x * R;
              const sy = cy - y * R;
              if (!started) { ctx.moveTo(sx, sy); started = true; }
              else ctx.lineTo(sx, sy);
            } else {
              started = false;
            }
          }
          ctx.stroke();
        }
        for (let lonDeg = -150; lonDeg <= 180; lonDeg += 30) {
          ctx.beginPath();
          let started = false;
          for (let latDeg = -85; latDeg <= 85; latDeg += 6) {
            const p = projectPoint(
              { lon: lonDeg * DEG, cosLat: Math.cos(latDeg * DEG), sinLat: Math.sin(latDeg * DEG) },
              rotLonR, cosPitch, sinPitch
            );
            if (p.z >= 0) {
              const sx = cx + p.x * R;
              const sy = cy - p.y * R;
              if (!started) { ctx.moveTo(sx, sy); started = true; }
              else ctx.lineTo(sx, sy);
            } else {
              started = false;
            }
          }
          ctx.stroke();
        }
      }

      // 4. Continents & Coastline Shelves
      for (const reg of PREPARED_REGIONS) {
        for (const ring of reg.rings) {
          const projected = ring.map((pt) => projectPoint(pt, rotLonR, cosPitch, sinPitch));
          const avgZ = traceSphericalRing(ctx, projected, cx, cy, R);
          if (avgZ < 0) continue;

          // Coastal bathymetry glow + terrain gradient fill
          ctx.lineWidth = Math.max(0.8, R * 0.024);
          ctx.strokeStyle = reg.coast;
          ctx.stroke();

          const grad = ctx.createLinearGradient(cx - R * 0.7, cy - R * 0.7, cx + R * 0.8, cy + R * 0.8);
          grad.addColorStop(0, reg.hi);
          grad.addColorStop(0.55, reg.fill);
          grad.addColorStop(1, "rgba(10, 32, 24, 0.92)");
          ctx.fillStyle = grad;
          ctx.fill();
        }
      }

      // 5. Drifting Atmospheric Clouds
      if (cfg.showClouds) {
        const cloudLonR = (state.lon - state.cloudOffset) * DEG;
        for (const cl of CLOUDS) {
          const p = projectPoint(
            { lon: cl.lon * DEG, cosLat: Math.cos(cl.lat * DEG), sinLat: Math.sin(cl.lat * DEG) },
            cloudLonR, cosPitch, sinPitch
          );
          if (p.z <= 0.05) continue;
          const sx = cx + p.x * R;
          const sy = cy - p.y * R;
          const rx = (cl.rx * DEG) * R * (0.45 + 0.55 * p.z);
          const ry = (cl.ry * DEG) * R;
          const cAlpha = cl.alpha * Math.min(1, (p.z - 0.05) * 2.2);

          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(cl.tilt);
          const cg = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
          cg.addColorStop(0, `rgba(246, 252, 255, ${cAlpha.toFixed(3)})`);
          cg.addColorStop(1, "rgba(246, 252, 255, 0)");
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 6. 3D Curvature Terminator + Specular Fresnel Atmospheric Rim
      const shade = ctx.createRadialGradient(cx - R * 0.36, cy - R * 0.36, R * 0.25, cx + R * 0.18, cy + R * 0.18, R * 1.12);
      shade.addColorStop(0, "rgba(255, 255, 245, 0.10)");
      shade.addColorStop(0.55, "rgba(0, 0, 0, 0)");
      shade.addColorStop(0.84, "rgba(2, 12, 20, 0.38)");
      shade.addColorStop(1, "rgba(1, 8, 14, 0.68)");
      ctx.fillStyle = shade;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      // Subtle inner Fresnel atmosphere ring
      const rim = ctx.createRadialGradient(cx, cy, R * 0.84, cx, cy, R);
      rim.addColorStop(0, "rgba(110, 212, 246, 0)");
      rim.addColorStop(0.85, "rgba(110, 212, 246, 0.16)");
      rim.addColorStop(1, "rgba(164, 232, 255, 0.42)");
      ctx.fillStyle = rim;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      // Brass/gold subtle bezel rim
      ctx.strokeStyle = "rgba(229, 196, 127, 0.55)";
      ctx.lineWidth = Math.max(1, R * 0.025);
      ctx.beginPath();
      ctx.arc(cx, cy, R - 0.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore(); // end sphere clip

      // 7. 3D-Attached Riyadh Location Beacon & Callout
      const pin = projectPoint(riyadhPt, rotLonR, cosPitch, sinPitch);
      if (pin.z > -0.05) {
        const alpha = Math.max(0, Math.min(1, (pin.z + 0.05) / 0.22));
        const px = cx + pin.x * R;
        const py = cy - pin.y * R;

        ctx.save();
        ctx.globalAlpha = alpha;

        // Animated radar ring (static gentle ring when reduced motion is active)
        const pulsePhase = state.pulse;
        const ringRadius = (cfg.size < 60 ? 5 : 9) + pulsePhase * (cfg.size < 60 ? 5 : 14);
        const ringAlpha = (1 - pulsePhase) * 0.65;
        ctx.strokeStyle = `rgba(229, 196, 127, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = cfg.size < 60 ? 1.2 : 1.8;
        ctx.beginPath();
        ctx.arc(px, py, ringRadius, 0, Math.PI * 2);
        ctx.stroke();

        // Elevated beacon core
        const dotR = cfg.size < 60 ? 2.6 : 4.8;
        ctx.fillStyle = "#e5c47f";
        ctx.strokeStyle = "#0e2f26";
        ctx.lineWidth = cfg.size < 60 ? 1.2 : 2.0;
        ctx.beginPath();
        ctx.arc(px, py, dotR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp floating callout label on large dialog orb when Riyadh faces front
        if (cfg.showLabel && pin.z > 0.22 && R >= 65) {
          const labelAlpha = Math.min(1, (pin.z - 0.22) / 0.28);
          ctx.globalAlpha = alpha * labelAlpha;
          const tagY = py - 24;
          const tagText = "متليـك • الرياض";
          ctx.font = '700 11px "IBM Plex Sans Arabic", sans-serif';
          const tw = ctx.measureText(tagText).width;
          const boxW = tw + 16;
          const boxH = 22;
          const boxX = Math.max(6, Math.min(w - boxW - 6, px - boxW / 2));
          const boxY = Math.max(4, tagY - boxH / 2);

          // Leader line
          ctx.strokeStyle = "rgba(229, 196, 127, 0.85)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px, py - dotR);
          ctx.lineTo(px, boxY + boxH);
          ctx.stroke();

          // Rounded pill badge
          ctx.fillStyle = "rgba(11, 44, 36, 0.94)";
          ctx.strokeStyle = "rgba(229, 196, 127, 0.85)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxW, boxH, 999);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#f4efe4";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(tagText, boxX + boxW / 2, boxY + boxH / 2 + 0.5);
        }

        ctx.restore();
      }

      ctx.restore();
    };

    const normalizeLon = (deg) => {
      let d = deg;
      while (d > 180) d -= 360;
      while (d < -180) d += 360;
      return d;
    };

    let rafId = null;
    let lastTs = 0;

    const tick = (ts) => {
      if (state.paused) {
        rafId = null;
        return;
      }
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;

      const reduced = Boolean(window.MatleekMotion?.prefersReduced?.());

      if (!reduced) {
        state.pulse = (state.pulse + dt * 0.55) % 1;
        state.cloudOffset = (state.cloudOffset + dt * 2.4) % 360;

        if (state.flyTarget) {
          const dLon = normalizeLon(state.flyTarget.lon - state.lon);
          const dLat = state.flyTarget.lat - state.lat;
          state.lon = normalizeLon(state.lon + dLon * Math.min(1, dt * 7.5));
          state.lat += dLat * Math.min(1, dt * 7.5);
          if (Math.abs(dLon) < 0.15 && Math.abs(dLat) < 0.15) {
            state.lon = state.flyTarget.lon;
            state.lat = state.flyTarget.lat;
            state.flyTarget = null;
          }
        } else if (!state.dragging) {
          if (Math.abs(state.velLon) > 0.02 || Math.abs(state.velLat) > 0.02) {
            state.lon = normalizeLon(state.lon + state.velLon * dt * 60);
            state.lat = Math.max(-68, Math.min(68, state.lat + state.velLat * dt * 60));
            state.velLon *= Math.pow(0.92, dt * 60);
            state.velLat *= Math.pow(0.92, dt * 60);
          } else if (cfg.autoSpinSpeed !== 0) {
            state.lon = normalizeLon(state.lon + cfg.autoSpinSpeed * dt * 60);
          }
        }
      } else {
        state.pulse = 0.28;
        if (state.flyTarget) {
          state.lon = state.flyTarget.lon;
          state.lat = state.flyTarget.lat;
          state.flyTarget = null;
        }
      }

      if (cfg.onRotate) {
        cfg.onRotate({
          lon: state.lon,
          lat: state.lat,
          nearRiyadh: Math.abs(normalizeLon(state.lon - RIYADH.lon)) < 14 && Math.abs(state.lat - RIYADH.lat) < 14,
        });
      }

      draw(ts);

      if (!reduced || state.dragging) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const start = () => {
      state.paused = false;
      lastTs = 0;
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    const stop = () => {
      state.paused = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const flyToRiyadh = (instant = false) => {
      state.velLon = 0;
      state.velLat = 0;
      if (instant || window.MatleekMotion?.prefersReduced?.()) {
        state.flyTarget = null;
        state.lon = RIYADH.lon;
        state.lat = RIYADH.lat;
        draw(performance.now());
        if (cfg.onRotate) cfg.onRotate({ lon: state.lon, lat: state.lat, nearRiyadh: true });
      } else {
        state.flyTarget = { lon: RIYADH.lon, lat: RIYADH.lat };
        start();
      }
    };

    // Interactive pointer drag (full longitude + latitude + smooth momentum inertia)
    if (cfg.interactive) {
      let lastX = 0;
      let lastY = 0;
      canvas.addEventListener("pointerdown", (e) => {
        state.flyTarget = null;
        state.dragging = true;
        state.velLon = 0;
        state.velLat = 0;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.setPointerCapture?.(e.pointerId);
        start();
      });
      canvas.addEventListener("pointermove", (e) => {
        if (!state.dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        const sens = 110 / cfg.size;
        const dLon = -dx * sens;
        const dLat = dy * sens;
        state.lon = normalizeLon(state.lon + dLon);
        state.lat = Math.max(-68, Math.min(68, state.lat + dLat));
        state.velLon = dLon;
        state.velLat = dLat;
        draw(performance.now());
      });
      const endDrag = () => {
        state.dragging = false;
      };
      canvas.addEventListener("pointerup", endDrag);
      canvas.addEventListener("pointercancel", endDrag);
    }

    // Initial draw
    draw(performance.now());
    if (!window.MatleekMotion?.prefersReduced?.() && !options.startPaused) {
      start();
    }

    return { start, stop, flyToRiyadh, resize, setView: (lon, lat) => { state.lon = normalizeLon(lon); state.lat = Math.max(-68, Math.min(68, lat)); draw(performance.now()); } };
  }

  window.MatleekEarth = { createEarthGlobe, RIYADH };
})();
