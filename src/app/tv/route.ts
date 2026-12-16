import { currentTenantId } from "@/lib/db";
import { mainBranch } from "@/lib/queue";
import { tvState, type TvState } from "@/lib/tv/state";

/**
 * Queue screen for TVs (e.g. LG webOS signage). TV browsers run old engines that ignore the app's
 * modern CSS, so this page is plain HTML with its own simple styles (sizes in vw, no CSS layers,
 * variables or grid) and old-style JavaScript (no fetch, no arrow functions). It polls /tv/data
 * every 2 seconds and plays /tv/chime.wav when a token is called. Open <site>/tv on the TV.
 */
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const calledHtml = (s: TvState) =>
  s.called.length
    ? s.called.map((c, i) => `<div class="call${i === 0 ? " first" : ""}"><span class="tok">${esc(c.token)}</span><span class="desk">Desk ${c.desk}</span></div>`).join("")
    : `<div class="wait">Please wait to be called</div>`;
const nextHtml = (s: TvState) =>
  s.next.length
    ? s.next.map((n) => `<div class="row"><span class="tok sm">${esc(n.token)}</span><span class="lbl">${esc(n.label)}</span></div>`).join("")
    : `<div class="none">No one waiting</div>`;

export async function GET() {
  const tenantId = currentTenantId();
  const [s, br] = await Promise.all([tvState(tenantId), mainBranch(tenantId)]);
  const place = esc((br?.name ?? "Service center").toUpperCase());
  const html = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Now serving</title>
<style>
html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#001d55;color:#fff;font-family:Arial,Helvetica,sans-serif}
.top{position:absolute;left:4vw;right:4vw;top:2.6vw;height:4vw;border-bottom:1px solid rgba(255,255,255,.18)}
.top img{height:1.9vw;vertical-align:middle}
.top .place{display:inline-block;margin-left:2vw;font-size:1.1vw;letter-spacing:.3em;color:#b1bfd1;vertical-align:middle}
.top .clock{position:absolute;right:0;top:0;font-size:2vw;font-weight:bold}
.col{position:absolute;top:9vw;bottom:5vw}
.left{left:4vw;width:52vw}
.right{right:4vw;width:34vw}
.eyebrow{font-size:1.2vw;letter-spacing:.3em;color:#b1bfd1;margin:0 0 1.6vw}
.call{margin-bottom:1.6vw;padding:1.4vw 2vw;background:rgba(255,255,255,.08);border-radius:1vw;opacity:.6}
.call.first{opacity:1;background:#fff;color:#001d55}
.call .tok{font-size:6vw;font-weight:bold;letter-spacing:.04em}
.call.first .tok{font-size:9vw}
.call .desk{float:right;font-size:2.6vw;margin-top:2vw}
.call.first .desk{margin-top:3.4vw;font-size:3.4vw;color:#8a6339;font-weight:bold}
.flash{-webkit-animation:flash 1s ease-in-out 4;animation:flash 1s ease-in-out 4}
@-webkit-keyframes flash{50%{background:#a2865c;color:#fff}}
@keyframes flash{50%{background:#a2865c;color:#fff}}
.wait{font-size:3.4vw;color:#d9dee8;margin-top:2vw}
.row{padding:1vw 0;border-bottom:1px solid rgba(255,255,255,.14);font-size:1.8vw}
.row .tok{font-size:2.8vw;font-weight:bold;display:inline-block;width:11vw}
.row .lbl{color:#b1bfd1}
.none{font-size:2.2vw;color:#b1bfd1}
.foot{position:absolute;left:4vw;right:4vw;bottom:1.8vw;font-size:1.3vw;color:#b1bfd1}
#snd{position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(0,10,40,.82);display:none;text-align:center}
#snd div{margin-top:16vw;font-size:2.6vw}
#snd button{margin-top:2.4vw;font-size:2.2vw;padding:1.2vw 3vw;border:0;border-radius:3vw;background:#fff;color:#001d55;font-weight:bold}
#snd button:focus{outline:.4vw solid #a2865c}
</style>
</head><body>
<div class="top"><img src="/brand/jashanmal-horizontal-white.png" alt="Jashanmal"><span class="place">${place}</span><span class="clock" id="clock"></span></div>
<div class="col left"><p class="eyebrow">NOW SERVING</p><div id="called">${calledHtml(s)}</div></div>
<div class="col right"><p class="eyebrow">NEXT</p><div id="next">${nextHtml(s)}</div></div>
<div class="foot">Booked a time? You are called first once you have checked in.</div>
<audio id="chime" src="/tv/chime.wav" preload="auto"></audio>
<div id="snd"><div>Sound is off on this screen.</div><button id="sndbtn" type="button">Press OK to turn on sound</button></div>
<script>
(function () {
  var key = ${JSON.stringify(s.callKey)};
  var audio = document.getElementById("chime");
  var snd = document.getElementById("snd");
  var unlocked = false;
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function chime() {
    try { audio.currentTime = 0; var p = audio.play(); if (p && p.then) p.then(null, function () { showSound(); }); } catch (e) {}
  }
  function showSound() { if (unlocked) return; snd.style.display = "block"; var b = document.getElementById("sndbtn"); if (b && b.focus) b.focus(); }
  function unlock() {
    unlocked = true; snd.style.display = "none";
    chime();
  }
  // Browsers that block sound until a key press: show the button; the remote's OK key turns sound on.
  try {
    audio.volume = 0;
    var t = audio.play();
    if (t && t.then) t.then(function () { unlocked = true; audio.pause(); audio.volume = 1; }, function () { audio.volume = 1; showSound(); });
    else { audio.pause(); audio.volume = 1; unlocked = true; }
  } catch (e) { audio.volume = 1; showSound(); }
  document.getElementById("sndbtn").onclick = unlock;
  document.onkeydown = function (e) { var k = e.keyCode || e.which; if (k === 13 || k === 32) unlock(); };

  function render(s) {
    var c = "";
    if (!s.called.length) c = '<div class="wait">Please wait to be called</div>';
    for (var i = 0; i < s.called.length; i++) c += '<div class="call' + (i === 0 ? " first" : "") + '"><span class="tok">' + esc(s.called[i].token) + '</span><span class="desk">Desk ' + s.called[i].desk + "</span></div>";
    var n = "";
    if (!s.next.length) n = '<div class="none">No one waiting</div>';
    for (var j = 0; j < s.next.length; j++) n += '<div class="row"><span class="tok sm">' + esc(s.next[j].token) + '</span><span class="lbl">' + esc(s.next[j].label) + "</span></div>";
    document.getElementById("called").innerHTML = c;
    document.getElementById("next").innerHTML = n;
    if (s.callKey && s.callKey !== key) {
      var first = document.querySelector(".call.first");
      if (first) first.className += " flash";
      chime();
    }
    key = s.callKey;
  }
  function poll() {
    var x = new XMLHttpRequest();
    x.open("GET", "/tv/data?t=" + new Date().getTime(), true);
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      if (x.status === 200) { try { render(JSON.parse(x.responseText)); } catch (e) {} }
      setTimeout(poll, 2000);
    };
    x.send();
  }
  setTimeout(poll, 2000);
  function clock() {
    // Dubai time (UTC+4, no daylight saving), whatever time zone the TV is set to.
    var d = new Date(), h = (d.getUTCHours() + 4) % 24, m = d.getUTCMinutes();
    document.getElementById("clock").innerHTML = (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }
  clock(); setInterval(clock, 10000);
})();
</script>
</body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
