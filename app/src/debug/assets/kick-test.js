// Local test row, never sent to any chat.
if (location.ancestorOrigins[0] === 'https://viewer.invalid' && location.hash === '#dg-chat') {
    window.addEventListener('DOMContentLoaded', () => {
        const sample = document.createElement('span');
        sample.hidden = true;
        sample.className = 'message_content';
        sample.textContent = 'classic demonzDD https://example.com/';
        document.body.append(sample);
        const check = () => {
            const images = [...sample.querySelectorAll('img')].filter(el => el.naturalWidth > 0);
            if (images.length === 2 && sample.querySelectorAll('a.dg-emote').length === 2 &&
                    sample.querySelector('a.dg-link')?.target === '_top') {
                console.log('TEST: OK Kick 7TV + BTTV decoded');
                sample.remove();
            } else setTimeout(check, 500);
        };
        check();
    });
}
