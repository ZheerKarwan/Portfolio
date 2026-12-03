/* Homelab architecture diagram: two hand-placed layouts (wide and narrow),
   selectable parts, and a six-step "follow a request" walkthrough. */
{
  const svg = document.getElementById("schematic");
  const box = svg.closest(".diagram");
  const $ = (id) => document.getElementById(id);
  const pTitle = $("pTitle"), pText = $("pText"), prev = $("prev"), next = $("next"), count = $("count");

  const NODES = {
    dev:   ["My devices", "laptop, phone, desktop, TV", "Each one runs the Tailscale client. That client is the only way in from outside the house."],
    wifi:  ["Home Wi-Fi", "offline fallback", "When the internet is down, devices on home Wi-Fi can still open the 10 web interfaces directly. DNS, the proxy, the photo library and remote desktop stay VPN-only."],
    vpn:   ["Tailscale VPN", "encrypted mesh", "An encrypted WireGuard mesh between my devices and the server. No router ports are open, and public tunnels are deliberately not used."],
    dns:   ["Pi-hole", "private DNS", "Answers lookups for my domain from 13 explicit records. Any other name under my domain goes to public DNS, so my real website and email keep working."],
    npm:   ["Nginx Proxy Manager", "routes by hostname", "Reads the hostname the browser asked for and forwards the request to the right container by name, over a shared Docker network. Its own admin page is only reachable through itself."],
    rd:    ["RustDesk server", "remote desktop relay", "My own ID and relay server for remote desktop, reachable only over the VPN."],
    media: ["Media stack", "11 containers", "Jellyfin for streaming with hardware transcoding, library management and download automation, subtitles, a request page for the household, file sharing and dashboards."],
    app:   ["Photo and video library", "self-built, local AI", "My own app: FastAPI, React and local AI. Served over HTTPS through Tailscale Serve, with its files in an encrypted folder."],
    nvme:  ["NVMe SSD", "system, configs, backups", "The operating system, every app's configuration and the nightly backups."],
    hdd:   ["4 TB hard drive", "media, downloads, files", "The media library, downloads and the file share. Docker waits for it to mount before starting."],
    enc:   ["Encrypted folder", "gocryptfs, on the HDD", "Holds the photo library's files. The decrypted view lives outside the media path, so no other container can see it. If unlocking fails, the app refuses to start."],
  };

  const LAYOUT = {
    wide: {
      vb: [980, 620],
      nodes: { dev:[20,90,180], wifi:[20,342,180], vpn:[250,90,160], dns:[475,90,200], npm:[475,180,200], rd:[475,270,200],
               media:[735,90,200], app:[735,235,200], nvme:[475,420,200], hdd:[735,420,200], enc:[735,510,200] },
      groups: [[440,15,525,590,"Home server, Ubuntu 26.04 and Docker",1],[460,55,230,305,"Compose project: infra"],[720,55,230,125,"Compose project: media-server"],
               [720,200,230,125,"Compose project: archive"],[460,385,490,205,"Storage"]],
      wires: { dev_vpn:"M200,120 H250", vpn_dns:"M410,112 H475", vpn_npm:"M410,128 H448 V210 H475",
               npm_media:"M675,210 H705 V120 H735", npm_app:"M675,218 H705 V265 H735",
               wifi_media:"M200,372 H712 V135 H735", media_hdd:"M935,120 H955 V450 H935", app_enc:"M935,272 H947 V540 H935",
               infra_nvme:"M575,360 V420" },
      labels: [["LAN fallback, web interfaces only",214,392],["configs",584,398]],
    },
    narrow: {
      vb: [380, 790],
      nodes: { dev:[10,10,170], wifi:[200,10,170], vpn:[10,110,170], dns:[23,262,159], npm:[200,262,162], rd:[23,337,159],
               media:[23,457,154], app:[208,457,154], nvme:[23,600,159], hdd:[200,600,162], enc:[200,668,162] },
      groups: [[5,200,370,575,"Home server, Ubuntu and Docker",1],[15,235,355,175,"Compose project: infra"],[15,430,170,120,"media-server"],
               [200,430,170,120,"archive"],[15,570,355,190,"Storage"]],
      wires: { dev_vpn:"M95,68 V110", vpn_dns:"M95,168 V262", vpn_npm:"M180,139 H281 V262",
               npm_media:"M281,320 V420 H100 V457", npm_app:"M305,320 V457",
               wifi_media:"M370,39 H376 V425 H192 V486 H177", media_hdd:"M100,515 V585 H260 V600", app_enc:"M340,515 V560 H372 V697 H362",
               infra_nvme:"M19,410 V629 H23" },
      labels: [["fallback",318,419]],
    },
  };

  const STEPS = [
    ["I type a hostname", "On my laptop or phone I open jellyfin.<my-domain>. Nothing about that address is public.", ["dev"], []],
    ["The lookup goes through the VPN", "My device sees that Tailscale split DNS owns my domain, so it sends the lookup through the encrypted tunnel to Pi-hole on the server.", ["dev","vpn","dns"], ["dev_vpn","vpn_dns"]],
    ["Pi-hole answers privately", "Pi-hole replies with the server's private VPN address. Other names under my domain go to public DNS, so my real website and email are never shadowed. That's why there's no wildcard record.", ["dns"], ["vpn_dns"]],
    ["The browser reaches the proxy", "The browser connects to Nginx Proxy Manager on the server, still inside the tunnel.", ["dev","vpn","npm"], ["dev_vpn","vpn_npm"]],
    ["The proxy picks the container", "It reads the hostname from the request and forwards it to the right container by name, over a shared Docker network.", ["npm","media"], ["npm_media"]],
    ["The answer comes back", "Jellyfin responds along the same path. At no point was anything reachable from the public internet.", ["media","npm","vpn","dev"], ["npm_media","vpn_npm","dev_vpn"]],
  ];

  let step = -1, picked = null, mode = "";
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function draw() {
    const m = box.clientWidth < 600 ? "narrow" : "wide";
    if (m === mode) return paint();
    mode = m;
    const L = LAYOUT[m];
    svg.setAttribute("viewBox", `0 0 ${L.vb[0]} ${L.vb[1]}`);
    let s = "";
    for (const [x, y, w, h, t, outer] of L.groups)
      s += `<rect class="group" x="${x}" y="${y}" width="${w}" height="${h}" rx="${outer ? 12 : 8}"${outer ? ' style="stroke:var(--ink);stroke-dasharray:none;stroke-width:1.5"' : ""}/><text class="glabel" x="${x + 10}" y="${y + 18}">${esc(t)}</text>`;
    for (const [id, d] of Object.entries(L.wires)) s += `<path class="wire${id === "wifi_media" ? " lan" : ""}" data-w="${id}" d="${d}"/>`;
    for (const [t, x, y] of L.labels) s += `<text class="wlabel" x="${x}" y="${y}">${esc(t)}</text>`;
    const fs = m === "narrow" ? 13 : 15;
    for (const [id, [x, y, w]] of Object.entries(L.nodes)) {
      const [name, sub] = NODES[id];
      s += `<g class="node" data-n="${id}" tabindex="0" role="button" aria-label="${esc(name)}, ${esc(sub)}"><rect x="${x}" y="${y}" width="${w}" height="58" rx="7"/>
        <text x="${x + 12}" y="${y + 25}" style="font-size:${fs}px">${esc(name)}</text><text class="small" x="${x + 12}" y="${y + 44}">${esc(sub)}</text></g>`;
    }
    svg.innerHTML = s;
    paint();
  }

  function paint() {
    let nodes = [], wires = [];
    if (step >= 0) [, , nodes, wires] = STEPS[step];
    else if (picked) nodes = [picked];
    svg.querySelectorAll(".node").forEach((g) => g.classList.toggle("on", nodes.includes(g.dataset.n)));
    svg.querySelectorAll(".wire").forEach((p) => p.classList.toggle("on", wires.includes(p.dataset.w)));
    // keep highlighted wires on top
    wires.forEach((w) => { const p = svg.querySelector(`[data-w="${w}"]`); if (p) svg.insertBefore(p, svg.querySelector(".node")); });
  }

  function show() {
    if (step >= 0) {
      const [t, x] = STEPS[step];
      pTitle.textContent = t; pText.textContent = x;
      count.textContent = `Step ${step + 1} of ${STEPS.length}`;
      prev.disabled = step === 0;
      next.textContent = step === STEPS.length - 1 ? "Start again" : "Next step";
    } else {
      count.textContent = ""; prev.disabled = true; next.textContent = "Follow a request";
    }
    paint();
  }

  next.addEventListener("click", () => { picked = null; step = step >= STEPS.length - 1 ? 0 : step + 1; show(); });
  prev.addEventListener("click", () => { if (step > 0) { step--; show(); } });
  function pick(id) {
    step = -1; picked = id;
    const [name, sub, role] = NODES[id];
    pTitle.textContent = name; pText.textContent = role;
    show();
  }
  svg.addEventListener("click", (e) => { const g = e.target.closest(".node"); if (g) pick(g.dataset.n); });
  svg.addEventListener("keydown", (e) => {
    const g = e.target.closest(".node");
    if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(g.dataset.n); }
  });
  const ro = new ResizeObserver(draw);
  ro.observe(box);
  draw();
}
