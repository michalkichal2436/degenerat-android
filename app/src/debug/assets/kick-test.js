// Local test row, never sent to any chat.
if (location.ancestorOrigins[0] === 'https://viewer.invalid' && location.hash === '#dg-chat') {
    window.addEventListener('DOMContentLoaded', () => {
        const sample = document.createElement('span');
        sample.hidden = true;
        sample.className = 'message_content';
        sample.textContent = 'classic demonzDD';
        document.body.append(sample);
        const check = () => {
            const images = [...sample.querySelectorAll('img')].filter(el => el.naturalWidth > 0);
            if (images.length === 2) {
                console.log('TEST: OK Kick 7TV + BTTV decoded');
                sample.remove();
            } else setTimeout(check, 500);
        };
        check();
    });
}
