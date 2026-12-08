// ==UserScript==
// @name         Line Rider AI Track Drawer (prototype)
// @namespace    local.linerider.ai.draw
// @version      0.2.0
// @description  Generate a track preview, then add its lines directly to the current Line Rider track.
// @match        https://www.linerider.com/*
// @match        https://linerider.com/*
// @grant        none
// ==/UserScript==

(() => {
  "use strict";
  if (window.__lrAiDrawInstalled) return;
  window.__lrAiDrawInstalled = true;

  const style = document.createElement("style");
  style.textContent = `
    #lr-ai-panel{position:fixed;z-index:999999;right:12px;top:82px;width:min(340px,calc(100vw - 24px));max-height:80vh;overflow:auto;background:#fff;color:#222;border:1px solid #bbb;border-radius:12px;box-shadow:0 5px 24px #0003;font:14px Arial,sans-serif;padding:12px}
    #lr-ai-panel *{box-sizing:border-box}#lr-ai-panel button,#lr-ai-panel input{font:inherit}
    #lr-ai-panel button{border:0;border-radius:8px;padding:9px 11px;background:#1976d2;color:white}
    #lr-ai-panel button.secondary{background:#e8e8e8;color:#222}
    #lr-ai-panel input{width:100%;padding:10px;border:1px solid #aaa;border-radius:8px;margin:8px 0}
    #lr-ai-preview{width:100%;height:150px;border:1px solid #ddd;border-radius:8px;background:#fff;display:block;margin:10px 0}
    #lr-ai-status{font-size:12px;color:#555;line-height:1.4;margin-top:8px}
    #lr-ai-toggle{position:fixed;z-index:999999;right:12px;top:42px;border:0;border-radius:20px;padding:9px 13px;background:#1976d2;color:white;font:bold 13px Arial,sans-serif;box-shadow:0 2px 8px #0003}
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
      <strong>Line Rider AI — Track Drawer</strong>
      <button class="secondary" id="lr-ai-close" style="padding:5px 9px">✕</button>
    </div>
    <label for="lr-ai-prompt">Describe a track section</label>
    <input id="lr-ai-prompt" value="A big loop followed by a jump" maxlength="160">
    <button id="lr-ai-generate" style="width:100%">Generate preview</button>
    <svg id="lr-ai-preview" viewBox="0 0 600 220" role="img" aria-label="Generated track preview">
      <path d="M20 160 L580 160" stroke="#eee" stroke-width="1"/>
      <text x="300" y="110" text-anchor="middle" fill="#888" font-size="16">Your preview appears here</text>
    </svg>
    <button id="lr-ai-add" style="width:100%">Add to my current track</button>
    <div id="lr-ai-status">Preview first, then tap Add to my current track. This prototype draws simple generated shapes directly into the open track.</div>
  `;
  panel.hidden = true;
  document.body.appendChild(panel);

  let lastLines = [];

  function buildLines(prompt) {
    const p = prompt.toLowerCase();
    const lines = [];
    const add = (x1, y1, x2, y2) => lines.push({ x1, y1, x2, y2, type: 0, flipped: false, leftExtended: false, rightExtended: false });
    let x = 0, y = 0;
    if (p.includes("loop")) {
      const cx = 55, cy = -42, r = 34, count = 36;
      let prev = [cx + r, cy];
      for (let i = 1; i <= count; i++) {
        const a = Math.PI * 2 * i / count;
        const next = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
        add(prev[0], prev[1], next[0], next[1]);
        prev = next;
      }
      x = cx + r; y = cy;
    } else {
      add(0, 0, 18, 0); x = 18;
    }
    if (p.includes("jump")) {
      add(x, y, x + 18, y + 8);
      add(x + 18, y + 8, x + 34, y + 28);
      add(x + 55, y + 2, x + 72, y - 8);
      add(x + 72, y - 8, x + 92, y - 4);
    } else if (p.includes("zig")) {
      for (let i = 0; i < 8; i++) {
        const nx = x + 12, ny = y + (i % 2 ? -13 : 13);
        add(x, y, nx, ny); x = nx; y = ny;
      }
    } else if (p.includes("hill")) {
      let prev = [x, y];
      for (let i = 1; i <= 40; i++) {
        const nx = x + i * 3, ny = y - Math.sin(i / 40 * Math.PI * 2) * 22;
        add(prev[0], prev[1], nx, ny); prev = [nx, ny];
      }
    } else if (!p.includes("loop") && !p.includes("jump")) {
      add(x, y, x + 28, y + 10); add(x + 28, y + 10, x + 50, y + 5);
    }
    return lines;
  }

  function render(lines) {
    const svg = panel.querySelector("#lr-ai-preview");
    svg.replaceChildren();
    if (!lines.length) return;
    const coords = lines.flatMap(l => [[l.x1,l.y1],[l.x2,l.y2]]);
    const minX = Math.min(...coords.map(v => v[0])), maxX = Math.max(...coords.map(v => v[0]));
    const minY = Math.min(...coords.map(v => v[1])), maxY = Math.max(...coords.map(v => v[1]));
    const scale = Math.min(540 / Math.max(1,maxX-minX), 170 / Math.max(1,maxY-minY));
    const ox = 30 - minX * scale, oy = 110 - ((minY+maxY)/2) * scale;
    for (const l of lines) {
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", ox + l.x1 * scale); line.setAttribute("y1", oy + l.y1 * scale);
      line.setAttribute("x2", ox + l.x2 * scale); line.setAttribute("y2", oy + l.y2 * scale);
      line.setAttribute("stroke", "#245b82"); line.setAttribute("stroke-width", "2.6");
      line.setAttribute("stroke-linecap", "round"); svg.appendChild(line);
    }
  }

  function status(message) { panel.querySelector("#lr-ai-status").textContent = message; }
  function generate() {
    const prompt = panel.querySelector("#lr-ai-prompt").value.trim();
    if (!prompt) { status("Type a description first."); return; }
    lastLines = buildLines(prompt);
    render(lastLines);
    status(`Preview ready (${lastLines.length} lines). Your current track has not changed yet.`);
  }

  function addToTrack() {
    if (!lastLines.length) { status("Generate a preview first."); return; }
    const store = window.store;
    if (!store || typeof store.dispatch !== "function") {
      status("Couldn't find Line Rider's editor store. Refresh the page and check that mods are enabled.");
      return;
    }
    try {
      const state = store.getState();
      const cam = state.camera && state.camera.editorPosition ? state.camera.editorPosition : { x: 0, y: 0 };
      const layers = state.simulator && state.simulator.engine && state.simulator.engine.engine && state.simulator.engine.engine.state
        ? state.simulator.engine.engine.state.layers : null;
      const baseLayer = Array.isArray(layers) ? (layers[0] && layers[0].id) : (layers && typeof layers.first === "function" ? layers.first().id : (layers && typeof layers.get === "function" && layers.get(0) ? layers.get(0).id : 0));
      const newLines = lastLines.map(l => ({
        ...l,
        x1: l.x1 + (cam.x || 0), y1: l.y1 + (cam.y || 0),
        x2: l.x2 + (cam.x || 0), y2: l.y2 + (cam.y || 0),
        layer: baseLayer
      }));
      store.dispatch({ type: "UPDATE_LINES", payload: { linesToRemove: null, linesToAdd: newLines } });
      store.dispatch({ type: "COMMIT_TRACK_CHANGES" });
      store.dispatch({ type: "REVERT_TRACK_CHANGES" });
      status(`Added ${newLines.length} lines to your current track. If they aren't visible, check the editor view and undo if needed.`);
    } catch (error) {
      console.error("Line Rider AI draw error:", error);
      status("Couldn't add the lines. The site's editor API may have changed; check the browser console for details.");
    }
  }

  toggle.addEventListener("click", () => { panel.hidden = !panel.hidden; });
  panel.querySelector("#lr-ai-close").addEventListener("click", () => { panel.hidden = true; });
  panel.querySelector("#lr-ai-generate").addEventListener("click", generate);
  panel.querySelector("#lr-ai-add").addEventListener("click", addToTrack);
})();
