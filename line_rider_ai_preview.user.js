// ==UserScript==
// @name         Line Rider AI Track Preview (prototype)
// @namespace    local.linerider.ai.preview
// @version      0.1.0
// @description  Create a prompt-based track preview and export it as a .track.json file.
// @match        https://www.linerider.com/*
// @match        https://linerider.com/*
// @grant        none
// ==/UserScript==

(() => {
  "use strict";

  if (window.__lrAiPreviewInstalled) return;
  window.__lrAiPreviewInstalled = true;

  const style = document.createElement("style");
  style.textContent = `
    #lr-ai-panel{position:fixed;z-index:999999;right:12px;top:82px;width:min(340px,calc(100vw - 24px));background:#fff;color:#222;border:1px solid #bbb;border-radius:12px;box-shadow:0 5px 24px #0003;font:14px Arial,sans-serif;padding:12px}
    #lr-ai-panel *{box-sizing:border-box}
    #lr-ai-panel button,#lr-ai-panel input{font:inherit}
    #lr-ai-panel button{border:0;border-radius:8px;padding:9px 11px;background:#1976d2;color:white}
    #lr-ai-panel button.secondary{background:#e8e8e8;color:#222}
    #lr-ai-panel input{width:100%;padding:10px;border:1px solid #aaa;border-radius:8px;margin:8px 0}
    #lr-ai-preview{width:100%;height:150px;border:1px solid #ddd;border-radius:8px;background:#fff;display:block;margin:10px 0}
    #lr-ai-status{font-size:12px;color:#555;line-height:1.4;margin-top:8px}
    #lr-ai-toggle{position:fixed;z-index:999999;right:12px;top:42px;border:0;border-radius:20px;padding:9px 13px;background:#1976d2;color:white;font:bold 13px Arial,sans-serif;box-shadow:0 2px 8px #0003}
    #lr-ai-actions{display:flex;gap:8px}#lr-ai-actions button{flex:1}
  `;
  document.head.appendChild(style);

  const toggle = document.createElement("button");
  toggle.id = "lr-ai-toggle";
  toggle.textContent = "✨ AI Track";
  document.body.appendChild(toggle);

  const panel = document.createElement("section");
  panel.id = "lr-ai-panel";
  panel.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
      <strong>Line Rider AI — Preview</strong>
      <button class="secondary" id="lr-ai-close" style="padding:5px 9px">✕</button>
    </div>
    <label for="lr-ai-prompt">Describe a track section</label>
    <input id="lr-ai-prompt" value="A big loop followed by a jump" maxlength="160">
    <button id="lr-ai-generate" style="width:100%">Generate preview</button>
    <svg id="lr-ai-preview" viewBox="0 0 600 220" role="img" aria-label="Generated track preview">
      <path d="M20 160 L580 160" stroke="#eee" stroke-width="1"/>
      <text x="300" y="110" text-anchor="middle" fill="#888" font-size="16">Your preview appears here</text>
    </svg>
    <div id="lr-ai-actions">
      <button id="lr-ai-download">Download track file</button>
      <button id="lr-ai-redo" class="secondary">Regenerate</button>
    </div>
    <div id="lr-ai-status">Preview only: your current track is not changed. Download creates a separate .track.json file that you can load in Line Rider.</div>
  `;
  panel.hidden = true;
  document.body.appendChild(panel);

  let lastLines = [];

  function buildLines(prompt) {
    const p = prompt.toLowerCase();
    const lines = [];
    const add = (x1, y1, x2, y2) => lines.push({
      id: lines.length + 1, type: 0, x1, y1, x2, y2,
      flipped: false, leftExtended: false, rightExtended: false
    });

    let x = 0;
    let y = 0;
    const step = 12;

    if (p.includes("loop")) {
      // Smooth circular loop approximated by connected short line segments.
      const cx = 55, cy = -42, r = 34, count = 36;
      let prev = [cx + r, cy];
      for (let i = 1; i <= count; i++) {
        const a = (Math.PI * 2 * i) / count;
        const next = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
        add(prev[0], prev[1], next[0], next[1]);
        prev = next;
      }
      x = 55 + r;
      y = cy;
    } else {
      add(0, 0, 18, 0);
      x = 18; y = 0;
    }

    if (p.includes("jump")) {
      add(x, y, x + 18, y + 8);
      add(x + 18, y + 8, x + 34, y + 28);
      add(x + 55, y + 2, x + 72, y - 8);
      add(x + 72, y - 8, x + 92, y - 4);
    } else if (p.includes("zig") || p.includes("zigzag")) {
      for (let i = 0; i < 8; i++) {
        const nx = x + step;
        const ny = y + (i % 2 ? -13 : 13);
        add(x, y, nx, ny);
        x = nx; y = ny;
      }
    } else if (p.includes("hill") || p.includes("hills")) {
      let prev = [x, y];
      for (let i = 1; i <= 40; i++) {
        const nx = x + i * 3;
        const ny = y - Math.sin((i / 40) * Math.PI * 2) * 22;
        add(prev[0], prev[1], nx, ny);
        prev = [nx, ny];
      }
    } else if (!p.includes("loop")) {
      add(x, y, x + 28, y + 10);
      add(x + 28, y + 10, x + 50, y + 5);
    }
    return lines;
  }

  function render(lines) {
    const svg = panel.querySelector("#lr-ai-preview");
    svg.replaceChildren();
    const coords = lines.flatMap(l => [[l.x1, l.y1], [l.x2, l.y2]]);
    const minX = Math.min(...coords.map(v => v[0]));
    const maxX = Math.max(...coords.map(v => v[0]));
    const minY = Math.min(...coords.map(v => v[1]));
    const maxY = Math.max(...coords.map(v => v[1]));
    const scale = Math.min(540 / Math.max(1, maxX - minX), 170 / Math.max(1, maxY - minY));
    const ox = 30 - minX * scale;
    const oy = 110 - ((minY + maxY) / 2) * scale;
    for (const l of lines) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "line");
      path.setAttribute("x1", ox + l.x1 * scale);
      path.setAttribute("y1", oy + l.y1 * scale);
      path.setAttribute("x2", ox + l.x2 * scale);
      path.setAttribute("y2", oy + l.y2 * scale);
      path.setAttribute("stroke", "#245b82");
      path.setAttribute("stroke-width", "2.6");
      path.setAttribute("stroke-linecap", "round");
      svg.appendChild(path);
    }
  }

  function generate() {
    const prompt = panel.querySelector("#lr-ai-prompt").value.trim();
    if (!prompt) {
      panel.querySelector("#lr-ai-status").textContent = "Type a description first.";
      return;
    }
    lastLines = buildLines(prompt);
    render(lastLines);
    panel.querySelector("#lr-ai-status").textContent =
      `Preview ready (${lastLines.length} lines). Your current track has not been changed.`;
  }

  function download() {
    if (!lastLines.length) generate();
    if (!lastLines.length) return;
    const track = {
      label: "AI Track Preview",
      creator: "",
      description: "Generated by Line Rider AI Preview prototype",
      duration: 1200,
      version: "6.2",
      audio: null,
      startPosition: { x: 0, y: 0 },
      riders: [{
        startPosition: { x: 0, y: 0 },
        startVelocity: { x: 0.4, y: 0 },
        remountable: 1
      }],
      layers: [{ id: 0, name: "Base Layer", visible: true, editable: true }],
      script: "",
      lines: lastLines
    };
    const blob = new Blob([JSON.stringify(track, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "line-rider-ai-preview.track.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    panel.querySelector("#lr-ai-status").textContent =
      "Downloaded a separate .track.json file. Load it through Line Rider's file/open control; it does not merge into your current track.";
  }

  toggle.addEventListener("click", () => { panel.hidden = !panel.hidden; });
  panel.querySelector("#lr-ai-close").addEventListener("click", () => { panel.hidden = true; });
  panel.querySelector("#lr-ai-generate").addEventListener("click", generate);
  panel.querySelector("#lr-ai-redo").addEventListener("click", generate);
  panel.querySelector("#lr-ai-download").addEventListener("click", download);
})();
