// The living clothesline: with the forecast, the header shows when the laundry will be dry if it is hung now, and compares
// it with the evening and the morning. The clothes dry in a short animation under the sky of the forecast.
// It uses the calculation of calc.js; without the forecast (values by hand, drying indoors) the page stays as it was.
(function() {
var $ = function(id) {return document.getElementById(id);};
var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var HOUR = 3600000, STEP = HOUR / 12;
var SHIRT = "M-30,8 L-18,0 L-8,3 Q0,9 8,3 L18,0 L30,8 L24,20 L18,16 L18,56 L-18,56 L-18,16 L-24,20 Z";
// key: the thickness for calc.js, name: the element with the name of the item, x: the place on the rope, pin: the clothespins
var items = [
   {key: 1, name: "fabric1", color: "#ff7a59", shape: SHIRT, height: 56, x: 58, pin: 14},
   {key: 2, name: "fabric2", color: "#ffd166", shape: "M-22,0 H22 V62 H-22 Z", height: 62, x: 122, pin: 17,
    extra: '<path d="M-22,44H22V50H-22ZM-22,53H22V56H-22Z" fill="#f4a261"/>'},
   {key: "jeans", name: "fabricjeans", color: "#4c74c9", shape: "M-20,0 H20 L22,66 H6 L0,24 L-6,66 H-22 Z", height: 66, x: 278, pin: 14,
    extra: '<path d="M-20,5H20" stroke="#ffd166" stroke-width="1.2" stroke-dasharray="3 2"/>'},
   {key: 0.5, name: "fabric05", color: "#2ec4b6", shape: SHIRT, height: 56, x: 342, pin: 14}
];
var hung = [true, true, true, true];
var start, plan, time, playing = 0, playFrom = 0, playTo = 0, wind = 8, drawn = false, width = 404, shown = "", visible = true;

function isLive() {return Boolean(weekt2) && $("useforecast").checked && !$("indoor").checked;}
function itemName(i) {return document.querySelector('[data-i18n="' + items[i].name + '"]').textContent;}

// --- the answer ---

// when each item is dry if it is hung at this time, or when the rain comes first
function planFor(from) {
   var sun = $("sun").checked;
   return items.map(function(item) {
      var f = forecastcalc(item.key, sun, from);
      var dry = f.hours === Infinity ? null : Math.round((from.getTime() + f.hours * HOUR) / STEP) * STEP; // to 5 minutes
      return {dry: dry, rain: f.rain ? f.rainStart.getTime() : null, out: f.outOfRange, windy: f.windy, damp: f.damp, frost: f.frost, prob: f.maxProb};
   });
}
// the last of the items on the clothesline: {dry} or {rain}, both null if it will not dry
function summary(p) {
   var on = p.filter(function(x, i) {return hung[i];});
   var wet = on.filter(function(x) {return x.rain !== null;});
   if (!on.length) {return {empty: true};}
   if (wet.length) {return {rain: Math.min.apply(null, wet.map(function(x) {return x.rain;})), dry: null};}
   if (on.some(function(x) {return x.dry === null;})) {return {dry: null, rain: null};}
   return {dry: Math.max.apply(null, on.map(function(x) {return x.dry;})), rain: null};
}
// hanging now, and the next two usual times: 8:00 and 20:00
function choices() {
   var now = new Date(), list = [{name: $("hangnow").textContent, now: true, at: now}];
   for (var d = 0; list.length < 3; d++) {
      [8, 20].forEach(function(h) {
         var at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h);
         if (list.length < 3 && at - now >= 2 * HOUR) {
            list.push({at: at, name: msg(d === 0 ? (h === 8 ? "lmorning" : "levening") : (h === 8 ? "ltmorning" : "ltevening"))});
         }
      });
   }
   return list;
}
function hourOnly(ms) {return new Date(ms).toLocaleTimeString(timeLocale(), {hour: "2-digit", minute: "2-digit"});}
function dayOnly(ms) {
   var d = new Date(ms);
   return d.toDateString() === new Date().toDateString() ? "" : d.toLocaleDateString(timeLocale(), {weekday: "long"});
}
function element(tag, text, parent, className) {
   var e = document.createElement(tag);
   e.textContent = text;
   if (className) {e.className = className;}
   parent.appendChild(e);
   return e;
}

function updateLive() {
   var live = isLive();
   document.body.classList.toggle("live", live);
   $("live").hidden = $("liveanswer").hidden = $("livepill").hidden = !live;
   if (!live) {playing = 0; shown = ""; placeInstall(false); return;}
   placeInstall(true);
   if (!drawn) {draw();}
   resize();

   start = hangTime();
   plan = planFor(start);
   var all = summary(plan), list = choices(), chosen = null;
   list.forEach(function(c) {
      c.sum = summary(planFor(c.at));
      if (hangInput.dataset.chosen ? !c.now && Math.abs(c.at - start) < 60000 : c.now) {chosen = c;}
   });

   // the header: the time, and how long it takes
   var out = plan.some(function(p) {return p.out;});
   $("ans").textContent = "";
   if (all.empty) {element("b", msg("lempty"), $("ans"), "words");}
   else if (out) {element("b", msg("outofrange"), $("ans"), "words");}
   else if (all.rain) {element("span", msg("lrain"), $("ans")); element("b", "\u2602 " + formatTime(new Date(all.rain)), $("ans"));}
   else if (all.dry) {element("span", msg("ldry"), $("ans")); element("b", formatTime(new Date(all.dry)), $("ans"));}
   else {element("b", msg("nodryforecast"), $("ans"), "words");}
   $("why").textContent = (chosen ? chosen.name : formatTime(start)) + (all.dry ? ": " + formatDuration((all.dry - start) / HOUR) : "");

   // the notes
   var notes = [];
   if (all.rain) {
      var ok = items.map(function(x, i) {return i;}).filter(function(i) {return hung[i] && plan[i].rain === null && plan[i].dry;});
      if (ok.length) {notes.push(msg("lok") + " " + ok.map(itemName).join(", "));}
      var better = list.filter(function(c) {return c !== chosen && c.sum.dry;})[0];
      if (better) {notes.push(msg("lbetter") + " " + better.name);}
   }
   if (all.dry) {
      var after = afterDry(2, $("sun").checked, new Date(all.dry));
      if (after.takeDownBy) {notes.push(msg("takedown", formatTime(after.takeDownBy)));}
      var prob = Math.max.apply(null, plan.map(function(p, i) {return hung[i] ? p.prob : 0;}));
      if (prob >= 20) {notes.push(msg("rainprob", prob));}
   }
   if (!all.empty && !out) {
      ["windy", "damp", "frost"].forEach(function(k) {
         if (plan.some(function(p, i) {return hung[i] && p[k] && (k !== "damp" || p.dry);})) {notes.push(msg(k));}
      });
   }
   $("livenotes").textContent = "";
   notes.forEach(function(n) {element("li", n, $("livenotes"));});

   // the times to hang
   var focused = document.activeElement && document.activeElement.id;
   $("livewhen").textContent = "";
   list.forEach(function(c, i) {
      var b = element("button", "", $("livewhen"));
      b.type = "button";
      b.id = "livewhen" + i;
      b.setAttribute("aria-pressed", String(c === chosen));
      element("span", c.name, b);
      var at = c.sum.rain || c.sum.dry;
      element("b", at ? (c.sum.rain ? "\u2602 " : "") + hourOnly(at) : "\u2013", b);
      element("small", at ? dayOnly(at) : "", b);
      if (c.sum.rain) {b.title = msg("lrain") + " " + formatTime(new Date(at));}
      b.addEventListener("click", function() {
         if (c.now) {resetHangTime();} else {hangInput.value = localInputValue(c.at); hangInput.dataset.chosen = "1";}
         track("live_when", { choice: c.now ? "now" : c.at.getHours() === 8 ? "morning" : "evening" });
         recalcIfReady();
         showAnswer();
      });
   });
   $("liveat").value = chosen ? "" : hangInput.value;
   $("liveat").min = localInputValue(new Date());
   $("liveat").max = hangInput.max;

   // the items
   $("livewhat").textContent = "";
   items.forEach(function(item, i) {
      var b = element("button", "", $("livewhat")), p = plan[i];
      b.type = "button";
      b.id = "livewhat" + i;
      b.style.setProperty("--c", item.color);
      b.setAttribute("aria-pressed", String(hung[i]));
      element("span", itemName(i), b);
      element("b", !hung[i] || p.out ? "\u2013" : p.rain ? "\u2602 " + msg("lwet") : p.dry ? formatTime(new Date(p.dry)) : "\u2013", b);
      b.addEventListener("click", function() {
         hung[i] = !hung[i];
         track("live_item", { item: String(item.key), on: hung[i] });
         updateLive();
      });
      $("liveitem" + i).style.display = hung[i] ? "" : "none";
   });
   if (/^live(when|what)\d$/.test(focused || "") && $(focused)) {$(focused).focus({ preventScroll: true });}

   // a message to send, with the name of the day also for today, because it may be read tomorrow
   var send = $("livesend");
   send.hidden = !(all.rain || all.dry);
   send.href = "https://wa.me/?text=" + encodeURIComponent("\uD83E\uDDFA " + (all.rain ? msg("lrain") + " " + formatTime(new Date(all.rain), true) :
      all.dry ? msg("ldry") + " " + formatTime(new Date(all.dry), true) : "") + "\n" + notes.join("\n") + (notes.length ? "\n" : "") + document.querySelector("link[rel=canonical]").href);

   // the animation ends at the answer; it plays again only when the answer changed
   playFrom = start.getTime();
   playTo = all.rain ? Math.max(all.rain, playFrom) + HOUR / 2 : all.dry || playFrom + 24 * HOUR;
   simulate();
   var answer = playFrom - playFrom % 60000 + ":" + playTo + ":" + hung;
   if (answer !== shown) {shown = answer; play();} else if (!playing) {time = playTo; frame();}
}
function play() {
   if (still || all0()) {playing = 0; time = playTo;} else {playing = 0.001; time = playFrom;}
   frame();
}
function all0() {return !hung.some(Boolean);}
function showAnswer() {
   if ($("liveanswer").getBoundingClientRect().bottom < 0) {window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });}
}

// --- the weather of a moment, and the moisture of the clothes until then ---

function indexAt(ms) {return Math.min(Math.max(Math.floor((ms - forecastTime(0).getTime()) / HOUR), 0), weekt2.length - 1);}
function rainAt(i) {return (weekprecipitation[i + 1] || 0) > 0.1;} // precipitation is the sum of the preceding hour

function simulate() {
   var steps = Math.ceil((playTo - playFrom) / STEP) + 1;
   items.forEach(function(item) {
      var m = SPIN_MOISTURE, load = waterLoad(item.key), sun = $("sun").checked && weekradiation, last = -1, rate = 0;
      item.moisture = [];
      for (var n = 0; n < steps; n++) {
         var i = indexAt(playFrom + n * STEP);
         item.moisture.push(m);
         if (i !== last) {rate = dryingRate(weekt2[i], weekrh2[i], weekwind10[i] / 2, sun ? weekradiation[i] : null); last = i;}
         m = rainAt(i) ? Math.min(SPIN_MOISTURE, m + 0.06) : dryStep(m, rate, weekrh2[i], load, 1 / 12).moisture;
      }
   });
}

// the hour on a day with the sun from 6 to 18, by the real day length (hours with sun radiation in the forecast)
function sunHour(ms) {
   var f = (ms - forecastTime(0).getTime()) / HOUR, i = indexAt(ms);
   var light = function(j) {return weekradiation[j + 1] > 0;};
   if (!weekradiation || !weekradiation.some(function(r) {return r > 0;}) || weekradiation.every(function(r) {return r > 0;})) {
      var d = new Date(ms);
      return d.getHours() + d.getMinutes() / 60;
   }
   var day = light(i), from = i, to = i + 1;
   while (from > 0 && light(from - 1) === day) {from--;}
   while (to < weekradiation.length - 1 && light(to) === day) {to++;}
   if (from === 0) {from = Math.min(from, to - 12);}
   if (to >= weekradiation.length - 1) {to = Math.max(to, from + 12);}
   return ((day ? 6 : 18) + 12 * (f - from) / (to - from)) % 24;
}

// --- the drawing ---

var CLOCK = 250, RADIUS = 48;
function ropeY(x) {
   var k = 1 - (Math.min(Math.abs(x - 200), 200) - RADIUS) / (200 - RADIUS);
   return 208 + k * k * 20 + k * 22;
}
function draw() {
   var seed = 7;
   function random() {seed = seed * 16807 % 2147483647; return seed / 2147483647;}
   function times(n, f) {var out = ""; for (var i = 0; i < n; i++) {out += f(i);} return out;}
   var sock = "M-7,0 H7 V34 Q7,44 -3,44 H-20 Q-26,44 -26,38 Q-26,32 -18,31 L-7,30 Z";
   var colors = ["#ff7a59", "#fff", "#ffd166", "#2ec4b6", "#ff5d8f", "#4c74c9"];
   var city = [[-700,60],[-600,95],[-500,50],[-380,80],[-270,105],[-170,64],[-80,88],[0,56],[60,92],[150,62],[230,100],[320,70],[400,90],[500,58],[600,98],[700,66],[810,86],[920,60],[1020,92]];
   var pin = 'width="5" height="11" rx="1" fill="#8d6e63"/>';
   $("liveart").innerHTML = '<defs><linearGradient id="livesky" x1="0" y1="0" x2="0" y2="1"><stop id="livesky0"/><stop id="livesky1" offset="1"/></linearGradient>' +
      times(4, function(i) {return '<clipPath id="liveclip' + i + '"><path d="' + items[i].shape + '"/></clipPath>';}) + '</defs>' +
      '<rect x="-1100" y="-300" width="2600" height="860" fill="url(#livesky)"/>' +
      '<g id="livestars" fill="#fff">' + times(90, function() {return '<circle cx="' + (random() * 2000 - 800).toFixed(0) + '" cy="' + (random() * 480 - 150).toFixed(0) + '" r="' + (0.5 + random() * 1.1).toFixed(1) + '"/>';}) + '</g>' +
      '<g id="livesun"><circle r="44" fill="#ffe08a" opacity=".25"/><circle r="27" fill="#ffd34d"/></g>' +
      '<g id="livemoon"><circle r="20" fill="#f3f0dc"/><circle cx="-6" cy="-5" r="4" fill="#d9d5bd"/><circle cx="7" cy="5" r="3" fill="#d9d5bd"/></g>' +
      '<g id="liveclouds">' + times(16, function(i) {return '<g transform="translate(' + (i * 130 - 780) + ' ' + (random() * 150 - 20).toFixed(0) + ') scale(' + (0.8 + random() * 0.7).toFixed(2) + ')"><path d="M-46,14a16,16 0 0 1 6,-31a24,24 0 0 1 44,-8a19,19 0 0 1 32,14a13,13 0 0 1 4,25z"/></g>';}) + '</g>' +
      '<g id="liverain" stroke="#d6efff" stroke-width="1.6" stroke-linecap="round">' + times(170, function() {var x = (random() * 2000 - 800).toFixed(0), y = random() * 460 - 100; return '<path d="M' + x + ',' + y.toFixed(0) + 'l-4,15M' + x + ',' + (y - 460).toFixed(0) + 'l-4,15"/>';}) + '</g>' +
      '<path id="livehills" d="M-1100,560V392Q-500,345 -200,388T400,372T900,384T1500,370V560Z"/>' +
      '<g id="livecity">' + city.map(function(c, i) {var top = 460 - c[1] * 0.72; return '<path d="M' + c[0] + ',560V' + top + 'h' + (84 + i % 3 * 9) + 'V560Z"/><path d="M' + (c[0] + 14) + ',' + top + 'v-11h20v11zM' + (c[0] + 42) + ',' + top + 'l20,-13v13z"/>';}).join("") + '</g>' +
      '<g id="livewindows">' + city.map(function(c, i) {return [0, 1, 2].filter(function(k) {return (i + k) % 3;}).map(function(k) {return '<rect x="' + (c[0] + 13 + k * 23) + '" y="' + (470 - c[1] * 0.72 + k % 2 * 17) + '" width="9" height="11" rx="1"/>';}).join("");}).join("") + '</g>' +
      '<path fill="none" stroke="#fff" stroke-width="2.4" d="M-1100,214 ' + times(31, function(k) {var x = k * (200 - RADIUS) / 30; return 'L' + x.toFixed(1) + ',' + ropeY(x).toFixed(1);}) + 'M1500,214 ' + times(31, function(k) {var x = 400 - k * (200 - RADIUS) / 30; return 'L' + x.toFixed(1) + ',' + ropeY(x).toFixed(1);}) + '"/>' +
      '<circle cx="200" cy="' + CLOCK + '" r="' + RADIUS + '" fill="#0f1a4d" fill-opacity=".28" stroke="#fff" stroke-width="2.6"/>' +
      times(12, function(k) {var a = k * Math.PI / 6, big = k % 3 === 0; return '<g transform="translate(' + (200 + Math.sin(a) * RADIUS).toFixed(1) + ' ' + (CLOCK - Math.cos(a) * RADIUS).toFixed(1) + ') scale(' + (big ? 0.3 : 0.27) + ')"><path d="' + (big ? SHIRT : sock) + '" fill="' + colors[k % 6] + '"/><rect x="-3" y="-6" width="6" height="12" fill="#8d6e63"/></g>';}) +
      '<g stroke="#fff" stroke-linecap="round"><path id="livehourhand" d="M200,' + CLOCK + 'v-19" stroke-width="5"/><path id="liveminutehand" d="M200,' + CLOCK + 'v-29" stroke-width="3"/></g><circle cx="200" cy="' + CLOCK + '" r="4.5" fill="#fff"/>' +
      items.map(function(item, i) {
         return '<g id="liveitem' + i + '" transform="translate(' + item.x + ' ' + ropeY(item.x).toFixed(1) + ')"><g id="livesway' + i + '"><g transform="scale(1.08)"><path d="' + item.shape + '" fill="' + item.color + '"/>' +
            '<g clip-path="url(#liveclip' + i + ')"><path d="M8,0H34V70H8Z" fill="#0b1440" opacity=".1"/>' + (item.extra || "") + '<rect id="livewet' + i + '" x="-34" width="68" height="80" fill="#14205c" opacity=".5"/></g>' +
            '<rect x="' + -item.pin + '" y="-5" ' + pin + '<rect x="' + (item.pin - 5) + '" y="-5" ' + pin + '</g>' +
            '<g id="livedrops' + i + '" fill="#bfe6ff">' + times(3, function(k) {return '<path id="livedrop' + i + k + '" d="M' + [-11, 3, 13][k] + ',0q4,7 0,9q-4,-2 0,-9"/>';}) + '</g></g>' +
            '<text id="livelabel' + i + '" y="98" text-anchor="middle" font-size="14" font-weight="700" stroke="#14205c" stroke-width="3.5" stroke-opacity=".55" paint-order="stroke"></text></g>';
      }).join("");
   drawn = true;
   if (window.IntersectionObserver) {new IntersectionObserver(function(e) {visible = e[0].isIntersecting;}).observe($("liveart"));}
   window.addEventListener("resize", function() {if (isLive()) {resize(); frame();}});
   requestAnimationFrame(move);
}
// on a phone the whole clothesline fits the width; on a wide screen there is more sky and city at the sides
function resize() {
   var box = document.querySelector(".hero").getBoundingClientRect();
   if (!box.width) {return;}
   width = Math.max(404, 460 * box.width / box.height);
   var height = width * box.height / box.width;
   $("liveart").setAttribute("viewBox", (200 - width / 2) + " " + (480 - height) + " " + width + " " + height);
}

function mix(a, b, k) {
   function rgb(c) {return [1, 3, 5].map(function(i) {return parseInt(c.slice(i, i + 2), 16);});}
   a = rgb(a); b = rgb(b);
   return "#" + a.map(function(v, i) {return Math.round(v + (b[i] - v) * k).toString(16).padStart(2, "0");}).join("");
}
// the top and the bottom of the sky by the hour
var SKY = [[0, "#0b1440", "#25337f"], [5, "#141f5e", "#4a4d99"], [6.3, "#3f5fae", "#f2a27f"], [8, "#2f7fcc", "#a9d8f5"], [16, "#2f7fcc", "#a5d5f2"],
   [18, "#4767b5", "#ffab73"], [19.5, "#1a2768", "#7a5a9e"], [21, "#0b1440", "#25337f"], [24, "#0b1440", "#25337f"]];

function frame() {
   var i = indexAt(time), h = sunHour(time), wet = rainAt(i), cloud = weekcloud && weekcloud[i] != null ? weekcloud[i] / 100 : wet ? 1 : 0.3;
   var k = 1;
   while (k < SKY.length - 1 && SKY[k][0] <= h) {k++;}
   var a = SKY[k - 1], b = SKY[k], z = (h - a[0]) / (b[0] - a[0]), dark = h < 6 || h > 19;
   function gray(c) {return mix(c, dark ? "#1a2145" : "#66788f", cloud * 0.72);}
   $("livesky0").setAttribute("stop-color", gray(mix(a[1], b[1], z)));
   $("livesky1").setAttribute("stop-color", gray(mix(a[2], b[2], z)));
   [["livesun", (h - 6) / 12.5], ["livemoon", (h + 24 - 18.5) % 24 / 12]].forEach(function(s) {
      var up = s[1] >= -0.06 && s[1] <= 1.06;
      $(s[0]).style.display = up ? "" : "none";
      if (up) {$(s[0]).setAttribute("transform", "translate(" + (200 + width * (s[1] - 0.5) * 0.86) + " " + (372 - Math.sin(s[1] * Math.PI) * 232) + ")");}
   });
   $("livesun").style.opacity = 1 - cloud * 0.85;
   $("livestars").style.opacity = (h < 6 ? 1 - Math.max(0, h - 4.5) / 1.5 : Math.min(1, Math.max(0, h - 18.5) / 1.5)) * (1 - cloud);
   $("liveclouds").style.opacity = Math.min(1, cloud * 1.15);
   $("liveclouds").setAttribute("fill", wet ? "#8b99ad" : dark ? "#39436f" : "#ffffff");
   $("liverain").style.display = wet ? "" : "none";
   $("livehills").setAttribute("fill", dark ? "#1d2866" : mix("#6fa6d6", "#77879d", cloud));
   $("livecity").setAttribute("fill", dark ? "#141d52" : mix("#34599f", "#4b5b7d", cloud));
   $("livewindows").setAttribute("fill", dark ? "#ffd166" : "#ffffff");
   $("livewindows").style.opacity = dark ? 0.9 : 0.22;
   var d = new Date(time), minutes = d.getHours() * 60 + d.getMinutes();
   $("livehourhand").setAttribute("transform", "rotate(" + minutes / 2 + " 200 " + CLOCK + ")");
   $("liveminutehand").setAttribute("transform", "rotate(" + minutes * 6 + " 200 " + CLOCK + ")");
   items.forEach(function(item, n) {
      var p = plan[n], m = item.moisture[Math.min(item.moisture.length - 1, Math.round((time - playFrom) / STEP))];
      var rained = wet && (!p.dry || p.rain), dry = !p.rain && p.dry && time >= p.dry - STEP && !rained;
      item.wet = dry ? 0 : Math.max(0, Math.min(1, (m - 0.08) / 0.52));
      $("livewet" + n).setAttribute("y", dry ? 90 : item.height * (1 - item.wet));
      $("livelabel" + n).textContent = p.rain ? "\u2602" : dry ? "\u2713" : p.dry ? hourOnly(p.dry) : "";
      $("livelabel" + n).setAttribute("fill", dry ? "#ffe08a" : "#ffffff");
      $("livedrops" + n).style.display = m > 0.36 && !dry ? "" : "none";
   });
   wind = weekwind10[i];
   var imperial = units === "imperial";
   var parts = [formatTime(d), Math.round(fromCelsius(weekt2[i])) + (imperial ? "\u00B0F" : "\u00B0C"), wet ? "\u2602" : Math.round(fromKmh(wind)) + (imperial ? " mph" : " km/h")];
   parts.forEach(function(text, n) {$("liveclock").children[n].textContent = text;});
}

var phase = 0, before = 0;
function move(now) {
   requestAnimationFrame(move);
   var dt = Math.min(0.05, (now - before) / 1000 || 0);
   before = now;
   if (!isLive() || !visible) {return;}
   if (playing) {
      playing += dt;
      var q = Math.min(1, playing / 4.5);
      time = q >= 1 ? playTo : playFrom + (playTo - playFrom) * (1 - Math.pow(1 - q, 1.6));
      if (q >= 1) {playing = 0;}
      frame();
   }
   if (still) {return;}
   phase += dt * (1.3 + wind / 9);
   items.forEach(function(item, i) {
      if (!hung[i]) {return;}
      var amp = Math.min(24, wind * 0.75) * (1 - 0.45 * (item.wet || 0));
      $("livesway" + i).setAttribute("transform", "rotate(" + (amp * 0.38 + amp * 0.62 * Math.sin(phase + i * 1.3)).toFixed(2) + ") skewX(" + (amp * 0.3 * Math.sin(phase * 1.7 + i)).toFixed(2) + ")");
      for (var k = 0; k < 3; k++) {
         var u = (now / 1100 + k * 0.37 + i * 0.21) % 1;
         $("livedrop" + i + k).setAttribute("transform", "translate(0 " + (item.height * 1.08 + u * u * 62).toFixed(1) + ")");
         $("livedrop" + i + k).style.opacity = 1 - u;
      }
   });
   $("liveclouds").setAttribute("transform", "translate(" + (Math.sin(now / 24000) * 60).toFixed(1) + " 0)");
   $("liverain").setAttribute("transform", "translate(0 " + (now / 2.2 % 460).toFixed(1) + ")");
}

// --- the page around it ---

// the install button and its hints move from the header to below the answer
function placeInstall(live) {
   ["install", "installhint", "installmenu"].forEach(function(id) {
      if (live) {$("liveinstall").appendChild($(id));} else {document.querySelector(".hero .scene").before($(id));}
   });
}
document.querySelectorAll("[data-live]").forEach(function(e) {
   if (e.dataset.live === "lplay") {e.setAttribute("aria-label", msg("lplay"));} else {e.textContent = msg(e.dataset.live);}
});
$("liveplay").addEventListener("click", play);
$("liveat").addEventListener("change", function() {
   if (!this.value) {resetHangTime();} else {hangInput.value = this.value; hangInput.dataset.chosen = "1";}
   track("live_when", { choice: "other" });
   recalcIfReady();
   showAnswer();
});
$("livemore").addEventListener("click", function() {
   var open = document.body.classList.toggle("more");
   this.setAttribute("aria-expanded", String(open));
});
$("livesend").addEventListener("click", function() {track("live_send");});
window.updateLive = updateLive;

// the place of the last forecast is kept in this browser only, so the next visit starts with the answer
var saved = null;
try {saved = JSON.parse(localStorage.getItem("place"));} catch (e) {}
if (saved && isFinite(saved[0]) && isFinite(saved[1])) {
   latitude = saved[0];
   longitude = saved[1];
   getweather().then(function() {
      track("use_forecast", { result: "saved_place" });
      doCalc();
      updateLive();
   }).catch(function() {});
}
})();
