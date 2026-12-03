/* Patch cables: from each [data-jack="n"] to its [data-plug="n"], running down the left
   gutter of [data-run]. Drawn progressively as the reader scrolls; fully drawn when
   reduced motion is preferred. Re-measured on resize and font load. */
{
  const run = document.querySelector("[data-run]");
  const svg = run && run.querySelector("svg.cables");
  if (run && svg) {
    const NS = "http://www.w3.org/2000/svg";
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let cables = [];

    const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

    function build() {
      const box = run.getBoundingClientRect();
      const padL = parseFloat(getComputedStyle(run).paddingLeft) || 0;
      const gutter = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--gutter")) || 60;
      const plugs = [...run.querySelectorAll("[data-plug]")].sort((a, b) => a.dataset.plug - b.dataset.plug);
      const n = plugs.length;
      const narrow = innerWidth < 600;
      const w = narrow ? 3.6 : 6;
      const plugLeft = padL + gutter - (narrow ? 22 : 30);
      const laneMin = padL + 3 + w / 2, laneMax = plugLeft - 6 - w / 2;
      const laneX = (i) => (n === 1 ? laneMin + (laneMax - laneMin) * 0.4 : laneMax - (laneMax - laneMin) * (i / (n - 1)));
      plugs.forEach((_, i) => run.style.setProperty(`--lane-${i + 1}`, `${laneX(i) - padL}px`));

      svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
      svg.innerHTML = "";
      cables = plugs.map((plug, i) => {
        const jack = run.querySelector(`[data-jack="${plug.dataset.plug}"]`);
        if (!jack) return null;
        const j = jack.getBoundingClientRect(), p = plug.getBoundingClientRect();
        const sx = j.left + j.width / 2 - box.left, sy = j.top + j.height * 0.55 - box.top;
        const ex = p.left - box.left + 2, ey = p.top + p.height / 2 - box.top;
        const lx = laneX(i), r = rand(97 + i * 131);
        const turn = sy + Math.max(34, j.height) + i * (narrow ? 10 : 16);
        let d = `M${sx},${sy} L${sx},${turn - 24} C${sx},${turn + 6} ${lx},${turn - 10} ${lx},${turn + 30}`;
        // a slightly hand-hung run down the lane
        let y = turn + 30;
        const end = ey - 46;
        while (y < end - 40) {
          const step = Math.min(160 + r() * 140, end - y);
          const sway = (r() - 0.5) * (narrow ? 1.6 : 3.2);
          d += ` C${lx + sway},${y + step * 0.33} ${lx - sway},${y + step * 0.66} ${lx},${y + step}`;
          y += step;
        }
        d += ` L${lx},${end} C${lx},${ey - 6} ${ex - 26},${ey} ${ex},${ey}`;
        const color = getComputedStyle(plug).backgroundColor;
        const g = document.createElementNS(NS, "g");
        const mk = (cls, attrs) => { const el = document.createElementNS(NS, "path"); el.setAttribute("d", d); el.setAttribute("class", cls); for (const k in attrs) el.setAttribute(k, attrs[k]); g.appendChild(el); return el; };
        const layers = [
          mk("jacket", { stroke: "#000", "stroke-opacity": ".18", "stroke-width": w + 1.5, transform: "translate(1.2 1.8)" }),
          mk("jacket", { stroke: color, "stroke-width": w }),
          mk("shine", { "stroke-width": Math.max(1, w * 0.22), transform: `translate(${-w * 0.2} 0)` }),
        ];
        svg.appendChild(g);
        const len = layers[1].getTotalLength();
        const table = [];
        for (let k = 0; k <= 240; k++) { const L = (len * k) / 240; table.push([L, layers[1].getPointAtLength(L).y]); }
        return { layers, len, table, plug };
      }).filter(Boolean);
      paint();
    }

    function paint() {
      const top = run.getBoundingClientRect().top;
      const tip = innerHeight * 0.82 - top;
      for (const c of cables) {
        let drawn = c.len;
        if (!still.matches) {
          drawn = 0;
          for (const [L, y] of c.table) { if (y <= tip) drawn = L; else break; }
        }
        for (const el of c.layers) { el.style.strokeDasharray = `${c.len} ${c.len}`; el.style.strokeDashoffset = String(c.len - drawn); }
        c.plug.classList.toggle("seated", drawn >= c.len - 1);
      }
    }

    let queued = false;
    const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } };
    addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(() => build());
    ro.observe(run);
    if (document.fonts) document.fonts.ready.then(build);
    still.addEventListener?.("change", paint);
    build();
  }
}
