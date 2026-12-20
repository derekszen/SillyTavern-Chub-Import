import { isGenerating } from '/script.js';
import { inspect, key, chubLink } from './cards.js';

const context = () => SillyTavern.getContext();
async function post(path, data = {}) {
    const form = data instanceof FormData;
    const response = await fetch('/api/' + path, {
        method: 'POST', headers: context().getRequestHeaders({ omitContentType: form }),
        body: form ? data : JSON.stringify(data),
        signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw Error(`${path} failed (${response.status}).`);
    return response;
}

async function download(link) {
    const url = chubLink(link);
    const response = await post('content/importURL', { url });
    const ext = url.startsWith('https://chub.ai/lorebooks/') ? 'json' : 'png';
    return new File([await response.blob()], `${url.split('/').pop()}.${ext}`);
}

async function library() {
    const [cards, books] = await Promise.all(['characters/all', 'worldinfo/list'].map(async path => (await post(path)).json()));
    return {
        Character: new Set(cards.map(card => key(card.name))),
        Lorebook: new Set(books.map(book => key(book.file_id))),
    };
}

async function saveBook(name, data, known) {
    if (known.has(key(name))) throw Error('Lorebook name already taken.');
    await post('worldinfo/edit', { name, data });
    known.add(key(name));
}

async function add(item, known) {
    if (known[item.kind].has(key(item.name))) return 'Skipped — name already in library.';
    if (item.kind === 'Lorebook') {
        await saveBook(item.name, item.book, known.Lorebook);
        return 'Added to World Info';
    }
    const form = new FormData();
    form.append('avatar', item.file);
    form.append('file_type', item.format);
    form.append('user_name', context().name1);
    const result = await (await post('characters/import', form)).json();
    if (result.error || !result.file_name) throw Error('SillyTavern rejected the card.');
    known.Character.add(key(item.name));
    if (!item.book) return 'Character added';
    let name = item.bookTitle;
    for (let n = 2; known.Lorebook.has(key(name)); n++) {
        name = `${Array.from(item.bookTitle).slice(0, 48).join('')} (${n})`;
    }
    try {
        await saveBook(name, item.book, known.Lorebook);
        await post('characters/merge-attributes', { avatar: result.file_name + '.png', data: { extensions: { world: name } } });
        return `Added · linked to ${name}`;
    } catch {
        return known.Lorebook.has(key(name)) ? `Card added · link “${name}” manually in World Info.` : 'Card added · use More → Import Card Lore.';
    }
}

function element(tag, text, cls) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
}

function openImporter() {
    if (document.querySelector('#chub-port')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'chub-port';
    dialog.setAttribute('aria-labelledby', 'chub-title');
    dialog.innerHTML = `
        <header><h2 id="chub-title">Chub Import</h2><button data-close aria-label="Close">×</button></header>
        <p>Characters and lorebooks only. Embedded lore is linked automatically. No chats or account access.</p>
        <div class="port-drop">
            <strong>Drop card PNGs or JSON exports here</strong>
            <div><button data-files>Choose files</button> <button data-folder>Choose folder</button></div>
            <input type="file" accept=".png,.json" multiple hidden>
            <input type="file" webkitdirectory multiple hidden>
        </div>
        <label for="chub-links">Or paste public Chub links, one per line</label>
        <textarea id="chub-links" rows="3" placeholder="https://chub.ai/characters/creator/name&#10;https://chub.ai/lorebooks/creator/name" spellcheck="false"></textarea>
        <div class="port-actions"><button data-preview>Preview links</button><button data-clear>Clear</button></div>
        <p role="status">Nothing selected. Existing names will be skipped.</p>
        <section aria-label="Import preview"></section>
        <footer><button data-done>Close</button><button data-stop hidden>Stop after this item</button><button data-save disabled>Import selected</button></footer>`;
    document.body.append(dialog);
    const $ = selector => dialog.querySelector(selector);
    const status = $('[role=status]'), list = $('section'), save = $('[data-save]'), links = $('textarea');
    const queue = [];
    let busy = false;
    let stop = false;
    const stopButton = $('[data-stop]');
    stopButton.onclick = () => { stop = true; stopButton.disabled = true; };
    const selected = () => queue.filter(item => item.check.checked && !item.check.disabled);
    function update() {
        const count = selected().length;
        save.disabled = busy || !count;
        save.textContent = count ? `Import selected (${count})` : 'Import selected';
        const added = queue.filter(item => item.check.disabled).length;
        status.textContent = `${count} selected · ${added} processed · ${list.children.length} reviewed`;
    }
    async function run(fn) {
        if (busy) return;
        busy = true;
        stop = false;
        stopButton.disabled = false;
        stopButton.hidden = false;
        for (const el of dialog.querySelectorAll('button:not([data-stop]), textarea, section')) el.inert = true;
        let error;
        try { await fn(); } catch (e) { error = e.message; }
        finally {
            busy = false;
            stopButton.hidden = true;
            for (const el of dialog.querySelectorAll('button, textarea, section')) el.inert = false;
            update();
            if (error) status.textContent = error;
        }
    }
    function preview(inputs) {
        return run(async () => {
            if (!inputs.length) throw Error('Choose PNG/JSON files or paste Chub links first.');
            if (list.children.length + inputs.length > 150) throw Error('Use batches of up to 150 items.');
            const known = await library();
            for (const entry of queue) known[entry.kind].add(key(entry.name));
            for (const [i, input] of inputs.entries()) {
                if (stop) {
                    if (typeof input === 'string') links.value = inputs.slice(i).join('\n');
                    break;
                }
                const link = typeof input === 'string';
                status.textContent = `Reading ${i + 1} of ${inputs.length}…`;
                const row = element('label', '', 'port-row');
                const check = document.createElement('input');
                check.type = 'checkbox';
                check.disabled = true;
                const label = element('span', link ? input : input.name);
                const note = element('small', '');
                row.append(check, label, note);
                list.append(row);
                try {
                    const file = link ? await download(input) : input;
                    const item = await inspect(file, context().convertCharacterBook);
                    label.textContent = item.name;
                    if (known[item.kind].has(key(item.name))) {
                        note.textContent = 'Skipped · same name';
                        continue;
                    }
                    known[item.kind].add(key(item.name));
                    check.disabled = false;
                    check.checked = true;
                    check.onchange = update;
                    note.textContent = item.bookTitle ? `Character + ${item.bookTitle}` : item.kind;
                    queue.push({ ...item, check, note });
                } catch (e) {
                    note.textContent = link ? 'Check this Chub link or choose a downloaded card or lorebook.' : e instanceof SyntaxError ? 'Invalid JSON.' : e.message;
                    note.className = 'port-error';
                }
            }
            if (!stop && typeof inputs[0] === 'string') links.value = '';
        });
    }
    async function commit() {
        if (isGenerating()) throw Error('Finish the current reply before importing.');
        const known = await library();
        // Separate books keep their requested names; embedded books get a suffix on collision.
        const batch = selected().sort((a, b) => Number(!!a.file) - Number(!!b.file));
        for (const [i, item] of batch.entries()) {
            if (stop) break;
            status.textContent = `Importing ${i + 1} of ${batch.length}…`;
            try {
                item.note.textContent = await add(item, known);
                item.note.className = 'port-result';
                item.check.checked = false;
                item.check.disabled = true;
            } catch (e) {
                item.note.textContent = e.message;
                item.note.className = 'port-error';
            }
        }
        await context().updateWorldInfoList();
        await context().getCharacters();
    }
    save.onclick = () => run(() => navigator.locks ? navigator.locks.request('st-chub-import', commit) : commit());
    $('[data-preview]').onclick = () => preview(links.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean));
    $('[data-clear]').onclick = () => { queue.length = 0; list.replaceChildren(); links.value = ''; update(); };
    for (const [i, input] of [...dialog.querySelectorAll('input[type=file]')].entries()) {
        $(i ? '[data-folder]' : '[data-files]').onclick = () => input.click();
        input.onchange = () => {
            const files = [...input.files].filter(f => /\.(png|json)$/i.test(f.name));
            input.value = '';
            preview(files);
        };
    }
    for (const type of ['dragenter', 'dragover', 'dragleave', 'drop']) {
        dialog.addEventListener(type, e => {
            e.stopPropagation();
            e.preventDefault();
            dialog.classList.toggle('port-over', type === 'dragenter' || type === 'dragover');
            if (type === 'drop') preview([...e.dataTransfer.files]);
        });
    }
    $('[data-close]').onclick = $('[data-done]').onclick = () => dialog.close();
    dialog.oncancel = e => { if (busy) e.preventDefault(); };
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
}

function mount() {
    for (const selector of ['#rm_buttons_container', '.welcomePanel .welcomeShortcuts']) {
        const target = document.querySelector(selector);
        if (!target || target.querySelector('.chub-port-open')) continue;
        const button = element('button', '', 'chub-port-open menu_button menu_button_icon');
        button.type = 'button';
        button.title = 'Chub Import';
        button.setAttribute('aria-label', button.title);
        button.append(element('i', '', 'fa-solid fa-box-open'));
        if (selector.startsWith('.')) button.append(' Chub Import');
        button.onclick = openImporter;
        target.append(button);
    }
}
mount();
context().eventSource.on(context().eventTypes.APP_READY, mount);
context().eventSource.on(context().eventTypes.CHAT_CHANGED, mount);
