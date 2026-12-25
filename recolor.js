/**
 * Realistic Fabric & Dress Recoloring Engine
 * Uses perceptual OKLab color space with proportional highlight/shadow preservation
 * and sRGB gamut mapping to maintain realistic folds, texture, and lighting.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RecolorEngine = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function smoothstep(edge0, edge1, x) {
    if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function srgbToLinear(c) {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function linearToSrgb(v) {
    const clamped = clamp(v, 0, 1);
    const s = clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
    return Math.round(clamp(s * 255, 0, 255));
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) * 0.5;
    let h = 0, s = 0;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h *= 60;
    }
    return [h, s, l];
  }

  function rgbToOklab(r, g, b) {
    const lr = srgbToLinear(r);
    const lg = srgbToLinear(g);
    const lb = srgbToLinear(b);

    const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    ];
  }

  function oklabToLinearRgb(L, a, b) {
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    return [
      +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    ];
  }

  function inGamut(lr, lg, lb) {
    return lr >= -0.0005 && lr <= 1.0005 &&
           lg >= -0.0005 && lg <= 1.0005 &&
           lb >= -0.0005 && lb <= 1.0005;
  }

  function oklabToRgbGamutSafe(L, a, b) {
    L = clamp(L, 0, 1);
    let [lr, lg, lb] = oklabToLinearRgb(L, a, b);
    if (!inGamut(lr, lg, lb)) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 8; i++) {
        const mid = (lo + hi) * 0.5;
        const [tr, tg, tb] = oklabToLinearRgb(L, a * mid, b * mid);
        if (inGamut(tr, tg, tb)) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      [lr, lg, lb] = oklabToLinearRgb(L, a * lo, b * lo);
    }
    return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)];
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
      return [
        parseInt(clean[0] + clean[0], 16),
        parseInt(clean[1] + clean[1], 16),
        parseInt(clean[2] + clean[2], 16)
      ];
    }
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0
    ];
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  }

  /**
   * Sample average color in a small radius around (x, y) to avoid single-pixel noise.
   */
  function sampleRegionColor(imageData, x, y, radius) {
    const { width, height, data } = imageData;
    const rad = Math.max(0, radius || 2);
    let rSum = 0, gSum = 0, bSum = 0, count = 0;

    const x0 = Math.max(0, Math.floor(x - rad));
    const x1 = Math.min(width - 1, Math.floor(x + rad));
    const y0 = Math.max(0, Math.floor(y - rad));
    const y1 = Math.min(height - 1, Math.floor(y + rad));

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const idx = (py * width + px) * 4;
        if (data[idx + 3] < 10) continue;
        rSum += data[idx];
        gSum += data[idx + 1];
        bSum += data[idx + 2];
        count++;
      }
    }

    if (count === 0) return [128, 128, 128];
    return [
      Math.round(rSum / count),
      Math.round(gSum / count),
      Math.round(bSum / count)
    ];
  }

  /**
   * Compute color match weight [0..1] for a pixel against a source color.
   */
  function computeMatchWeight(r, g, b, srcHsl, srcLab, opts) {
    const [h, s, l] = rgbToHsl(r, g, b);
    const [L, a, ob] = rgbToOklab(r, g, b);

    const [srcH, srcS, srcL_hsl] = srcHsl;
    const [srcL, srcA, srcB] = srcLab;

    // Circular hue difference normalized to [0..1] (0 = same, 1 = 180 deg)
    let dh = Math.abs(h - srcH);
    if (dh > 180) dh = 360 - dh;
    dh /= 180;

    // When saturation is very low (gray/white/black), hue is unstable; rely more on chroma/lightness
    const satFactor = Math.min(s, srcS);
    const effectiveHueDiff = dh * smoothstep(0.03, 0.22, satFactor);

    const ds = Math.abs(s - srcS);
    const dl = Math.abs(L - srcL);

    // OKLab chroma distance helps distinguish neutrals from colors accurately
    const dChroma = Math.hypot(a - srcA, ob - srcB);

    const hueTol = Math.max(0.02, opts.hueTolerance);
    const satTol = Math.max(0.05, opts.satTolerance);
    const lightTol = Math.max(0.08, opts.lightTolerance);
    const feather = Math.max(0.02, opts.softness);

    const hueScore = 1 - smoothstep(hueTol, hueTol + feather * 0.25, effectiveHueDiff);
    const satScore = 1 - smoothstep(satTol, satTol + feather, ds);
    const lightScore = 1 - smoothstep(lightTol, lightTol + feather, dl);
    const chromaScore = 1 - smoothstep(satTol * 0.35 + 0.03, satTol * 0.35 + 0.03 + feather * 0.25, dChroma);

    // Combine hue + chroma + lightness + saturation
    const colorMatch = Math.min(hueScore, satScore, chromaScore);
    return clamp(colorMatch * lightScore, 0, 1);
  }

  /**
   * Apply realistic fabric recoloring to an ImageData buffer.
   *
   * @param {ImageData} srcImageData - Original unmodified pixels
   * @param {ImageData} dstImageData - Output buffer (same dimensions)
   * @param {Object} params
   * @param {number[]} params.sourceRgb - [r, g, b] of sampled dress color
   * @param {number[]} params.targetRgb - [r, g, b] of desired new color
   * @param {number} params.hueTolerance - 0.02..0.6
   * @param {number} params.satTolerance - 0.05..0.8
   * @param {number} params.lightTolerance - 0.1..0.95
   * @param {number} params.softness - 0.02..0.5
   * @param {number} params.intensity - 0..1 (blend strength)
   * @param {number} params.shadingPreservation - 0..1.5 (contrast of folds)
   * @param {number} params.highlightPreservation - 0..1 (keep white specular highlights)
   * @param {Uint8Array|null} params.mask - Optional per-pixel mask (0..255)
   * @param {boolean} params.showMask - If true, overlays selection mask in magenta
   */
  function recolorImageData(srcImageData, dstImageData, params) {
    const src = srcImageData.data;
    const dst = dstImageData.data;
    const len = src.length;

    const srcRgb = params.sourceRgb;
    const dstRgb = params.targetRgb;

    const srcHsl = rgbToHsl(srcRgb[0], srcRgb[1], srcRgb[2]);
    const srcLab = rgbToOklab(srcRgb[0], srcRgb[1], srcRgb[2]);
    const dstLab = rgbToOklab(dstRgb[0], dstRgb[1], dstRgb[2]);

    const [srcL] = srcLab;
    const [dstL, dstA, dstB] = dstLab;

    const intensity = clamp(params.intensity ?? 1, 0, 1);
    const shading = clamp(params.shadingPreservation ?? 1, 0.2, 1.6);
    const highlightKeep = clamp(params.highlightPreservation ?? 0.65, 0, 1);
    const mask = params.mask || null;
    const showMask = Boolean(params.showMask);

    const opts = {
      hueTolerance: params.hueTolerance ?? 0.14,
      satTolerance: params.satTolerance ?? 0.35,
      lightTolerance: params.lightTolerance ?? 0.55,
      softness: params.softness ?? 0.18
    };

    const safeSrcL = Math.max(0.06, srcL);
    const safeInvSrcL = Math.max(0.06, 1 - srcL);

    for (let i = 0, p = 0; i < len; i += 4, p++) {
      const r = src[i];
      const g = src[i + 1];
      const b = src[i + 2];
      const alpha = src[i + 3];

      if (alpha === 0) {
        dst[i] = r;
        dst[i + 1] = g;
        dst[i + 2] = b;
        dst[i + 3] = 0;
        continue;
      }

      const maskWeight = mask ? mask[p] / 255 : 1;
      if (maskWeight <= 0.001) {
        dst[i] = r;
        dst[i + 1] = g;
        dst[i + 2] = b;
        dst[i + 3] = alpha;
        continue;
      }

      const colorWeight = computeMatchWeight(r, g, b, srcHsl, srcLab, opts);
      const w = colorWeight * maskWeight;

      if (showMask) {
        const overlay = w * 0.65;
        dst[i] = Math.round(r * (1 - overlay) + 236 * overlay);
        dst[i + 1] = Math.round(g * (1 - overlay) + 72 * overlay);
        dst[i + 2] = Math.round(b * (1 - overlay) + 153 * overlay);
        dst[i + 3] = alpha;
        continue;
      }

      if (w <= 0.002 || intensity <= 0.001) {
        dst[i] = r;
        dst[i + 1] = g;
        dst[i + 2] = b;
        dst[i + 3] = alpha;
        continue;
      }

      const [pixL] = rgbToOklab(r, g, b);

      // Proportional lightness mapping preserves shadows & highlights naturally
      let mappedL;
      if (pixL >= srcL) {
        const t = (pixL - srcL) / safeInvSrcL;
        mappedL = dstL + (1 - dstL) * Math.pow(t, 1 / shading);
      } else {
        const t = pixL / safeSrcL;
        mappedL = dstL * Math.pow(t, shading);
      }

      // Blend slightly toward original lightness if shading is high or target is extreme
      const newL = clamp(mappedL, 0, 1);

      // Specular highlight & deep shadow chroma roll-off for photorealistic fabric
      const highlightFactor = 1 - highlightKeep * smoothstep(0.80, 0.99, newL);
      const shadowFactor = smoothstep(0.02, 0.18, newL);
      const chromaScale = highlightFactor * shadowFactor;

      const [nr, ng, nb] = oklabToRgbGamutSafe(
        newL,
        dstA * chromaScale,
        dstB * chromaScale
      );

      const finalW = w * intensity;
      dst[i] = Math.round(r + (nr - r) * finalW);
      dst[i + 1] = Math.round(g + (ng - g) * finalW);
      dst[i + 2] = Math.round(b + (nb - b) * finalW);
      dst[i + 3] = alpha;
    }
  }

  return {
    rgbToHsl,
    rgbToOklab,
    oklabToRgbGamutSafe,
    hexToRgb,
    rgbToHex,
    sampleRegionColor,
    computeMatchWeight,
    recolorImageData
  };
}));
