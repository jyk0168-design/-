// app.js - 화면 표시 (기능01~06)
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  // ---------- 공통 ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function fmtDateTime(d) {
    var days = ['일', '월', '화', '수', '목', '금', '토'];
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' (' + days[d.getDay()] + ') ' + fmtTime(d);
  }
  // 위도·경도를 도·분 형식으로 (예: 35° 04.50' N)
  function fmtLatLon(v, pos, neg) {
    var hemi = v >= 0 ? pos : neg; v = Math.abs(v);
    var deg = Math.floor(v), min = (v - deg) * 60;
    return deg + '° ' + (min < 10 ? '0' : '') + min.toFixed(2) + "' " + hemi;
  }
  // 캔버스를 화면 크기에 맞추기 (선명하게)
  function fitCanvas(c) {
    var r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    var w = Math.max(10, Math.round(r.width * dpr)), h = Math.max(10, Math.round(r.height * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    var ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: r.width, h: r.height };
  }

  // ---------- 기능01 항해 정보 ----------
  function renderNav(d) {
    $('lat').textContent = fmtLatLon(d.lat, 'N', 'S');
    $('lon').textContent = fmtLatLon(d.lon, 'E', 'W');
    $('sog').textContent = d.sog.toFixed(1);
    $('cog').textContent = pad(Math.round(d.cog) % 360).padStart(3, '0');
    $('hdg').textContent = pad(Math.round(d.heading) % 360).padStart(3, '0');
  }

  // ---------- 기능03 기상·해상 / 기능04 기관·연료 ----------
  function renderWeather(d) {
    $('windDir').textContent = Math.round(d.windDir);
    // 풍향은 바람이 불어오는 방향 → 화살표는 바람이 불어가는 쪽을 가리킴 (↓가 0°=북풍)
    $('windArrow').style.transform = 'rotate(' + d.windDir + 'deg)';
    $('windSpeed').textContent = d.windSpeed.toFixed(1);
    $('wave').textContent = d.waveHeight.toFixed(1);
    $('depth').textContent = d.depth.toFixed(1);
    $('waterTemp').textContent = d.waterTemp.toFixed(1);
    $('pressure').textContent = d.pressure.toFixed(0);
  }
  function renderEngine(d) {
    $('rpm').textContent = Math.round(d.rpm);
    $('fuelRate').textContent = Math.round(d.fuelRate);
    $('coolant').textContent = d.coolantTemp.toFixed(1);
    $('fuelLevel').textContent = d.fuelLevel.toFixed(1);
    $('fuelBar').style.width = d.fuelLevel + '%';
    $('fuelBar').classList.toggle('low', d.fuelLevel < 20);
  }

  // ---------- 기능02 지도·항적 ----------
  var route = ShipSim.getRoute();
  var bounds = (function () {
    var lats = route.map(function (p) { return p.lat; }), lons = route.map(function (p) { return p.lon; });
    return { minLat: Math.min.apply(null, lats) - 0.12, maxLat: Math.max.apply(null, lats) + 0.12,
             minLon: Math.min.apply(null, lons) - 0.15, maxLon: Math.max.apply(null, lons) + 0.15 };
  })();

  function renderMap(d) {
    var f = fitCanvas($('mapCanvas')), ctx = f.ctx, W = f.w, H = f.h, m = 34;
    // 위도·경도 → 화면 좌표 (가로세로 비율 유지)
    var latMid = (bounds.minLat + bounds.maxLat) / 2;
    var lonSpan = (bounds.maxLon - bounds.minLon) * Math.cos(latMid * Math.PI / 180);
    var latSpan = bounds.maxLat - bounds.minLat;
    var scale = Math.min((W - 2 * m) / lonSpan, (H - 2 * m) / latSpan);
    var ox = (W - lonSpan * scale) / 2, oy = (H - latSpan * scale) / 2;
    function xy(lat, lon) {
      return { x: ox + (lon - bounds.minLon) * Math.cos(latMid * Math.PI / 180) * scale,
               y: oy + (bounds.maxLat - lat) * scale };
    }

    // 바다 배경
    ctx.fillStyle = '#0d3b66'; ctx.fillRect(0, 0, W, H);

    // 격자선과 눈금 (0.2도 간격)
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 1;
    ctx.fillStyle = '#9fc3e7'; ctx.font = '11px sans-serif';
    for (var la = Math.ceil(bounds.minLat * 5) / 5; la <= bounds.maxLat; la += 0.2) {
      var p = xy(la, bounds.minLon); ctx.beginPath(); ctx.moveTo(0, p.y); ctx.lineTo(W, p.y); ctx.stroke();
      ctx.fillText(la.toFixed(1) + '°N', 4, p.y - 3);
    }
    var lastLabelX = -999; // 화면이 좁으면 눈금 숫자가 겹치지 않도록 건너뜀
    for (var lo = Math.ceil(bounds.minLon * 5) / 5; lo <= bounds.maxLon; lo += 0.2) {
      var q = xy(bounds.minLat, lo); ctx.beginPath(); ctx.moveTo(q.x, 0); ctx.lineTo(q.x, H); ctx.stroke();
      if (q.x - lastLabelX > 56) { ctx.fillText(lo.toFixed(1) + '°E', q.x + 3, H - 5); lastLabelX = q.x; }
    }

    // 계획 항로 (점선) + 경유점 (작은 원)
    ctx.setLineDash([8, 6]); ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2; ctx.beginPath();
    route.forEach(function (pt, i) { var s = xy(pt.lat, pt.lon); if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y); });
    ctx.stroke(); ctx.setLineDash([]);
    route.forEach(function (pt, i) {
      var s = xy(pt.lat, pt.lon), port = (i === 0 || i === route.length - 1);
      ctx.beginPath(); ctx.arc(s.x, s.y, port ? 7 : 4, 0, Math.PI * 2);
      ctx.fillStyle = port ? '#ff7043' : '#ffd54f'; ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = (port ? 'bold 14px' : '11px') + ' sans-serif';
      ctx.fillText(pt.name, s.x + 9, s.y - 8);
    });

    // 지나온 항적 (실선)
    var track = ShipSim.getTrack();
    ctx.strokeStyle = '#4fc3f7'; ctx.lineWidth = 3; ctx.beginPath();
    track.forEach(function (pt, i) { var s = xy(pt.lat, pt.lon); if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y); });
    ctx.stroke();

    // 선박 (삼각형, 선수 방위 방향으로 회전)
    var sp = xy(d.lat, d.lon);
    ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(d.heading * Math.PI / 180);
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(8, 10); ctx.lineTo(-8, 10); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#0a1628'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();

    // 지도 아래 정보: 다음 경유점 거리, ETA = 남은 거리 / 현재 속력
    $('nextWpName').textContent = d.arrived ? '도착' : route[d.nextWp].name;
    $('distNext').textContent = d.distToNextWp.toFixed(1);
    $('distRemain').textContent = d.distRemaining.toFixed(1);
    if (d.arrived) { $('eta').textContent = '도착 완료'; }
    else if (d.sog > 0.5) {
      var hours = d.distRemaining / d.sog;
      var eta = new Date(d.time.getTime() + hours * 3600 * 1000);
      $('eta').textContent = pad(eta.getHours()) + ':' + pad(eta.getMinutes()) + ' (' + Math.floor(hours) + '시간 ' + Math.round((hours % 1) * 60) + '분 후)';
    } else { $('eta').textContent = '계산 불가'; }
  }

  // ---------- 기능05 경보 ----------
  var RULES = [
    { key: 'depth', name: '얕은 수심', unit: 'm', test: function (d) { return d.depth < 20; }, value: function (d) { return d.depth.toFixed(1); }, card: 'wxCard' },
    { key: 'windSpeed', name: '강풍', unit: 'm/s', test: function (d) { return d.windSpeed > 20; }, value: function (d) { return d.windSpeed.toFixed(1); }, card: 'wxCard' },
    { key: 'coolantTemp', name: '엔진 과열', unit: '℃', test: function (d) { return d.coolantTemp > 90; }, value: function (d) { return d.coolantTemp.toFixed(1); }, card: 'engCard' },
    { key: 'fuelLevel', name: '연료 부족', unit: '%', test: function (d) { return d.fuelLevel < 20; }, value: function (d) { return d.fuelLevel.toFixed(1); }, card: 'engCard' }
  ];
  var active = {};   // 지금 계속되고 있는 경보 (중복 추가 방지)
  var alarms = [];   // 화면 목록 (최신이 앞)

  function checkAlarms(d) {
    var cardAlert = { wxCard: false, engCard: false };
    RULES.forEach(function (r) {
      var on = r.test(d);
      var cell = document.querySelector('[data-key="' + r.key + '"]');
      if (cell) cell.classList.toggle('alert', on);
      if (on) {
        cardAlert[r.card] = true;
        if (!active[r.key]) { // 새로 발생한 경보만 목록에 추가
          active[r.key] = true;
          alarms.unshift({ time: new Date(d.time), name: r.name, value: r.value(d) + ' ' + r.unit, acked: false });
        }
      } else {
        active[r.key] = false; // 정상으로 돌아오면 해제
      }
    });
    Object.keys(cardAlert).forEach(function (id) { $(id).classList.toggle('alert', cardAlert[id]); });
    renderAlarmList();
  }

  function renderAlarmList() {
    var ul = $('alarmList'), unacked = alarms.filter(function (a) { return !a.acked; }).length;
    $('alarmCount').textContent = unacked;
    $('alarmCount').classList.toggle('on', unacked > 0);
    if (alarms.length === 0) { ul.innerHTML = '<li class="empty">현재 경보 없음</li>'; return; }
    ul.innerHTML = '';
    alarms.slice(0, 30).forEach(function (a) {
      var li = document.createElement('li'); if (a.acked) li.className = 'acked';
      li.innerHTML = '<span class="a-time">' + fmtTime(a.time) + '</span>' +
                     '<span class="a-name">⚠ ' + a.name + '</span>' +
                     '<span class="a-value">' + a.value + '</span>';
      var btn = document.createElement('button');
      btn.textContent = a.acked ? '확인 완료' : '확인'; btn.disabled = a.acked;
      btn.addEventListener('click', function () { a.acked = true; renderAlarmList(); });
      li.appendChild(btn); ul.appendChild(li);
    });
  }

  // ---------- 기능06 추이 그래프 ----------
  var history = []; // 최근 60초 {sog, fuelRate}
  function renderChart(d) {
    history.push({ sog: d.sog, fuel: d.fuelRate });
    if (history.length > 60) history.shift();

    var f = fitCanvas($('chartCanvas')), ctx = f.ctx, W = f.w, H = f.h;
    var L = 42, R = 46, T = 22, B = 18, pw = W - L - R, ph = H - T - B;
    ctx.fillStyle = '#0b1a2e'; ctx.fillRect(0, 0, W, H);

    var sogMin = 10, sogMax = 16, fuelMin = 300, fuelMax = 500;
    ctx.font = '10px sans-serif'; ctx.lineWidth = 1;
    for (var i = 0; i <= 4; i++) { // 가로 눈금선 + 좌·우 세로축 눈금
      var y = T + ph * i / 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke();
      ctx.fillStyle = '#4fc3f7'; ctx.textAlign = 'right'; ctx.fillText((sogMax - (sogMax - sogMin) * i / 4).toFixed(1), L - 4, y + 3);
      ctx.fillStyle = '#ffb74d'; ctx.textAlign = 'left'; ctx.fillText(Math.round(fuelMax - (fuelMax - fuelMin) * i / 4), L + pw + 4, y + 3);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4fc3f7'; ctx.fillText('노트', 4, 12);
    ctx.fillStyle = '#ffb74d'; ctx.textAlign = 'right'; ctx.fillText('L/h', W - 4, 12); ctx.textAlign = 'left';
    ctx.fillStyle = '#8fa8c8'; ctx.fillText('60초 전', L, H - 4); ctx.textAlign = 'right'; ctx.fillText('현재', L + pw, H - 4); ctx.textAlign = 'left';

    function line(getter, min, max, color, dash) {
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(dash); ctx.beginPath();
      history.forEach(function (h, k) {
        var x = L + pw * (k + 60 - history.length) / 59;
        var yy = T + ph * (1 - (Math.max(min, Math.min(max, getter(h))) - min) / (max - min));
        if (k === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      });
      ctx.stroke(); ctx.setLineDash([]);
    }
    line(function (h) { return h.sog; }, sogMin, sogMax, '#4fc3f7', []);
    line(function (h) { return h.fuel; }, fuelMin, fuelMax, '#ffb74d', [6, 4]);

    // 범례
    var lx = L + 8, ly = T - 8;
    ctx.strokeStyle = '#4fc3f7'; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 20, ly); ctx.stroke();
    ctx.fillStyle = '#e6f0ff'; ctx.fillText('속력(노트) 실선', lx + 24, ly + 4);
    ctx.strokeStyle = '#ffb74d'; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(lx + 120, ly); ctx.lineTo(lx + 140, ly); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillText('연료 소모량(L/h) 점선', lx + 144, ly + 4);
  }

  // ---------- 1초마다 전체 갱신 ----------
  function update(d) {
    $('clock').textContent = fmtDateTime(d.time);
    renderNav(d); renderWeather(d); renderEngine(d); renderMap(d); checkAlarms(d); renderChart(d);
  }

  var ship = ShipSim.getShip();
  $('shipName').textContent = ship.name;
  $('voyage').textContent = ship.from + ' → ' + ship.to;
  ShipSim.tick(); update(ShipSim.getLatest());
  ShipSim.start(update);
  window.addEventListener('resize', function () { var d = ShipSim.getLatest(); renderMap(d); });
})();
