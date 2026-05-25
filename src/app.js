import { parseGPX } from './gpxParser.js';
import { buildRouteSegments } from './routeModel.js';
import {
  parseGoal,
  parseTimeString,
  formatPace,
  formatClockTime,
  buildPlanForRoute,
  buildManualPlan,
  totalPlanDistance,
  totalPlanSeconds,
} from './pacePlanner.js';
import { GpsTracker } from './gpsTracker.js';

const gpxModeBtn = document.getElementById('gpxModeBtn');
const manualModeBtn = document.getElementById('manualModeBtn');
const gpxModePanel = document.getElementById('gpxMode');
const manualModePanel = document.getElementById('manualMode');
const gpxFileInput = document.getElementById('gpxFileInput');
const gpxSummary = document.getElementById('gpxSummary');
const manualDistanceInput = document.getElementById('manualDistance');
const manualSegmentsInput = document.getElementById('manualSegments');
const createManualPlanBtn = document.getElementById('createManualPlanBtn');
const manualPlanInputs = document.getElementById('manualPlanInputs');
const durationInput = document.getElementById('durationInput');
const paceInput = document.getElementById('paceInput');
const goalDurationInput = document.getElementById('goalDuration');
const goalPaceInput = document.getElementById('goalPace');
const toleranceInput = document.getElementById('toleranceSeconds');
const generatePlanBtn = document.getElementById('generatePlanBtn');
const startRunBtn = document.getElementById('startRunBtn');
const planPreview = document.getElementById('planPreview');
const setupPanel = document.getElementById('setupPanel');
const runPanel = document.getElementById('runPanel');
const runDistance = document.getElementById('runDistance');
const runTime = document.getElementById('runTime');
const runPace = document.getElementById('runPace');
const currentSegmentDisplay = document.getElementById('currentSegment');
const targetPaceDisplay = document.getElementById('targetPace');
const segmentStatus = document.getElementById('segmentStatus');
const finishRunBtn = document.getElementById('finishRunBtn');
const runHistory = document.getElementById('runHistory');
const runSummary = document.getElementById('runSummary');
const runHistoryList = document.getElementById('runHistoryList');

let currentMode = 'gpx';
let routeData = null;
let plan = null;
let gpsTracker = null;
let runInterval = null;
let runHistoryRecords = [];
let lastSegmentIndex = -1;
let segmentCrossings = [];

function setMode(mode) {
  currentMode = mode;
  const isGpx = mode === 'gpx';
  gpxModeBtn.classList.toggle('active', isGpx);
  manualModeBtn.classList.toggle('active', !isGpx);
  gpxModePanel.classList.toggle('hidden', !isGpx);
  manualModePanel.classList.toggle('hidden', isGpx);
  generatePlanBtn.classList.toggle('hidden', !isGpx);
  planPreview.classList.add('hidden');
  startRunBtn.disabled = true;
  startRunBtn.classList.add('disabled');
  plan = null;
}

function updateGoalFields() {
  const selected = document.querySelector('input[name="goalType"]:checked').value;
  durationInput.classList.toggle('hidden', selected !== 'duration');
  paceInput.classList.toggle('hidden', selected !== 'pace');
}

function showSummary(message, html = false) {
  gpxSummary.classList.remove('hidden');
  gpxSummary.innerHTML = html ? message : `<p>${message}</p>`;
}

function renderManualPlanInputs(distanceKm, segments) {
  manualPlanInputs.classList.remove('hidden');
  manualPlanInputs.innerHTML = '<h3>Ritmo por km</h3>';
  const list = document.createElement('ul');
  const baseSegmentKm = distanceKm / segments;

  for (let i = 0; i < segments; i++) {
    const segmentDistance = i === segments - 1 ? Number((distanceKm - baseSegmentKm * (segments - 1)).toFixed(2)) : Number(baseSegmentKm.toFixed(2));
    const item = document.createElement('li');
    item.innerHTML = `
      <div>Segmento ${i + 1} — ${segmentDistance.toFixed(2)} km</div>
      <input type="text" value="06:00" data-segment="${i}" placeholder="mm:ss" />
    `;
    list.appendChild(item);
  }
  manualPlanInputs.appendChild(list);
}

function renderPlanPreview(planData) {
  planPreview.classList.remove('hidden');
  const totalDistance = totalPlanDistance(planData);
  const totalSeconds = totalPlanSeconds(planData);
  let html = `
    <h3>Plan de ritmos</h3>
    <p>Distancia total: ${totalDistance.toFixed(2)} km</p>
    <p>Tiempo objetivo: ${formatClockTime(totalSeconds)}</p>
    <ul>
  `;
  let cumulative = 0;
  planData.forEach((segment, index) => {
    if (segment.distanceKm > 0) {
      cumulative += segment.distanceKm;
      html += `
        <li>
          <div>Km ${index + 1} — ${segment.distanceKm.toFixed(2)} km</div>
          <div>${formatPace(segment.targetPace)} / km</div>
        </li>
      `;
    }
  });
  html += '</ul>';
  planPreview.innerHTML = html;
}

function parseManualPaces() {
  const inputs = manualPlanInputs.querySelectorAll('input[type="text"]');
  const paces = [];
  for (const input of inputs) {
    const value = input.value.trim();
    const seconds = parseTimeString(value);
    if (!Number.isFinite(seconds) || seconds <= 0) {
      return null;
    }
    paces.push(seconds);
  }
  return paces;
}

function buildPlan() {
  const goalType = document.querySelector('input[name="goalType"]:checked').value;
  const goalValue = goalType === 'duration' ? goalDurationInput.value : goalPaceInput.value;

  if (currentMode === 'gpx') {
    if (!routeData) {
      alert('Carga primero un archivo GPX válido.');
      return;
    }
    const goal = parseGoal(goalType, goalValue, routeData.totalDistanceKm);
    if (!goal) {
      alert('Objetivo no válido. Usa formato mm:ss.');
      return;
    }
    const segments = buildRouteSegments(routeData.points);
    plan = buildPlanForRoute(segments, goal, goal.paceSeconds || 360);
    renderPlanPreview(plan);
    enableStart();
  } else {
    const distanceKm = Number(manualDistanceInput.value);
    const segmentCount = Number(manualSegmentsInput.value);
    if (!(distanceKm > 0) || !Number.isInteger(segmentCount) || segmentCount < 1) {
      alert('Introduce distancia y número de segmentos válidos.');
      return;
    }
    const paces = parseManualPaces();
    if (!paces || paces.length !== segmentCount) {
      alert('Introduce ritmos válidos para todos los segmentos en formato mm:ss.');
      return;
    }
    plan = buildManualPlan(segmentCount, distanceKm, paces);
    renderPlanPreview(plan);
    enableStart();
  }
}

function enableStart() {
  startRunBtn.disabled = false;
  startRunBtn.classList.remove('disabled');
}

function getSegmentIndex(distanceKm) {
  let accumulated = 0;
  for (let i = 0; i < plan.length; i++) {
    accumulated += plan[i].distanceKm;
    if (distanceKm <= accumulated) return i;
  }
  return plan.length - 1;
}

function updateRunPanel(state) {
  runDistance.textContent = `${state.totalDistanceKm.toFixed(2)} km`;
  runTime.textContent = formatClockTime(state.elapsedSeconds);
  runPace.textContent = state.currentPaceSeconds ? formatPace(state.currentPaceSeconds) : '--:--';

  const segmentIndex = getSegmentIndex(state.totalDistanceKm);
  const currentSegment = plan[segmentIndex];
  currentSegmentDisplay.textContent = `${segmentIndex + 1} / ${plan.length}`;
  targetPaceDisplay.textContent = formatPace(currentSegment.targetPace);
  // Detectar cruce de segmento (km)
  if (segmentIndex !== lastSegmentIndex) {
    if (lastSegmentIndex !== -1) {
      // Registrar cruce del segmento anterior
      const prevIndex = lastSegmentIndex;
      const prevPlan = plan[prevIndex];
      const crossingPace = state.currentPaceSeconds;
      const tolerance = Number(toleranceInput.value) || 10;
      const within = crossingPace && Math.abs(crossingPace - prevPlan.targetPace) <= tolerance;
      segmentCrossings.push({ index: prevIndex, crossingPace, within });
      renderRunHistory();
    }
    lastSegmentIndex = segmentIndex;
  }

  if (!state.currentPaceSeconds) {
    segmentStatus.textContent = 'Esperando GPS';
    segmentStatus.className = 'status-badge gray';
    return;
  }

  const tolerance = Number(toleranceInput.value) || 10;
  const diff = state.currentPaceSeconds - currentSegment.targetPace;
  const within = Math.abs(diff) <= tolerance;
  segmentStatus.textContent = within ? 'En objetivo' : 'Fuera de objetivo';
  segmentStatus.className = `status-badge ${within ? 'green' : 'red'}`;
}

function renderRunHistory() {
  if (!segmentCrossings.length) return;
  let html = '<h3>Historial por km</h3><ul>';
  for (const rec of segmentCrossings) {
    const label = `Km ${rec.index + 1}`;
    const pace = rec.crossingPace ? formatPace(rec.crossingPace) : '--:--';
    const badgeClass = rec.within ? 'green' : 'red';
    const statusText = rec.within ? 'En objetivo' : 'Fuera';
    html += `\n      <li>\n        <div>${label} — ${pace}</div>\n        <div class="status-badge ${badgeClass}">${statusText}</div>\n      </li>`;
  }
  html += '</ul>';
  runHistory.innerHTML = html;
}

function startRun() {
  if (!plan || !plan.length) {
    alert('Genera primero un plan válido antes de iniciar.');
    return;
  }
  setupPanel.classList.add('hidden');
  runPanel.classList.remove('hidden');
  runSummary.classList.add('hidden');
  runSummary.innerHTML = '';
  segmentCrossings = [];
  lastSegmentIndex = -1;

  gpsTracker = new GpsTracker(state => updateRunPanel(state));
  try {
    gpsTracker.start();
  } catch (error) {
    alert(error.message || 'No se pudo iniciar el GPS.');
    return;
  }

  runInterval = setInterval(() => {
    if (gpsTracker) {
      updateRunPanel(gpsTracker.getState());
    }
  }, 1000);
}

function finishRun() {
  if (gpsTracker) {
    gpsTracker.stop();
  }
  if (runInterval) {
    clearInterval(runInterval);
    runInterval = null;
  }

  const finalState = gpsTracker ? gpsTracker.getState() : { elapsedSeconds: 0, totalDistanceKm: 0, currentPaceSeconds: null };
  const totalDistance = finalState.totalDistanceKm;
  const averagePace = finalState.totalDistanceKm > 0 ? finalState.elapsedSeconds / finalState.totalDistanceKm : null;
  const expectedDistance = totalPlanDistance(plan);
  // Si quedara un segmento sin registrar (final), lo añadimos
  if (lastSegmentIndex !== -1 && segmentCrossings.findIndex(s => s.index === lastSegmentIndex) === -1) {
    const prevPlan = plan[lastSegmentIndex];
    const crossingPace = finalState.currentPaceSeconds;
    const tolerance = Number(toleranceInput.value) || 10;
    const within = crossingPace && Math.abs(crossingPace - prevPlan.targetPace) <= tolerance;
    segmentCrossings.push({ index: lastSegmentIndex, crossingPace, within });
  }

  const summary = `\n    <h3>Resumen de la carrera</h3>\n    <p>Distancia real: ${totalDistance.toFixed(2)} km</p>\n    <p>Duración: ${formatClockTime(finalState.elapsedSeconds)}</p>\n    <p>Ritmo medio real: ${averagePace ? formatPace(averagePace) : '--:--'}</p>\n    <p>Distancia objetivo: ${expectedDistance.toFixed(2)} km</p>\n  `;
  const record = {
    date: new Date().toISOString(),
    totalDistance,
    durationSeconds: finalState.elapsedSeconds,
    averagePace,
    expectedDistance,
    segmentCrossings: [...segmentCrossings],
  };
  runHistoryRecords.push(record);
  persistRunHistory();
  renderRunHistoryList();
  runSummary.innerHTML = summary;
  runSummary.classList.remove('hidden');
  setupPanel.classList.remove('hidden');
  runPanel.classList.add('hidden');
  startRunBtn.disabled = true;
  startRunBtn.classList.add('disabled');
}

function persistRunHistory() {
  try {
    localStorage.setItem('runningPacePlannerHistory', JSON.stringify(runHistoryRecords));
  } catch (error) {
    console.warn('No se pudo guardar el historial localmente.', error);
  }
}

function loadRunHistory() {
  try {
    const raw = localStorage.getItem('runningPacePlannerHistory');
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (error) {
    console.warn('No se pudo leer el historial localmente.', error);
    return [];
  }
}

function formatDate(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
}

function renderRunHistoryList() {
  if (!runHistoryRecords.length) {
    runHistoryList.classList.add('hidden');
    runHistoryList.innerHTML = '';
    return;
  }

  let html = '<h3>Historial de carreras</h3><ul>';
  runHistoryRecords.slice().reverse().forEach(record => {
    html += `
      <li>
        <div><strong>${formatDate(record.date)}</strong></div>
        <div>Distancia: ${record.totalDistance.toFixed(2)} km</div>
        <div>Duración: ${formatClockTime(record.durationSeconds)}</div>
        <div>Ritmo medio: ${record.averagePace ? formatPace(record.averagePace) : '--:--'}</div>
        <div>Segmentos:</div>
        <ul class="history-segments">
    `;
    record.segmentCrossings.forEach(segment => {
      const pace = segment.crossingPace ? formatPace(segment.crossingPace) : '--:--';
      const status = segment.within ? 'En objetivo' : 'Fuera';
      const badgeClass = segment.within ? 'green' : 'red';
      html += `
        <li>
          <div>Km ${segment.index + 1}: ${pace}</div>
          <div class="status-badge ${badgeClass}">${status}</div>
        </li>
      `;
    });
    html += '</ul></li>';
  });
  html += '</ul>';
  runHistoryList.innerHTML = html;
  runHistoryList.classList.remove('hidden');
}

function loadGPXFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      routeData = parseGPX(reader.result);
      showSummary(`
        <p><strong>Distancia:</strong> ${routeData.totalDistanceKm.toFixed(2)} km</p>
        <p><strong>Desnivel:</strong> ${routeData.totalElevation.toFixed(0)} m</p>
        <p><strong>Tiempo GPX:</strong> ${routeData.totalTimeSeconds ? formatClockTime(routeData.totalTimeSeconds) : 'No disponible'}</p>
      `, true);
    } catch (error) {
      alert(error.message);
      routeData = null;
      gpxSummary.classList.add('hidden');
    }
  };
  reader.readAsText(file);
}

function initEventListeners() {
  gpxModeBtn.addEventListener('click', () => setMode('gpx'));
  manualModeBtn.addEventListener('click', () => setMode('manual'));

  document.querySelectorAll('input[name="goalType"]').forEach(input => {
    input.addEventListener('change', updateGoalFields);
  });

  gpxFileInput.addEventListener('change', event => {
    const file = event.target.files[0];
    if (file) loadGPXFile(file);
  });

  createManualPlanBtn.addEventListener('click', () => {
    const distanceKm = Number(manualDistanceInput.value);
    const segments = Number(manualSegmentsInput.value);
    if (!(distanceKm > 0) || !Number.isInteger(segments) || segments < 1) {
      alert('Introduce distancia y número de segmentos válidos.');
      return;
    }
    renderManualPlanInputs(distanceKm, segments);
    const paces = parseManualPaces();
    if (!paces || paces.length !== segments) {
      plan = null;
      startRunBtn.disabled = true;
      startRunBtn.classList.add('disabled');
      return;
    }
    plan = buildManualPlan(segments, distanceKm, paces);
    renderPlanPreview(plan);
    enableStart();
  });

  generatePlanBtn.addEventListener('click', buildPlan);
  startRunBtn.addEventListener('click', startRun);
  finishRunBtn.addEventListener('click', finishRun);
}

function initialize() {
  runHistoryRecords = loadRunHistory();
  renderRunHistoryList();
  setMode('gpx');
  updateGoalFields();
  initEventListeners();
}

initialize();
