/* Keep provider failures independent. A missing channel set is a valid response. */
async function readJson(url, signal) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal.aborted) cancel();
    signal.addEventListener('abort', cancel);
    const timer = setTimeout(cancel, 12000);
    try {
        const response = await fetch(url, { signal: controller.signal, credentials: 'omit', cache: 'no-store' });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return await response.json();
    } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
    }
}

function sevenSet(set) {
    const entries = new Map();
    for (const e of set?.emotes || []) {
        if (!e.name || !/^[a-zA-Z0-9_-]+$/.test(e.id)) continue;
        const path = 'https://cdn.7tv.app/emote/' + e.id + '/';
        entries.set(e.name, {
            src: path + '2x.webp', backup: path + '1x.gif', provider: '7TV',
            page: 'https://7tv.app/emotes/' + e.id,
            overlay: !!((e.flags & 1) || (e.data?.flags & 256))
        });
    }
    return entries;
}

function betterSet(data) {
    const entries = new Map();
    const list = Array.isArray(data) ? data : [...(data?.sharedEmotes || []), ...(data?.channelEmotes || [])];
    for (const e of list) {
        if (!e.code || !/^[a-zA-Z0-9_-]+$/.test(e.id)) continue;
        const path = 'https://cdn.betterttv.net/emote/' + e.id;
        entries.set(e.code, {
            src: path + '/2x', backup: path + '/1x', provider: 'BetterTTV',
            page: 'https://betterttv.com/emotes/' + e.id,
            overlay: !!e.modifier
        });
    }
    return entries;
}

async function loadSets(platform, id, signal, previous) {
    // Keep the last working set per source if one provider times out on refresh.
    const sets = previous ? previous.slice() : [new Map(), new Map(), new Map(), new Map()];
    const errors = new Set();
    async function get(url, index, parse) {
        try {
            const data = await readJson(url, signal);
            sets[index] = parse(data);
            return data;
        } catch {
            errors.add(index % 2 ? '7TV' : 'BTTV');
            return undefined;
        }
    }
    const seven = 'https://7tv.io/v3/';
    const better = 'https://api.betterttv.net/3/cached/';
    const profile = get(seven + 'users/' + platform + '/' + id, 3, data => sevenSet(data?.emote_set));
    const bttvChannel = async () => {
        let linked = id;
        if (platform === 'kick') {
            const data = await profile;
            if (data === undefined) return;
            linked = data?.user?.connections?.find(c => c.platform === 'TWITCH')?.id;
        }
        if (/^\d+$/.test(linked)) await get(better + 'users/twitch/' + linked, 2, betterSet);
        else sets[2] = new Map();
    };
    await Promise.all([profile, bttvChannel(), get(seven + 'emote-sets/global', 1, sevenSet),
        get(better + 'emotes/global', 0, betterSet)]);
    // Channel aliases override global codes regardless of response order.
    return {sets, dict: new Map(sets.flatMap(s => Array.from(s))),
        seven: sets[1].size + sets[3].size, better: sets[0].size + sets[2].size, errors: [...errors]};
}

function twitchRanges(tag) {
    const result = new Map();
    for (const group of (tag || '').split('/')) {
        const [id, positions] = group.split(':');
        if (!positions || !/^[a-zA-Z0-9_-]+$/.test(id)) continue;
        for (const range of positions.split(',')) {
            const [start, end] = range.split('-').map(Number);
            if (start >= 0 && end >= start && end < 4096) result.set(start, {end, id});
        }
    }
    return result;
}

function webLink(raw) {
    if (!raw || raw.length > 4096 || /[\s\\\u0000-\u001f]/.test(raw)) return null;
    const full = /^https?:\/\//i.test(raw);
    if (!full && !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}(?:[/?#]|$)/i.test(raw)) return null;
    try {
        const url = new URL(full ? raw : 'https://' + raw);
        return url.hostname && !url.username && !url.password ? url : null;
    } catch { return null; }
}

function previewSource(url) {
    if (!url || url.port) return null;
    const host = url.hostname.replace(/^www\./,'');
    const path = url.pathname.replace(/\/$/, '');
    const local = 'https://dg-preview.invalid/';
    if (host === 'imgur.com' && /^\/(?:(?:a|gallery)\/)?[a-zA-Z0-9_-]{1,48}$/.test(path))
        return local + 'imgur' + path;
    if (['prnt.sc','prntscr.com'].includes(host) && /^\/[a-zA-Z0-9_-]{3,48}$/.test(path))
        return local + 'lightshot' + path;
    if (host === 'kappalol.com' && /^\/[a-zA-Z0-9_-]{3,48}(?:\.(?:jpe?g|png|gif|webp))?$/i.test(path))
        return 'https://kappalol.com' + path;
    if (['i.imgur.com','image.prntscr.com','i.prntscr.com','images.prntscr.com','img.prntscr.com'].includes(host)
            && /^\/[a-z0-9_/-]+\.(?:png|jpe?g|gif|webp|avif)$/i.test(path))
        return 'https://' + host + path;
    return null;
}

function externalLink(href, cls) {
    const a = document.createElement('a');
    a.className = cls;
    a.href = href;
    a.target = '_top';
    a.rel = 'noopener noreferrer';
    return a;
}

function imagePreview(url) {
    const source = previewSource(url);
    if (!source) return null;
    const link = externalLink(url.href, 'dg-preview');
    const image = document.createElement('img');
    image.loading = 'lazy';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.alt = 'Otwórz obraz z ' + url.hostname;
    image.onerror = () => link.remove();
    image.src = source;
    link.append(image);
    return link;
}

function linkParts(token) {
    const match = token.match(/^([([<„“"']*)(.+)$/u);
    if (!match) return [token];
    let value = match[2].replace(/[.,;:!?…>"'”»\]]+$/u,'');
    while (value.endsWith(')') && value.split(')').length > value.split('(').length) value = value.slice(0,-1);
    const url = webLink(value);
    if (!url) return [token];
    return [match[1], {href:url.href, text:value}, token.slice(match[1].length + value.length)].filter(Boolean);
}

function messageParts(message, dict) {
    const chars = Array.from(message.text);
    const native = twitchRanges(message.emotes);
    const parts = [];
    function addText(text) {
        for (const token of text.split(/(\s+|\[emote:\d+:[^\]]+\])/g)) {
            if (!token) continue;
            const kick = message.kick && token.match(/^\[emote:(\d+):([^\]]+)\]$/);
            if (kick) parts.push({ code: kick[2], src: 'https://files.kick.com/emotes/' + kick[1] + '/fullsize', provider: 'Kick' });
            else if (dict.has(token)) parts.push({code: token, ...dict.get(token)});
            else if (token.includes('.') || /^https?:/i.test(token)) parts.push(...linkParts(token));
            else parts.push(token);
        }
    }
    let from = 0;
    for (let i = 0; i < chars.length; i++) {
        const range = native.get(i);
        if (!range || range.end >= chars.length) continue;
        addText(chars.slice(from, i).join(''));
        const url = 'https://static-cdn.jtvnw.net/emoticons/v2/' + range.id;
        parts.push({code: chars.slice(i, range.end + 1).join(''), provider: 'Twitch',
            src: url + '/default/dark/2.0', backup: url + '/static/dark/1.0'});
        i = range.end;
        from = i + 1;
    }
    addText(chars.slice(from).join(''));
    return parts;
}

function renderMessage(message, dict) {
    const line = document.createElement('div');
    line.className = 'message';
    const name = document.createElement('strong');
    name.textContent = message.name + ' ';
    if (/^#[0-9a-f]{6}$/i.test(message.color)) name.style.setProperty('--author', message.color);
    line.append(name);
    let stack = null;
    const previews = new Map();
    for (const part of messageParts(message, dict)) {
        if (typeof part === 'string') {
            line.append(part);
            if (part.trim()) stack = null;
            continue;
        }
        if (part.href) {
            stack = null;
            const anchor = externalLink(part.href, 'dg-link');
            anchor.textContent = part.text;
            line.append(anchor);
            if (previews.size < 3 && !previews.has(part.href)) {
                const preview = imagePreview(webLink(part.href));
                if (preview) previews.set(part.href, preview);
            }
            continue;
        }
        const img = document.createElement('img');
        img.alt = part.code;
        img.title = part.code + ' · ' + part.provider;
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => {
            if (part.backup && img.src !== part.backup) img.src = part.backup;
            else img.replaceWith(document.createTextNode(part.code));
        };
        img.src = part.src;
        const link = externalLink(webLink(part.page)?.href || part.src, 'dg-emote');
        link.title = img.title;
        link.append(img);
        if (!part.overlay || !stack) {
            stack = document.createElement('span');
            stack.className = 'emote';
            line.append(stack);
        } else link.classList.add('overlay');
        stack.append(link);
    }
    line.append(...previews.values());
    return line;
}
