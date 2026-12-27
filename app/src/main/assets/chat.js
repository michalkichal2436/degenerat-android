function parseIrc(line) {
    const m = line.match(/^(?:@([^ ]+) )?(?::([^ ]+) )?([A-Z0-9]+)(?: #([^ ]+))?(?: :(.*))?$/);
    if (!m) return null;
    const tags = Object.create(null);
    for (const field of (m[1] || '').split(';')) {
        const pos = field.indexOf('=');
        if (pos > 0) tags[field.slice(0, pos)] = field.slice(pos + 1);
    }
    return { command: m[3], text: m[5] || '', tags, login: (m[2] || '').split('!')[0] };
}

function mutedLogins(settings) {
    const names = new Set(String(settings.muted || '').toLowerCase().split(/[\s,;]+/)
        .map(n => n.replace(/^@/, '')).filter(Boolean));
    if (settings.muteBot) names.add('demonzzbot');
    if (settings.muteStream) names.add('streamelements');
    return names;
}

function openChat(platform, channel, ui, settings) {
    let muted = mutedLogins(settings);
    const visible = m => platform !== 'twitch' || !muted.has((m.login || m.name).toLowerCase());
    const controller = new AbortController();
    const {signal} = controller;
    const feed = ui('feed');
    const status = (text, online = false) => {
        if (signal.aborted) return;
        ui('connection').textContent = text;
        ui('connection').classList.toggle('online', online);
    };
    let messages = [], dict = new Map(), id = null, socket, reconnect, watchdog, frame, setTimer;
    let failures = 0, pending = false, kickInfo, polling, streamReady = false;
    const seen = new Set();
    function atBottom() {
        return feed.scrollHeight - feed.scrollTop - feed.clientHeight < 38;
    }
    function pin() { feed.scrollTop = feed.scrollHeight; ui('jump').hidden = true; }
    feed.onscroll = () => { ui('jump').hidden = atBottom(); };
    ui('jump').onclick = pin;
    const feedResize = new ResizeObserver(() => {
        if (ui('jump').hidden && feed.clientHeight) pin();
    });
    feedResize.observe(feed);
    function redraw() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
            pending = false;
            if (signal.aborted) return;
            const stuck = atBottom();
            feed.replaceChildren(...messages.filter(visible).map(m => renderMessage(m, dict)));
            if (stuck) pin();
        });
    }
    function add(msg) {
        if (!msg.name || !msg.text || signal.aborted || seen.has(msg.id)) return;
        seen.add(msg.id);
        if (seen.size > 500) seen.delete(seen.values().next().value);
        const stuck = atBottom();
        messages.push(msg);
        if (visible(msg)) feed.append(renderMessage(msg, dict));
        if (messages.length > 150 && visible(messages.shift())) feed.firstChild?.remove();
        if (stuck) pin();
    }
    function remove(predicate) {
        messages = messages.filter(m => !predicate(m));
        redraw();
    }
    let loading, sets;
    function refresh() {
        if (!id || signal.aborted || loading) return loading;
        const target = id;
        const task = loadSets(platform, target, signal, sets).then(latest => {
            if (signal.aborted || id !== target) return;
            sets = latest.sets;
            dict = latest.dict;
            if (frame && streamReady) shareEmotes();
            ui('seven').textContent = latest.seven;
            ui('better').textContent = latest.better;
            ui('emoteError').hidden = !latest.errors.length;
            ui('emoteError').textContent = 'Nie udało się odświeżyć ' + latest.errors.join(' i ') + '.';
            redraw();
        }).finally(() => { if (loading === task) loading = null; });
        loading = task;
        return task;
    }
    function emotes(room) {
        if (!room || room === id || signal.aborted || !/^\d+$/.test(room)) return;
        id = room;
        sets = null;
        loading = null;
        refresh();
        clearInterval(setTimer);
        setTimer = setInterval(refresh, 15 * 60 * 1000);
    }
    function ready() { failures = 0; streamReady = true; status('Na żywo', true); }
    function guard(ms) {
        clearTimeout(watchdog);
        watchdog = setTimeout(() => socket?.close(), ms);
    }
    function retry() {
        if (signal.aborted) return;
        clearTimeout(watchdog);
        streamReady = false;
        status('Ponawiam połączenie…');
        clearTimeout(reconnect);
        reconnect = setTimeout(connect, Math.min(60000, 2500 * 2 ** failures++));
    }
    function twitch() {
        const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
        socket = ws;
        guard(18000);
        ws.onopen = () => {
            ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
            ws.send('NICK justinfan' + Math.floor(100000 + Math.random() * 899999));
            ws.send('JOIN #' + channel);
        };
        ws.onmessage = event => {
            if (signal.aborted) return;
            for (const line of event.data.split(/\r?\n/)) {
                const msg = parseIrc(line);
                if (!msg) continue;
                const {command, text, tags, login} = msg;
                if (command === 'PING') ws.send('PONG :' + text);
                if (command === 'RECONNECT') ws.close();
                if (command === 'ROOMSTATE' || command === 'PRIVMSG') {
                    if (!streamReady) ready();
                    emotes(tags['room-id']);
                }
                if (streamReady) guard(370000);
                if (command === 'PRIVMSG') add({
                    id: tags.id, login, user: tags['user-id'], text, emotes: tags.emotes,
                    name: tags['display-name'] || login, color: tags.color
                });
                if (command === 'CLEARMSG') remove(m => m.id === tags['target-msg-id']);
                if (command === 'CLEARCHAT') remove(m => !text || m.user === tags['target-user-id']);
            }
        };
        ws.onclose = retry;
    }

    function kickMessage(data) {
        if (data?.id && data.sender?.username && typeof data.content === 'string') add({
            id: data.id, user: data.sender.id, name: data.sender.username, text: data.content,
            color: data.sender.identity?.color, kick: true
        });
    }
    async function recent() {
        const data = await readJson('https://kick.com/api/v2/channels/' + kickInfo.id + '/messages', signal);
        const list = data?.data?.messages;
        if (!Array.isArray(list)) throw new Error('Brak czatu');
        return list.reverse();
    }
    async function pollKick() {
        if (signal.aborted || polling || streamReady) return;
        polling = true;
        try {
            const list = await recent();
            if (!streamReady) {
                list.forEach(kickMessage);
                status('Odświeżanie co 6 s', true);
            }
        } catch { if (!streamReady) status('Ponawiam połączenie…'); }
        finally {
            if (!streamReady && !signal.aborted) polling = setTimeout(() => { polling = null; pollKick(); }, 6000);
            else polling = null;
        }
    }
    const embedOrigin = 'https://chat.kick.cx';
    function styleChat() {
        const {textSize, spacing, emoteSize, amoled} = settings;
        frame?.contentWindow?.postMessage({kind:'dg-style', textSize, spacing, emoteSize, amoled}, embedOrigin);
    }
    function shareEmotes() {
        frame?.contentWindow?.postMessage({kind: 'dg-emotes', dict}, embedOrigin);
    }
    function onEmbed(event) {
        if (event.origin !== embedOrigin || !frame || event.source !== frame.contentWindow) return;
        if (event.data === 'dg-connected') {
            ready();
            ui('jump').hidden = feed.hidden = true;
            frame.hidden = false;
            styleChat();
            shareEmotes();
        } else if (event.data === 'dg-disconnected') {
            streamReady = false;
            frame.hidden = true;
            feed.hidden = false;
            pollKick();
        }
    }
    async function kick() {
        const info = await readJson('https://kick.com/api/v2/channels/' + channel, signal);
        if (!info?.user_id || !info.id) throw new Error('Brak kanału');
        if (signal.aborted) return;
        kickInfo = info;
        emotes(info.user_id);
        pollKick();
        // Keep the platform embed responsible for its own realtime session.
        // Fall back to the public history until the embed confirms a subscription.
        frame = document.createElement('iframe');
        frame.id = 'kickChat';
        frame.title = 'Czat Kick';
        frame.hidden = true;
        frame.src = embedOrigin + '/embed/' + channel + '?readonly=true#dg-chat';
        window.addEventListener('message', onEmbed);
        ui('chat').insertBefore(frame, feed);
    }
    async function connect() {
        if (signal.aborted) return;
        try {
            if (platform === 'kick') await kick();
            else twitch();
        } catch { retry(); }
    }
    feed.replaceChildren();
    ui('seven').textContent = ui('better').textContent = '–';
    ui('emoteError').hidden = true;
    status('Łączenie…');
    connect();
    function stop() {
        controller.abort();
        feedResize.disconnect();
        clearTimeout(watchdog);
        clearTimeout(reconnect);
        clearInterval(setTimer);
        if (typeof polling === 'number') clearTimeout(polling);
        window.removeEventListener('message', onEmbed);
        frame?.remove();
        feed.hidden = false;
        if (socket) { socket.onclose = null; socket.close(); }
        feed.onscroll = null;
        feed.replaceChildren();
        ui('jump').hidden = true;
    }
    function configure(next) {
        const wasPinned = atBottom();
        settings = next;
        muted = mutedLogins(next);
        if (platform === 'kick') styleChat();
        else redraw();
        if (wasPinned) requestAnimationFrame(() => { if (!signal.aborted) pin(); });
    }
    return {stop, refresh, configure};
}
