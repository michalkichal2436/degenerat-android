function channelsForStats(cam, automatic) {
    // When the room supplies two different names, use its pairing only in auto mode.
    const other = mode => automatic && parseChannel(room[mode + 'ChatChannel'])?.name || cam.name;
    return {
        twitch: cam.mode === 'twitch' ? cam.name : other('twitch'),
        kick: cam.mode === 'kick' ? cam.name : other('kick')
    };
}

function streamInfo(platform, response) {
    const twitch = platform === 'twitch';
    const data = twitch ? response?.[0] : response;
    const live = data?.[twitch ? 'stream' : 'livestream'];
    if (live === null) return {count: 0, start: null};
    if (!live) return null;
    const start = Date.parse(twitch ? live.createdAt : live.start_time || live.created_at);
    const count = twitch ? live.viewersCount : live.viewer_count;
    return {start: Number.isFinite(start) ? start : null,
        count: Number.isInteger(count) && count >= 0 ? count : null};
}

function duration(start, now = Date.now()) {
    const sec = Math.max(0, Math.floor((now - start) / 1000));
    return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
        .map(n => String(n).padStart(2, '0')).join(':');
}

function watchStats(ui, reloadEmotes) {
    const button = ui('stats');
    const format = new Intl.NumberFormat('pl-PL');
    let key = '', clock, poll, pending, start, channels, manualRefresh;
    function tick() {
        ui('uptime').textContent = start ? duration(start) : '–';
    }
    function render(platform, info) {
        const node = ui(platform + 'Count');
        node.textContent = info?.count == null ? '–' : format.format(info.count);
        node.parentNode.setAttribute('aria-label', platformName(platform) + ' · ' + channels[platform] +
            ' · ' + (info?.count == null ? 'Brak danych' : 'Widzowie ' + info.count));
    }
    async function refresh(manual) {
        if (!key || (pending && (!manual || manualRefresh))) return;
        pending?.abort();
        const request = new AbortController();
        pending = request;
        manualRefresh = manual;
        button.setAttribute('aria-busy', 'true');
        const results = {};
        const tasks = ['twitch', 'kick'].map(async platform => {
            const url = platform === 'twitch' ? 'https://api.ivr.fi/v2/twitch/user?login=' :
                'https://kick.com/api/v2/channels/';
            let info = null;
            try {
                info = streamInfo(platform, await readJson(url + channels[platform], request.signal));
            } catch { /* Missing data is distinct from an offline stream. */ }
            if (request.signal.aborted) return;
            results[platform] = info;
            render(platform, info);
            if (results.twitch?.start || ('twitch' in results && 'kick' in results)) {
                start = results.twitch?.start || results.kick?.start || null;
                tick();
            }
        });
        if (manual) tasks.push(reloadEmotes());
        await Promise.allSettled(tasks);
        if (request.signal.aborted) return;
        pending = null;
        button.setAttribute('aria-busy', 'false');
    }
    button.onclick = () => refresh(true);
    return (cam, automatic) => {
        const names = cam && channelsForStats(cam, automatic);
        const next = names ? cam.name + '/' + names.twitch + '/' + names.kick : '';
        if (key === next) return;
        pending?.abort();
        pending = null;
        clearInterval(clock);
        clearInterval(poll);
        key = next;
        if (!cam) return;
        channels = names;
        ui('camName').textContent = cam.name;
        start = null;
        tick();
        render('twitch', null);
        render('kick', null);
        refresh(false);
        clock = setInterval(tick, 1000);
        poll = setInterval(() => refresh(false), 60000);
    };
}
