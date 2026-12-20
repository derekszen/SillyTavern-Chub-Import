// Only inspect card metadata. SillyTavern imports the original image and card fields.
const decoder = new TextDecoder();
export const key = name => name.trim().normalize('NFC').toLowerCase();

export function chubLink(text) {
    const path = text.trim().replace(/^(?:https?:\/\/)?(?:(?:www|venus|chat|booru)\.)?chub\.ai\//i, '').split(/[?#]/, 1)[0];
    const match = path.match(/^(?:(characters|lorebooks)\/)?([\w-]+)\/([\w.-]+)\/?$/i);
    if (!match || /^\.+$/.test(match[3]) || (!match[1] && /^(characters|lorebooks)$/i.test(match[2]))) {
        throw Error('Use a Chub character or lorebook link, or creator/slug.');
    }
    const type = match[1]?.toLowerCase() === 'lorebooks' ? 'lorebooks' : 'characters';
    return `https://chub.ai/${type}/${match[2]}/${match[3]}`;
}

function readPng(buffer) {
    const view = new DataView(buffer);
    if (buffer.byteLength < 20 || view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a) throw Error('Invalid PNG.');
    let v2;
    for (let i = 8; i + 12 <= buffer.byteLength;) {
        const size = view.getUint32(i);
        if (i + 12 + size > buffer.byteLength) throw Error('Truncated PNG.');
        if (view.getUint32(i + 4) === 0x74455874) { // tEXt
            const bytes = new Uint8Array(buffer, i + 8, size);
            const split = bytes.indexOf(0);
            if (split > 0 && split < 8) {
                const id = decoder.decode(bytes.subarray(0, split)).toLowerCase();
                if (id === 'ccv3') return decodeCard(bytes.subarray(split + 1));
                if (id === 'chara' && !v2) v2 = bytes.subarray(split + 1);
            }
        }
        i += size + 12;
    }
    if (v2) return decodeCard(v2);
    throw Error('Plain image — download the character card PNG, not the preview.');
}

function decodeCard(bytes) {
    const binary = atob(decoder.decode(bytes));
    const json = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) json[i] = binary.charCodeAt(i);
    return JSON.parse(decoder.decode(json));
}

export function bookName(value) {
    // Keep the complete name well below the server's 255-byte filename limit.
    const name = Array.from(String(value).replace(/[\\/:*?"<>|\x00-\x1f\x7f-\x9f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 58).join('').replace(/[. ]+$/, '');
    if (!name || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) throw Error('Invalid lorebook name.');
    return name;
}

function normalizeBook(book, convert) {
    const entries = book?.entries;
    if (!entries || typeof entries !== 'object') throw Error('Missing lorebook entries.');
    const rows = Object.values(entries);
    if (!rows.length || rows.some(e => typeof e?.content !== 'string')) throw Error('Empty or invalid lorebook.');
    if (rows.every(e => Array.isArray(e.keys))) {
        const ids = new Set();
        const normalized = rows.map((e, i) => {
            let id = Number.isSafeInteger(e.id) && e.id >= 0 ? e.id : i;
            if (ids.has(id)) { id = i; while (ids.has(id)) id++; }
            ids.add(id);
            return { enabled: true, insertion_order: 100, ...e, id };
        });
        return convert({ ...book, entries: normalized });
    }
    if (!rows.every(e => Array.isArray(e.key))) throw Error('Use the SillyTavern lorebook JSON export.');
    const mapped = Object.fromEntries(rows.map((e, i) => {
        const uid = Number.isSafeInteger(e.uid) && e.uid >= 0 ? e.uid : i;
        return [uid, { ...e, uid }];
    }));
    if (Object.keys(mapped).length !== rows.length) throw Error('Duplicate lorebook entry IDs.');
    return { ...book, entries: mapped };
}

export async function inspect(file, convert) {
    if (!file.size || file.size > 32 * 1024 * 1024) throw Error('Expected a file between 1 byte and 32 MiB.');
    const format = file.name.split('.').pop().toLowerCase();
    if (!['png', 'json'].includes(format)) throw Error('Only card PNGs and JSON exports are supported.');
    const raw = format === 'png' ? readPng(await file.arrayBuffer()) : JSON.parse(await file.text());
    if (format === 'json' && !Array.isArray(raw) && raw?.entries) {
        return { kind: 'Lorebook', name: bookName(raw.name || file.name.slice(0, -5)), book: normalizeBook(raw, convert) };
    }
    const card = raw?.spec ? raw.data : raw;
    if (typeof card?.name !== 'string' || !card.name.trim() || !['description', 'first_mes', 'personality', 'scenario'].some(k => typeof card[k] === 'string')) {
        throw Error('Not a character card or lorebook.');
    }
    const embedded = card.character_book;
    const book = embedded?.entries && Object.keys(embedded.entries).length ? normalizeBook(embedded, convert) : null;
    return { kind: 'Character', name: card.name.trim(), file, format, book, bookTitle: book ? bookName(embedded.name || `${card.name} - Lore`) : null };
}
