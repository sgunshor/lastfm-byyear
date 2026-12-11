// Pure matching and ranking utilities for /topwords/. Works in both browser and Node.

const STOPWORDS = new Set([
  // articles, pronouns, determiners
  'a', 'an', 'the', 'i', 'me', 'my', 'mine', 'myself', 'you', 'your', 'yours', 'yourself',
  'he', 'him', 'his', 'himself', 'she', 'her', 'hers', 'herself', 'it', 'its', 'itself',
  'we', 'us', 'our', 'ours', 'ourselves', 'they', 'them', 'their', 'theirs', 'themselves',
  'this', 'that', 'these', 'those', 'who', 'whom', 'whose', 'which', 'what', 'whatever',
  'whoever', 'any', 'some', 'each', 'every', 'either', 'neither', 'both', 'few', 'many',
  'more', 'most', 'other', 'another', 'such', 'same', 'own',

  // prepositions & particles
  'in', 'on', 'at', 'by', 'for', 'with', 'about', 'against', 'between', 'into', 'through',
  'during', 'before', 'after', 'above', 'below', 'to', 'from', 'up', 'down', 'out', 'off',
  'over', 'under', 'again', 'further', 'then', 'once', 'here', 'there', 'when', 'where',
  'why', 'how', 'onto', 'upon', 'around', 'away', 'near', 'per', 'via', 'than', 'till',
  'until', 'while', 'without', 'within', 'across', 'behind', 'beyond', 'toward', 'towards',

  // conjunctions & adverbs
  'and', 'but', 'or', 'nor', 'so', 'yet', 'if', 'because', 'as', 'though', 'although',
  'since', 'unless', 'whether', 'also', 'too', 'very', 'just', 'only', 'even', 'still',
  'already', 'always', 'never', 'ever', 'well', 'really', 'much', 'not', 'no', 'yes',
  'now', 'here', 'there', 'then',

  // auxiliaries & common verbs/contractions
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'having',
  'do', 'does', 'did', 'doing', 'done', 'will', 'would', 'shall', 'should', 'can', 'could',
  'may', 'might', 'must', 'let', 'lets', 'make', 'made', 'get', 'got', 'gotten', 'go',
  'goes', 'going', 'went', 'gone', 'come', 'came', 'take', 'took', 'see', 'saw', 'know',
  'knew', 'say', 'said', 'want', 'need', 'like', 'one', 'two', 'all', 'way',

  // apostrophe-stripped contractions
  'im', 'ive', 'id', 'ill', 'youre', 'youve', 'youd', 'youll', 'hes', 'hed', 'hell',
  'shes', 'shed', 'shell', 'its', 'itd', 'itll', 'were', 'weve', 'wed', 'well',
  'theyre', 'theyve', 'theyd', 'theyll', 'thats', 'thatd', 'thatll', 'whos', 'whats',
  'wheres', 'whens', 'whys', 'hows', 'heres', 'theres', 'dont', 'doesnt', 'didnt',
  'isnt', 'arent', 'wasnt', 'werent', 'hasnt', 'havent', 'hadnt', 'wont', 'wouldnt',
  'cant', 'couldnt', 'shouldnt', 'mustnt', 'aint', 'wanna', 'gonna', 'gotta', 'kinda',
  'sorta', 'cause', 'cuz', 'em', 'ya',

  // common lyric filler (keeping "yeah" on purpose)
  'oh', 'ooh', 'oooh', 'ah', 'aah', 'uh', 'uhh', 'la', 'na', 'ha', 'hey', 'yo', 'mmm',
  'hmm', 'hm', 'woah', 'whoa', 'yea',

  // track metadata junk
  'feat', 'ft', 'remix', 'remaster', 'remastered', 'version', 'live', 'edit', 'mix',
  'demo', 'mono', 'stereo', 'deluxe', 'bonus', 'acoustic', 'instrumental', 'radio',
  'session', 'sessions', 'original', 'extended', 'single', 'album', 'interlude',
  'intro', 'outro', 'part', 'pt', 'vol', 'track', 'explicit', 'clean', 'bootleg',
  'reissue', 'edition', 'anniversary', 'unplugged', 'medley', 'reprise',
]);

const NOISE_BRACKET_RE = /\b(?:feat|with(?=\s)|remaster\w*|remix\w*|live|version|edit|mix|demo|mono|stereo|deluxe|bonus|acoustic|instrumental|session\w*|bootleg|from)\b|\bft\.?/i;
const TRAILING_DASH_NOISE_RE = /\b(?:feat|with(?=\s)|remaster\w*|remix\w*|live|version|edit|mix|demo|mono|stereo|deluxe|bonus|acoustic|instrumental|session\w*|bootleg|from|\d{4})\b|\bft\.?/i;

function cleanTitle(title) {
  if (!title) return '';
  let s = String(title);

  // Strip (...) and [...] groups containing track-metadata noise
  s = s.replace(/\s*\(([^()]*)\)/g, (full, inner) => (NOISE_BRACKET_RE.test(inner) ? '' : full));
  s = s.replace(/\s*\[([^\[\]]*)\]/g, (full, inner) => (NOISE_BRACKET_RE.test(inner) ? '' : full));

  // Strip trailing " - ..." segments when they look like version/year metadata
  while (true) {
    const m = s.match(/^(.*)\s+-\s+([^-]+)$/);
    if (!m) break;
    if (TRAILING_DASH_NOISE_RE.test(m[2])) {
      s = m[1];
    } else {
      break;
    }
  }

  return s.trim();
}

function tokenize(title) {
  return cleanTitle(title)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z]+/)
    .filter(Boolean);
}

function computeCounts(tracks, dict, opts = {}) {
  const mode = opts.mode === 'hidden' ? 'hidden' : 'exact';
  const minLen = Number(opts.minLen) || (mode === 'hidden' ? 4 : 3);
  const ignoreCommon = opts.ignoreCommon !== false;
  const counts = new Map();

  for (let ti = 0; ti < tracks.length; ti++) {
    const track = tracks[ti];
    const tokens = tokenize(track.name);
    if (tokens.length === 0) continue;

    const matched = new Set();
    if (mode === 'exact') {
      for (let j = 0; j < tokens.length; j++) {
        const tok = tokens[j];
        if (tok.length >= minLen && dict.has(tok) && !(ignoreCommon && STOPWORDS.has(tok))) {
          matched.add(tok);
        }
      }
    } else {
      for (let j = 0; j < tokens.length; j++) {
        const tok = tokens[j];
        const tLen = tok.length;
        if (tLen < minLen) continue;
        for (let i = 0; i <= tLen - minLen; i++) {
          const maxL = Math.min(15, tLen - i);
          for (let l = minLen; l <= maxL; l++) {
            const sub = tok.slice(i, i + l);
            if (dict.has(sub) && !(ignoreCommon && STOPWORDS.has(sub))) {
              matched.add(sub);
            }
          }
        }
      }
    }

    if (matched.size === 0) continue;
    const plays = Number(track.playcount) || 0;
    for (const word of matched) {
      let entry = counts.get(word);
      if (!entry) {
        entry = { word, songs: [], plays: 0 };
        counts.set(word, entry);
      }
      entry.songs.push(ti);
      entry.plays += plays;
    }
  }

  for (const entry of counts.values()) {
    entry.songs.sort((a, b) => (Number(tracks[b].playcount) || 0) - (Number(tracks[a].playcount) || 0));
  }

  return counts;
}

function rank(countsMap, by = 'songs') {
  const arr = Array.from(countsMap.values());
  const usePlays = by === 'plays';
  arr.sort((a, b) => {
    const diff = usePlays ? b.plays - a.plays : b.songs.length - a.songs.length;
    if (diff !== 0) return diff;
    return a.word < b.word ? -1 : a.word > b.word ? 1 : 0;
  });
  return arr;
}

function topByLength(rankedArray, minLen = 1) {
  const map = new Map();
  for (let i = 0; i < rankedArray.length; i++) {
    const item = rankedArray[i];
    const len = item.word.length;
    if (len < minLen) continue;
    if (!map.has(len)) {
      map.set(len, item);
    }
  }
  return new Map([...map.entries()].sort((a, b) => a[0] - b[0]));
}

function shared(maps, by = 'songs') {
  if (!maps || maps.length === 0) return [];
  const first = maps[0];
  const results = [];
  const usePlays = by === 'plays';

  for (const [word, firstEntry] of first.entries()) {
    if (!firstEntry || firstEntry.songs.length === 0) continue;
    let inAll = true;
    const perUser = [firstEntry];
    let totalSongs = firstEntry.songs.length;
    let totalPlays = firstEntry.plays;

    for (let u = 1; u < maps.length; u++) {
      const e = maps[u].get(word);
      if (!e || e.songs.length === 0) {
        inAll = false;
        break;
      }
      perUser.push(e);
      totalSongs += e.songs.length;
      totalPlays += e.plays;
    }

    if (inAll) {
      results.push({
        word,
        perUser,
        totalSongs,
        totalPlays,
      });
    }
  }

  results.sort((a, b) => {
    const diff = usePlays ? b.totalPlays - a.totalPlays : b.totalSongs - a.totalSongs;
    if (diff !== 0) return diff;
    return a.word < b.word ? -1 : a.word > b.word ? 1 : 0;
  });

  return results;
}

function uniqueTo(maps, userIdx, by = 'songs') {
  if (!maps || !maps[userIdx]) return [];
  const target = maps[userIdx];
  const results = [];
  const usePlays = by === 'plays';

  for (const [word, entry] of target.entries()) {
    if (!entry || entry.songs.length === 0) continue;
    let appearsElsewhere = false;
    for (let u = 0; u < maps.length; u++) {
      if (u === userIdx) continue;
      const other = maps[u].get(word);
      if (other && other.songs.length > 0) {
        appearsElsewhere = true;
        break;
      }
    }
    if (!appearsElsewhere) {
      results.push(entry);
    }
  }

  results.sort((a, b) => {
    const diff = usePlays ? b.plays - a.plays : b.songs.length - a.songs.length;
    if (diff !== 0) return diff;
    return a.word < b.word ? -1 : a.word > b.word ? 1 : 0;
  });

  return results;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    STOPWORDS,
    cleanTitle,
    tokenize,
    computeCounts,
    rank,
    topByLength,
    shared,
    uniqueTo,
  };
}
