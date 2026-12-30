const defaultChat = 'demonzz1';
const defaults = {volume: 60, camLeft: false, camVolume: 60, camPortrait: 50, camLandscape: 100, showStats:true, amoled:false,
    textSize:14, spacing:4, emoteSize:28, rail:21.416667, fill:true, zoom:100,
    corner:'topRight', chatLeft:false, autoPip:false,
    muteBot:true, muteStream:true, muted:'', cam: {enabled: true, mode: 'auto', name: ''},
    chat: {enabled: true, mode: 'auto', name: ''}};
const key = 'degenerat.viewer.v1';
let prefs = defaults;
try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved?.cam && saved.chat && Number.isFinite(saved.volume)) prefs = {...defaults, ...saved};
    // The viewer owns these two panes. The site still owns the entire movie player.
    localStorage.setItem('_videosync-camera-visibility', 'false');
    localStorage.setItem('_videosync-chat-visibility', 'false');
} catch { /* The viewer also works with volatile settings. */ }

function savePrefs() {
    try { localStorage.setItem(key, JSON.stringify(prefs)); } catch {}
}
const room = {online: false, waiting: true, movie: null, camChannel: '', chatChannel: '',
    twitchChatChannel: '', kickChatChannel: '', forcedChatType: null};
let update = () => {};
const fields = {
    'get-cam-channel': 'camChannel', 'get-chat-channel': 'chatChannel',
    'get-twitch-chat-channel': 'twitchChatChannel', 'get-kick-chat-channel': 'kickChatChannel',
    'get-forced-chat-type': 'forcedChatType'
};
function announcement(event, value) {
    if (event === 'get-initial-state') {
        room.online = true;
        room.waiting = false;
        for (const field of Object.values(fields)) room[field] = value[field] || '';
        room.movie = value.playlist?.[0] || null;
    } else if (event === 'get-playlist') room.movie = value?.[0] || null;
    else if (Object.hasOwn(fields, event)) room[fields[event]] = value;
    else return;
    update();
}

// Observe public room updates on the site's existing Socket.IO transport.
// No extra viewer connection, no commands or changes sent to the room.
let currentRoomSocket;
window.WebSocket = new Proxy(window.WebSocket, {
    construct(Target, args, newTarget) {
        const ws = Reflect.construct(Target, args, newTarget);
        const url = new URL(ws.url);
        if (url.hostname === location.hostname && url.pathname === '/socket.io/') {
            currentRoomSocket = ws;
            ws.addEventListener('message', e => {
                if (typeof e.data !== 'string' || !e.data.startsWith('42["get-')) return;
                try { announcement(...JSON.parse(e.data.slice(2))); } catch {}
            });
            ws.addEventListener('close', () => {
                if (ws !== currentRoomSocket) return;
                room.online = false;
                update();
            });
        }
        return ws;
    }
});

const platformName = mode => mode === 'kick' ? 'Kick' : 'Twitch';
function parseChannel(input) {
    const match = String(input || '').trim().toLowerCase().match(
        /^(?:(?:https?:\/\/)?(?:(?:www|m|player)\.)?(twitch\.tv|kick\.com|kick\.cx)\/)?@?([a-z0-9_-]{1,40})\/?(?:[?#].*)?$/);
    if (!match) return null;
    return {name: match[2], mode: !match[1] ? null : match[1] === 'twitch.tv' ? 'twitch' : 'kick'};
}
function resolveSource(type, setting) {
    if (!setting.enabled) return null;
    const auto = setting.mode === 'auto';
    const camera = parseChannel(room.camChannel);
    if (type === 'cam' && auto) return camera && {mode: camera.mode || 'twitch', name: camera.name};
    const mode = auto ? (room.forcedChatType === 'kick' ? 'kick' : 'twitch') : setting.mode;
    if (!['twitch', 'kick'].includes(mode)) return null;
    const suggested = parseChannel(room[mode + 'ChatChannel'] || room.chatChannel) || camera;
    if (type === 'chat') {
        const selected = auto ? (setting.fromRoom && suggested) : parseChannel(setting.name);
        return {mode, name: selected?.name || defaultChat};
    }
    const source = (!auto && parseChannel(setting.name)) || suggested;
    return source && {mode, name: source.name};
}

const corners = ['topRight', 'bottomRight', 'bottomLeft', 'topLeft'];
function panelSources(settings, mode) {
    // Quick layouts are temporary. Keep the saved channel choices and enable switches intact.
    const cam = mode === 'chat' ? null : resolveSource('cam', mode === 'saved'
        ? settings.cam : {...settings.cam, enabled:true});
    const chat = mode === 'camera' ? null : resolveSource('chat', mode === 'saved'
        ? settings.chat : {...settings.chat, enabled:true});
    return {cam, chat};
}

function qualityOptions() {
    const title = [...document.querySelectorAll('.rp-ui__controls-options__label')]
        .find(node => node.textContent.trim() === 'Jakość');
    const result = [];
    let item = title?.nextElementSibling;
    while (item?.classList.contains('rp-ui__controls-options__option-wrapper')) {
        const label = item.querySelector('.rp-ui__controls-options__label-text')?.textContent.trim();
        const button = item.querySelector('button');
        if (button && label) result.push({label, button, active: button.classList.contains('rp-ui__controls-options__option--active')});
        item = item.nextElementSibling;
    }
    return result;
}

function applyVolume(value) {
    const slider = document.querySelector('.rp-ui__controls-volume input');
    const volume = Math.max(0, Math.min(1, value / 100));
    if (slider) {
        // React tracks .value on the element. Use the platform setter to dispatch real input.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(slider, String(volume));
        slider.dispatchEvent(new Event('input', {bubbles: true}));
    } else {
        const video = document.querySelector('.rp-ui__player video');
        if (video) { video.volume = volume; video.muted = volume === 0; }
    }
}

// ReactPlayer 2 uses /o/, which can display a poster without sending Player.js
// ready. The /e/ embed supports the same play, pause, volume and seek API.
function streamableEmbed(src) {
    return src.replace(/^https:\/\/streamable\.com\/o\/([a-z0-9]+)(?=[/?#]|$)/i,
        'https://streamable.com/e/$1');
}

function mount() {
    const host = document.createElement('div');
    host.id = 'degenerat-viewer';
    const shadow = host.attachShadow({mode: 'open'});
    shadow.innerHTML = '<style>' + theme + '</style>' + layout;
    const ui = id => shadow.getElementById(id);
    document.body.append(host);
    const html = document.documentElement;
    const viewer = ui('viewer');
    const camBox = ui('camBox');
    let activeCam = '', activeChat = '', chatSession = null, foreground = true;
    let lastMovie = '', volumeTimer, currentSlider;
    let wide = matchMedia('(orientation: landscape)').matches;
    let cinema = false, solo = false, hideTimer, hintTimer;
    let panelMode = 'saved', pip = false, pipAvailable = false;
    let autoSupported = false, lastAuto = '';
    const tools = ui('tools');
    function displayMode() {
        const panels = wide && !solo && !pip && !ui('sidebar').hidden;
        viewer.classList.toggle('cinema', cinema || pip);
        viewer.classList.toggle('split', cinema && panels);
        viewer.classList.toggle('solo', solo || pip);
        viewer.classList.toggle('chatLeft', !!prefs.chatLeft);
        viewer.dataset.corner = prefs.corner;
        ui('solo').hidden = !cinema && ui('sidebar').hidden;
        ui('solo').querySelector('span').textContent = solo ? 'Z panelem' : 'Sam film';
        ui('solo').setAttribute('aria-label', solo ? 'Przywróć panel' : 'Pokaż tylko film');
        ui('solo').title = ui('solo').getAttribute('aria-label');
        ui('solo').setAttribute('aria-pressed', String(solo));
        html.classList.toggle('dg-cinema', cinema || pip);
        html.classList.toggle('dg-pip', pip);
        syncQuickIcons();
        position();
    }
    function position() {
        const rect = ui('film').getBoundingClientRect();
        for (const [key, number] of Object.entries({x: rect.left, y: rect.top, w: rect.width, h: rect.height})) {
            html.style.setProperty('--dg-' + key, number + 'px');
        }
        const floatingCam = cinema && !solo && viewer.classList.contains('noChat');
        tools.style.setProperty('--movie-width', (rect.width - (floatingCam ? camBox.clientWidth : 0)) + 'px');
        const frame = camBox.firstChild;
        if (frame && camBox.clientWidth) frame.style.transform = 'scale(' + camBox.getBoundingClientRect().width / 640 + ')';
        syncAutoPip();
    }
    const observer = new ResizeObserver(position);
    observer.observe(ui('film'));
    observer.observe(camBox);
    window.addEventListener('resize', position);

    const setStats = watchStats(ui, () => chatSession?.refresh());
    function cameraFrame(cam) {
        const frame = document.createElement('iframe');
        frame.title = 'Kamerka ' + cam.name;
        frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
        frame.allowFullscreen = true;
        frame.src = cam.mode === 'kick'
            ? 'https://player.kick.com/' + cam.name + '?autoplay=true&muted=false'
            : 'https://player.twitch.tv/?channel=' + cam.name + '&parent=' + location.hostname + '&autoplay=true&muted=false';
        frame.src = frame.src.replace('muted=false', 'muted=' + (prefs.camVolume === 0)) +
            '&dgVolume=' + prefs.camVolume + '#dg-cam';
        frame.onload = () => cameraVolume((draft || prefs).camVolume);
        return frame;
    }
    function syncPanels() {
        const {cam,chat} = panelSources(prefs, panelMode);
        const visible = !solo && !pip;
        const camKey = foreground && visible && cam ? cam.mode + '/' + cam.name : '';
        // A temporary camera overlay should not clear the viewer's chat history.
        const subscription = chat || (panelMode === 'camera' && resolveSource('chat', prefs.chat));
        const chatKey = foreground && subscription ? subscription.mode + '/' + subscription.name : '';
        ui('camRow').hidden = !cam;
        ui('camRow').classList.toggle('reversed', !!prefs.camLeft);
        ui('emoteCounts').hidden = !chat;
        ui('chatInfo').hidden = !subscription;
        ui('stats').hidden = !prefs.showStats;
        ui('camRow').classList.toggle('noStats', !prefs.showStats);
        setStats(foreground && !cinema && prefs.showStats && visible ? cam : null, prefs.cam.mode === 'auto' || !prefs.cam.name);
        ui('chat').hidden = !chat;
        ui('sidebar').hidden = !chat && !cam;
        viewer.classList.toggle('noChat', !chat);
        viewer.classList.toggle('alone', !chat && !cam);
        if (camKey !== activeCam) {
            activeCam = camKey;
            camBox.replaceChildren();
            if (camKey) camBox.append(cameraFrame(cam));
        }
        if (chatKey !== activeChat) {
            activeChat = chatKey;
            chatSession?.stop();
            chatSession = null;
            if (chatKey) {
                const {mode, name} = subscription;
                ui('feed').setAttribute('aria-label', 'Czat ' + platformName(mode) + ' · ' + name);
                ui('openChat').href = (mode === 'kick' ? 'https://kick.com/' : 'https://www.twitch.tv/') + name;
                chatSession = openChat(mode, name, ui, prefs);
            }
        }
        displayMode();
    }
    function initialVolume() {
        if (!foreground || !room.movie) return;
        const slider = document.querySelector('.rp-ui__controls-volume input');
        if (slider && slider !== currentSlider) {
            currentSlider = slider;
            applyVolume(prefs.volume);
        }
    }
    function syncPlayer() {
        syncPipButton();
        syncAutoPip();
        ui('film').classList.toggle('shield', tools.hidden && !!document.querySelector('.rp-ui__player video'));
        const frame = document.querySelector('.rp-ui__player iframe');
        if (frame) {
            const src = streamableEmbed(frame.src);
            if (src !== frame.src) frame.src = src;
        }
        initialVolume();
    }
    const playerObserver = new MutationObserver(syncPlayer);
    playerObserver.observe(document.querySelector('#content'), {
        childList:true, subtree:true, attributes:true, attributeFilter:['src']
    });
    syncPlayer();
    for (const event of ['playing','pause','ended','emptied']) {
        document.addEventListener(event, syncAutoPip, true);
    }

    function refresh() {
        const media = document.querySelector('.rp-ui__player video,.rp-ui__player iframe');
        ui('blank').hidden = !!room.movie || (!room.online && !!media);
        ui('movieStatus').textContent = room.waiting ? 'Łączenie z salą…' : room.online ? 'Czekamy na film' : 'Brak połączenia';
        ui('movieInfo').textContent = room.waiting ? 'Pobieranie playlisty' : room.online ?
            'Seans rozpocznie się automatycznie.' : 'Trwa ponowne łączenie z serwisem.';
        ui('retry').hidden = room.online || room.waiting;
        const movieId = room.movie?.id || room.movie?.url?.[0]?.src || room.movie?.title || '';
        if (movieId !== lastMovie) {
            lastMovie = movieId;
            currentSlider = null;
            clearTimeout(volumeTimer);
            volumeTimer = setTimeout(initialVolume, 300);
        }
        syncPanels();
        if (!ui('shade').hidden) fillQuality();
    }
    update = refresh;
    ui('retry').onclick = ui('reloadPage').onclick = () => location.reload();
    setTimeout(() => { if (room.waiting) { room.waiting = false; refresh(); } }, 12000);

    let draft, previousVolume = 60;
    const controls = {};
    for (const type of ['cam','chat']) {
        const section = ui('source').content.firstElementChild.cloneNode(true);
        const title = type === 'cam' ? 'Kamerka' : 'Czat';
        const enable = section.querySelector('[type=checkbox]');
        const name = section.querySelector('[type=text]');
        section.querySelector('use').setAttribute('href', type === 'cam' ? '#camera' : '#talk');
        section.querySelector('.switch span').textContent = title;
        section.id = type + 'Section';
        name.setAttribute('aria-label', title + ' – nazwa kanału');
        const note = section.querySelector('.note');
        const buttons = section.querySelectorAll('.choice button');
        if (type === 'chat') {
            buttons[0].textContent = 'Auto';
            ui('roomChat').onchange = () => {
                draft.chat.fromRoom = ui('roomChat').checked;
                render();
            };
        }
        function render() {
            const setting = draft[type];
            const auto = setting.mode === 'auto';
            enable.checked = setting.enabled;
            section.querySelector('.detail').hidden = !setting.enabled;
            name.parentNode.hidden = auto;
            name.value = setting.name;
            name.placeholder = type === 'chat' ? defaultChat : 'Nazwa kanału lub link';
            if (type === 'chat') {
                ui('roomChatRow').hidden = !auto;
                ui('roomChat').checked = !!setting.fromRoom;
            }
            buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === setting.mode)));
            const current = resolveSource(type, setting);
            note.classList.remove('error');
            note.textContent = auto ? (current ? platformName(current.mode) + ' · ' + current.name : 'Serwis nie podał kanału.')
                : type === 'chat' ? 'Puste pole przywraca kanał ' + defaultChat + '.' : 'Puste pole przywraca kanał z serwisu.';
        }
        enable.onchange = () => { draft[type].enabled = enable.checked; render(); };
        buttons.forEach(b => b.onclick = () => {
            const setting = draft[type];
            const next = b.dataset.value;
            if (type === 'chat' && next !== setting.mode) {
                setting.names ??= {};
                if (setting.mode !== 'auto') setting.names[setting.mode] = setting.name;
                setting.name = setting.names[next] || '';
            }
            setting.mode = next;
            render();
        });
        name.oninput = () => { draft[type].name = name.value; };
        controls[type] = {section, render, name, note};
        ui(type + 'Page').prepend(section);
        if (type === 'chat') section.querySelector('.detail').append(ui('chatInfo'));
    }
    ui('swap').onchange = () => { draft.camLeft = ui('swap').checked; };
    const select = ui('quality');
    function fillQuality() {
        const choices = room.movie ? qualityOptions() : [];
        select.replaceChildren();
        const single = room.movie?.url?.[0]?.label;
        if (choices.length) {
            for (const item of choices) select.add(new Option(item.label, item.label, false, item.active));
        } else select.add(new Option(single || (room.movie ? 'Ze źródła' : 'Brak filmu'), ''));
        select.disabled = choices.length < 2;
    }
    const volume = ui('volume');
    function indicate() {
        ui('vol').textContent = volume.value + '%';
        volume.style.setProperty('--volume', volume.value + '%');
        ui('sound').setAttribute('href', +volume.value ? '#speaker' : '#mute');
    }
    volume.oninput = () => { indicate(); applyVolume(+volume.value); };
    ui('quiet').onclick = () => {
        if (+volume.value) { previousVolume = +volume.value; volume.value = 0; }
        else volume.value = previousVolume;
        volume.oninput();
    };
    let day = false;
    function cameraVolume(value) {
        const frame = camBox.firstChild;
        if (frame) frame.contentWindow?.postMessage({kind:'dg-volume', volume:value}, new URL(frame.src).origin);
    }
    function styleViewer(settings, changed) {
        host.classList.toggle('day', day && !settings.amoled);
        host.classList.toggle('oled', settings.amoled);
        html.classList.toggle('dg-day', day && !settings.amoled);
        html.classList.toggle('dg-fill', settings.fill);
        html.style.setProperty('--dg-zoom', settings.zoom / 100);
        viewer.style.setProperty('--rail', settings.rail + 'vw');
        viewer.style.setProperty('--cam-portrait', settings.camPortrait + '%');
        viewer.style.setProperty('--cam-landscape', settings.camLandscape + '%');
        viewer.style.setProperty('--cam-floating', settings.rail * settings.camLandscape / 100 + 'vw');
        viewer.classList.toggle('largeCam', settings.camPortrait > 55);
        viewer.style.setProperty('--font', settings.textSize + 'px');
        viewer.style.setProperty('--gap', settings.spacing + 'px');
        viewer.style.setProperty('--emote', settings.emoteSize + 'px');
        if (changed === 'camVolume') cameraVolume(settings.camVolume);
    }
    const settingsPanel = configureSettings(ui, styleViewer, () => draft);
    function open() {
        hideHud();
        draft = JSON.parse(JSON.stringify(prefs));
        settingsPanel.reset(draft);
        const slider = document.querySelector('.rp-ui__controls-volume input');
        if (slider && room.movie) draft.volume = Math.round(+slider.value * 100);
        ui('swap').checked = draft.camLeft;
        volume.value = draft.volume;
        indicate();
        fillQuality();
        controls.cam.render();
        controls.chat.render();
        ui('shade').hidden = false;
        syncAutoPip();
        viewer.inert = true;
        ui('options').scrollTop = 0;
    }
    function close(cancel) {
        if (cancel && draft) {
            applyVolume(draft.volume);
            styleViewer(prefs, draft.camVolume !== prefs.camVolume ? 'camVolume' : '');
        }
        shadow.activeElement?.blur();
        ui('shade').hidden = true;
        syncAutoPip();
        viewer.inert = false;
        draft = null;
    }
    ui('sheet').onsubmit = event => {
        event.preventDefault();
        for (const type of ['cam','chat']) {
            const field = draft[type];
            if (field.mode === 'auto' || !field.enabled) continue;
            const channel = parseChannel(field.name);
            if (field.name.trim() && !channel) {
                const {name, note} = controls[type];
                note.textContent = 'Wpisz nazwę kanału lub link z Twitcha albo Kicka.';
                note.classList.add('error');
                settingsPanel.page(type);
                name.focus();
                return;
            }
            field.name = channel?.name || '';
            if (channel?.mode) field.mode = channel.mode;
        }
        draft.volume = +volume.value;
        if (prefs.cam.enabled !== draft.cam.enabled || prefs.chat.enabled !== draft.chat.enabled) {
            panelMode = 'saved';
            solo = false;
        }
        prefs = draft;
        savePrefs();
        styleViewer(prefs);
        chatSession?.configure(prefs);
        if (!select.disabled) qualityOptions().find(q => q.label === select.value && !q.active)?.button.click();
        applyVolume(prefs.volume);
        close(false);
        syncPanels();
    };
    ui('settings').onclick = () => open();
    ui('shade').onclick = e => { if (e.target === ui('shade')) close(true); };
    ui('cancel').onclick = () => close(true);
    shadow.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') window.degeneratBack();
    });

    let firstTap = null;
    function movieBounds() {
        const r = ui('film').getBoundingClientRect();
        return JSON.stringify([r.left,r.top,r.right,r.bottom].map(n => Math.round(n * devicePixelRatio)));
    }
    function syncAutoPip() {
        if (!autoSupported || pip) return;
        const media = document.querySelector('.rp-ui__player video,.rp-ui__player iframe');
        const enabled = prefs.autoPip && foreground && ui('shade').hidden && ui('blank').hidden &&
            media && !media.paused && !media.ended;
        const next = enabled ? movieBounds() : '';
        if (next !== lastAuto) {
            window.dgWindow.postMessage('pipAuto:' + next);
            lastAuto = next;
        }
    }
    function syncPipButton() {
        ui('pip').hidden = !pipAvailable || pip || !ui('blank').hidden ||
            !document.querySelector('.rp-ui__player video,.rp-ui__player iframe');
    }
    function syncQuickIcons() {
        const canCam = !!resolveSource('cam', {...prefs.cam, enabled:true});
        ui('onlyCam').disabled = ui('corner').disabled = !canCam;
        ui('onlyCam').setAttribute('aria-pressed', String(!solo && panelMode === 'camera'));
        ui('onlyChat').setAttribute('aria-pressed', String(!solo && panelMode === 'chat'));
        ui('chatSide').setAttribute('aria-pressed', String(!!prefs.chatLeft));
        ui('fillTool').setAttribute('aria-pressed', String(!!prefs.fill));
        const corner = corners.includes(prefs.corner) ? prefs.corner : defaults.corner;
        ui('cornerMark').setAttribute('x', corner.endsWith('Left') ? 5 : 13);
        ui('cornerMark').setAttribute('y', corner.startsWith('top') ? 6 : 14);
        syncPipButton();
    }
    function quickPanel(panel) {
        ui('mixer').hidden = panel !== 'mixer';
        ui('railTool').hidden = panel !== 'railTool';
        ui('mix').setAttribute('aria-expanded', String(panel === 'mixer'));
        ui('widthTool').setAttribute('aria-expanded', String(panel === 'railTool'));
        ui('quickHint').hidden = true;
        clearTimeout(hintTimer);
    }
    function hint(text) {
        quickPanel(null);
        ui('quickHint').textContent = text;
        ui('quickHint').hidden = false;
        hintTimer = setTimeout(() => { ui('quickHint').hidden = true; }, 1350);
    }
    function armHud() {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(hideHud, 3500);
    }
    tools.addEventListener('pointerdown', () => clearTimeout(hideTimer));
    for (const event of ['pointerup','pointercancel','lostpointercapture','click','keydown']) {
        tools.addEventListener(event, () => { if (!tools.hidden) armHud(); });
    }
    const refreshLevels = {};
    for (const [id, label, setting] of [
        ['quickFilm','filmLevel','volume'], ['quickCam','camLevel','camVolume'], ['quickRail','railLevel','rail']
    ]) {
        const input = ui(id);
        const paint = () => {
            ui(label).textContent = input.value + '%';
            input.style.setProperty('--volume', (input.value - input.min) / (input.max - input.min) * 100 + '%');
        };
        input.oninput = () => {
            prefs[setting] = +input.value;
            paint();
            if (setting === 'volume') applyVolume(prefs.volume);
            else styleViewer(prefs, setting);
        };
        input.onchange = savePrefs;
        refreshLevels[id] = () => {
            const slider = setting === 'volume' && document.querySelector('.rp-ui__controls-volume input');
            input.value = Math.round(slider ? slider.value * 100 : prefs[setting]);
            paint();
        };
    }
    ui('mix').onclick = () => {
        refreshLevels.quickFilm();
        refreshLevels.quickCam();
        quickPanel(ui('mixer').hidden ? 'mixer' : null);
    };
    ui('widthTool').onclick = () => {
        if (solo || ui('chat').hidden) {
            solo = false;
            panelMode = 'full';
            syncPanels();
        }
        refreshLevels.quickRail();
        quickPanel(ui('railTool').hidden ? 'railTool' : null);
    };
    function layoutMode(next, message) {
        solo = false;
        panelMode = next;
        syncPanels();
        hint(message);
    }
    ui('onlyCam').onclick = () => !solo && panelMode === 'camera'
        ? layoutMode('full', 'Kamerka i czat') : layoutMode('camera', 'Tylko kamerka');
    ui('onlyChat').onclick = () => !solo && panelMode === 'chat'
        ? layoutMode('full', 'Kamerka i czat') : layoutMode('chat', 'Tylko czat');
    ui('corner').onclick = () => {
        const next = (corners.indexOf(prefs.corner) + 1) % corners.length;
        prefs.corner = corners[next];
        savePrefs();
        layoutMode('camera', ['Prawy górny róg','Prawy dolny róg','Lewy dolny róg','Lewy górny róg'][next]);
    };
    ui('chatSide').onclick = () => {
        prefs.chatLeft = !prefs.chatLeft;
        savePrefs();
        layoutMode(ui('chat').hidden ? 'chat' : panelMode, prefs.chatLeft ? 'Czat po lewej' : 'Czat po prawej');
    };
    ui('fillTool').onclick = () => {
        prefs.fill = !prefs.fill;
        styleViewer(prefs);
        syncQuickIcons();
        savePrefs();
        hint(prefs.fill ? 'Wypełnij ekran' : 'Dopasuj do ekranu');
    };
    ui('pip').onclick = () => {
        if (!pipAvailable || ui('pip').hidden) return;
        hideHud();
        window.dgWindow.postMessage('pip:' + movieBounds());
    };
    for (const button of tools.querySelectorAll('button')) button.title = button.getAttribute('aria-label');
    function hideHud() {
        clearTimeout(hideTimer);
        quickPanel(null);
        tools.hidden = true;
        html.classList.remove('dg-hud');
        ui('film').classList.toggle('shield', !!document.querySelector('.rp-ui__player video'));
        firstTap = null;
    }
    function reveal() {
        if (pip || !ui('shade').hidden || guideDialog) return;
        clearTimeout(hideTimer);
        tools.hidden = false;
        html.classList.add('dg-hud');
        ui('film').classList.remove('shield');
        armHud();
    }
    function filmTap(x, y, time) {
        const rect = ui('film').getBoundingClientRect();
        const side = ui('sidebar').getBoundingClientRect();
        const hit = r => x >= r.left && x < r.right && y >= r.top && y < r.bottom;
        if (pip || guideDialog || !ui('shade').hidden || !hit(rect) || hit(side) || hit(tools.getBoundingClientRect())
                || ['mixer','railTool'].some(id => !ui(id).hidden && hit(ui(id).getBoundingClientRect()))) {
            firstTap = null;
            return;
        }
        if (firstTap && time - firstTap.time <= 380 && Math.hypot(x-firstTap.x,y-firstTap.y) < 48) {
            firstTap = null;
            if (tools.hidden) reveal();
            else hideHud();
        } else firstTap = {x, y, time};
    }
    function theater(enabled) {
        cinema = enabled;
        solo = false;
        panelMode = 'saved';
        hideHud();
        syncPanels();
        if (window.dgWindow) window.dgWindow.postMessage('room');
    }
    ui('solo').onclick = () => {
        solo = !solo;
        if (cinema) panelMode = 'full';
        quickPanel(null);
        syncPanels();
        reveal();
        if (cinema) hint(solo ? 'Sam film' : 'Kamerka i czat');
    };
    document.addEventListener('click', e => {
        if (!window.dgWindow && e.isTrusted) filmTap(e.clientX,e.clientY,e.timeStamp);
    }, true);
    window.degeneratBack = () => {
        if (guideDialog) guideDialog.close();
        else if (!ui('shade').hidden) close(true);
        else if (!tools.hidden) hideHud();
        else if (solo || panelMode === 'camera' || panelMode === 'chat') {
            solo = false; panelMode = 'saved'; syncPanels();
        }
        else return false;
        return true;
    };
    function orientation(next) {
        if (wide === next) return;
        wide = next;
        theater(wide);
    }
    function connectWindow() {
        if (window.dgWindow) {
            let first = true;
            window.dgWindow.onmessage = event => {
                const state = JSON.parse(event.data);
                if (state.tap) {
                    filmTap(state.tap[0] / devicePixelRatio, state.tap[1] / devicePixelRatio, state.tap[2]);
                    return;
                }
                pipAvailable = !!state.pipAvailable;
                autoSupported = !!state.pipAuto;
                ui('pipOptions').hidden = !autoSupported;
                const pipChanged = pip !== !!state.pip;
                pip = !!state.pip;
                day = state.light;
                styleViewer(draft || prefs);
                for (const [name,color] of Object.entries(state.colors)) {
                    host.style.setProperty('--' + name, color);
                    html.style.setProperty('--dg-' + name, color);
                }
                for (const side of ['left','right','top','bottom']) {
                    const value = state[side] / devicePixelRatio + 'px';
                    host.style.setProperty('--safe-' + side, value);
                    html.style.setProperty('--cut-' + side, value);
                }
                if (pipChanged) {
                    hideHud();
                    syncPanels();
                }
                if (pip) return;
                if (first) {
                    first = false;
                    wide = state.wide;
                    theater(wide);
                } else {
                    orientation(state.wide);
                    // A change of cutout can move the movie without resizing it.
                    position();
                }
            };
            window.dgWindow.postMessage('ready');
        } else {
            matchMedia('(orientation: landscape)').addEventListener('change', e => orientation(e.matches));
        }
    }
    let resumeMovie = false;
    window.degeneratVisible = visible => {
        if (visible === foreground) return;
        foreground = visible;
        const video = document.querySelector('.rp-ui__player video');
        if (!visible) {
            resumeMovie = video && !video.paused;
            video?.pause();
        } else if (resumeMovie) video?.play().catch(() => {});
        syncPanels();
    };
    html.classList.add('dg');
    styleViewer(prefs);
    refresh();
    connectWindow();
}

// The original age check is handled exclusively by the site. Its player only
// mounts once the viewer has passed the gate.
function attach() {
    if (!document.querySelector('#content .rp-ui') || document.querySelector('[class*="AgeGate__Overlay"]')) return false;
    mount();
    return true;
}
function start() {
    const style = document.createElement('style');
    style.textContent = siteStyle;
    document.head.append(style);
    // Theme only. The site owns the form, validation and stored result.
    const html = document.documentElement;
    const logo = layout.match(/src="(data:image\/png;base64,[A-Za-z0-9+/=]+)"/);
    if (logo) html.style.setProperty('--dg-avatar', 'url("' + logo[1] + '")');
    try { if (localStorage.getItem(guideKey) !== '1') showGuide(); } catch { showGuide(); }
    if (attach()) return;
    if (window.dgWindow) {
        window.dgWindow.onmessage = event => {
            const state = JSON.parse(event.data);
            if (state.tap) return;
            html.classList.toggle('dg-day', state.light);
            for (const [name,color] of Object.entries(state.colors)) {
                html.style.setProperty('--dg-' + name, color);
            }
        };
        window.dgWindow.postMessage('ready');
    }
    const observer = new MutationObserver(() => { if (attach()) observer.disconnect(); });
    observer.observe(document.body, {subtree:true, childList:true});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
else start();
