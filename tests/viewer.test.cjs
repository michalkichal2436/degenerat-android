const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function viewer() {
    const context = vm.createContext({
        localStorage: {getItem() {}, setItem() {}},
        window: {WebSocket: class {}},
        document: {readyState:'loading', addEventListener() {}},
        URL, AbortController, setTimeout, clearTimeout, setInterval, clearInterval
    });
    for (const script of ['emotes', 'chat', 'stats', 'viewer']) {
        const name = path.join(__dirname, '../app/src/main/assets', script + '.js');
        vm.runInContext(fs.readFileSync(name,'utf8'), context, {filename: name});
    }
    return context;
}

test('Linki w czacie zachowują adres, emoji i znaki interpunkcyjne', () => {
    const app = viewer();
    const parts = app.messageParts({text:'😀 (https://example.org/a_(b)?x=1&y=2), www.example.com! Kappa',
        emotes:'25:56-60'}, new Map());
    const links = parts.filter(p => p.href);
    assert.equal(links.length,2);
    assert.equal(links[0].href,'https://example.org/a_(b)?x=1&y=2');
    assert.equal(links[1].href,'https://www.example.com/');
    assert.equal(parts[parts.indexOf(links[0])+1], '),');
    assert.equal(parts.at(-1).code, 'Kappa');
    for (const raw of ['javascript:alert(1)','file:///tmp/x','intent://test','data:text/html,test',
        'https://someone@example.com','//example.org','https://']) assert.equal(app.webLink(raw),null);
});

test('Miniatury są ograniczone do obsługiwanych adresów i nie zmieniają celu kliknięcia', () => {
    const app = viewer();
    const source = s => app.previewSource(app.webLink(s));
    assert.equal(source('https://imgur.com/a/AbC123?share=xyz'),'https://dg-preview.invalid/imgur/a/AbC123');
    assert.equal(source('kappalol.com/AbC123'),'https://kappalol.com/AbC123');
    assert.equal(source('prnt.sc/abc_-123'),'https://dg-preview.invalid/lightshot/abc_-123');
    assert.equal(source('prntscr.com/ABC123'),'https://dg-preview.invalid/lightshot/ABC123');
    assert.equal(source('https://i.imgur.com/test.png'), 'https://i.imgur.com/test.png');
    assert.equal(source('image.prntscr.com/image/test.png'), 'https://image.prntscr.com/image/test.png');
    for (const url of ['imgur.com.example.org/a/abc','imgur.com/a/abc/def','https://app.prntscr.com/en/index.html',
        'https://kappalol.com:8443/abc','https://example.org/file.jpg','https://imgur.com/a/abc%2Fdef'])
        assert.equal(source(url),null);
    const text='https://imgur.com/a/AbC123?share=xyz';
    assert.equal(app.messageParts({text},new Map())[0].href,text);
});

test('Szybkie układy są niezależne od zapisanych ustawień', () => {
    const app = viewer();
    const settings = {chat:{mode:'kick',name:'abcd',enabled:false},cam:{mode:'twitch',name:'def',enabled:true}};
    assert.equal(app.panelSources(settings,'saved').chat,null);
    assert.equal(app.panelSources(settings,'chat').cam,null);
    assert.equal(app.panelSources(settings,'chat').chat.name,'abcd');
    assert.equal(app.panelSources(settings,'camera').chat,null);
    assert.equal(app.panelSources(settings,'full').cam.name,'def');
    assert.equal(app.panelSources(settings,'full').chat.mode,'kick');
    assert.equal(settings.chat.enabled,false);
});

test('Filtr Twitch porównuje pełne loginy niezależnie od wielkości liter', () => {
    const app = viewer();
    const muted = app.mutedLogins({muteBot:true, muteStream:true, muted:'@Nick, nick\nNICK_2; foo'});
    assert.deepEqual([...muted].sort(), ['demonzzbot','foo','nick','nick_2','streamelements']);
    assert.equal(muted.has('nick_23'),false);
    assert.equal(app.mutedLogins({muted:''}).size,0);
});

test('Streamable korzysta z ramki Player.js, pozostałe adresy nie zmieniają się', () => {
    const app = viewer();
    const base = 'https://streamable.com/';
    assert.equal(app.streamableEmbed(base + 'o/3gl33c'), base + 'e/3gl33c');
    assert.equal(app.streamableEmbed(base + 'o/abcd?loop=0#t=2'), base + 'e/abcd?loop=0#t=2');
    for (const src of [base + 'e/3gl33c', base + '3gl33c', 'https://www.youtube.com/embed/rrF1HOVfF5M',
        'https://streamable.com.example.com/o/3gl33c', 'https://example.com/?next=' + base + 'o/abc']) {
        assert.equal(app.streamableEmbed(src), src);
    }
});

test('Rozpoznawanie nazw i adresów, odrzucanie obcych domen', () => {
    const app = viewer();
    assert.equal(app.parseChannel('https://www.twitch.tv/TeST_123/?x=1').name, 'test_123');
    assert.equal(app.parseChannel('kick.com/nazwa-kanalu').mode, 'kick');
    assert.equal(app.parseChannel('@User').name, 'user');
    for (const value of ['javascript:alert(1)', 'example.com/test', 'a b', 'a&parent=example.org', '"test"']) {
        assert.equal(app.parseChannel(value), null);
    }
});

test('Oba czaty domyślnie używają demonzz1, a wybór kanału ze strony jest opcjonalny', () => {
    const app = viewer();
    app.announcement('get-initial-state', {camChannel:'kick.com/abc', chatChannel:'xyz', playlist: []});
    const auto = {enabled:true,mode:'auto'};
    assert.equal(app.resolveSource('cam',auto).mode, 'kick');
    assert.equal(app.resolveSource('chat',auto).mode, 'twitch');
    assert.equal(app.resolveSource('chat',auto).name, 'demonzz1');
    assert.equal(app.resolveSource('chat',{...auto,fromRoom:true}).name, 'xyz');
    app.announcement('get-kick-chat-channel','def');
    app.announcement('get-forced-chat-type','kick');
    assert.equal(app.resolveSource('chat',auto).mode, 'kick');
    assert.equal(app.resolveSource('chat',auto).name, 'demonzz1');
    assert.equal(app.resolveSource('chat',{...auto,fromRoom:true}).name, 'def');
    for (const mode of ['kick','twitch']) {
        assert.equal(app.resolveSource('chat',{enabled:true,mode,name:''}).name, 'demonzz1');
        assert.equal(app.resolveSource('chat',{enabled:true,mode,name:'other'}).name, 'other');
    }
    const custom = {enabled:true,mode:'twitch',name:'other'};
    assert.equal(app.resolveSource('chat',custom).name, 'other');
    assert.equal(app.resolveSource('chat',{...custom,enabled:false}), null);
    app.announcement('get-cam-channel','');
    assert.equal(app.resolveSource('cam',auto), null);
});

test('IRC zachowuje polskie znaki i granice natywnych emotek po emoji', () => {
    const app = viewer();
    const raw = '@display-name=Test;room-id=22;emotes=25:2-6 :test!user@host PRIVMSG #abc :😀 Kappa żółw';
    const msg = app.parseIrc(raw);
    assert.equal(msg.tags['room-id'], '22');
    const parts = app.messageParts({text:msg.text, emotes:msg.tags.emotes}, new Map());
    assert.equal(parts[2].code, 'Kappa');
    assert.equal(parts[2].provider,'Twitch');
    assert.equal(parts.at(-1), 'żółw');
    assert.equal(app.parseIrc('PING :tmi.twitch.tv').command, 'PING');
});

test('7TV obsługuje aliasy i nakładki, a BTTV zestawy współdzielone', () => {
    const app = viewer();
    const seven = app.sevenSet({emotes:[{id:'xx', name:'alias',flags:1},{id:'bad/path',name:'skip'}]});
    const better = app.betterSet({sharedEmotes:[{id:'bb',code:'Dance',animated:true}]});
    assert.equal(seven.size,1);
    assert.equal(seven.get('alias').overlay,true);
    assert.equal(seven.get('alias').page,'https://7tv.app/emotes/xx');
    assert.equal(better.get('Dance').page,'https://betterttv.com/emotes/bb');
    const parts = app.messageParts({kick:true,text:'Dance alias [emote:42:Hi] Dance!'}, new Map([...better,...seven]));
    assert.equal(parts[0].provider,'BetterTTV');
    assert.equal(parts[2].provider,'7TV');
    assert.equal(parts[4].provider,'Kick');
    assert.equal(parts.at(-1),'Dance!');
});

test('Kick korzysta z powiązanego konta Twitch, a zestaw kanału wygrywa z globalnym', async () => {
    const app = viewer();
    const seen = [];
    app.fetch = async url => {
        seen.push(url);
        return {ok:true,json:async () => {
            if (url.endsWith('users/kick/42')) return {
                user:{connections:[{platform:'TWITCH',id:'17'}]},
                emote_set:{emotes:[{name:'Same',id:'seven'}]}
            };
            if (url.endsWith('users/twitch/17')) return {channelEmotes:[{code:'Unique',id:'channel'}]};
            if (url.endsWith('emotes/global')) return [{code:'Same',id:'better'}];
            throw new Error('one provider is down');
        }};
    };
    const last = await app.loadSets('kick',42,new AbortController().signal);
    assert.ok(seen.some(url => url.endsWith('users/twitch/17')));
    assert.equal(last.dict.get('Same').provider,'7TV');
    assert.equal(last.dict.get('Unique').provider,'BetterTTV');
    assert.ok(last.errors.includes('7TV'));
    app.fetch = async url => {
        if (url.includes('7tv.io')) throw new Error('7TV down');
        return {ok:true, json:async () => [{code:'Fresh',id:'better2'}]};
    };
    const updated = await app.loadSets('kick',42,new AbortController().signal,last.sets);
    assert.equal(updated.dict.get('Fresh').provider,'BetterTTV');
    assert.equal(updated.dict.get('Same').provider,'7TV');
    assert.equal(updated.dict.get('Unique').provider,'BetterTTV');
});

test('Kamerka ma niezależne statystyki, kanały ze strony mogą mieć różne nazwy', () => {
    const app = viewer();
    app.announcement('get-initial-state', {camChannel:'kick.com/user_k', twitchChatChannel:'user_t',
        kickChatChannel:'user_k', playlist: []});
    const names = app.channelsForStats({mode: 'kick', name: 'user_k'}, true);
    assert.equal(names.twitch, 'user_t');
    assert.equal(names.kick, 'user_k');
    const custom = app.channelsForStats({mode: 'twitch', name: 'bonkol'}, false);
    assert.equal(custom.twitch, 'bonkol');
    assert.equal(custom.kick, 'bonkol');
});

test('Liczba widzów i czas transmisji odróżniają offline od braku odpowiedzi', () => {
    const app = viewer();
    const iso = '2026-03-01T10:00:00Z';
    const twitch = app.streamInfo('twitch', [{stream:{viewersCount:1245, createdAt:iso}}]);
    assert.equal(twitch.count, 1245);
    assert.equal(twitch.start, Date.parse(iso));
    assert.equal(app.duration(twitch.start, Date.parse('2026-03-02T11:03:22Z')), '25:03:22');
    assert.equal(app.duration(twitch.start, twitch.start - 1100), '00:00:00');
    const kick = app.streamInfo('kick', {livestream:{viewer_count:4, created_at:iso}});
    assert.equal(kick.start, twitch.start);
    assert.equal(kick.count, 4);
    assert.equal(app.streamInfo('kick', {livestream:null}).count, 0);
    assert.equal(app.streamInfo('twitch', [{stream:null}]).count, 0);
    assert.equal(app.streamInfo('twitch', []), null);
    assert.equal(app.streamInfo('kick', {error:true}), null);
});

test('Wyniki poprzedniego kanału nie zastępują bieżących, odświeżanie obejmuje emotki', async () => {
    const app = viewer();
    const nodes = {};
    const ui = id => nodes[id] ??= {parentNode:{setAttribute() {}}, setAttribute(k,v) {this[k]=v;}};
    let unblock, emotes = 0, requests = 0;
    const slow = new Promise(resolve => { unblock = resolve; });
    app.fetch = async (url, opts) => {
        ++requests;
        assert.equal(opts.cache,'no-store');
        if (url.includes('slow')) await slow;
        const count = url.includes('slow') ? 3 : 55;
        return {ok:true,json:async () => url.includes('ivr.fi') ?
            [{stream:{viewersCount:count, createdAt:new Date(Date.now() - 15000).toISOString()}}] :
            {livestream:{viewer_count:8}}};
    };
    const sync = app.watchStats(ui, () => { ++emotes; });
    try {
        sync({mode:'kick',name:'slow'}, false);
        sync({mode:'twitch',name:'fast'}, false);
        unblock();
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(ui('twitchCount').textContent, '55');
        assert.equal(ui('kickCount').textContent, '8');
        assert.equal(ui('camName').textContent,'fast');
        assert.equal(emotes, 0);
        const first = ui('stats').onclick();
        const second = ui('stats').onclick();
        await Promise.all([first,second]);
        assert.equal(requests, 6);
        assert.equal(emotes, 1);
        assert.equal(ui('stats')['aria-busy'], 'false');
    } finally { sync(null); }
});
