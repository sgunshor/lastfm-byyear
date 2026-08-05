const API_KEY = 'f6a247234060014c604f9e1f8b85ff83';

// DOM Elements
const screenSetup = document.getElementById('screen-setup');
const screenLoading = document.getElementById('screen-loading');
const screenGame = document.getElementById('screen-game');
const setupUsername = document.getElementById('setup-username');
const setupSize = document.getElementById('setup-size');
const setupSimple = document.getElementById('setup-simple');
const btnStart = document.getElementById('btn-start');
const loadingProgress = document.getElementById('loading-progress');
const loadingText = document.getElementById('loading-text');
const scoreCounter = document.getElementById('score-counter');
const scoreTotal = document.getElementById('score-total');
const guessInput = document.getElementById('guess-input');
const board = document.getElementById('board');
const btnGiveUp = document.getElementById('btn-giveup');
const timerEl = document.getElementById('timer');
const bonusSection = document.getElementById('bonus-section');
const bonusList = document.getElementById('bonus-list');
const endSection = document.getElementById('end-section');
const endList = document.getElementById('end-list');
const toast = document.getElementById('toast');

// Game State
let username = '';
let boardSize = 100;
let showScrobbles = true;
let overstimMode = false;

let topArtists = []; // All 250
let topTracksCache = [];
let topAlbumsCache = [];

let guessedCount = 0;
let gameOver = false;
let toastTimeout;

// Timer
let startTime;
let timerInterval;
let elapsedTime = 0;

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

// Helpers
function getApiUrl(params) {
  let url = 'https://ws.audioscrobbler.com/2.0/?';
  for (const [k, v] of Object.entries(params)) {
    url += `${encodeURIComponent(k)}=${encodeURIComponent(v)}&`;
  }
  return url.slice(0, -1);
}

function showToast(message) {
  toast.textContent = message;
  toast.style.opacity = '1';
  toast.style.transform = 'translateY(0)';
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(100px)';
  }, 2000);
}

// Levenshtein Distance
function levenshtein(a, b) {
  a = a.toLowerCase();
  b = b.toLowerCase();
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const matrix = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) == a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1));
      }
    }
  }
  return matrix[b.length][a.length];
}

function isMatchExact(input, target) {
  input = input.toLowerCase().trim();
  target = target.toLowerCase().trim();
  if (input === target) return true;
  const inputNoThe = input.startsWith('the ') ? input.slice(4) : input;
  const targetNoThe = target.startsWith('the ') ? target.slice(4) : target;
  if (inputNoThe === targetNoThe) return true;
  return false;
}

function isMatchWiggle(input, target) {
  input = input.toLowerCase().trim();
  target = target.toLowerCase().trim();
  const inputNoThe = input.startsWith('the ') ? input.slice(4) : input;
  const targetNoThe = target.startsWith('the ') ? target.slice(4) : target;
  
  const dist = levenshtein(inputNoThe, targetNoThe);
  const allowedDist = targetNoThe.length <= 4 ? 0 : targetNoThe.length <= 7 ? 1 : targetNoThe.length <= 10 ? 2 : 3;
  return dist <= allowedDist;
}

// UI Event Listeners
btnStart.addEventListener('click', async () => {
  username = setupUsername.value.trim();
  if (!username) return alert('please enter a username');
  
  boardSize = parseInt(setupSize.value, 10);
  showScrobbles = true;
  overstimMode = !setupSimple.checked;
  
  if (overstimMode) document.body.classList.add('overstim');

  screenSetup.classList.remove('active');
  screenLoading.classList.add('active');
  
  try {
    await initializeGame();
    screenLoading.classList.remove('active');
    screenGame.classList.add('active');
    guessInput.focus();
  } catch (e) {
    console.error(e);
    alert('error loading data: ' + e.message);
    screenLoading.classList.remove('active');
    screenSetup.classList.add('active');
  }
});

btnGiveUp.addEventListener('click', () => {
  if (confirm("are you sure you want to give up?")) {
    endGame();
  }
});

function handleGuess(val, isEnter) {
  if (val.length < 2) return;
  
  let foundMatch = false;

  // Check board
  for (let i = 0; i < boardSize; i++) {
    const artist = topArtists[i];
    if (!artist.guessed) {
      if (isMatchExact(val, artist.name) || (isEnter && isMatchWiggle(val, artist.name))) {
        artist.guessed = true;
        fillSlot(i);
        foundMatch = true;
        guessedCount++;
        scoreCounter.textContent = guessedCount;
        
        const slot = document.getElementById(`slot-${i}`);
        const rect = slot.getBoundingClientRect();
        const targetTop = window.scrollY + rect.top - (window.innerHeight / 2) + (rect.height / 2);
        
        setTimeout(() => {
          window.scrollTo({ top: targetTop, behavior: 'smooth' });
        }, 50);
        
        if (!overstimMode) showToast(`you got #${artist.rank}!`);
        
        if (overstimMode) {
          const anim = slot.animate([
            { transform: 'scale(5) translateZ(200px)', opacity: 0, offset: 0, easing: 'cubic-bezier(0.5, 0, 1, 1)' },
            { transform: 'scale(0.8) translateZ(0)', opacity: 1, offset: 0.7, easing: 'ease-out' },
            { transform: 'scale(1.15)', opacity: 1, offset: 0.85, easing: 'ease-in-out' },
            { transform: 'scale(1)', opacity: 1, offset: 1 }
          ], {
            duration: 800
          });
          
          slot.style.pointerEvents = 'none';
          anim.onfinish = () => {
            slot.style.pointerEvents = '';
          };
          
          setTimeout(() => {
            spawnParticles(slot);
            triggerShake();
          }, 560);
        }
        
        if (guessedCount === boardSize) {
          endGame(true);
        }
        break;
      }
    }
  }

  // Check bonus
  if (!foundMatch) {
    for (let i = boardSize; i < topArtists.length; i++) {
      const artist = topArtists[i];
      if (!artist.guessed) {
        if (isMatchExact(val, artist.name) || (isEnter && isMatchWiggle(val, artist.name))) {
          artist.guessed = true;
          addBonus(artist);
          foundMatch = true;
          if (!overstimMode) showToast(`bonus! #${artist.rank}`);
          break;
        }
      }
    }
  }

  if (foundMatch) {
    guessInput.value = '';
  }
}

guessInput.addEventListener('input', (e) => {
  if (gameOver) return;
  handleGuess(e.target.value, false);
});

guessInput.addEventListener('keydown', (e) => {
  if (gameOver) return;
  if (e.key === 'Enter') {
    handleGuess(e.target.value, true);
  }
});

// Initialization
async function initializeGame() {
  scoreTotal.textContent = boardSize;
  
  // 1. Fetch Top Artists (up to 250)
  loadingText.textContent = 'getting top artists...';
  const urlArtists = getApiUrl({ method: 'user.gettopartists', user: username, limit: 250, api_key: API_KEY, format: 'json' });
  const resArtists = await fetch(urlArtists);
  const dataArtists = await resArtists.json();
  if (!dataArtists.topartists || !dataArtists.topartists.artist) throw new Error('no artists found');
  
  topArtists = dataArtists.topartists.artist.map((a, i) => ({
    name: a.name,
    playcount: parseInt(a.playcount, 10),
    rank: i + 1,
    guessed: false
  }));

  // 2. Fetch Top Tracks (2 pages of 1000)
  loadingText.textContent = 'getting top tracks...';
  loadingProgress.value = 30;
  for (let page = 1; page <= 2; page++) {
    const urlTracks = getApiUrl({ method: 'user.gettoptracks', user: username, limit: 1000, page: page, api_key: API_KEY, format: 'json' });
    const resTracks = await fetch(urlTracks);
    const dataTracks = await resTracks.json();
    if (dataTracks.toptracks && dataTracks.toptracks.track) {
      topTracksCache = topTracksCache.concat(dataTracks.toptracks.track);
    }
  }

  // 3. Fetch Top Albums (2 pages of 1000)
  loadingText.textContent = 'getting top albums...';
  loadingProgress.value = 60;
  for (let page = 1; page <= 2; page++) {
    const urlAlbums = getApiUrl({ method: 'user.gettopalbums', user: username, limit: 1000, page: page, api_key: API_KEY, format: 'json' });
    const resAlbums = await fetch(urlAlbums);
    const dataAlbums = await resAlbums.json();
    if (dataAlbums.topalbums && dataAlbums.topalbums.album) {
      topAlbumsCache = topAlbumsCache.concat(dataAlbums.topalbums.album);
    }
  }

  loadingProgress.value = 100;
  buildBoard();
}

function buildBoard() {
  board.innerHTML = '';
  const toShow = Math.min(boardSize, topArtists.length);
  for (let i = 0; i < toShow; i++) {
    const slot = document.createElement('a');
    slot.className = 'slot';
    slot.id = `slot-${i}`;
    
    // empty state
    let html = `<span class="slot-rank">#${i + 1}</span>`;
    html += `<span class="slot-name">????????</span>`;

    // Add hint hover card
    html += `<div class="hover-card">
      <div class="hover-card-title">need a hint?</div>
      <div class="hover-card-content">
        click this box to reveal:<br>
        <ol>
          <li>top tags</li>
          <li>underscores</li>
          <li>initials</li>
        </ol>
      </div>
    </div>`;
    
    if (showScrobbles) {
      html += `<div class="slot-stats">${topArtists[i].playcount.toLocaleString()} scrobbles</div>`;
    }
    
    slot.innerHTML = html;
    
    if (overstimMode) {
      slot.addEventListener('mousemove', (e) => {
        const rect = slot.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        const rotateX = ((y - cy) / cy) * -20;
        const rotateY = ((x - cx) / cx) * 20;
        slot.style.transform = `perspective(600px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
      });
      slot.addEventListener('mouseleave', () => {
        slot.style.transform = '';
      });
    }
    
    // Hint click logic
    slot.addEventListener('click', async (e) => {
      if (!topArtists[i].guessed && !gameOver) {
        e.preventDefault();
        if (topArtists[i].hintStage === undefined) topArtists[i].hintStage = 0;
        
        const statsEl = slot.querySelector('.slot-stats') || document.createElement('div');
        if (!slot.querySelector('.slot-stats')) {
          statsEl.className = 'slot-stats';
          slot.appendChild(statsEl);
        }
        const prevText = showScrobbles ? `${topArtists[i].playcount.toLocaleString()} scrobbles` : '';

        if (topArtists[i].hintStage === 0) {
          // Fetch top tags for hint
          try {
            const urlTags = getApiUrl({ method: 'artist.gettoptags', artist: topArtists[i].name, autocorrect: 1, api_key: API_KEY, format: 'json' });
            const resTags = await fetch(urlTags);
            const dataTags = await resTags.json();
            if (dataTags.toptags && dataTags.toptags.tag) {
              const tags = dataTags.toptags.tag.slice(0, 2).map(t => t.name).join(', ');
              if (tags) {
                topArtists[i].tagsHint = tags;
                statsEl.textContent = prevText ? `${prevText} · tags: ${tags}` : `tags: ${tags}`;
              }
            }
          } catch (err) {
            console.warn('failed to load tags for hint', err);
          }
          topArtists[i].hintStage = 1;
        } else if (topArtists[i].hintStage === 1) {
          const underscores = topArtists[i].name.replace(/[a-zA-Z0-9]/g, '_');
          const nameEl = slot.querySelector('.slot-name');
          if (nameEl) nameEl.textContent = underscores;
          topArtists[i].hintStage = 2;
        } else if (topArtists[i].hintStage === 2) {
          const words = topArtists[i].name.split(' ');
          const initials = words.map(w => w.length > 0 ? w[0] + w.slice(1).replace(/[a-zA-Z0-9]/g, '_') : '').join(' ');
          const nameEl = slot.querySelector('.slot-name');
          if (nameEl) nameEl.textContent = initials;
          topArtists[i].hintStage = 3;
        }
      }
    });

    board.appendChild(slot);
  }
  
  // Start timer
  startTime = Date.now();
  timerEl.style.display = 'block';
  timerInterval = setInterval(() => {
    elapsedTime = Math.floor((Date.now() - startTime) / 1000);
    timerEl.textContent = formatTime(elapsedTime);
  }, 1000);
}

function fillSlot(index) {
  const artist = topArtists[index];
  const slot = document.getElementById(`slot-${index}`);
  
  slot.classList.add('filled');
  slot.href = `https://www.last.fm/user/${encodeURIComponent(username)}/library/music/${encodeURIComponent(artist.name)}`;
  slot.target = "_blank";
  slot.rel = "noopener";
  
  let html = `<span class="slot-rank">#${artist.rank}</span>`;
  html += `<span class="slot-name">${artist.name}</span>`;
  
  html += `<div class="slot-stats">${artist.playcount.toLocaleString()} scrobbles</div>`;
  
  // Hover card for top album and songs
  const artistTracks = topTracksCache.filter(t => t.artist && t.artist.name.toLowerCase() === artist.name.toLowerCase()).slice(0, 5);
  const artistAlbums = topAlbumsCache.filter(a => a.artist && a.artist.name.toLowerCase() === artist.name.toLowerCase());
  const topAlbum = artistAlbums.length > 0 ? artistAlbums[0].name : 'unknown album';
  
  html += `<div class="hover-card">
    <div class="hover-card-title">top album</div>
    <div class="hover-card-content">${topAlbum}</div>
    <div class="hover-card-title">top songs</div>
    <div class="hover-card-content">
      <ol>
        ${artistTracks.length > 0 ? artistTracks.map(t => `<li>${t.name}</li>`).join('') : '<li>none in top 2000</li>'}
      </ol>
    </div>
  </div>`;
  
  slot.innerHTML = html;
}

function addBonus(artist) {
  bonusSection.style.display = 'block';
  const a = document.createElement('a');
  a.className = 'bonus-item';
  
  const artistTracks = topTracksCache.filter(t => t.artist && t.artist.name.toLowerCase() === artist.name.toLowerCase()).slice(0, 5);
  const artistAlbums = topAlbumsCache.filter(alb => alb.artist && alb.artist.name.toLowerCase() === artist.name.toLowerCase());
  const topAlbum = artistAlbums.length > 0 ? artistAlbums[0].name : 'unknown album';
  
  let html = `#${artist.rank} ${artist.name}`;
  html += `<div class="hover-card">
    <div class="hover-card-title">top album</div>
    <div class="hover-card-content">${topAlbum}</div>
    <div class="hover-card-title">top songs</div>
    <div class="hover-card-content">
      <ol>
        ${artistTracks.length > 0 ? artistTracks.map(t => `<li>${t.name}</li>`).join('') : '<li>none in top 2000</li>'}
      </ol>
    </div>
  </div>`;
  a.innerHTML = html;
  
  a.href = `https://www.last.fm/user/${encodeURIComponent(username)}/library/music/${encodeURIComponent(artist.name)}`;
  a.target = "_blank";
  a.rel = "noopener";
  bonusList.appendChild(a);
}

function spawnParticles(element) {
  const rect = element.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2 + window.scrollY;
  for (let i = 0; i < 20; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.left = cx + 'px';
    p.style.top = cy + 'px';
    const angle = Math.random() * Math.PI * 2;
    const dist = 60 + Math.random() * 120;
    p.style.setProperty('--tx', Math.cos(angle) * dist + 'px');
    p.style.setProperty('--ty', Math.sin(angle) * dist + 'px');
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 600);
  }
}

function triggerShake() {
  screenGame.classList.remove('shake');
  void screenGame.offsetWidth;
  screenGame.classList.add('shake');
}

function endGame(won = false) {
  gameOver = true;
  guessInput.disabled = true;
  btnGiveUp.disabled = true;
  endSection.style.display = 'block';
  
  clearInterval(timerInterval);
  
  if (won) {
    endSection.querySelector('h2').textContent = `you win! (time: ${formatTime(elapsedTime)})`;
  } else {
    endSection.querySelector('h2').textContent = 'game over!';
  }
  
  setTimeout(() => {
    endSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 100);
  
  // Reveal missed
  const toShow = Math.min(boardSize, topArtists.length);
  for (let i = 0; i < toShow; i++) {
    if (!topArtists[i].guessed) {
      const artist = topArtists[i];
      const slot = document.getElementById(`slot-${i}`);
      slot.classList.add('missed');
      slot.href = `https://www.last.fm/user/${encodeURIComponent(username)}/library/music/${encodeURIComponent(artist.name)}`;
      slot.target = "_blank";
      slot.rel = "noopener";
      
      let html = `<span class="slot-rank">#${artist.rank}</span>`;
      html += `<span class="slot-name">${artist.name}</span>`;
      html += `<div class="slot-stats">${artist.playcount.toLocaleString()} scrobbles</div>`;
      slot.innerHTML = html;
    }
  }

  // End Summary: Top 10 songs by non-top artists
  const topArtistNames = new Set(topArtists.slice(0, boardSize).map(a => a.name.toLowerCase()));
  const nonTopTracks = topTracksCache.filter(t => t.artist && !topArtistNames.has(t.artist.name.toLowerCase()));
  const top10NonTop = nonTopTracks.slice(0, 10);
  endSection.style.display = 'block';
  
  if (top10NonTop.length === 0) {
    endList.innerHTML = '<li>none found in your top 2000 tracks.</li>';
  } else {
    endList.innerHTML = top10NonTop.map(t => 
      `<li><strong>${t.name}</strong> by <em>${t.artist.name}</em> <span style="color:var(--muted); font-size: 13px;">(${t.playcount || 0} plays)</span></li>`
    ).join('');
  }
}
