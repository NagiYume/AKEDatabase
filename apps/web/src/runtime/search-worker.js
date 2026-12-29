// One copy of the reverse index, held only by this search worker.
let references, texts;

self.onmessage = ({ data }) => {
    if (data.buffer) {
        references = JSON.parse(new TextDecoder().decode(data.buffer));
        if (!references || Array.isArray(references) || typeof references !== 'object' || !Object.keys(references).length) {
            throw new Error('Invalid search references');
        }
        const { localized, chinese } = data.maps;
        texts = [];
        const append = id => {
            const text = localized[id] || chinese[id];
            if (text) texts.push([id, text.toLocaleLowerCase()]);
        };
        for (const id in references) append(id);
        // Keep unmatched text IDs visible as unassigned, without inventing a route.
        for (const id in localized) if (!Object.hasOwn(references, id)) append(id);
        for (const id in chinese) if (!Object.hasOwn(references, id) && !Object.hasOwn(localized, id)) append(id);
        self.postMessage({ id: data.id });
        return;
    }
    const needle = data.query.toLocaleLowerCase();
    const matches = [];
    for (const [id, text] of texts) {
        if (text.includes(needle)) matches.push([id, references[id] ?? null]);
    }
    self.postMessage({ id: data.id, matches });
};
