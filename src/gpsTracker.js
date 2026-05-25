import { haversineDistance } from './gpxParser.js';

export class GpsTracker {
  constructor(onUpdate) {
    this.onUpdate = onUpdate;
    this.positions = [];
    this.watchId = null;
    this.startedAt = null;
    this.totalDistance = 0;
    this.lastUpdateTime = null;
    this.lastUpdateDistance = 0;
  }

  start() {
    if (!navigator.geolocation) {
      throw new Error('Geolocalización no disponible en este navegador.');
    }
    this.startedAt = Date.now();
    this.positions = [];
    this.totalDistance = 0;
    this.lastUpdateTime = null;
    this.lastUpdateDistance = 0;
    this.watchId = navigator.geolocation.watchPosition(
      position => this.handlePosition(position),
      error => console.warn('GPS error', error),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );
  }

  handlePosition(position) {
    const current = {
      lat: position.coords.latitude,
      lon: position.coords.longitude,
      time: position.timestamp,
    };

    if (this.positions.length > 0) {
      const prev = this.positions[this.positions.length - 1];
      const stepDistance = haversineDistance(prev, current);
      this.totalDistance += stepDistance;
    }
    this.positions.push(current);
    this.lastUpdateTime = current.time;
    this.lastUpdateDistance = this.totalDistance;
    this.onUpdate(this.getState());
  }

  getState() {
    const elapsed = this.startedAt ? (Date.now() - this.startedAt) / 1000 : 0;
    const currentPace = this.computeCurrentPace();
    return {
      elapsedSeconds: elapsed,
      totalDistanceKm: this.totalDistance / 1000,
      currentPaceSeconds: currentPace,
      positions: [...this.positions],
    };
  }

  computeCurrentPace() {
    if (this.positions.length < 2) return null;
    const last = this.positions[this.positions.length - 1];
    const prev = this.positions[this.positions.length - 2];
    const time = (last.time - prev.time) / 1000;
    if (time <= 0) return null;
    const distanceKm = haversineDistance(prev, last) / 1000;
    if (distanceKm < 0.001) return null;
    return time / distanceKm;
  }

  stop() {
    if (this.watchId != null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
  }
}
