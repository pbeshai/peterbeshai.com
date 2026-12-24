import {ribbon, loadFont} from './ribbon.js';

const byId = id => document.getElementById(id);
const panel = document.querySelector('fieldset');
const canvas = byId('card');
const ctx = canvas.getContext('2d');
const examples = byId('examples');
const status = byId('status');
const [artist, title, width, x, y, fill] =
    ['artist', 'title', 'width', 'x', 'y', 'fill'].map(byId);
const frame = {left: 90, top: 90, width: 642, height: 942};
let image, current, drag, previousWidth;

function draw() {
    const w = Number(width.value);
    previousWidth = w;
    const h = w * image.naturalHeight / image.naturalWidth;
    byId('size').value = w + ' px';
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(frame.left, frame.top);
    ctx.beginPath();
    ctx.rect(0, 0, frame.width, frame.height);
    ctx.clip();
    ctx.fillStyle = fill.value;
    ctx.fillRect(0, 0, frame.width, frame.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, Number(x.value), Number(y.value), w, h);
    ctx.restore();
    const text = [artist.value.trim(), title.value.trim()].filter(Boolean).join(' · ');
    ctx.drawImage(ribbon(text), 36, 36, 750, 1050);
}

function reset() {
    const aspect = image.naturalWidth / image.naturalHeight;
    const w = current.width ?? Math.ceil(Math.max(frame.width, frame.height * aspect));
    width.max = Math.max(3000, w * 2);
    width.value = w;
    x.value = Math.round(current.x ?? (frame.width - w) / 2);
    y.value = Math.round(current.y ?? (frame.height - w / aspect) / 2);
    fill.value = current.fill ?? '#000000';
    draw();
}

async function loadCard(card) {
    panel.disabled = true;
    status.textContent = 'Loading artwork…';
    drag = null;
    try {
        const next = new Image();
        next.src = card.image;
        await next.decode();
        image = next;
        current = card;
        artist.value = card.artist ?? '';
        title.value = card.title;
        examples.value = card.id;
        reset();
        status.textContent = 'Drag the artwork to adjust the crop.';
    } catch (error) {
        examples.value = current?.id ?? '';
        status.textContent = 'Could not load ' + card.title + '. Try a different file.';
        throw error;
    } finally {
        panel.disabled = false;
    }
}

const [cards] = await Promise.all([
    fetch('cards.json').then(response => response.json()), loadFont()
]);
const custom = new Option('Custom artwork', '');
custom.disabled = true;
custom.hidden = true;
examples.add(custom);
for (const card of cards) examples.add(new Option(card.title, card.id));
examples.onchange = () => loadCard(cards.find(card => card.id === examples.value)).catch(console.error);
byId('file').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
        await loadCard({id: '', title: file.name.replace(/\.[^.]+$/, ''), image: url, file: file.name});
    } catch (error) {
        console.error(error);
    } finally {
        URL.revokeObjectURL(url);
        event.target.value = '';
    }
};
for (const input of [artist, title, x, y, fill]) input.oninput = draw;
width.oninput = () => {
    // Zoom about the middle of the print area.
    const factor = Number(width.value) / previousWidth;
    x.value = Math.round(frame.width / 2 + (Number(x.value) - frame.width / 2) * factor);
    y.value = Math.round(frame.height / 2 + (Number(y.value) - frame.height / 2) * factor);
    draw();
};
canvas.onpointerdown = e => {
    if (panel.disabled || !image) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {left: Number(x.value), top: Number(y.value), x: e.clientX, y: e.clientY};
};
canvas.onpointermove = e => {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
    const scale = canvas.width / canvas.getBoundingClientRect().width;
    x.value = Math.round(drag.left + (e.clientX - drag.x) * scale);
    y.value = Math.round(drag.top + (e.clientY - drag.y) * scale);
    draw();
};
canvas.onlostpointercapture = () => { drag = null; };
byId('bleed').onchange = e => canvas.classList.toggle('bleed', e.target.checked);
byId('reset').onclick = reset;
byId('copy').onclick = async () => {
    const entry = {
        id: current.id || 'custom', artist: artist.value, title: title.value,
        image: current.id ? current.image : 'local/' + current.file,
        width: Number(width.value), x: Number(x.value), y: Number(y.value), fill: fill.value
    };
    const json = JSON.stringify(entry, null, 2);
    try {
        await navigator.clipboard.writeText(json);
        status.textContent = 'Copied settings for cards.json.';
    } catch {
        window.prompt('Copy these settings into cards.json', json);
    }
};
byId('save').onclick = () => {
    const link = document.createElement('a');
    link.download = (current.id || title.value.replace(/[^a-z0-9_-]+/gi, '-') || 'card') + '.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
};

// The batch exporter uses this same renderer and waits for each image to decode.
window.exportCard = async id => {
    await loadCard(cards.find(card => card.id === id));
    return canvas.toDataURL('image/png').split(',')[1];
};
if (!cards.length) throw new Error('Add at least one card to cards.json.');
await loadCard(cards[0]).catch(console.error);
