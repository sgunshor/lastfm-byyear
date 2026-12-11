// Zero-dependency Canvas renderer for /topwords/ image cards and word clouds.
(() => {
    const FONT_STACK = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

    const CARD_LAYOUTS = {
        '10-5x2': {
            label: '10 words · 5×2 (landscape)',
            cols: 5,
            rows: 2,
            count: 10,
            width: 2000,
            height: 1120,
            maxSongChars: 68,
            defLines: 3,
        },
        '5-5x1': {
            label: '5 words · 5×1 (wide)',
            cols: 5,
            rows: 1,
            count: 5,
            width: 2000,
            height: 860,
            maxSongChars: 68,
            defLines: 5,
        },
        '6-2x3': {
            label: '6 words · 2×3 (vertical)',
            cols: 2,
            rows: 3,
            count: 6,
            width: 1080,
            height: 1760,
            maxSongChars: 74,
            defLines: 4,
        },
        '4-2x2': {
            label: '4 words · 2×2 (vertical)',
            cols: 2,
            rows: 2,
            count: 4,
            width: 1080,
            height: 1360,
            maxSongChars: 74,
            defLines: 5,
        },
    };

    const CARD_THEMES = {
        dark: {
            label: 'site dark',
            bg: '#0b0d0f',
            card: '#202124',
            border: '#3c4043',
            divider: '#323539',
            fg: '#ffffff',
            muted: '#9aa0a6',
            accent: '#8ab4f8',
            song: '#e8eaed',
            def: '#d2d6dc',
        },
        light: {
            label: 'paper light',
            bg: '#f5f6f8',
            card: '#ffffff',
            border: '#d6dbe2',
            divider: '#e6e9ef',
            fg: '#111317',
            muted: '#5f6672',
            accent: '#1a56db',
            song: '#1f232b',
            def: '#3d4452',
        },
        red: {
            label: 'crimson',
            bg: '#140b0d',
            card: '#241317',
            border: '#4d242d',
            divider: '#3b1c23',
            fg: '#fff5f5',
            muted: '#c7979f',
            accent: '#f87171',
            song: '#fde8e8',
            def: '#e5c5ca',
        },
        green: {
            label: 'forest',
            bg: '#0a120d',
            card: '#142219',
            border: '#274533',
            divider: '#1e3628',
            fg: '#f2fbf5',
            muted: '#90b59c',
            accent: '#6ee7b7',
            song: '#e3f7ea',
            def: '#c2dccb',
        },
        blue: {
            label: 'midnight blue',
            bg: '#080f1a',
            card: '#101d30',
            border: '#233a5c',
            divider: '#1a2d47',
            fg: '#f0f6ff',
            muted: '#8ea7cc',
            accent: '#60a5fa',
            song: '#e2eeff',
            def: '#c2d5ef',
        },
        purple: {
            label: 'violet',
            bg: '#100b18',
            card: '#1d152b',
            border: '#3b2b57',
            divider: '#2d2042',
            fg: '#f7f3ff',
            muted: '#ad9bc9',
            accent: '#c084fc',
            song: '#ede5fb',
            def: '#d2c4e8',
        },
        grey: {
            label: 'monochrome',
            bg: '#121212',
            card: '#1f1f1f',
            border: '#383838',
            divider: '#2e2e2e',
            fg: '#f5f5f5',
            muted: '#9e9e9e',
            accent: '#e0e0e0',
            song: '#e5e5e5',
            def: '#c7c7c7',
        },
    };

    // Tiered palettes: "dark" is strictly used for the largest words, grading to "mid" and "light".
    const CLOUD_PALETTES = {
        light: {
            bg: '#f6f7f9',
            fg: '#111317',
            muted: '#5f6672',
            border: '#dfe3ea',
            palettes: {
                red: {
                    dark: ['#5c0a14', '#730f1a', '#881322', '#6b121b'],
                    mid: ['#a81c2c', '#bd2838', '#c83442', '#9e2432'],
                    light: ['#d94f5c', '#e06670', '#cc5661', '#e67a83'],
                },
                green: {
                    dark: ['#0b331d', '#114428', '#14532d', '#0f3d24'],
                    mid: ['#1b6b3e', '#227c48', '#1e7342', '#2c8a52'],
                    light: ['#3da368', '#4eb378', '#5cc286', '#469e6a'],
                },
                blue: {
                    dark: ['#0c214d', '#122c66', '#17367a', '#0f2759'],
                    mid: ['#1d4ed8', '#2563eb', '#1e56c2', '#2b6cb0'],
                    light: ['#4b85e8', '#6098f2', '#3b82f6', '#5a91db'],
                },
                purple: {
                    dark: ['#2c0e52', '#3b146b', '#4a1b82', '#351261'],
                    mid: ['#642ba8', '#7538bd', '#6d28d9', '#7e3fcf'],
                    light: ['#935ee0', '#a474eb', '#8b5cf6', '#9d6dd9'],
                },
                grey: {
                    dark: ['#111317', '#1a1d24', '#22262f', '#16191f'],
                    mid: ['#3c424f', '#4a5160', '#545c6b', '#434957'],
                    light: ['#6c7485', '#7b8394', '#878fa0', '#737b8c'],
                },
                rainbow: {
                    dark: ['#7a1020', '#0e3f6e', '#114a2b', '#461878', '#7a350c', '#0e4d57'],
                    mid: ['#c42538', '#1d62c4', '#1d7d47', '#7432bd', '#c75b12', '#137c8a'],
                    light: ['#e05868', '#4c8be8', '#3ba66b', '#9863db', '#e08238', '#2da3b3'],
                },
            },
        },
        dark: {
            bg: '#0b0d0f',
            fg: '#ffffff',
            muted: '#9aa0a6',
            border: '#25282c',
            palettes: {
                red: {
                    dark: ['#a81822', '#bd1e2c', '#991b1b', '#b82530'],
                    mid: ['#e04552', '#ef4444', '#f05252', '#d94854'],
                    light: ['#fca5a5', '#f8b4b4', '#fda4af', '#f59e9e'],
                },
                green: {
                    dark: ['#156e39', '#167a3e', '#145e31', '#1b7a43'],
                    mid: ['#22c55e', '#34d399', '#2bb668', '#36bd78'],
                    light: ['#86efac', '#a7f3d0', '#9ae6b4', '#7ee6a6'],
                },
                blue: {
                    dark: ['#1e429f', '#1d4ed8', '#2352bf', '#1b47ad'],
                    mid: ['#3b82f6', '#60a5fa', '#4d8df6', '#5697f5'],
                    light: ['#93c5fd', '#bfdbfe', '#a5d0ff', '#b0d4fc'],
                },
                purple: {
                    dark: ['#5b21b6', '#6d28d9', '#6728c4', '#5824a8'],
                    mid: ['#9333ea', '#a855f7', '#9f5cf0', '#a463f5'],
                    light: ['#d8b4fe', '#e9d5ff', '#c4b5fd', '#d3b8fc'],
                },
                grey: {
                    dark: ['#646b78', '#6f7785', '#5d6470', '#69707d'],
                    mid: ['#9ca3af', '#aeb5c0', '#a3aab6', '#949ca8'],
                    light: ['#e5e7eb', '#d1d5db', '#f3f4f6', '#dcdfe4'],
                },
                rainbow: {
                    dark: ['#b91c1c', '#1d4ed8', '#15803d', '#6d28d9', '#c2410c', '#0e7490'],
                    mid: ['#ef4444', '#3b82f6', '#22c55e', '#a855f7', '#f97316', '#06b6d4'],
                    light: ['#fca5a5', '#93c5fd', '#86efac', '#d8b4fe', '#fdba74', '#67e8f9'],
                },
            },
        },
    };

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0;
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function roundRectPath(ctx, x, y, w, h, r) {
        const rad = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.arcTo(x + w, y, x + w, y + h, rad);
        ctx.arcTo(x + w, y + h, x, y + h, rad);
        ctx.arcTo(x, y + h, x, y, rad);
        ctx.arcTo(x, y, x + w, y, rad);
        ctx.closePath();
    }

    function trimToWidth(ctx, str, maxWidth) {
        if (ctx.measureText(str).width <= maxWidth) return str;
        let lo = 0;
        let hi = str.length;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (ctx.measureText(str.slice(0, mid) + '…').width <= maxWidth) {
                lo = mid;
            } else {
                hi = mid - 1;
            }
        }
        return str.slice(0, Math.max(0, lo)).trimEnd() + '…';
    }

    function wrapLines(ctx, rawText, maxWidth, maxLines, maxChars) {
        let text = String(rawText || '').replace(/\s+/g, ' ').trim();
        if (!text) return [];
        let hardTrimmed = false;
        if (maxChars && text.length > maxChars) {
            text = text.slice(0, maxChars - 1).trimEnd();
            hardTrimmed = true;
        }

        const words = text.split(' ');
        const lines = [];
        let current = '';

        for (let i = 0; i < words.length; i++) {
            const word = words[i];
            const test = current ? `${current} ${word}` : word;
            if (ctx.measureText(test).width <= maxWidth) {
                current = test;
            } else {
                if (current) {
                    lines.push(current);
                    current = word;
                } else {
                    lines.push(trimToWidth(ctx, word, maxWidth));
                    current = '';
                }
                if (lines.length === maxLines) {
                    const last = lines[maxLines - 1];
                    lines[maxLines - 1] = last.endsWith('…') ? last : trimToWidth(ctx, last + '…', maxWidth);
                    return lines;
                }
            }
        }

        if (current) {
            if (lines.length < maxLines) {
                lines.push(ctx.measureText(current).width > maxWidth ? trimToWidth(ctx, current, maxWidth) : current);
            } else {
                const last = lines[maxLines - 1];
                lines[maxLines - 1] = last.endsWith('…') ? last : trimToWidth(ctx, last + '…', maxWidth);
            }
        }

        if (hardTrimmed && lines.length > 0) {
            const last = lines[lines.length - 1];
            if (!last.endsWith('…')) {
                lines[lines.length - 1] = trimToWidth(ctx, last + '…', maxWidth);
            }
        }

        return lines;
    }

    function getMetric(item, by) {
        if (item.totalSongs !== undefined) {
            return by === 'plays' ? item.totalPlays : item.totalSongs;
        }
        return by === 'plays' ? item.plays : item.songs.length;
    }

    function getTotalSongCount(item) {
        return item.totalSongs !== undefined ? item.totalSongs : item.songs.length;
    }

    function getCountsSummary(item) {
        const songs = getTotalSongCount(item);
        const plays = item.totalPlays !== undefined ? item.totalPlays : item.plays;
        return `${songs.toLocaleString()} ${songs === 1 ? 'song' : 'songs'} · ${plays.toLocaleString()} plays`;
    }

    function getTopSongs(item, context, limit = 25) {
        const { users, activeTab } = context;
        const isCompare = users.length > 1;

        if (isCompare && activeTab === 'shared') {
            const combined = [];
            users.forEach((u, idx) => {
                const entry = item.perUser[idx];
                if (!entry || !entry.songs.length) return;
                entry.songs.slice(0, limit).forEach((ti) => {
                    const tr = u.tracks[ti];
                    if (tr) {
                        combined.push({
                            title: tr.name,
                            artist: tr.artist,
                            plays: tr.playcount,
                            prefix: u.username,
                        });
                    }
                });
            });
            combined.sort((a, b) => b.plays - a.plays);
            return combined.slice(0, limit);
        }

        let targetUser = users[0];
        if (isCompare && activeTab.startsWith('only:')) {
            const uIdx = Number(activeTab.split(':')[1]) || 0;
            targetUser = users[uIdx] || users[0];
        }

        return item.songs.slice(0, limit).map((ti) => {
            const tr = targetUser.tracks[ti];
            return {
                title: tr ? tr.name : '',
                artist: tr ? tr.artist : '',
                plays: tr ? tr.playcount : 0,
                prefix: null,
            };
        });
    }

    function buildMetadata(context) {
        const { users, activeTab, opts } = context;
        const isCompare = users.length > 1;
        let heading = '';

        if (!isCompare) {
            heading = `${users[0].username}'s top words`;
        } else if (activeTab === 'shared') {
            heading = `shared top words · ${users.map((u) => u.username).join(' + ')}`;
        } else {
            const uIdx = Number(activeTab.split(':')[1]) || 0;
            const target = users[uIdx] || users[0];
            const others = users.filter((_, i) => i !== uIdx).map((u) => u.username).join(', ');
            heading = `only ${target.username} (vs ${others})`;
        }

        const totalSongs = isCompare && activeTab.startsWith('only:')
            ? (users[Number(activeTab.split(':')[1]) || 0] || users[0]).tracks.length
            : users.reduce((sum, u) => sum + u.tracks.length, 0);

        const parts = [
            opts.mode === 'hidden' ? 'hidden words' : 'exact words',
            `${opts.minLen}+ letters`,
            opts.by === 'plays' ? 'ranked by plays' : 'ranked by songs',
            `${totalSongs.toLocaleString()} songs scanned`,
        ];
        if (!opts.ignoreCommon) parts.push('incl. common words');

        return {
            heading,
            metaLine: parts.join('  ·  '),
        };
    }

    function drawHeaderAndFooter(ctx, width, height, colors, meta, rightFooter) {
        const padX = Math.round(width * 0.032);
        const headerY = 58;

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        // Title
        ctx.fillStyle = colors.fg;
        ctx.font = `700 ${width >= 1500 ? 40 : 34}px ${FONT_STACK}`;
        ctx.fillText(trimToWidth(ctx, meta.heading, width - padX * 2), padX, headerY);

        // Metadata subtitle
        ctx.fillStyle = colors.muted;
        ctx.font = `500 ${width >= 1500 ? 19 : 16}px ${FONT_STACK}`;
        ctx.fillText(trimToWidth(ctx, meta.metaLine, width - padX * 2), padX, headerY + 32);

        // Subtle header rule
        ctx.strokeStyle = colors.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padX, 110);
        ctx.lineTo(width - padX, 110);
        ctx.stroke();

        // Footer
        const footerY = height - 22;
        ctx.fillStyle = colors.muted;
        ctx.font = `500 ${width >= 1500 ? 17 : 15}px ${FONT_STACK}`;
        ctx.textAlign = 'left';
        ctx.fillText('lokiimp.me/topwords', padX, footerY);

        ctx.textAlign = 'right';
        ctx.fillText(rightFooter, width - padX, footerY);
        ctx.textAlign = 'left';
    }

    async function renderCardCanvas(canvas, items, context, opts) {
        const layout = CARD_LAYOUTS[opts.layoutKey] || CARD_LAYOUTS['10-5x2'];
        const theme = CARD_THEMES[opts.themeKey] || CARD_THEMES.dark;
        const showDefs = opts.showDefs !== false;
        const slice = items.slice(0, layout.count);

        canvas.width = layout.width;
        canvas.height = layout.height;
        const ctx = canvas.getContext('2d');

        // Background
        ctx.fillStyle = theme.bg;
        ctx.fillRect(0, 0, layout.width, layout.height);

        const meta = buildMetadata(context);
        const rightFooter = `showing ${slice.length} of ${items.length.toLocaleString()} matching words`;
        drawHeaderAndFooter(ctx, layout.width, layout.height, theme, meta, rightFooter);

        if (slice.length === 0) {
            ctx.fillStyle = theme.muted;
            ctx.font = `500 24px ${FONT_STACK}`;
            ctx.textAlign = 'center';
            ctx.fillText('no matching words to export', layout.width / 2, layout.height / 2);
            ctx.textAlign = 'left';
            return { renderedCount: 0 };
        }

        // Fetch definitions if enabled
        let defs = [];
        if (showDefs && typeof context.getDefinition === 'function') {
            defs = await Promise.all(slice.map((it) => context.getDefinition(it.word)));
        }

        const padX = Math.round(layout.width * 0.032);
        const topY = 132;
        const bottomY = layout.height - 58;
        const gap = layout.cols === 5 ? 20 : 22;

        const totalGridW = layout.width - padX * 2;
        const totalGridH = bottomY - topY;
        const cardW = (totalGridW - gap * (layout.cols - 1)) / layout.cols;
        const cardH = (totalGridH - gap * (layout.rows - 1)) / layout.rows;
        const innerPad = layout.cols === 5 ? 20 : 26;
        const innerW = cardW - innerPad * 2;

        const songFontSize = layout.cols === 5 ? 14.5 : 17;
        const songLineH = layout.cols === 5 ? 19.5 : 23.5;
        const songGap = layout.cols === 5 ? 6 : 8;
        const moreFontSize = layout.cols === 5 ? 13 : 15;
        const moreLineH = layout.cols === 5 ? 19 : 22;
        const defFontSize = layout.cols === 5 ? 13.5 : 16;
        const defLineH = layout.cols === 5 ? 19 : 23;

        for (let i = 0; i < slice.length; i++) {
            const item = slice[i];
            const col = i % layout.cols;
            const row = Math.floor(i / layout.cols);
            const cx = padX + col * (cardW + gap);
            const cy = topY + row * (cardH + gap);

            // Card container
            roundRectPath(ctx, cx, cy, cardW, cardH, 12);
            ctx.fillStyle = theme.card;
            ctx.fill();
            ctx.strokeStyle = theme.border;
            ctx.lineWidth = 1.5;
            ctx.stroke();

            let cursorY = cy + innerPad + 24;

            // Rank + Word (shrink font if word is very long)
            const rankLabel = `#${i + 1}`;
            ctx.font = `700 ${layout.cols === 5 ? 18 : 20}px ${FONT_STACK}`;
            const rankW = ctx.measureText(rankLabel).width + 10;

            let wordSize = layout.cols === 5 ? 30 : 34;
            while (wordSize > 18) {
                ctx.font = `700 ${wordSize}px ${FONT_STACK}`;
                if (ctx.measureText(item.word).width <= innerW - rankW) break;
                wordSize -= 2;
            }

            ctx.fillStyle = theme.accent;
            ctx.font = `700 ${layout.cols === 5 ? 18 : 20}px ${FONT_STACK}`;
            ctx.fillText(rankLabel, cx + innerPad, cursorY - 2);

            ctx.fillStyle = theme.fg;
            ctx.font = `700 ${wordSize}px ${FONT_STACK}`;
            ctx.fillText(trimToWidth(ctx, item.word, innerW - rankW), cx + innerPad + rankW, cursorY);

            // Counts
            cursorY += 24;
            ctx.fillStyle = theme.muted;
            ctx.font = `500 ${layout.cols === 5 ? 14.5 : 16}px ${FONT_STACK}`;
            ctx.fillText(trimToWidth(ctx, getCountsSummary(item), innerW), cx + innerPad, cursorY);

            // Top Divider
            cursorY += 14;
            ctx.strokeStyle = theme.divider;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cx + innerPad, cursorY);
            ctx.lineTo(cx + cardW - innerPad, cursorY);
            ctx.stroke();

            const songsStartY = cursorY + 24;

            // Measure & reserve exact height for bottom definition block first
            let songsMaxBottomY = cy + cardH - innerPad;
            let defLines = [];
            let defIsMuted = false;
            let defFirstBaselineY = 0;
            let defDividerY = 0;

            if (showDefs) {
                const defData = defs[i];
                if (!defData) {
                    defIsMuted = true;
                    defLines = ['no definition found'];
                } else {
                    const defText = defData.pos ? `${defData.pos} — ${defData.def}` : defData.def;
                    ctx.font = `400 ${defFontSize}px ${FONT_STACK}`;
                    defLines = wrapLines(ctx, defText, innerW, layout.defLines);
                }

                const lastDefBaselineY = cy + cardH - innerPad - 4;
                defFirstBaselineY = lastDefBaselineY - (defLines.length - 1) * defLineH;
                defDividerY = defFirstBaselineY - defFontSize - 10;
                songsMaxBottomY = defDividerY - 12;
            }

            // Dynamically fill songs up to songsMaxBottomY so nothing clips
            const totalMatching = getTotalSongCount(item);
            const songs = getTopSongs(item, context, 25);
            let songY = songsStartY;
            let lastDrawnBaseline = songsStartY;
            let drawnSongs = 0;

            ctx.font = `500 ${songFontSize}px ${FONT_STACK}`;
            for (let s = 0; s < songs.length; s++) {
                const song = songs[s];
                const prefix = song.prefix ? `[${song.prefix}] ` : '';
                const text = `${s + 1}. ${prefix}${song.title}${song.artist ? ` — ${song.artist}` : ''}`;
                const lines = wrapLines(ctx, text, innerW, Infinity);
                if (lines.length === 0) continue;

                const lastLineBaseline = songY + (lines.length - 1) * songLineH;
                const songBottom = lastLineBaseline + 4;
                const remainingAfter = totalMatching - (s + 1);
                const neededBottom = songBottom + (remainingAfter > 0 ? moreLineH : 0);

                if (neededBottom > songsMaxBottomY && drawnSongs > 0) {
                    break;
                }

                ctx.fillStyle = theme.song;
                for (let l = 0; l < lines.length; l++) {
                    ctx.fillText(lines[l], cx + innerPad, songY + l * songLineH);
                }

                lastDrawnBaseline = lastLineBaseline;
                drawnSongs++;
                songY = lastLineBaseline + songLineH + songGap;
            }

            if (totalMatching > drawnSongs) {
                const moreY = lastDrawnBaseline + moreLineH;
                if (moreY + 4 <= songsMaxBottomY + 2) {
                    ctx.fillStyle = theme.muted;
                    ctx.font = `500 ${moreFontSize}px ${FONT_STACK}`;
                    ctx.fillText(
                        `+${(totalMatching - drawnSongs).toLocaleString()} more`,
                        cx + innerPad,
                        moreY
                    );
                }
            }

            // Draw bottom definition block
            if (showDefs && defLines.length > 0) {
                ctx.strokeStyle = theme.divider;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(cx + innerPad, defDividerY);
                ctx.lineTo(cx + cardW - innerPad, defDividerY);
                ctx.stroke();

                ctx.fillStyle = defIsMuted ? theme.muted : theme.def;
                ctx.font = `${defIsMuted ? 'italic ' : ''}400 ${defFontSize}px ${FONT_STACK}`;
                for (let l = 0; l < defLines.length; l++) {
                    ctx.fillText(defLines[l], cx + innerPad, defFirstBaselineY + l * defLineH);
                }
            }
        }

        return { renderedCount: slice.length };
    }

    function pickCloudColor(rankIdx, totalCount, paletteObj, rng) {
        const t = totalCount <= 1 ? 0 : rankIdx / (totalCount - 1);
        let bucket;
        if (t < 0.2) {
            // Biggest words are ALWAYS in the darkest tier
            bucket = paletteObj.dark;
        } else if (t < 0.6) {
            bucket = t < 0.34 && rng() < 0.25 ? paletteObj.dark : paletteObj.mid;
        } else {
            bucket = rng() < 0.22 ? paletteObj.mid : paletteObj.light;
        }
        return bucket[Math.floor(rng() * bucket.length)];
    }

    function boxesOverlap(a, b) {
        return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
    }

    function renderCloudCanvas(canvas, items, context, opts) {
        const width = 1600;
        const height = 1040;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        const bgMode = opts.bgMode === 'dark' ? 'dark' : 'light';
        const scheme = CLOUD_PALETTES[bgMode];
        const paletteObj = scheme.palettes[opts.paletteKey] || scheme.palettes.blue;
        const requestedCount = Math.max(1, Math.min(150, Number(opts.count) || 75));
        const slice = items.slice(0, requestedCount);

        // Background
        ctx.fillStyle = scheme.bg;
        ctx.fillRect(0, 0, width, height);

        const meta = buildMetadata(context);

        if (slice.length === 0) {
            drawHeaderAndFooter(ctx, width, height, scheme, meta, '0 matching words');
            ctx.fillStyle = scheme.muted;
            ctx.font = `500 24px ${FONT_STACK}`;
            ctx.textAlign = 'center';
            ctx.fillText('no matching words to export', width / 2, height / 2);
            ctx.textAlign = 'left';
            return { renderedCount: 0 };
        }

        const by = context.opts.by;
        const vals = slice.map((it) => getMetric(it, by));
        const maxVal = Math.max(...vals, 1);
        const minVal = Math.min(...vals, maxVal);

        const density = (slice.length - 25) / 125;
        const clampedDensity = Math.max(0, Math.min(1, density));
        const maxFont = Math.round(92 - clampedDensity * 18);
        const minFont = Math.round(24 - clampedDensity * 9);

        const cloudLeft = 44;
        const cloudRight = width - 44;
        const cloudTop = 126;
        const cloudBottom = height - 56;
        const cloudW = cloudRight - cloudLeft;
        const cloudH = cloudBottom - cloudTop;
        const centerX = (cloudLeft + cloudRight) / 2;
        const centerY = (cloudTop + cloudBottom) / 2;
        const aspect = cloudW / cloudH;

        const rng = mulberry32(Number(opts.seed) || 1337);
        const placed = [];

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        for (let i = 0; i < slice.length; i++) {
            const word = slice[i].word;
            const val = vals[i];
            const norm = maxVal === minVal
                ? 1 - i / Math.max(1, slice.length)
                : (val - minVal) / (maxVal - minVal);
            let fontSize = Math.round(minFont + Math.pow(norm, 0.68) * (maxFont - minFont));
            const weight = i < slice.length * 0.2 ? 800 : i < slice.length * 0.55 ? 700 : 600;
            const color = pickCloudColor(i, slice.length, paletteObj, rng);

            let placedRect = null;
            let finalDraw = null;

            const sizeAttempts = [fontSize, Math.max(12, Math.round(fontSize * 0.84))];

            for (let attempt = 0; attempt < sizeAttempts.length && !placedRect; attempt++) {
                const fs = sizeAttempts[attempt];
                ctx.font = `${weight} ${fs}px ${FONT_STACK}`;

                let adjustedFs = fs;
                while (adjustedFs > 12 && ctx.measureText(word).width > cloudW * 0.55) {
                    adjustedFs -= 2;
                    ctx.font = `${weight} ${adjustedFs}px ${FONT_STACK}`;
                }

                const m = ctx.measureText(word);
                const w = m.width;
                const ascent = m.actualBoundingBoxAscent || adjustedFs * 0.78;
                const descent = m.actualBoundingBoxDescent || adjustedFs * 0.22;

                const padX = Math.max(5, Math.round(adjustedFs * 0.14));
                const padY = Math.max(3, Math.round(adjustedFs * 0.09));

                const startAngle = rng() * Math.PI * 2;
                const jitterX = (rng() - 0.5) * 28;
                const jitterY = (rng() - 0.5) * 18;
                const step = 0.28;
                const maxSteps = 2200;

                for (let s = 0; s < maxSteps; s++) {
                    const angle = startAngle + s * step;
                    const r = 1.65 * Math.sqrt(s) * 2.4;
                    const px = centerX + jitterX + r * aspect * Math.cos(angle);
                    const py = centerY + jitterY + r * Math.sin(angle);

                    const drawX = px - w / 2;
                    const drawY = py + (ascent - descent) / 2;

                    const box = {
                        x1: drawX - padX,
                        y1: drawY - ascent - padY,
                        x2: drawX + w + padX,
                        y2: drawY + descent + padY,
                    };

                    if (box.x1 < cloudLeft || box.x2 > cloudRight || box.y1 < cloudTop || box.y2 > cloudBottom) {
                        continue;
                    }

                    let collides = false;
                    for (let j = 0; j < placed.length; j++) {
                        if (boxesOverlap(box, placed[j])) {
                            collides = true;
                            break;
                        }
                    }

                    if (!collides) {
                        placedRect = box;
                        finalDraw = { word, drawX, drawY, font: `${weight} ${adjustedFs}px ${FONT_STACK}`, color };
                        break;
                    }
                }
            }

            if (placedRect && finalDraw) {
                placed.push(placedRect);
                ctx.font = finalDraw.font;
                ctx.fillStyle = finalDraw.color;
                ctx.fillText(finalDraw.word, finalDraw.drawX, finalDraw.drawY);
            }
        }

        const rightFooter = `showing ${placed.length} of ${items.length.toLocaleString()} matching words`;
        drawHeaderAndFooter(ctx, width, height, scheme, meta, rightFooter);

        return { renderedCount: placed.length };
    }

    function downloadCanvas(canvas, filename) {
        canvas.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, 'image/png');
    }

    window.TopWordsExporter = {
        CARD_LAYOUTS,
        CARD_THEMES,
        CLOUD_PALETTES,
        renderCardCanvas,
        renderCloudCanvas,
        downloadCanvas,
    };
})();