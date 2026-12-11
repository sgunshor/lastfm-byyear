(() => {
  const WORKER_URL = 'https://lastfm-proxy.last-fm-lokiimp.workers.dev/';
  const DICT_API = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
  const PAGE_SIZE = 25;
  const MAX_PAGES = 10;
  const MAX_USERS = 4;
  const FETCH_CONCURRENCY = 3;
  const DEF_CONCURRENCY = 6;
  const DEF_PREFIX = 'topwords-def:';

  // State
  let dictSet = null;
  let userInputs = ['lokiimp'];
  let userPickedMinLen = false;
  const tracksCache = new Map(); // lower(username) -> { username, tracks }
  const defMemCache = new Map(); // word -> { pos, def } | null
  const defInFlight = new Map(); // word -> Promise<{ pos, def } | null>

  let lastRun = null; // { users: [{ username, tracks, counts }], opts }
  let activeTab = 'shared'; // 'shared' | 'only:0' | 'only:1' ...
  let currentPage = 1;
  let currentList = []; // ranked items for active view
  let renderGeneration = 0;
  let isLoading = false;

  // Export panel state
  let exportMode = null; // null | 'card' | 'cloud'
  let exportRenderGen = 0;
  let cloudSeed = 42;
  let cloudDebounceTimer = null;

  // DOM
  const userListEl = document.getElementById('user-list');
  const addUserBtn = document.getElementById('add-user-btn');
  const generateBtn = document.getElementById('generate-btn');
  const modeExactEl = document.getElementById('mode-exact');
  const modeHiddenEl = document.getElementById('mode-hidden');
  const modeHelpEl = document.getElementById('mode-help');
  const ignoreCommonEl = document.getElementById('ignore-common');
  const minLenEl = document.getElementById('min-len');
  const bySongsEl = document.getElementById('by-songs');
  const byPlaysEl = document.getElementById('by-plays');

  const progressAreaEl = document.getElementById('progress-area');
  const progressEl = document.getElementById('progress');
  const progressTextEl = document.getElementById('progress-text');
  const errorBoxEl = document.getElementById('error-box');

  const resultsAreaEl = document.getElementById('results-area');
  const summaryTextEl = document.getElementById('summary-text');
  const compareTabsEl = document.getElementById('compare-tabs');
  const lengthStripEl = document.getElementById('length-strip');
  const pagerTopEl = document.getElementById('pager-top');
  const wordListEl = document.getElementById('word-list');
  const pagerBottomEl = document.getElementById('pager-bottom');

  // Export DOM
  const openCardBtn = document.getElementById('open-card-btn');
  const openCloudBtn = document.getElementById('open-cloud-btn');
  const exportPanelEl = document.getElementById('export-panel');
  const exportTabCardBtn = document.getElementById('export-tab-card');
  const exportTabCloudBtn = document.getElementById('export-tab-cloud');
  const exportCloseBtn = document.getElementById('export-close-btn');
  const cardControlsEl = document.getElementById('card-controls');
  const cardLayoutEl = document.getElementById('card-layout');
  const cardThemeEl = document.getElementById('card-theme');
  const cardShowDefsEl = document.getElementById('card-show-defs');
  const cloudControlsEl = document.getElementById('cloud-controls');
  const cloudCountEl = document.getElementById('cloud-count');
  const cloudCountValEl = document.getElementById('cloud-count-val');
  const cloudPaletteEl = document.getElementById('cloud-palette');
  const cloudBgLightEl = document.getElementById('cloud-bg-light');
  const cloudBgDarkEl = document.getElementById('cloud-bg-dark');
  const cloudShuffleBtn = document.getElementById('cloud-shuffle-btn');
  const exportStatusEl = document.getElementById('export-status');
  const exportCanvasEl = document.getElementById('export-canvas');
  const exportSaveBtn = document.getElementById('export-save-btn');

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightTitle(title, word, isHidden) {
    if (!isHidden || !word) return esc(title);
    const re = new RegExp(escapeRegex(word), 'i');
    const m = re.exec(title);
    if (!m) return esc(title);
    const before = title.slice(0, m.index);
    const match = title.slice(m.index, m.index + m[0].length);
    const after = title.slice(m.index + m[0].length);
    return `${esc(before)}<mark>${esc(match)}</mark>${esc(after)}`;
  }

  function getOpts() {
    return {
      mode: modeHiddenEl.checked ? 'hidden' : 'exact',
      minLen: Number(minLenEl.value) || 3,
      ignoreCommon: ignoreCommonEl.checked,
      by: byPlaysEl.checked ? 'plays' : 'songs',
    };
  }

  // User inputs management
  function syncInputsFromDOM() {
    const inputs = userListEl.querySelectorAll('input[type="text"]');
    userInputs = Array.from(inputs).map((el) => el.value);
  }

  function renderUserInputs() {
    userListEl.innerHTML = '';
    userInputs.forEach((val, idx) => {
      const row = document.createElement('div');
      row.className = 'user-row';

      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'last.fm username';
      input.value = val;
      input.autocomplete = 'off';
      input.autocapitalize = 'none';
      input.spellcheck = false;
      input.setAttribute('aria-label', `last.fm username ${idx + 1}`);
      input.addEventListener('input', () => {
        userInputs[idx] = input.value;
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleGenerate();
      });
      row.appendChild(input);

      if (userInputs.length > 1) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'btn-icon';
        rm.textContent = '×';
        rm.title = 'remove user';
        rm.addEventListener('click', () => {
          syncInputsFromDOM();
          userInputs.splice(idx, 1);
          renderUserInputs();
        });
        row.appendChild(rm);
      }

      userListEl.appendChild(row);
    });

    addUserBtn.style.display = userInputs.length >= MAX_USERS ? 'none' : 'inline-block';
  }

  addUserBtn.addEventListener('click', () => {
    syncInputsFromDOM();
    if (userInputs.length >= MAX_USERS) return;
    userInputs.push('');
    renderUserInputs();
    const inputs = userListEl.querySelectorAll('input[type="text"]');
    if (inputs.length) inputs[inputs.length - 1].focus();
  });

  // Options listeners
  function updateModeUI() {
    if (modeHiddenEl.checked) {
      modeHelpEl.textContent = 'love counts "beLOVEd", but also "gLOVE"';
      if (!userPickedMinLen) minLenEl.value = '4';
    } else {
      modeHelpEl.textContent = 'love only counts a standalone "love"';
      if (!userPickedMinLen) minLenEl.value = '3';
    }
  }

  function recomputeIfReady() {
    if (!lastRun || !dictSet) return;
    const opts = getOpts();
    lastRun.opts = opts;
    for (const u of lastRun.users) {
      u.counts = computeCounts(u.tracks, dictSet, opts);
    }
    currentPage = 1;
    renderResults();
  }

  modeExactEl.addEventListener('change', () => {
    updateModeUI();
    recomputeIfReady();
  });
  modeHiddenEl.addEventListener('change', () => {
    updateModeUI();
    recomputeIfReady();
  });
  ignoreCommonEl.addEventListener('change', recomputeIfReady);
  minLenEl.addEventListener('change', () => {
    userPickedMinLen = true;
    recomputeIfReady();
  });

  function onSortChange() {
    if (!lastRun) return;
    lastRun.opts.by = byPlaysEl.checked ? 'plays' : 'songs';
    currentPage = 1;
    renderResults();
  }
  bySongsEl.addEventListener('change', onSortChange);
  byPlaysEl.addEventListener('change', onSortChange);

  // Dictionary loading
  async function loadDictionary() {
    if (dictSet) return dictSet;
    const res = await fetch('words.txt');
    if (!res.ok) throw new Error(`failed to load word list (${res.status})`);
    const text = await res.text();
    const set = new Set();
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const w = lines[i].trim().toLowerCase();
      if (w) set.add(w);
    }
    dictSet = set;
    return dictSet;
  }

  // Networking with retry + concurrency pool
  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function fetchJsonWithRetry(url) {
    const backoffs = [500, 1500];
    let lastErr = null;
    for (let attempt = 0; attempt <= 2; attempt++) {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json();
        if (data && data.error) {
          const err = new Error(data.message || `last.fm error ${data.error}`);
          err.lfmCode = Number(data.error);
          throw err;
        }
        return data;
      } catch (err) {
        lastErr = err;
        if (err && (err.lfmCode === 6 || err.lfmCode === 10 || err.lfmCode === 17)) {
          throw err;
        }
        if (attempt < 2) {
          await sleep(backoffs[attempt]);
        }
      }
    }
    throw lastErr;
  }

  async function runPool(items, concurrency, fn) {
    const results = new Array(items.length);
    let idx = 0;
    async function worker() {
      while (idx < items.length) {
        const myIdx = idx++;
        results[myIdx] = await fn(items[myIdx], myIdx);
      }
    }
    const workers = [];
    for (let i = 0; i < Math.min(concurrency, items.length); i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
    return results;
  }

  function mapTracks(rawList) {
    if (!Array.isArray(rawList)) return [];
    return rawList.map((t) => ({
      name: String(t.name || ''),
      artist: String((t.artist && (t.artist.name || t.artist['#text'])) || ''),
      playcount: Number(t.playcount) || 0,
      url: String(t.url || ''),
    }));
  }

  async function fetchUserTopTracks(username, onProgress) {
    const key = username.toLowerCase();
    if (tracksCache.has(key)) {
      const cached = tracksCache.get(key);
      onProgress(cached.tracks.length, cached.tracks.length, true);
      return cached;
    }

    const base = `${WORKER_URL}?method=user.gettoptracks&user=${encodeURIComponent(username)}&limit=1000&format=json`;
    let first;
    try {
      first = await fetchJsonWithRetry(`${base}&page=1`);
    } catch (err) {
      if (err && err.lfmCode === 6) {
        throw new Error(`user "${username}" not found`);
      }
      throw new Error(`failed to fetch "${username}": ${err.message}`);
    }

    const attr = (first && first.toptracks && first.toptracks['@attr']) || {};
    const totalPages = Math.min(Number(attr.totalPages) || 1, MAX_PAGES);
    const totalTracksAttr = Number(attr.total) || 0;
    const targetTotal = Math.min(totalTracksAttr, MAX_PAGES * 1000) || 1000;

    const firstTracks = mapTracks(first && first.toptracks && first.toptracks.track);
    if (firstTracks.length === 0 || totalPages === 0) {
      const entry = { username, tracks: [] };
      tracksCache.set(key, entry);
      onProgress(0, 0, true);
      return entry;
    }

    let fetchedCount = firstTracks.length;
    onProgress(fetchedCount, Math.max(targetTotal, fetchedCount), totalPages <= 1);

    if (totalPages > 1) {
      const pageNums = [];
      for (let p = 2; p <= totalPages; p++) pageNums.push(p);

      const pageResults = await runPool(pageNums, FETCH_CONCURRENCY, async (pageNum) => {
        const data = await fetchJsonWithRetry(`${base}&page=${pageNum}`);
        const mapped = mapTracks(data && data.toptracks && data.toptracks.track);
        fetchedCount += mapped.length;
        onProgress(fetchedCount, Math.max(targetTotal, fetchedCount), false);
        return mapped;
      });

      for (const pageTracks of pageResults) {
        firstTracks.push(...pageTracks);
      }
    }

    const entry = { username, tracks: firstTracks };
    tracksCache.set(key, entry);
    onProgress(firstTracks.length, firstTracks.length, true);
    return entry;
  }

  // Generate flow
  function showError(msg) {
    errorBoxEl.textContent = msg;
    errorBoxEl.style.display = 'block';
  }

  function clearError() {
    errorBoxEl.textContent = '';
    errorBoxEl.style.display = 'none';
  }

  async function handleGenerate() {
    if (isLoading) return;
    syncInputsFromDOM();
    clearError();

    const seen = new Set();
    const usernames = [];
    for (const raw of userInputs) {
      const clean = raw.trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        usernames.push(clean);
      }
    }

    if (usernames.length === 0) {
      showError('please enter at least one last.fm username');
      return;
    }

    isLoading = true;
    generateBtn.disabled = true;
    progressAreaEl.classList.add('active');
    progressEl.value = 0;
    progressEl.max = 100;
    progressTextEl.textContent = 'loading dictionary...';

    try {
      await loadDictionary();

      const progressByUser = usernames.map(() => ({ done: 0, total: 1000 }));
      const updateOverallProgress = (activeName) => {
        const totalDone = progressByUser.reduce((s, p) => s + p.done, 0);
        const totalTarget = progressByUser.reduce((s, p) => s + p.total, 0) || 1;
        const pct = Math.min(100, Math.round((totalDone / totalTarget) * 100));
        progressEl.value = pct;
        const activeIdx = usernames.indexOf(activeName);
        if (activeIdx >= 0) {
          const p = progressByUser[activeIdx];
          progressTextEl.textContent = `fetching ${activeName}: ${p.done.toLocaleString()} / ${p.total.toLocaleString()} songs`;
        }
      };

      const fetchedUsers = [];
      for (let i = 0; i < usernames.length; i++) {
        const uname = usernames[i];
        progressTextEl.textContent = `fetching ${uname}...`;
        const result = await fetchUserTopTracks(uname, (done, total) => {
          progressByUser[i].done = done;
          progressByUser[i].total = total || done || 1;
          updateOverallProgress(uname);
        });
        fetchedUsers.push(result);
      }

      const emptyUser = fetchedUsers.find((u) => u.tracks.length === 0);
      if (emptyUser && fetchedUsers.length === 1) {
        progressAreaEl.classList.remove('active');
        resultsAreaEl.classList.remove('active');
        setExportTriggersEnabled(false);
        showError(`user "${emptyUser.username}" has no scrobbles`);
        return;
      }

      const opts = getOpts();
      const usersWithCounts = fetchedUsers.map((u) => ({
        username: u.username,
        tracks: u.tracks,
        counts: computeCounts(u.tracks, dictSet, opts),
      }));

      lastRun = { users: usersWithCounts, opts };
      activeTab = 'shared';
      currentPage = 1;
      progressAreaEl.classList.remove('active');
      renderResults();
    } catch (err) {
      progressAreaEl.classList.remove('active');
      showError(err && err.message ? err.message : 'something went wrong');
    } finally {
      isLoading = false;
      generateBtn.disabled = false;
    }
  }

  generateBtn.addEventListener('click', handleGenerate);

  // Definition fetching + cache + in-flight deduplication
  function readDefFromStorage(word) {
    if (defMemCache.has(word)) return defMemCache.get(word);
    try {
      const raw = localStorage.getItem(DEF_PREFIX + word);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        defMemCache.set(word, parsed);
        return parsed;
      }
    } catch (_) {
      // ignore storage errors
    }
    return undefined;
  }

  function writeDefToStorage(word, val) {
    defMemCache.set(word, val);
    try {
      localStorage.setItem(DEF_PREFIX + word, JSON.stringify(val));
    } catch (_) {
      // ignore storage errors
    }
  }

  function findBaseCandidate(word) {
    const candidates = [];
    if (word.endsWith('ies') && word.length > 4) {
      candidates.push(word.slice(0, -3) + 'y');
    }
    if (word.endsWith('es') && word.length > 3) {
      candidates.push(word.slice(0, -2));
    }
    if (word.endsWith('s') && word.length > 3) {
      candidates.push(word.slice(0, -1));
    }
    if (word.endsWith('ing') && word.length > 5) {
      candidates.push(word.slice(0, -3));
    }
    if (word.endsWith('ed') && word.length > 4) {
      candidates.push(word.slice(0, -2));
    }
    for (const c of candidates) {
      if (dictSet && dictSet.has(c)) return c;
    }
    return null;
  }

  async function queryDictionaryApi(lookupWord) {
    const res = await fetch(DICT_API + encodeURIComponent(lookupWord));
    if (res.status === 404) return { notFound: true };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const first = Array.isArray(json) ? json[0] : null;
    const meaning = first && Array.isArray(first.meanings) ? first.meanings[0] : null;
    const defObj = meaning && Array.isArray(meaning.definitions) ? meaning.definitions[0] : null;
    if (!defObj || !defObj.definition) return { notFound: true };
    return {
      notFound: false,
      value: {
        pos: meaning.partOfSpeech || '',
        def: defObj.definition,
      },
    };
  }

  function fetchDefinition(word) {
    const cached = readDefFromStorage(word);
    if (cached !== undefined) return Promise.resolve(cached);
    if (defInFlight.has(word)) return defInFlight.get(word);

    const promise = (async () => {
      try {
        const first = await queryDictionaryApi(word);
        if (!first.notFound) {
          writeDefToStorage(word, first.value);
          return first.value;
        }

        const base = findBaseCandidate(word);
        if (base && base !== word) {
          const retry = await queryDictionaryApi(base);
          if (!retry.notFound) {
            writeDefToStorage(word, retry.value);
            return retry.value;
          }
        }

        writeDefToStorage(word, null);
        return null;
      } catch (_) {
        return null;
      } finally {
        defInFlight.delete(word);
      }
    })();

    defInFlight.set(word, promise);
    return promise;
  }

  function renderDefIntoEl(el, defData) {
    if (!el) return;
    if (!defData) {
      el.innerHTML = '<span class="def-muted">no definition found</span>';
      el.removeAttribute('title');
      return;
    }
    const full = defData.pos ? `${defData.pos} — ${defData.def}` : defData.def;
    el.setAttribute('title', full);
    el.innerHTML = `<div class="def-body">${defData.pos ? `<span class="def-pos">${esc(defData.pos)}</span>` : ''
      }${esc(defData.def)}</div>`;
  }

  async function populateDefinitions(words, gen) {
    const pending = [];
    for (const word of words) {
      const cached = readDefFromStorage(word);
      const cell = wordListEl.querySelector(`.word-row[data-word="${CSS.escape(word)}"] .col-def`);
      if (cached !== undefined) {
        renderDefIntoEl(cell, cached);
      } else {
        pending.push(word);
      }
    }

    if (pending.length === 0) return;

    await runPool(pending, DEF_CONCURRENCY, async (word) => {
      const defData = await fetchDefinition(word);
      if (gen !== renderGeneration) return;
      const cell = wordListEl.querySelector(`.word-row[data-word="${CSS.escape(word)}"] .col-def`);
      renderDefIntoEl(cell, defData);
    });
  }

  // Export panel logic
  function setExportTriggersEnabled(enabled) {
    openCardBtn.disabled = !enabled;
    openCloudBtn.disabled = !enabled;
    const tip = enabled ? '' : 'generate a list first';
    openCardBtn.title = tip;
    openCloudBtn.title = tip;
  }

  function updateCloudSliderBounds() {
    const available = currentList.length;
    const maxVal = Math.max(1, Math.min(150, available));
    const minVal = Math.min(25, maxVal);
    cloudCountEl.min = String(minVal);
    cloudCountEl.max = String(maxVal);
    cloudCountEl.step = maxVal <= 25 ? '1' : '5';

    let current = Number(cloudCountEl.value) || 75;
    if (current > maxVal) current = maxVal;
    if (current < minVal) current = minVal;
    cloudCountEl.value = String(current);
    cloudCountValEl.textContent = String(current);
  }

  function syncExportButtonsUI() {
    openCardBtn.classList.toggle('active', exportMode === 'card');
    openCloudBtn.classList.toggle('active', exportMode === 'cloud');
    exportTabCardBtn.classList.toggle('active', exportMode === 'card');
    exportTabCloudBtn.classList.toggle('active', exportMode === 'cloud');
    exportPanelEl.classList.toggle('active', exportMode !== null);
    cardControlsEl.classList.toggle('hidden', exportMode !== 'card');
    cloudControlsEl.classList.toggle('hidden', exportMode !== 'cloud');
  }

  async function renderExportPreview() {
    if (!exportMode || !lastRun || !window.TopWordsExporter) return;
    const gen = ++exportRenderGen;
    const context = {
      users: lastRun.users,
      activeTab,
      opts: lastRun.opts,
      getDefinition: fetchDefinition,
    };

    exportSaveBtn.disabled = true;

    if (exportMode === 'card') {
      const layoutKey = cardLayoutEl.value;
      const showDefs = cardShowDefsEl.checked;
      exportStatusEl.textContent = showDefs
        ? 'rendering card & loading definitions...'
        : 'rendering card...';

      const result = await window.TopWordsExporter.renderCardCanvas(
        exportCanvasEl,
        currentList,
        context,
        { layoutKey, themeKey: cardThemeEl.value, showDefs }
      );
      if (gen !== exportRenderGen) return;

      exportStatusEl.textContent = result.renderedCount > 0
        ? `preview ready (${result.renderedCount} ${result.renderedCount === 1 ? 'word' : 'words'} · ${lastRun.opts.minLen}+ letters)`
        : 'no matching words for this filter';
      exportSaveBtn.disabled = result.renderedCount === 0;
    } else {
      updateCloudSliderBounds();
      exportStatusEl.textContent = 'packing word cloud...';
      const count = Number(cloudCountEl.value) || 75;
      const bgMode = cloudBgDarkEl.checked ? 'dark' : 'light';

      const result = window.TopWordsExporter.renderCloudCanvas(
        exportCanvasEl,
        currentList,
        context,
        {
          count,
          paletteKey: cloudPaletteEl.value,
          bgMode,
          seed: cloudSeed,
        }
      );
      if (gen !== exportRenderGen) return;

      exportStatusEl.textContent = result.renderedCount > 0
        ? `preview ready (${result.renderedCount} horizontal words · ${lastRun.opts.minLen}+ letters)`
        : 'no matching words for this filter';
      exportSaveBtn.disabled = result.renderedCount === 0;
    }
  }

  function openExport(mode, allowToggleClose = false) {
    if (!lastRun || currentList.length === 0) return;
    if (allowToggleClose && exportMode === mode) {
      closeExport();
      return;
    }
    exportMode = mode;
    syncExportButtonsUI();
    renderExportPreview();
    exportPanelEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function closeExport() {
    exportMode = null;
    syncExportButtonsUI();
  }

  function buildExportFilename() {
    const users = lastRun ? lastRun.users : [];
    const slug = users.length === 1
      ? users[0].username
      : activeTab === 'shared'
        ? users.map((u) => u.username).join('-')
        : (users[Number(activeTab.split(':')[1]) || 0] || users[0]).username;
    const safeSlug = String(slug || 'library').toLowerCase().replace(/[^a-z0-9_-]+/g, '');
    if (exportMode === 'card') {
      return `topwords-card-${safeSlug}-${cardLayoutEl.value}.png`;
    }
    return `topwords-cloud-${safeSlug}-${cloudCountEl.value}w-${cloudPaletteEl.value}.png`;
  }

  openCardBtn.addEventListener('click', () => openExport('card', true));
  openCloudBtn.addEventListener('click', () => openExport('cloud', true));
  exportTabCardBtn.addEventListener('click', () => openExport('card', false));
  exportTabCloudBtn.addEventListener('click', () => openExport('cloud', false));
  exportCloseBtn.addEventListener('click', closeExport);

  cardLayoutEl.addEventListener('change', renderExportPreview);
  cardThemeEl.addEventListener('change', renderExportPreview);
  cardShowDefsEl.addEventListener('change', renderExportPreview);

  cloudCountEl.addEventListener('input', () => {
    cloudCountValEl.textContent = cloudCountEl.value;
    clearTimeout(cloudDebounceTimer);
    cloudDebounceTimer = setTimeout(renderExportPreview, 80);
  });
  cloudPaletteEl.addEventListener('change', renderExportPreview);
  cloudBgLightEl.addEventListener('change', renderExportPreview);
  cloudBgDarkEl.addEventListener('change', renderExportPreview);
  cloudShuffleBtn.addEventListener('click', () => {
    cloudSeed = (cloudSeed + 9973) % 1000000;
    renderExportPreview();
  });

  exportSaveBtn.addEventListener('click', () => {
    if (!exportMode || !window.TopWordsExporter) return;
    window.TopWordsExporter.downloadCanvas(exportCanvasEl, buildExportFilename());
  });

  // Rendering helpers
  function renderSongItem(track, word, isHidden, userPrefix) {
    const titleHtml = highlightTitle(track.name, word, isHidden);
    const artistHtml = esc(track.artist);
    const playsText = `${track.playcount.toLocaleString()} plays`;
    const prefixHtml = userPrefix ? `<span class="user-prefix">${esc(userPrefix)}</span>` : '';
    const link = track.url
      ? `<a href="${esc(track.url)}" target="_blank" rel="noopener">${titleHtml}</a>`
      : `<span>${titleHtml}</span>`;
    return `<li>${prefixHtml}${link} — ${artistHtml}<span class="song-plays">(${playsText})</span></li>`;
  }

  function renderPager(container, page, totalPages) {
    if (totalPages <= 1) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = `
      <button type="button" class="btn-ghost" data-dir="prev" ${page <= 1 ? 'disabled' : ''}>← prev</button>
      <span>page ${page} of ${totalPages}</span>
      <button type="button" class="btn-ghost" data-dir="next" ${page >= totalPages ? 'disabled' : ''}>next →</button>
    `;
    container.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.dir === 'prev' && currentPage > 1) {
          currentPage--;
          renderPage();
        } else if (btn.dataset.dir === 'next' && currentPage < totalPages) {
          currentPage++;
          renderPage();
        }
      });
    });
  }

  function renderLengthStrip(rankedList, minLen, by) {
    const byLen = topByLength(rankedList, minLen);
    if (byLen.size === 0) {
      lengthStripEl.innerHTML = '';
      return;
    }
    const chips = [];
    for (const [len, item] of byLen.entries()) {
      const val = item.totalSongs !== undefined
        ? (by === 'plays' ? item.totalPlays : item.totalSongs)
        : (by === 'plays' ? item.plays : item.songs.length);
      const unit = by === 'plays' ? 'plays' : 'songs';
      chips.push(
        `<button type="button" class="length-chip" data-word="${esc(item.word)}">` +
        `<span>${len} letters ·</span> <strong>${esc(item.word)}</strong> <span>· ${val.toLocaleString()} ${unit}</span>` +
        `</button>`
      );
    }
    lengthStripEl.innerHTML = chips.join('');
    lengthStripEl.querySelectorAll('.length-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const w = chip.dataset.word;
        const idx = currentList.findIndex((item) => item.word === w);
        if (idx < 0) return;
        const targetPage = Math.floor(idx / PAGE_SIZE) + 1;
        if (targetPage !== currentPage) {
          currentPage = targetPage;
          renderPage();
        }
        const row = wordListEl.querySelector(`.word-row[data-word="${CSS.escape(w)}"]`);
        if (row) {
          row.scrollIntoView({ behavior: 'smooth', block: 'center' });
          row.classList.add('flash');
          setTimeout(() => row.classList.remove('flash'), 1200);
        }
      });
    });
  }

  function buildSingleRow(item, rankNum, tracks, opts, isSignature) {
    const isHidden = opts.mode === 'hidden';
    const byPlays = opts.by === 'plays';
    const songCount = item.songs.length;
    const topIndices = item.songs.slice(0, 3);
    const remaining = songCount - topIndices.length;

    const previewHtml = topIndices
      .map((ti) => renderSongItem(tracks[ti], item.word, isHidden, null))
      .join('');

    const allListHtml = item.songs
      .map((ti) => renderSongItem(tracks[ti], item.word, isHidden, null))
      .join('');

    const songsLabel = `<span class="${byPlays ? '' : 'metric-active'}">${songCount.toLocaleString()} ${songCount === 1 ? 'song' : 'songs'}</span>`;
    const playsLabel = `<span class="${byPlays ? 'metric-active' : ''}">${item.plays.toLocaleString()} plays</span>`;

    return `
      <div class="word-row${isSignature ? ' signature-row' : ''}" data-word="${esc(item.word)}">
        <div class="col-word">
          ${isSignature ? '<span class="signature-badge">your signature word</span>' : ''}
          <div class="word-head">
            <span class="word-rank">#${rankNum}</span>
            <span class="word-text">${esc(item.word)}</span>
          </div>
          <div class="word-counts">${songsLabel} · ${playsLabel}</div>
        </div>
        <div class="col-songs">
          <ul class="song-preview-list">${previewHtml}</ul>
          ${remaining > 0 ? `
            <div class="more-wrap">
              <button type="button" class="more-trigger">+${remaining} more</button>
              <div class="songs-popover">
                <div class="popover-title">all ${songCount.toLocaleString()} matching songs</div>
                <ol class="popover-list">${allListHtml}</ol>
              </div>
            </div>
          ` : ''}
        </div>
        <div class="col-def"><span class="def-muted">loading…</span></div>
      </div>
    `;
  }

  function buildSharedRow(item, rankNum, users, opts) {
    const isHidden = opts.mode === 'hidden';
    const byPlays = opts.by === 'plays';

    const songsLabel = `<span class="${byPlays ? '' : 'metric-active'}">${item.totalSongs.toLocaleString()} songs</span>`;
    const playsLabel = `<span class="${byPlays ? 'metric-active' : ''}">${item.totalPlays.toLocaleString()} plays</span>`;

    const chipsHtml = users.map((u, idx) => {
      const entry = item.perUser[idx];
      const val = byPlays ? entry.plays : entry.songs.length;
      return `<span class="user-chip">${esc(u.username)} ${val.toLocaleString()}</span>`;
    }).join('');

    const previewLines = [];
    let totalSongsAcross = 0;
    users.forEach((u, idx) => {
      const entry = item.perUser[idx];
      totalSongsAcross += entry.songs.length;
      if (entry.songs.length > 0) {
        previewLines.push(renderSongItem(u.tracks[entry.songs[0]], item.word, isHidden, u.username));
      }
    });

    const groupsHtml = users.map((u, idx) => {
      const entry = item.perUser[idx];
      const lis = entry.songs
        .map((ti) => renderSongItem(u.tracks[ti], item.word, isHidden, null))
        .join('');
      return `
        <div class="popover-group">
          <div class="popover-user">${esc(u.username)} (${entry.songs.length.toLocaleString()})</div>
          <ol class="popover-list">${lis}</ol>
        </div>
      `;
    }).join('');

    const extraCount = totalSongsAcross - previewLines.length;

    return `
      <div class="word-row" data-word="${esc(item.word)}">
        <div class="col-word">
          <div class="word-head">
            <span class="word-rank">#${rankNum}</span>
            <span class="word-text">${esc(item.word)}</span>
          </div>
          <div class="word-counts">${songsLabel} · ${playsLabel}</div>
          <div class="user-chips">${chipsHtml}</div>
        </div>
        <div class="col-songs">
          <ul class="song-preview-list">${previewLines.join('')}</ul>
          ${extraCount > 0 ? `
            <div class="more-wrap">
              <button type="button" class="more-trigger">+${extraCount} more</button>
              <div class="songs-popover">
                <div class="popover-title">all matching songs by user</div>
                ${groupsHtml}
              </div>
            </div>
          ` : ''}
        </div>
        <div class="col-def"><span class="def-muted">loading…</span></div>
      </div>
    `;
  }

  function renderPage() {
    renderGeneration++;
    const gen = renderGeneration;
    const { users, opts } = lastRun;
    const isCompare = users.length > 1;

    if (currentList.length === 0) {
      lengthStripEl.innerHTML = '';
      pagerTopEl.innerHTML = '';
      pagerBottomEl.innerHTML = '';
      wordListEl.innerHTML = '<div class="empty-state">no matching words, try hidden words or fewer min letters</div>';
      return;
    }

    renderLengthStrip(currentList, opts.minLen, opts.by);

    const totalPages = Math.max(1, Math.ceil(currentList.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    renderPager(pagerTopEl, currentPage, totalPages);
    renderPager(pagerBottomEl, currentPage, totalPages);

    const start = (currentPage - 1) * PAGE_SIZE;
    const slice = currentList.slice(start, start + PAGE_SIZE);

    let html = '';
    if (isCompare && activeTab === 'shared') {
      html = slice.map((item, i) => buildSharedRow(item, start + i + 1, users, opts)).join('');
    } else {
      let targetUser = users[0];
      let isOnlyTab = false;
      if (isCompare && activeTab.startsWith('only:')) {
        const uIdx = Number(activeTab.split(':')[1]) || 0;
        targetUser = users[uIdx];
        isOnlyTab = true;
      }
      html = slice
        .map((item, i) => {
          const rankNum = start + i + 1;
          return buildSingleRow(item, rankNum, targetUser.tracks, opts, isOnlyTab && rankNum === 1);
        })
        .join('');
    }

    wordListEl.innerHTML = html;

    wordListEl.querySelectorAll('.more-trigger').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const wrap = btn.closest('.more-wrap');
        const wasOpen = wrap.classList.contains('open');
        wordListEl.querySelectorAll('.more-wrap.open').forEach((w) => w.classList.remove('open'));
        if (!wasOpen) wrap.classList.add('open');
      });
    });

    populateDefinitions(slice.map((item) => item.word), gen);
  }

  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.songs-popover')) return;
    wordListEl.querySelectorAll('.more-wrap.open').forEach((w) => w.classList.remove('open'));
  });

  function renderResults() {
    if (!lastRun) return;
    const { users, opts } = lastRun;
    const isCompare = users.length > 1;
    resultsAreaEl.classList.add('active');

    if (!isCompare) {
      compareTabsEl.style.display = 'none';
      currentList = rank(users[0].counts, opts.by);
      summaryTextEl.textContent =
        `${users[0].tracks.length.toLocaleString()} songs scanned · ${currentList.length.toLocaleString()} distinct words`;
    } else {
      const maps = users.map((u) => u.counts);
      compareTabsEl.style.display = 'flex';
      const tabDefs = [{ id: 'shared', label: 'shared' }];
      users.forEach((u, idx) => {
        tabDefs.push({ id: `only:${idx}`, label: `only ${u.username}` });
      });

      compareTabsEl.innerHTML = tabDefs
        .map((t) => `<button type="button" class="tab-btn${t.id === activeTab ? ' active' : ''}" data-tab="${esc(t.id)}">${esc(t.label)}</button>`)
        .join('');

      compareTabsEl.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeTab = btn.dataset.tab;
          currentPage = 1;
          renderResults();
        });
      });

      if (activeTab === 'shared') {
        currentList = shared(maps, opts.by);
      } else {
        const uIdx = Number(activeTab.split(':')[1]) || 0;
        currentList = uniqueTo(maps, uIdx, opts.by);
      }

      const totalScanned = users.reduce((s, u) => s + u.tracks.length, 0);
      summaryTextEl.textContent =
        `${users.length} users · ${totalScanned.toLocaleString()} songs scanned · ${currentList.length.toLocaleString()} matching words in this view`;
    }

    setExportTriggersEnabled(currentList.length > 0);
    renderPage();
    if (exportMode) {
      renderExportPreview();
    }
  }

  // Init
  renderUserInputs();
  updateModeUI();
  setExportTriggersEnabled(false);
})();