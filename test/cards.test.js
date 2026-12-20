import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookName, chubLink, inspect, key } from '../cards.js';

const json = (value, name = 'test.json') => new File([JSON.stringify(value)], name);
const character = { name: 'Sky', description: 'A pilot' };
const book = { name: 'Runway', entries: [{ keys: ['wind'], content: 'East wind' }] };
// Synthetic tEXt fixtures exercise metadata parsing only; CRC and pixel decoding belong to the host.
function chunk(tag, data) {
    const body = Buffer.from(tag + '\0' + Buffer.from(JSON.stringify(data)).toString('base64'));
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length);
    head.write('tEXt', 4);
    return Buffer.concat([head, body, Buffer.alloc(4)]);
}
const png = (...chunks) => new File([Buffer.from('89504e470d0a1a0a', 'hex'), ...chunks], 'test.PNG');

test('canonicalizes public URLs and removes tracking parameters', () => {
    for (const host of ['chub.ai', 'www.chub.ai', 'chat.chub.ai', 'venus.chub.ai', 'booru.chub.ai']) {
        assert.equal(chubLink(` https://${host}/characters/Author_1/name-abc/?ref=home#top `), 'https://chub.ai/characters/Author_1/name-abc');
    }
    assert.equal(chubLink('Author/name'), 'https://chub.ai/characters/Author/name');
    assert.equal(chubLink('lorebooks/A/book'), 'https://chub.ai/lorebooks/A/book');
});

test('rejects unrelated sites, partial URLs and traversal', () => {
    for (const url of ['https://example.com/characters/A/B', 'https://chub.ai.example.com/A/B', 'chub.ai/characters/name', 'https://chub.ai/characters/A/..', 'A/%2e%2e', 'A/B/C', '']) {
        assert.throws(() => chubLink(url));
    }
});

test('normalizes duplicate keys and bounds world filenames by UTF-8 size', () => {
    assert.equal(key(' CAFÉ '), key('cafe\u0301'));
    assert.equal(bookName('Harbor / Night:*'), 'Harbor Night');
    assert(Buffer.byteLength(bookName('🌊'.repeat(200)) + '.json') < 255);
    for (const name of ['...', 'CON', '   ', 'nul.txt']) assert.throws(() => bookName(name));
});

test('preserves the original PNG and prefers ccv3 over chara', async () => {
    const v2 = chunk('chara', { spec: 'chara_card_v2', data: character });
    const v3 = chunk('ccv3', { spec: 'chara_card_v3', data: { ...character, name: '風 🌊' } });
    const file = png(v2, v3);
    assert.equal((await inspect(png(v2))).name, 'Sky');
    const parsed = await inspect(file);
    assert.equal(parsed.name, '風 🌊');
    assert.equal(parsed.file, file);
});

test('reads V1 JSON and converts embedded character books via the host', async () => {
    assert.equal((await inspect(json(character))).kind, 'Character');
    const file = json({ spec: 'chara_card_v2', data: { ...character, character_book: book } });
    const parsed = await inspect(file, value => ({ converted: value.entries }));
    assert.equal(parsed.bookTitle, 'Runway');
    assert.equal(parsed.book.converted[0].enabled, true);
    assert.equal(parsed.book.converted[0].content, 'East wind');
});

test('keeps independent entries when character book IDs repeat', async () => {
    const entry = { ...book.entries[0], id: 1, enabled: false };
    const { book: converted } = await inspect(json({ entries: [entry, entry] }), value => value);
    assert.notEqual(converted.entries[0].id, converted.entries[1].id);
    assert.equal(converted.entries[1].enabled, false);
});

test('handles native World Info without dropping metadata', async () => {
    const raw = { entries: { 4: { key: ['sky'], content: 'Blue', uid: 4, disable: true } } };
    const result = await inspect(json(raw, 'Forecast.json'));
    assert.equal(result.name, 'Forecast');
    assert.equal(result.kind, 'Lorebook');
    assert.deepEqual(result.book, raw);
});

test('rejects malformed data, non-card images, chats and unsupported formats', async () => {
    const bad = [json({}), json([{ mes: 'hello' }]), json(character, 'chat.jsonl'), json({ entries: [] }), json({ entries: [{ content: 'no keys' }] }),
        png(chunk('Author', {})), png(Buffer.alloc(12, 0xff)), new File(['text'], 'photo.png'), new File(['{'], 'bad.json'), { size: 33 * 1024 * 1024 }];
    for (const file of bad) await assert.rejects(inspect(file));
});
