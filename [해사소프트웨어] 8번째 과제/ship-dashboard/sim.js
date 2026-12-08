// sim.js - 가상 선박 데이터 생성기
// 실제 GPS·AIS·기관 센서 대신 1초마다 값이 조금씩 바뀌는 가상 데이터를 만든다.
(function (global) {
  'use strict';

  // 시연용 시간 배속: 실제 1초 = 항해 30초 (강의 시간 안에 선박이 움직이는 모습을 보기 위함)
  var TIME_SCALE = 30;

  var SHIP = { name: '해사호', from: '부산항', to: '광양항' };

  // 부산항 → 광양항 계획 항로 (바다 위 경유점 5개 + 출발·도착)
  var ROUTE = [
    { name: '부산항', lat: 35.075, lon: 129.060 },
    { name: 'WP1', lat: 34.980, lon: 128.900 },
    { name: 'WP2', lat: 34.840, lon: 128.700 },
    { name: 'WP3', lat: 34.700, lon: 128.400 },
    { name: 'WP4', lat: 34.620, lon: 128.050 },
    { name: 'WP5', lat: 34.760, lon: 127.820 },
    { name: '광양항', lat: 34.905, lon: 127.700 }
  ];

  // ---------- 계산 도우미 ----------
  function toRad(d) { return d * Math.PI / 180; }
  function toDeg(r) { return r * 180 / Math.PI; }

  // 두 지점 사이 거리 (해리)
  function distanceNm(a, b) {
    var R = 3440.065; // 지구 반지름(해리)
    var dLat = toRad(b.lat - a.lat), dLon = toRad(b.lon - a.lon);
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // a에서 b를 바라보는 방위 (도, 0~360)
  function bearingDeg(a, b) {
    var y = Math.sin(toRad(b.lon - a.lon)) * Math.cos(toRad(b.lat));
    var x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
            Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lon - a.lon));
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  // 값을 조금씩 자연스럽게 움직이기 (목표값 쪽으로 끌리면서 작은 흔들림)
  function drift(value, target, step, min, max) {
    var next = value + (target - value) * 0.05 + (Math.random() - 0.5) * step;
    return clamp(next, min, max);
  }

  // ---------- 상태 ----------
  var state = {
    time: new Date(),
    lat: ROUTE[0].lat, lon: ROUTE[0].lon,
    sog: 13.5, cog: 0, heading: 0,
    windDir: 220, windSpeed: 8, waveHeight: 1.2, depth: 60, waterTemp: 16.5, pressure: 1015,
    rpm: 95, fuelRate: 420, fuelLevel: 28, coolantTemp: 78,
    nextWp: 1, distToNextWp: 0, distRemaining: 0, arrived: false
  };
  var track = [{ lat: state.lat, lon: state.lon }];

  // 시연용 이상값: 약 1분마다 수심·풍속·냉각수 온도 중 하나가 잠시 위험값으로
  var anomaly = { kind: null, left: 0 };
  var secondsToNextAnomaly = 20; // 처음 한 번은 20초 뒤 (시연을 빨리 보기 위해)

  function updateAnomaly() {
    if (anomaly.left > 0) { anomaly.left--; if (anomaly.left === 0) anomaly.kind = null; return; }
    secondsToNextAnomaly--;
    if (secondsToNextAnomaly <= 0) {
      var kinds = ['depth', 'windSpeed', 'coolantTemp'];
      anomaly.kind = kinds[Math.floor(Math.random() * kinds.length)];
      anomaly.left = 8; // 8초 동안 유지
      secondsToNextAnomaly = 55 + Math.floor(Math.random() * 10);
    }
  }

  function moveShip() {
    if (state.arrived) { state.sog = drift(state.sog, 0, 0.1, 0, 15); return; }
    var target = ROUTE[state.nextWp];
    var stepNm = state.sog * TIME_SCALE / 3600; // 이번 1초 동안 이동한 해리
    var here = { lat: state.lat, lon: state.lon };
    var d = distanceNm(here, target);

    if (stepNm >= d) { // 경유점 도착 → 다음 경유점으로
      state.lat = target.lat; state.lon = target.lon;
      if (state.nextWp < ROUTE.length - 1) state.nextWp++; else state.arrived = true;
    } else {
      var brg = bearingDeg(here, target);
      var ratio = stepNm / d;
      state.lat += (target.lat - state.lat) * ratio;
      state.lon += (target.lon - state.lon) * ratio;
      state.cog = brg;
    }
    // 선수 방위는 바람·조류 영향으로 침로와 약간 다름
    state.heading = (state.cog + (Math.random() - 0.5) * 3 + 360) % 360;
    track.push({ lat: state.lat, lon: state.lon });
    if (track.length > 2000) track.shift();
  }

  function updateDistances() {
    var here = { lat: state.lat, lon: state.lon };
    state.distToNextWp = state.arrived ? 0 : distanceNm(here, ROUTE[state.nextWp]);
    var total = state.distToNextWp;
    for (var i = state.nextWp; i < ROUTE.length - 1; i++) total += distanceNm(ROUTE[i], ROUTE[i + 1]);
    state.distRemaining = state.arrived ? 0 : total;
  }

  function tick() {
    state.time = new Date();
    updateAnomaly();

    // 항해
    state.sog = drift(state.sog, 13.5, 0.3, 12, 15);
    moveShip();
    updateDistances();

    // 기상·해상
    state.windDir = (drift(state.windDir, 220, 4, 0, 359.9) + 360) % 360;
    state.windSpeed = anomaly.kind === 'windSpeed' ? drift(state.windSpeed, 24, 0.5, 0, 30) : drift(state.windSpeed, 8, 0.5, 2, 16);
    state.waveHeight = clamp(0.3 + state.windSpeed * 0.12 + (Math.random() - 0.5) * 0.1, 0.2, 6);
    state.depth = anomaly.kind === 'depth' ? drift(state.depth, 14, 1.5, 8, 120) : drift(state.depth, 60, 2, 25, 120);
    state.waterTemp = drift(state.waterTemp, 16.5, 0.05, 14, 19);
    state.pressure = drift(state.pressure, 1015, 0.2, 1000, 1030);

    // 기관·연료
    state.rpm = clamp(state.sog * 7 + (Math.random() - 0.5) * 2, 0, 130);
    state.fuelRate = clamp(state.rpm * 4.4 + (Math.random() - 0.5) * 10, 0, 700);
    state.fuelLevel = Math.max(0, state.fuelLevel - 0.02); // 시간이 지나면 조금씩 줄어든다
    state.coolantTemp = anomaly.kind === 'coolantTemp' ? drift(state.coolantTemp, 95, 0.5, 60, 100) : drift(state.coolantTemp, 78, 0.4, 70, 85);
    if (anomaly.kind === 'depth') state.depth = Math.min(state.depth, 17);
    if (anomaly.kind === 'windSpeed') state.windSpeed = Math.max(state.windSpeed, 21);
    if (anomaly.kind === 'coolantTemp') state.coolantTemp = Math.max(state.coolantTemp, 91);
  }

  // 외부에서 최신 데이터를 가져다 쓰는 함수들
  function getLatest() { var copy = {}; for (var k in state) copy[k] = state[k]; return copy; }
  function getTrack() { return track.slice(); }
  function getRoute() { return ROUTE.slice(); }
  function getShip() { return SHIP; }

  var timer = null, listeners = [];
  function start(onTick) {
    if (onTick) listeners.push(onTick);
    if (timer) return;
    updateDistances();
    timer = setInterval(function () {
      tick();
      listeners.forEach(function (fn) { fn(getLatest()); });
    }, 1000);
  }
  function stop() { clearInterval(timer); timer = null; }

  var api = { start: start, stop: stop, tick: tick, getLatest: getLatest, getTrack: getTrack,
              getRoute: getRoute, getShip: getShip, distanceNm: distanceNm, bearingDeg: bearingDeg };
  global.ShipSim = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api; // Node로 점검할 때
})(typeof window !== 'undefined' ? window : globalThis);
