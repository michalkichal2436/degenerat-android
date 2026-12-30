const ranges = {
    zoom: ['zoomRange', 'Powiększenie filmu', 100, 175, '%', 5],
    camVolume: ['camRange', 'Głośność kamerki', 0, 100, '%'],
    camPortrait: ['camRange', 'Szerokość w pionie', 30, 100, '%', 5],
    camLandscape: ['camRange', 'Szerokość w poziomie', 40, 100, '%', 5],
    textSize: ['chatRanges', 'Rozmiar tekstu', 10, 24, ' px'],
    spacing: ['chatRanges', 'Odstęp między liniami', 0, 16, ' px'],
    emoteSize: ['chatRanges', 'Rozmiar emotek', 16, 60, ' px'],
    rail: ['railRange', 'Szerokość czatu i kamerki', 15, 45, '%']
};
const switches = ['amoled','showStats','muteBot','muteStream','fill','autoPip'];
const guideKey = 'degenerat.viewer.skipIntro';
let guideDialog;
function showGuide() {
    if (guideDialog) return;
    const host = document.createElement('div');
    const shadow = host.attachShadow({mode:'open'});
    const template = document.createElement('template');
    template.innerHTML = layout;
    shadow.innerHTML = '<style>' + theme + '</style>';
    shadow.append(template.content.querySelector('#guide').content.cloneNode(true));
    document.body.append(host);
    const dialog = guideDialog = shadow.querySelector('dialog');
    const check = dialog.querySelector('input');
    try { check.checked = localStorage.getItem(guideKey) === '1'; } catch {}
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclose = () => {
        try { localStorage.setItem(guideKey, check.checked ? '1' : '0'); } catch {}
        guideDialog = null;
        host.remove();
    };
    dialog.showModal();
}

function configureSettings(ui, preview, draft) {
    const tabs = [...ui('tabs').querySelectorAll('button')];
    function page(name) {
        for (const tab of tabs) {
            const active = name === tab.dataset.page;
            tab.setAttribute('aria-pressed', String(active));
            ui(tab.dataset.page + 'Page').hidden = !active;
        }
        ui('options').scrollTop = 0;
    }
    for (const tab of tabs) tab.onclick = () => page(tab.dataset.page);
    ui('help').onclick = showGuide;
    function update() {
        for (const [id, [, , min, max, unit]] of Object.entries(ranges)) {
            const input = ui(id);
            ui(id + 'Value').textContent = input.value + unit;
            input.style.setProperty('--volume', (input.value - min) / (max - min) * 100 + '%');
        }
        ui('mini').style.setProperty('--width', ui('rail').value + '%');
        ui('swapRow').hidden = !ui('showStats').checked;
    }
    for (const [id,[container,title,min,max,,step]] of Object.entries(ranges)) {
        const row = document.createElement('div');
        row.className = 'range';
        row.innerHTML = '<label class="line" for="' + id + '">' + title + '<output id="' + id +
            'Value"></output></label><input id="' + id + '" type="range" min="' + min +
            '" max="' + max + '" step="' + (step || 1) + '">';
        ui(container).append(row);
        ui(id).oninput = () => {
            draft()[id] = Number(ui(id).value);
            update();
            preview(draft(),id);
        };
    }
    for (const id of switches) ui(id).onchange = () => {
        draft()[id] = ui(id).checked;
        update();
        preview(draft(),id);
    };
    ui('muted').oninput = () => { draft().muted = ui('muted').value; };
    function reset(settings) {
        for (const id of switches) ui(id).checked = settings[id];
        for (const id of Object.keys(ranges)) ui(id).value = Math.round(settings[id]);
        ui('muted').value = settings.muted;
        update();
        page('movie');
    }
    return {reset, page};
}
