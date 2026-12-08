// ==UserScript==
// @name         Line Rider AI Track Generator
// @namespace    hfdplays.line-rider-ai
// @version      0.4.0
// @description  Generate varied Line Rider track coordinates with an AI API, preview them, then add them to the current track.
// @match        https://www.linerider.com/*
// @match        https://linerider.com/*
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  if (window.__lrAiGeneratorV03) return;
  window.__lrAiGeneratorV03 = true;

  const css = `
  #lrag-toggle{position:fixed;z-index:2147483000;right:12px;top:48px;border:0;border-radius:22px;padding:10px 14px;background:#6844d6;color:#fff;font:bold 14px system-ui;box-shadow:0 3px 12px #0004}
  #lrag-panel{position:fixed;z-index:2147483000;right:12px;top:92px;width:min(390px,calc(100vw - 24px));max-height:calc(100vh - 110px);overflow:auto;background:#171923;color:#f5f5f7;border:1px solid #45485a;border-radius:14px;padding:13px;box-shadow:0 8px 30px #0007;font:13px system-ui,sans-serif}
  #lrag-panel *{box-sizing:border-box}#lrag-panel label{display:block;font-weight:650;margin:10px 0 5px}#lrag-panel input,#lrag-panel textarea,#lrag-panel select{width:100%;background:#242838;color:#fff;border:1px solid #555b70;border-radius:8px;padding:9px;font:inherit}#lrag-panel textarea{resize:vertical;min-height:62px}#lrag-panel button{border:0;border-radius:8px;padding:9px 11px;font:600 13px system-ui;cursor:pointer}#lrag-panel button:disabled{opacity:.45;cursor:wait}.lrag-primary{background:#7955e8;color:#fff}.lrag-secondary{background:#34394b;color:#fff}.lrag-row{display:flex;gap:8px}.lrag-row>*{flex:1;min-width:0}#lrag-preview{display:block;width:100%;height:180px;background:#f8fafc;border-radius:9px;margin-top:8px;border:1px solid #596071}#lrag-status{font-size:12px;line-height:1.45;color:#c5c9d5;margin-top:9px;white-space:pre-wrap}.lrag-note{font-size:11px;color:#aeb4c4;line-height:1.4;margin-top:7px}
  `;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);

  const toggle = document.createElement('button'); toggle.id = 'lrag-toggle'; toggle.textContent = '✨ AI Track'; document.body.appendChild(toggle);
  const panel = document.createElement('section'); panel.id = 'lrag-panel'; panel.hidden = true;
  panel.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><strong style="font-size:15px">AI Track Generator</strong><button id="lrag-close" class="lrag-secondary">✕</button></div>
    <label for="lrag-provider">AI provider</label>
    <select id="lrag-provider"><option value="openai">OpenAI</option><option value="gemini">Google Gemini</option><option value="nvidia">NVIDIA NIM</option></select>
    <label for="lrag-key">API key</label><input id="lrag-key" type="password" autocomplete="off" placeholder="Paste your API key (not saved)">
    <label for="lrag-model">Model</label><input id="lrag-model" value="gpt-4o-mini" autocomplete="off">
    <label for="lrag-prompt">Describe the track</label><textarea id="lrag-prompt" maxlength="700" placeholder="Example: A smooth downhill, a big vertical loop, then a steep jump and landing">A smooth downhill into a big loop, followed by a long jump and a wavy landing</textarea>
    <div class="lrag-row" style="margin-top:9px"><button id="lrag-generate" class="lrag-primary">✨ Generate preview</button><button id="lrag-clear" class="lrag-secondary">Clear</button></div>
    <label>Track preview</label>
    <svg id="lrag-preview" viewBox="0 0 640 250" role="img" aria-label="AI track preview"><text x="320" y="125" fill="#687080" font-size="17" text-anchor="middle">Your generated track appears here</text></svg>
    <div class="lrag-row" style="margin-top:9px"><button id="lrag-add" class="lrag-primary">Add to current track</button><button id="lrag-redo" class="lrag-secondary">Regenerate</button></div>
    <div id="lrag-status">Enter your own API key and generate a preview. Your existing track is not changed until you tap Add.</div>
    <div class="lrag-note">Privacy: the key is kept only in this panel's memory and sent directly to the selected AI provider. Don't share it or put it in GitHub. NVIDIA model availability and free-tier limits depend on your account. API use may cost money; check with a parent/guardian before using a paid key. This is an unofficial experimental mod.</div>
  `;
  document.body.appendChild(panel);

  const $ = id => panel.querySelector('#lrag-' + id);
  let generatedLines = [];
  let lastPrompt = '';
  const status = msg => { $('status').textContent = msg; };

  $('provider').addEventListener('change', () => {
    const p = $('provider').value;
    $('model').value = p === 'openai' ? 'gpt-4o-mini' : p === 'gemini' ? 'gemini-2.5-flash' : 'meta/llama-3.3-70b-instruct';
  });

  function safeParse(text) {
    let s = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const first = s.indexOf('{'), last = s.lastIndexOf('}');
    if (first >= 0 && last > first) s = s.slice(first, last + 1);
    return JSON.parse(s);
  }

  const instructions = prompt => `You design Line Rider tracks as geometry. Create a varied, rideable track matching this request: ${prompt}\nReturn ONLY JSON in this exact shape: {"lines":[{"x1":0,"y1":0,"x2":20,"y2":5}]}. Coordinates are local to the start point. Use x from 0 to 900 and y from -260 to 260. Use 35 to 180 line segments. Each segment should be a short straight piece forming smooth curves. Connect adjacent segments end-to-start except where the prompt explicitly asks for a gap/jump; a jump should have a clear takeoff and separate landing. Avoid duplicate segments, self-intersections unless requested, huge coordinate jumps, and zero-length lines. Make the shape genuinely match the prompt; vary the geometry rather than using a fixed template. Ensure the track has a sensible start and finish. No markdown, no explanation.`;

  async function askOpenAI(key, model, prompt) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({ model, temperature: 0.9, response_format: { type: 'json_object' }, messages: [
        { role: 'system', content: 'You output valid JSON geometry for Line Rider tracks. Follow the requested schema exactly.' },
        { role: 'user', content: instructions(prompt) }
      ] })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || `OpenAI request failed (${response.status})`);
    return safeParse(data.choices?.[0]?.message?.content || '');
  }

  async function askGemini(key, model, prompt) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      contents: [{ parts: [{ text: instructions(prompt) }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.9 }
    }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || `Gemini request failed (${response.status})`);
    return safeParse(data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '');
  }

  async function askNvidia(key, model, prompt) {
    // NVIDIA NIM exposes an OpenAI-compatible chat-completions endpoint.
    const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({
        model,
        temperature: 0.9,
        stream: false,
        messages: [
          { role: 'system', content: 'You output only valid JSON geometry for Line Rider tracks. Follow the requested schema exactly. Do not use markdown fences.' },
          { role: 'user', content: instructions(prompt) }
        ]
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error?.message || data?.detail || `NVIDIA request failed (${response.status})`);
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('NVIDIA returned an empty response. Try another model.');
    return safeParse(content);
  }

  function validateLines(obj) {
    if (!obj || !Array.isArray(obj.lines)) throw new Error('The AI did not return a lines array. Try again.');
    if (obj.lines.length < 2 || obj.lines.length > 250) throw new Error('The AI returned an invalid number of lines. Please regenerate.');
    return obj.lines.map((l, i) => {
      const vals = ['x1','y1','x2','y2'].map(k => Number(l[k]));
      if (!vals.every(Number.isFinite) || vals.some(v => Math.abs(v) > 1500)) throw new Error(`Invalid coordinates in line ${i + 1}.`);
      const [x1,y1,x2,y2] = vals;
      if (Math.hypot(x2-x1,y2-y1) < 0.1) throw new Error(`Zero-length line at segment ${i + 1}.`);
      return { x1,y1,x2,y2,type:0,flipped:false,leftExtended:false,rightExtended:false };
    });
  }

  function drawPreview(lines) {
    const svg = $('preview'); svg.replaceChildren();
    if (!lines.length) return;
    const points = lines.flatMap(l => [[l.x1,l.y1],[l.x2,l.y2]]);
    let minX = Math.min(...points.map(p=>p[0])), maxX = Math.max(...points.map(p=>p[0]));
    let minY = Math.min(...points.map(p=>p[1])), maxY = Math.max(...points.map(p=>p[1]));
    const pad = 24; const scale = Math.min((640-2*pad)/Math.max(1,maxX-minX),(250-2*pad)/Math.max(1,maxY-minY));
    const ox = pad + ((640-2*pad)-(maxX-minX)*scale)/2 - minX*scale;
    const oy = pad + ((250-2*pad)-(maxY-minY)*scale)/2 - minY*scale;
    const ns = 'http://www.w3.org/2000/svg';
    for (const l of lines) { const el=document.createElementNS(ns,'line');
      el.setAttribute('x1',ox+l.x1*scale); el.setAttribute('y1',oy+l.y1*scale); el.setAttribute('x2',ox+l.x2*scale); el.setAttribute('y2',oy+l.y2*scale);
      el.setAttribute('stroke','#235b87'); el.setAttribute('stroke-width','2.7'); el.setAttribute('stroke-linecap','round'); svg.appendChild(el); }
    const start=document.createElementNS(ns,'circle'); start.setAttribute('cx',ox+lines[0].x1*scale); start.setAttribute('cy',oy+lines[0].y1*scale); start.setAttribute('r','4'); start.setAttribute('fill','#20a66a'); svg.appendChild(start);
  }

  async function generate() {
    const key = $('key').value.trim(), prompt = $('prompt').value.trim(), model = $('model').value.trim();
    if (!key) return status('Please paste an API key first.');
    if (!prompt) return status('Please describe the track first.');
    if (!model) return status('Please enter a model name.');
    const provider = $('provider').value;
    $('generate').disabled = true; $('redo').disabled = true; $('add').disabled = true;
    const providerName = provider === 'openai' ? 'OpenAI' : provider === 'gemini' ? 'Gemini' : 'NVIDIA';
    status(`Asking ${providerName} to design your track...`);
    try {
      const result = provider === 'openai' ? await askOpenAI(key,model,prompt) : provider === 'gemini' ? await askGemini(key,model,prompt) : await askNvidia(key,model,prompt);
      generatedLines = validateLines(result); lastPrompt = prompt; drawPreview(generatedLines);
      status(`Preview ready: ${generatedLines.length} segments. Your existing track has NOT been changed. Check the preview, then tap Add to current track.`);
      $('add').disabled = false;
    } catch (err) {
      console.error('[Line Rider AI]',err); status('Generation failed: ' + (err.message || String(err)) + '\nCheck your API key, model name, internet connection, and provider API access.');
      generatedLines = []; $('add').disabled = true;
    } finally { $('generate').disabled = false; $('redo').disabled = false; }
  }

  function getLayerId(state) {
    const layers = state?.simulator?.engine?.engine?.state?.layers;
    if (Array.isArray(layers)) return layers[0]?.id ?? 0;
    if (layers && typeof layers.first === 'function') return layers.first()?.id ?? 0;
    if (layers && typeof layers.get === 'function') return layers.get(0)?.id ?? 0;
    return 0;
  }

  function addToTrack() {
    if (!generatedLines.length) return status('Generate a preview first.');
    const store = window.store;
    if (!store || typeof store.dispatch !== 'function' || typeof store.getState !== 'function') {
      return status('I could not find the Line Rider editor store. The AI preview works, but adding lines needs the editor integration to be adapted to the current website version.');
    }
    try {
      const state = store.getState();
      const cam = state?.camera?.editorPosition || {x:0,y:0};
      const layer = getLayerId(state);
      const minX = Math.min(...generatedLines.flatMap(l=>[l.x1,l.x2]));
      const minY = Math.min(...generatedLines.flatMap(l=>[l.y1,l.y2]));
      const offsetX = (Number(cam.x)||0) + 80 - minX;
      const offsetY = (Number(cam.y)||0) + 20 - minY;
      const lines = generatedLines.map(l=>({...l,x1:l.x1+offsetX,y1:l.y1+offsetY,x2:l.x2+offsetX,y2:l.y2+offsetY,layer}));
      store.dispatch({type:'UPDATE_LINES',payload:{linesToRemove:null,linesToAdd:lines}});
      store.dispatch({type:'COMMIT_TRACK_CHANGES'});
      store.dispatch({type:'REVERT_TRACK_CHANGES'});
      status(`Sent ${lines.length} track segments to the editor. Check that they appear in the right place; use Undo if anything looks wrong.`);
    } catch (err) { console.error('[Line Rider AI add]',err); status('Could not insert the track: ' + (err.message || String(err)) + '. The editor may use a different internal API.'); }
  }

  toggle.addEventListener('click',()=>{panel.hidden=!panel.hidden;});
  $('close').addEventListener('click',()=>{panel.hidden=true;});
  $('generate').addEventListener('click',generate);
  $('redo').addEventListener('click',generate);
  $('add').addEventListener('click',addToTrack);
  $('clear').addEventListener('click',()=>{generatedLines=[];drawPreview([]);$('preview').innerHTML='<text x="320" y="125" fill="#687080" font-size="17" text-anchor="middle">Your generated track appears here</text>';status('Preview cleared. Your current track was not changed.');$('add').disabled=true;});
  $('add').disabled = true;
})();
