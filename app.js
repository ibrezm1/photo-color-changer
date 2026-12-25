(function () {
  'use strict';

  const PRESET_COLORS = [
    { name: 'Emerald', hex: '#1E6B52' },
    { name: 'Royal Navy', hex: '#1D3557' },
    { name: 'Burgundy', hex: '#6D1D3A' },
    { name: 'Blush Rose', hex: '#D47A92' },
    { name: 'Champagne', hex: '#C8B08A' },
    { name: 'Lavender', hex: '#8A79B8' },
    { name: 'Terracotta', hex: '#B84A32' },
    { name: 'Cobalt', hex: '#2454B5' },
    { name: 'Sage', hex: '#6F8E79' },
    { name: 'Mustard', hex: '#C7922B' },
    { name: 'Plum', hex: '#4B2848' },
    { name: 'Charcoal', hex: '#2D3138' }
  ];

  const mainCanvas = document.getElementById('mainCanvas');
  const ctx = mainCanvas.getContext('2d', { willReadFrequently: true });
  const offscreenCanvas = document.createElement('canvas');
  const offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true });

  const fileInput = document.getElementById('fileInput');
  const sampleSelect = document.getElementById('sampleSelect');
  const resetBtn = document.getElementById('resetBtn');
  const downloadBtn = document.getElementById('downloadBtn');
  const dropZone = document.getElementById('dropZone');
  const dropOverlay = document.getElementById('dropOverlay');
  const canvasFrame = document.getElementById('canvasFrame');

  const toolBtns = document.querySelectorAll('.tool-btn');
  const brushControls = document.getElementById('brushControls');
  const brushSizeInput = document.getElementById('brushSize');
  const brushSizeVal = document.getElementById('brushSizeVal');
  const clearMaskBtn = document.getElementById('clearMaskBtn');

  const showMaskToggle = document.getElementById('showMaskToggle');
  const splitToggle = document.getElementById('splitToggle');
  const splitDivider = document.getElementById('splitDivider');
  const holdOriginalBtn = document.getElementById('holdOriginalBtn');
  const bakeBtn = document.getElementById('bakeBtn');

  const sourceSwatch = document.getElementById('sourceSwatch');
  const sourceHex = document.getElementById('sourceHex');
  const targetColorPicker = document.getElementById('targetColorPicker');
  const targetHexInput = document.getElementById('targetHexInput');
  const swatchesGrid = document.getElementById('swatchesGrid');

  const hueTolInput = document.getElementById('hueTol');
  const satTolInput = document.getElementById('satTol');
  const lightTolInput = document.getElementById('lightTol');
  const softnessInput = document.getElementById('softness');
  const intensityInput = document.getElementById('intensity');
  const shadingInput = document.getElementById('shading');
  const highlightsInput = document.getElementById('highlights');

  const hueTolVal = document.getElementById('hueTolVal');
  const satTolVal = document.getElementById('satTolVal');
  const lightTolVal = document.getElementById('lightTolVal');
  const softnessVal = document.getElementById('softnessVal');
  const intensityVal = document.getElementById('intensityVal');
  const shadingVal = document.getElementById('shadingVal');
  const highlightsVal = document.getElementById('highlightsVal');

  const statusText = document.getElementById('statusText');
  const imageMeta = document.getElementById('imageMeta');

  const state = {
    originalImageData: null, // Untouched uploaded/demo image
    baseImageData: null,     // Current working base (updated on "Apply & Next")
    outputImageData: null,   // Recolored result
    mask: null,              // Uint8Array(width * height) or null
    tool: 'eyedropper',      // 'eyedropper' | 'include' | 'exclude'
    brushSize: 34,
    isDrawing: false,
    lastBrushPos: null,
    holdingOriginal: false,
    splitEnabled: false,
    splitRatio: 0.5,
    draggingSplit: false,
    sourceRgb: [200, 62, 91],
    targetRgb: [30, 107, 82],
    renderQueued: false
  };

  function buildSwatches() {
    swatchesGrid.innerHTML = '';
    PRESET_COLORS.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.style.backgroundColor = preset.hex;
      btn.title = `${preset.name} (${preset.hex})`;
      btn.dataset.hex = preset.hex.toUpperCase();
      btn.addEventListener('click', () => setTargetHex(preset.hex));
      swatchesGrid.appendChild(btn);
    });
    syncTargetColorUI();
  }

  function syncTargetColorUI() {
    const hex = RecolorEngine.rgbToHex(...state.targetRgb).toUpperCase();
    targetColorPicker.value = hex;
    targetHexInput.value = hex;
    document.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.hex === hex);
    });
  }

  function syncSourceColorUI() {
    const hex = RecolorEngine.rgbToHex(...state.sourceRgb).toUpperCase();
    sourceSwatch.style.backgroundColor = hex;
    sourceHex.textContent = hex;
  }

  function setTargetHex(hex) {
    if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return;
    state.targetRgb = RecolorEngine.hexToRgb(hex);
    syncTargetColorUI();
    scheduleRender();
  }

  function updateSliderLabels() {
    hueTolVal.textContent = `${hueTolInput.value}%`;
    satTolVal.textContent = `${satTolInput.value}%`;
    lightTolVal.textContent = `${lightTolInput.value}%`;
    softnessVal.textContent = `${softnessInput.value}%`;
    intensityVal.textContent = `${intensityInput.value}%`;
    shadingVal.textContent = (Number(shadingInput.value) / 100).toFixed(2);
    highlightsVal.textContent = `${highlightsInput.value}%`;
    brushSizeVal.textContent = `${brushSizeInput.value}px`;
  }

  const SAMPLE_THEMES = {
    evening: {
      label: 'Evening Dress',
      stops: ['#d94868', '#c43252', '#9d203d', '#75152c'],
      sampleRgb: [200, 54, 84],
      skirtBottom: 765,
      skirtSpread: 0.30
    },
    cocktail: {
      label: 'Silk Cocktail Dress',
      stops: ['#3b72d9', '#2957b8', '#1c3e8f', '#122863'],
      sampleRgb: [46, 94, 192],
      skirtBottom: 610,
      skirtSpread: 0.22
    },
    sundress: {
      label: 'Summer Sundress',
      stops: ['#f2cf66', '#e0b743', '#c49625', '#9c7114'],
      sampleRgb: [224, 183, 67],
      skirtBottom: 690,
      skirtSpread: 0.33
    },
    blazer: {
      label: 'Tailored Blazer',
      stops: ['#7da188', '#62856d', '#496953', '#344d3c'],
      sampleRgb: [98, 133, 109],
      skirtBottom: 520,
      skirtSpread: 0.17
    }
  };

  /**
   * Generate a realistic studio demo outfit on canvas with folds & silk highlights
   * so the app works immediately without requiring an external image.
   */
  function createDemoDressImage(presetKey) {
    const theme = SAMPLE_THEMES[presetKey] || SAMPLE_THEMES.evening;
    const w = 680;
    const h = 840;
    offscreenCanvas.width = w;
    offscreenCanvas.height = h;
    const c = offscreenCtx;

    // Studio backdrop
    const bgGrad = c.createRadialGradient(w * 0.5, h * 0.35, 40, w * 0.5, h * 0.5, w * 0.85);
    bgGrad.addColorStop(0, '#e5e0da');
    bgGrad.addColorStop(0.65, '#c8c0b8');
    bgGrad.addColorStop(1, '#9e958d');
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, w, h);

    // Subtle studio floor shadow
    const floorGrad = c.createRadialGradient(w * 0.5, h * 0.91, 10, w * 0.5, h * 0.91, 210);
    floorGrad.addColorStop(0, 'rgba(35, 28, 25, 0.35)');
    floorGrad.addColorStop(1, 'rgba(35, 28, 25, 0)');
    c.fillStyle = floorGrad;
    c.fillRect(100, h * 0.82, w - 200, 140);

    // Neck & shoulders (skin tone - tests that skin is NOT recolored!)
    const skinGrad = c.createLinearGradient(w * 0.42, 80, w * 0.58, 230);
    skinGrad.addColorStop(0, '#f0c5a8');
    skinGrad.addColorStop(0.55, '#e2ae8c');
    skinGrad.addColorStop(1, '#c99170');
    c.fillStyle = skinGrad;

    // Neck
    c.beginPath();
    c.roundRect(w * 0.46, 105, w * 0.08, 85, 16);
    c.fill();

    // Shoulders & arms
    c.beginPath();
    c.moveTo(w * 0.36, 195);
    c.quadraticCurveTo(w * 0.5, 165, w * 0.64, 195);
    c.quadraticCurveTo(w * 0.68, 220, w * 0.69, 360);
    c.lineTo(w * 0.64, 365);
    c.lineTo(w * 0.62, 235);
    c.lineTo(w * 0.38, 235);
    c.lineTo(w * 0.36, 365);
    c.lineTo(w * 0.31, 360);
    c.quadraticCurveTo(w * 0.32, 220, w * 0.36, 195);
    c.closePath();
    c.fill();

    // Outfit silhouette
    const leftEdge = w * (0.5 - theme.skirtSpread);
    const rightEdge = w * (0.5 + theme.skirtSpread);
    const bottomY = theme.skirtBottom;

    c.save();
    c.beginPath();
    c.moveTo(w * 0.39, 192);
    c.quadraticCurveTo(w * 0.5, 225, w * 0.61, 192);
    c.lineTo(w * 0.60, 315);
    c.quadraticCurveTo(w * 0.58, 345, w * 0.58, 358);
    c.bezierCurveTo(w * 0.66, 430, rightEdge, bottomY - 120, rightEdge, bottomY);
    c.quadraticCurveTo(w * 0.5, bottomY + 26, leftEdge, bottomY);
    c.bezierCurveTo(leftEdge, bottomY - 120, w * 0.34, 430, w * 0.42, 358);
    c.quadraticCurveTo(w * 0.42, 345, w * 0.40, 315);
    c.closePath();
    c.clip();

    // Base fabric gradient
    const baseDress = c.createLinearGradient(w * 0.22, 190, w * 0.78, bottomY);
    baseDress.addColorStop(0, theme.stops[0]);
    baseDress.addColorStop(0.35, theme.stops[1]);
    baseDress.addColorStop(0.75, theme.stops[2]);
    baseDress.addColorStop(1, theme.stops[3]);
    c.fillStyle = baseDress;
    c.fillRect(0, 180, w, bottomY - 150);

    // Realistic vertical fabric folds (alternating shadows and highlights)
    const folds = [
      { x: 0.28, w: 0.08, dark: 0.35, light: 0.12 },
      { x: 0.37, w: 0.07, dark: 0.28, light: 0.22 },
      { x: 0.46, w: 0.09, dark: 0.18, light: 0.34 },
      { x: 0.56, w: 0.08, dark: 0.30, light: 0.20 },
      { x: 0.66, w: 0.09, dark: 0.42, light: 0.10 }
    ];

    folds.forEach((f) => {
      const fx = w * f.x;
      const fw = w * f.w;
      const foldGrad = c.createLinearGradient(fx - fw, 350, fx + fw, 350);
      foldGrad.addColorStop(0, `rgba(15, 10, 14, ${f.dark})`);
      foldGrad.addColorStop(0.45, `rgba(255, 250, 245, ${f.light})`);
      foldGrad.addColorStop(1, `rgba(15, 10, 14, ${f.dark * 0.85})`);
      c.fillStyle = foldGrad;
      c.beginPath();
      c.moveTo(w * (0.42 + (f.x - 0.25) * 0.34), 350);
      c.lineTo(fx + fw * 1.15, bottomY + 30);
      c.lineTo(fx - fw * 1.15, bottomY + 30);
      c.closePath();
      c.fill();
    });

    // Bodice shading & highlight
    const bodiceLight = c.createRadialGradient(w * 0.47, 255, 12, w * 0.5, 275, 130);
    bodiceLight.addColorStop(0, 'rgba(255, 250, 245, 0.32)');
    bodiceLight.addColorStop(0.6, 'rgba(255, 250, 245, 0.05)');
    bodiceLight.addColorStop(1, 'rgba(15, 10, 14, 0.35)');
    c.fillStyle = bodiceLight;
    c.fillRect(w * 0.35, 185, w * 0.3, 180);

    // Waist sash / seam shadow
    const waistGrad = c.createLinearGradient(0, 342, 0, 368);
    waistGrad.addColorStop(0, 'rgba(15, 10, 14, 0.35)');
    waistGrad.addColorStop(0.5, 'rgba(255, 250, 245, 0.14)');
    waistGrad.addColorStop(1, 'rgba(15, 10, 14, 0.3)');
    c.fillStyle = waistGrad;
    c.fillRect(w * 0.36, 342, w * 0.28, 26);

    c.restore();

    const imgData = c.getImageData(0, 0, w, h);
    loadImageData(imgData, `${theme.label} (680 × 840)`, theme.sampleRgb);
  }

  function loadImageData(imgData, label, defaultSourceRgb) {
    mainCanvas.width = imgData.width;
    mainCanvas.height = imgData.height;
    offscreenCanvas.width = imgData.width;
    offscreenCanvas.height = imgData.height;

    state.originalImageData = new ImageData(
      new Uint8ClampedArray(imgData.data),
      imgData.width,
      imgData.height
    );
    state.baseImageData = new ImageData(
      new Uint8ClampedArray(imgData.data),
      imgData.width,
      imgData.height
    );
    state.outputImageData = new ImageData(imgData.width, imgData.height);
    state.mask = null;

    if (defaultSourceRgb) {
      state.sourceRgb = defaultSourceRgb;
    } else {
      // Sample center of image as initial guess
      state.sourceRgb = RecolorEngine.sampleRegionColor(
        state.baseImageData,
        Math.floor(imgData.width * 0.5),
        Math.floor(imgData.height * 0.55),
        4
      );
    }

    syncSourceColorUI();
    imageMeta.textContent = label;
    statusText.textContent = 'Click anywhere on the dress with Eyedropper to pick its exact color.';
    renderNow();
  }

  function loadImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        offscreenCanvas.width = w;
        offscreenCanvas.height = h;
        offscreenCtx.clearRect(0, 0, w, h);
        offscreenCtx.drawImage(img, 0, 0, w, h);
        const imgData = offscreenCtx.getImageData(0, 0, w, h);
        loadImageData(imgData, `${file.name} (${w} × ${h})`);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function scheduleRender() {
    if (state.renderQueued) return;
    state.renderQueued = true;
    requestAnimationFrame(() => {
      state.renderQueued = false;
      renderNow();
    });
  }

  function renderNow() {
    if (!state.baseImageData) return;

    if (state.holdingOriginal) {
      ctx.putImageData(state.baseImageData, 0, 0);
      return;
    }

    RecolorEngine.recolorImageData(state.baseImageData, state.outputImageData, {
      sourceRgb: state.sourceRgb,
      targetRgb: state.targetRgb,
      hueTolerance: Number(hueTolInput.value) / 100,
      satTolerance: Number(satTolInput.value) / 100,
      lightTolerance: Number(lightTolInput.value) / 100,
      softness: Number(softnessInput.value) / 100,
      intensity: Number(intensityInput.value) / 100,
      shadingPreservation: Number(shadingInput.value) / 100,
      highlightPreservation: Number(highlightsInput.value) / 100,
      mask: state.mask,
      showMask: showMaskToggle.checked
    });

    if (state.splitEnabled && !showMaskToggle.checked) {
      const splitX = Math.round(mainCanvas.width * state.splitRatio);
      ctx.putImageData(state.outputImageData, 0, 0);
      offscreenCtx.putImageData(state.baseImageData, 0, 0);
      if (splitX > 0) {
        ctx.drawImage(
          offscreenCanvas,
          0, 0, splitX, mainCanvas.height,
          0, 0, splitX, mainCanvas.height
        );
      }
      splitDivider.style.left = `${state.splitRatio * 100}%`;
    } else {
      ctx.putImageData(state.outputImageData, 0, 0);
    }
  }

  function getCanvasCoords(clientX, clientY) {
    const rect = mainCanvas.getBoundingClientRect();
    const scaleX = mainCanvas.width / rect.width;
    const scaleY = mainCanvas.height / rect.height;
    return {
      x: Math.max(0, Math.min(mainCanvas.width - 1, (clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(mainCanvas.height - 1, (clientY - rect.top) * scaleY))
    };
  }

  function ensureMaskInitialized(fillValue) {
    if (state.mask) return;
    state.mask = new Uint8Array(mainCanvas.width * mainCanvas.height);
    state.mask.fill(fillValue);
  }

  function paintMaskAt(x, y, mode) {
    const w = mainCanvas.width;
    const h = mainCanvas.height;
    // If painting 'include' on an unmasked image, start from empty mask so user isolates the dress
    // If painting 'exclude', start from full mask so user protects skin/background
    ensureMaskInitialized(mode === 'include' ? 0 : 255);

    const rect = mainCanvas.getBoundingClientRect();
    const scale = mainCanvas.width / rect.width;
    const radius = Math.max(2, (state.brushSize * 0.5) * scale);
    const targetVal = mode === 'include' ? 255 : 0;

    const x0 = Math.max(0, Math.floor(x - radius));
    const x1 = Math.min(w - 1, Math.ceil(x + radius));
    const y0 = Math.max(0, Math.floor(y - radius));
    const y1 = Math.min(h - 1, Math.ceil(y + radius));

    for (let py = y0; py <= y1; py++) {
      const dy = py - y;
      for (let px = x0; px <= x1; px++) {
        const dx = px - x;
        const dist = Math.hypot(dx, dy);
        if (dist > radius) continue;
        // Soft brush falloff near edge
        const t = dist / radius;
        const strength = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
        const idx = py * w + px;
        const cur = state.mask[idx];
        state.mask[idx] = Math.round(cur + (targetVal - cur) * strength);
      }
    }
  }

  function paintBrushStroke(from, to, mode) {
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const step = Math.max(2, state.brushSize * 0.25);
    const steps = Math.max(1, Math.ceil(dist / step));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      paintMaskAt(
        from.x + (to.x - from.x) * t,
        from.y + (to.y - from.y) * t,
        mode
      );
    }
    scheduleRender();
  }

  function handleCanvasPointerDown(e) {
    if (!state.baseImageData) return;
    const pos = getCanvasCoords(e.clientX, e.clientY);

    if (state.tool === 'eyedropper') {
      state.isDrawing = true;
      sampleAt(pos.x, pos.y);
    } else {
      state.isDrawing = true;
      state.lastBrushPos = pos;
      paintMaskAt(pos.x, pos.y, state.tool);
      scheduleRender();
    }
  }

  function handleCanvasPointerMove(e) {
    if (!state.isDrawing) return;
    const pos = getCanvasCoords(e.clientX, e.clientY);
    if (state.tool === 'eyedropper') {
      sampleAt(pos.x, pos.y);
    } else if (state.lastBrushPos) {
      paintBrushStroke(state.lastBrushPos, pos, state.tool);
      state.lastBrushPos = pos;
    }
  }

  function handleCanvasPointerUp() {
    state.isDrawing = false;
    state.lastBrushPos = null;
  }

  function sampleAt(x, y) {
    const rgb = RecolorEngine.sampleRegionColor(state.baseImageData, x, y, 3);
    state.sourceRgb = rgb;
    syncSourceColorUI();
    statusText.textContent = `Sampled color ${RecolorEngine.rgbToHex(...rgb).toUpperCase()} at (${Math.round(x)}, ${Math.round(y)})`;
    scheduleRender();
  }

  // Tool switching
  toolBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      toolBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.tool = btn.dataset.tool;
      brushControls.hidden = state.tool === 'eyedropper';
      mainCanvas.style.cursor = state.tool === 'eyedropper' ? 'crosshair' : 'cell';
      if (state.tool === 'include') {
        statusText.textContent = 'Paint over the dress to restrict recoloring to that region.';
      } else if (state.tool === 'exclude') {
        statusText.textContent = 'Paint over skin, hair, or background to protect it from recoloring.';
      } else {
        statusText.textContent = 'Click anywhere on the dress to sample its color.';
      }
    });
  });

  brushSizeInput.addEventListener('input', () => {
    state.brushSize = Number(brushSizeInput.value);
    updateSliderLabels();
  });

  clearMaskBtn.addEventListener('click', () => {
    state.mask = null;
    statusText.textContent = 'Brush mask cleared.';
    scheduleRender();
  });

  // Canvas pointer events
  mainCanvas.addEventListener('pointerdown', handleCanvasPointerDown);
  window.addEventListener('pointermove', handleCanvasPointerMove);
  window.addEventListener('pointerup', handleCanvasPointerUp);

  // Split compare divider
  splitToggle.addEventListener('change', () => {
    state.splitEnabled = splitToggle.checked;
    splitDivider.hidden = !state.splitEnabled;
    scheduleRender();
  });

  splitDivider.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    state.draggingSplit = true;
  });

  window.addEventListener('pointermove', (e) => {
    if (!state.draggingSplit) return;
    const rect = canvasFrame.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    state.splitRatio = Math.max(0.02, Math.min(0.98, ratio));
    scheduleRender();
  });

  window.addEventListener('pointerup', () => {
    state.draggingSplit = false;
  });

  // Hold original
  const startHold = () => {
    state.holdingOriginal = true;
    renderNow();
  };
  const endHold = () => {
    if (!state.holdingOriginal) return;
    state.holdingOriginal = false;
    renderNow();
  };
  holdOriginalBtn.addEventListener('pointerdown', startHold);
  window.addEventListener('pointerup', endHold);
  holdOriginalBtn.addEventListener('pointerleave', endHold);

  // Apply & Next Color (bake current edit into baseImageData)
  bakeBtn.addEventListener('click', () => {
    if (!state.outputImageData) return;
    const wasShowMask = showMaskToggle.checked;
    showMaskToggle.checked = false;
    renderNow();
    state.baseImageData = new ImageData(
      new Uint8ClampedArray(state.outputImageData.data),
      state.outputImageData.width,
      state.outputImageData.height
    );
    state.mask = null;
    showMaskToggle.checked = wasShowMask;
    statusText.textContent = 'Color applied! Now click another item (belt, shoes, etc.) to recolor it.';
    renderNow();
  });

  // Reset
  resetBtn.addEventListener('click', () => {
    if (!state.originalImageData) return;
    state.baseImageData = new ImageData(
      new Uint8ClampedArray(state.originalImageData.data),
      state.originalImageData.width,
      state.originalImageData.height
    );
    state.mask = null;
    showMaskToggle.checked = false;
    hueTolInput.value = 10;
    satTolInput.value = 38;
    lightTolInput.value = 60;
    softnessInput.value = 20;
    intensityInput.value = 100;
    shadingInput.value = 100;
    highlightsInput.value = 65;
    updateSliderLabels();
    statusText.textContent = 'Reset to original photo.';
    scheduleRender();
  });

  // Download PNG
  downloadBtn.addEventListener('click', () => {
    if (!state.baseImageData) return;
    const wasMask = showMaskToggle.checked;
    showMaskToggle.checked = false;
    RecolorEngine.recolorImageData(state.baseImageData, state.outputImageData, {
      sourceRgb: state.sourceRgb,
      targetRgb: state.targetRgb,
      hueTolerance: Number(hueTolInput.value) / 100,
      satTolerance: Number(satTolInput.value) / 100,
      lightTolerance: Number(lightTolInput.value) / 100,
      softness: Number(softnessInput.value) / 100,
      intensity: Number(intensityInput.value) / 100,
      shadingPreservation: Number(shadingInput.value) / 100,
      highlightPreservation: Number(highlightsInput.value) / 100,
      mask: state.mask,
      showMask: false
    });
    offscreenCanvas.width = state.outputImageData.width;
    offscreenCanvas.height = state.outputImageData.height;
    offscreenCtx.putImageData(state.outputImageData, 0, 0);
    showMaskToggle.checked = wasMask;

    const link = document.createElement('a');
    link.download = 'chromadress-recolored.png';
    link.href = offscreenCanvas.toDataURL('image/png');
    link.click();
  });

  // Target color inputs
  targetColorPicker.addEventListener('input', () => setTargetHex(targetColorPicker.value));
  targetHexInput.addEventListener('input', () => {
    let val = targetHexInput.value.trim();
    if (!val.startsWith('#')) val = '#' + val;
    if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
      setTargetHex(val);
    }
  });

  // Sliders
  [
    hueTolInput,
    satTolInput,
    lightTolInput,
    softnessInput,
    intensityInput,
    shadingInput,
    highlightsInput,
    showMaskToggle
  ].forEach((el) => {
    el.addEventListener('input', () => {
      updateSliderLabels();
      scheduleRender();
    });
  });

  // File upload, drag & drop, clipboard paste
  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      loadImageFile(e.target.files[0]);
      fileInput.value = '';
    }
  });

  sampleSelect.addEventListener('change', () => {
    createDemoDressImage(sampleSelect.value);
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropOverlay.hidden = false;
  });
  dropZone.addEventListener('dragleave', (e) => {
    if (e.target === dropZone || e.target === dropOverlay) {
      dropOverlay.hidden = true;
    }
  });
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropOverlay.hidden = true;
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) loadImageFile(file);
  });

  window.addEventListener('paste', (e) => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        loadImageFile(item.getAsFile());
        break;
      }
    }
  });

  // Init
  buildSwatches();
  updateSliderLabels();
  createDemoDressImage();
})();
