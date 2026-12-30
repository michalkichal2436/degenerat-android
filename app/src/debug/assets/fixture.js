const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const source = new WebSocket('wss://viewer.invalid/socket.io/');
const movie = {title: 'Test', url:[{label:'1080p'}, {label:'720p'}]};
source.emit('get-initial-state', {camChannel:'kick.com/demonzz1', twitchChatChannel:'demonzz1',
    kickChatChannel:'demonzz1', playlist:[]});
function check(result, name) { console.log('TEST: ' + (result ? 'OK ' : 'FAIL ') + name); }
window.addEventListener('load', async () => {
    const shadow = document.getElementById('degenerat-viewer').shadowRoot;
    const ui = id => shadow.getElementById(id);
    const tap = id => ui(id).click();
    const switchTo = (type,mode) => ui(type+'Section').querySelector('[data-value="'+mode+'"]').click();
    const toggle = type => ui(type+'Section').querySelector('[type=checkbox]').click();
    await wait(1000);
    check(ui('blank').hidden === false, 'waiting');
    check(ui('tools').hidden, 'controls hidden while waiting for a tap');
    check(!shadow.querySelector('.chatHead,footer') && ui('chat').firstElementChild === ui('feed'), 'chat without bars');
    const counts = () => ui('seven').textContent + ' / ' + ui('better').textContent;
    const twitchChat = () => ui('openChat').href.includes('twitch.tv/');
    console.log('TEST: camera ' + ui('camName').textContent + ' chat ' + ui('openChat').href);
    setTimeout(() => console.log('TEST: stats ' + ['uptime','twitchCount','kickCount','seven','better'].map(id => ui(id).textContent).join(' / ')), 12000);
    if (!runTests && !showMovie) {
        if (ui('camBox').firstChild?.src.includes('player.twitch.tv')) {
            await wait(10000);
            tap('settings');
            ui('camVolume').value = 23;
            ui('camVolume').oninput();
            tap('save');
            console.log('TEST: camera requested volume 23%');
        }
        return;
    }
    if (runTests) {
        const say = login => window.twitchTest.dispatchEvent(new MessageEvent('message', {data:
            '@id=case'+login+';display-name='+login+';room-id=106318725 :'+login+'!test@test PRIVMSG #demonzz1 :case_'+login}));
        say('demonzzbot'); say('StreamElements'); say('tester42');
        const shown = login => ui('feed').textContent.includes('case_'+login);
        check(!shown('demonzzbot') && !shown('StreamElements') && shown('tester42'), 'only default bots muted');
        tap('settings');
        ui('muted').value = '@Tester42'; ui('muted').oninput();
        tap('muteBot'); tap('amoled'); tap('showStats');
        for (const [id,value] of Object.entries({textSize:18, spacing:9, emoteSize:42, rail:34})) {
            ui(id).value=value; ui(id).oninput();
        }
        tap('save');
        await wait(250);
        check(!shown('tester42') && shown('demonzzbot'), 'custom mute and unmute on existing messages');
        check(getComputedStyle(ui('feed')).backgroundColor === 'rgb(0, 0, 0)', 'AMOLED');
        check(ui('stats').hidden && ui('camBox').clientWidth > 0, 'camera without stats');
        const style = getComputedStyle(ui('feed').querySelector('.message'));
        check(style.fontSize === '18px' && parseFloat(style.lineHeight) > 30 && style.getPropertyValue('--emote') === '42px','chat styles');
        if (innerWidth > innerHeight) check(Math.abs(ui('camBox').clientWidth / innerWidth - .34)<.005, '34% rail');
        tap('settings'); tap('muteBot'); tap('amoled'); tap('showStats');
        ui('muted').value=''; ui('muted').oninput();
        for (const [id,value] of Object.entries({textSize:14, spacing:4, emoteSize:28, rail:21})) {
            ui(id).value=value; ui(id).oninput();
        }
        tap('save');
    }
    if (runTests) {
        const portrait = innerWidth < innerHeight;
        const cam = ui('camBox').firstChild;
        const size = () => ui('camBox').getBoundingClientRect().width;
        const initial = size(), rail = ui('chat').clientWidth;
        const slider = ui(portrait ? 'camPortrait' : 'camLandscape');
        tap('settings');
        slider.value = portrait ? 35 : 60;
        slider.oninput();
        check(size() < initial && ui('chat').clientWidth === rail, 'resize camera independently');
        tap('cancel');
        check(size() === initial && cam === ui('camBox').firstChild, 'cancel camera resize without restart');
        const top = ui('film').getBoundingClientRect().top;
        check(portrait ? top >= 36 : top === 0, 'top inset in portrait only');
    }
    if (runTests && innerWidth < innerHeight) {
        const cam = ui('camBox').firstChild;
        const stats = () => ui('stats').getBoundingClientRect();
        const box = () => ui('camBox').getBoundingClientRect();
        check(stats().right <= box().left && Math.abs(stats().width - box().width) < 1, 'stats and camera equal width');
        tap('settings'); tap('swap'); tap('cancel');
        check(stats().right <= box().left, 'cancel leaves order intact');
        tap('settings'); tap('swap'); tap('save');
        check(box().right <= stats().left && JSON.parse(localStorage.getItem('degenerat.viewer.v1')).camLeft, 'swap saved');
        tap('settings'); tap('swap'); tap('save');
        check(stats().right <= box().left && ui('camBox').firstChild === cam, 'restore without camera reload');
        for (let i=0; i<80 && (ui('stats').getAttribute('aria-busy') === 'true' || ui('seven').textContent === '–'); ++i) await wait(150);
        const requested = new Set(), original = window.fetch;
        window.fetch = (url, opts) => {
            if (typeof url === 'string') requested.add(new URL(url, location.href).hostname);
            return original(url, opts);
        };
        const chat = window.twitchTest;
        tap('stats');
        check(ui('stats').getAttribute('aria-busy') === 'true', 'statistics refreshing');
        for (let i=0; i<100 && ui('stats').getAttribute('aria-busy') === 'true'; ++i) await wait(200);
        window.fetch = original;
        check(['kick.com','api.ivr.fi','7tv.io','api.betterttv.net'].every(host => requested.has(host)) &&
            cam === ui('camBox').firstChild && chat === window.twitchTest, 'refresh both platforms and emotes without restarting');
    }
    const video = document.createElement('video');
    document.querySelector('.rp-ui__player').append(video);
    const sources = ['VIDEO_1080', 'VIDEO_720'];
    video.loop = video.autoplay = true;
    video.src = sources[0];
    video.onerror = () => console.log('TEST: video error ' + video.error.message);
    const playing = async () => {
        await video.play();
        for (let i=0; i<80 && !video.currentTime; ++i) await wait(100);
    };
    document.querySelector('.rp-ui__controls-volume input').oninput = e => video.volume = +e.target.value;
    document.querySelectorAll('.rp-ui__controls-options button').forEach((btn,idx) => {
        btn.onclick = () => { video.src = sources[idx]; };
    });
    source.emit('get-playlist',[movie]);
    await playing();
    check(ui('tools').hidden, 'controls hidden on movie start');
    check(ui('blank').hidden && video.currentTime > 0 && video.videoHeight === 1080, 'video 1080p playing ' + video.videoHeight + 'p');
    const rect = video.getBoundingClientRect();
    check(rect.width > 240 && Math.abs(rect.height - ui('film').clientHeight) < 2, 'film size');
    const px = v => Math.round(v * devicePixelRatio);
    if (innerWidth > innerHeight) {
        await wait(800);
        const area = video.getBoundingClientRect();
        const rail = ui('sidebar').getBoundingClientRect();
        const width = px(screen.width), height = px(screen.height);
        console.log('TEST: viewport ' + px(innerWidth) + 'x' + px(innerHeight) +
            ' video ' + px(area.width) + 'x' + px(area.height) + ' sidebar ' + px(rail.width));
        check(ui('viewer').classList.contains('cinema') && !area.left && !area.top &&
            Math.abs(px(area.bottom) - height) < 3 && Math.abs(px(rail.right) - width) < 3 &&
            Math.abs(area.right - rail.left) < 1, 'edge to edge including cutout');
        check(Math.abs(rail.width / innerWidth - (runTests ? .21 : 514 / 2400)) < .003, 'reference layout');
        check(!ui('camBox').getBoundingClientRect().top &&
            Math.abs(ui('chat').getBoundingClientRect().top - ui('camBox').getBoundingClientRect().bottom) < 1,
            'camera and chat flush');
        tap('solo');
        check(!ui('camBox').firstChild, 'solo removes camera audio');
        check(Math.abs(video.getBoundingClientRect().width - innerWidth) < 1, 'solo width');
        check(getComputedStyle(video).objectFit === 'cover', 'fill');
        tap('settings'); tap('fill'); tap('save');
        tap('solo');
        check(getComputedStyle(video).objectFit === 'contain', 'aspect ratio restored');
        tap('settings'); tap('fill'); tap('save');
        if (runTests) {
            const testWidth = ui('chat').clientWidth;
            const socket = window.twitchTest;
            tap('onlyCam'); tap('corner');
            check(ui('chat').hidden && ui('sidebar').getBoundingClientRect().bottom >= innerHeight-1,
                'camera only in bottom corner');
            tap('onlyChat'); tap('chatSide');
            check(!ui('camBox').childElementCount && ui('chat').getBoundingClientRect().left === 0,
                'chat only on left');
            tap('widthTool');
            ui('quickRail').value = 35; ui('quickRail').oninput();
            check(ui('chat').clientWidth > testWidth && ui('railLevel').textContent === '35%', 'live chat width');
            ui('quickRail').value = 21; ui('quickRail').oninput();
            tap('chatSide'); tap('onlyChat');
            check(window.twitchTest === socket && !ui('camRow').hidden && !ui('chat').hidden, 'restore both panels');
            tap('mix');
            ui('quickFilm').value = 41; ui('quickFilm').oninput();
            check(Math.abs(video.volume-.41)<.01, 'quick volume');
            tap('mix'); tap('fillTool');
            check(getComputedStyle(video).objectFit === 'contain', 'quick fit');
            tap('fillTool');
        }
        await wait(3800);
        check(ui('tools').hidden, 'controls auto hide');
    }
    if (showMovie) {
        window.twitchTest?.dispatchEvent(new MessageEvent('message', {data:
            '@id=sample;display-name=Test;color=#A9CEFF;room-id=106318725 :test!test@test PRIVMSG #demonzz1 :classic demonzDD'}));
        return;
    }
    tap('settings');
    check(ui('quality').options.length === 2, 'two qualities');
    ui('quality').value = '720p';
    ui('volume').value = 37;
    ui('volume').oninput();
    switchTo('cam','twitch');
    ui('camSection').querySelector('[type=text]').value = 'twitch.tv/test_channel';
    ui('camSection').querySelector('[type=text]').dispatchEvent(new Event('input'));
    switchTo('chat','kick');
    tap('save');
    await playing();
    check(Math.abs(video.volume-.37)<.01, 'volume');
    check(video.videoHeight === 720 && video.currentTime > 0, 'quality 720p ' + video.videoHeight + 'p');
    check(ui('camBox').firstChild?.src.includes('channel=test_channel') &&
        ui('camBox').firstChild.src.includes('autoplay=true&muted=false'), 'camera Twitch autoplay with sound');
    check(ui('openChat').href.includes('kick.com/'), 'independent Kick chat');
    tap('settings'); toggle('cam'); tap('save');
    check(!ui('camBox').childElementCount && !ui('chat').hidden, 'camera off');
    await wait(15000);
    console.log('TEST: Kick ' + ui('connection').textContent + ' ' + ui('feed').childElementCount + ' ' + counts());
    tap('settings'); toggle('chat'); tap('save');
    check(ui('sidebar').hidden && !ui('feed').childElementCount, 'chat off');
    tap('settings'); toggle('cam'); switchTo('cam','auto'); toggle('chat'); switchTo('chat','auto'); tap('save');
    source.emit('get-playlist',[]);
    video.remove();
    source.emit('get-playlist',[]);
    check(ui('tools').hidden, 'empty playlist does not reveal toolbar');
    await wait(8000);
    console.log('TEST: Twitch ' + ui('connection').textContent + ' ' + counts());
    window.twitchTest.dispatchEvent(new MessageEvent('message', {data:
      '@id=sample;display-name=Test;color=#A9CEFF;room-id=106318725 :test!test@test PRIVMSG #demonzz1 :classic demonzDD'}));
    await wait(4200);
    const loaded = [...ui('feed').querySelectorAll('img')].filter(el => el.complete && el.naturalWidth > 0);
    check(loaded.some(el => el.alt === 'classic'), '7TV image decoded');
    check(loaded.some(el => el.alt === 'demonzDD'), 'BTTV image decoded');
    check(loaded.some(el => el.closest('a')?.href.startsWith('https://7tv.app/emotes/')), '7TV external link');
    check(loaded.some(el => el.closest('a')?.href.startsWith('https://betterttv.com/emotes/')), 'BTTV external link');
    check(ui('camBox').firstChild?.src.includes('player.kick.com') && twitchChat(), 'restore');
    tap('settings'); tap('quiet'); tap('cancel');
    check(ui('shade').hidden, 'cancel');
    console.log('TEST: finished');
});
