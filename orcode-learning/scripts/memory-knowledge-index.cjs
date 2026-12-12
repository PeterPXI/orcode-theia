'use strict';

const { tokenizeKnowledgeText } = require('../lib/core/orcode-core.js');

function attachMemoryKnowledgeIndex(storage) {
    const indexed = new Map();
    storage.indexSourcePassages = async (source, passages) => {
        const key = `${source.id}\u0000${source.version}`;
        const existing = indexed.get(key) || [];
        for (const oldPassage of existing) {
            const replacement = passages.find(passage => passage.locator === oldPassage.locator);
            if (!replacement || replacement.text !== oldPassage.text || replacement.position !== oldPassage.position) {
                throw new Error('Imported source passages are append-only and cannot be removed or changed.');
            }
        }
        indexed.set(key, structuredClone(passages));
    };
    storage.searchKnowledge = async (query, limit) => {
        const state = await storage.getData('orcode.core.state.v2', { sources: [] });
        const sources = new Map((state.sources || []).map(source => [`${source.id}\u0000${source.version}`, source]));
        const queryTerms = [...new Set(tokenizeKnowledgeText(query))];
        if (!queryTerms.length) return [];
        return [...indexed].flatMap(([key, passages]) => {
            const source = sources.get(key);
            if (!source) return [];
            return passages.flatMap(passage => {
                const body = new Set(tokenizeKnowledgeText(passage.text));
                const matched = queryTerms.filter(term => body.has(term));
                if (!matched.length || matched.length / queryTerms.length < 0.2) return [];
                return [{
                    source: { ...source },
                    citation: { sourceId: source.id, sourceVersion: source.version, locator: passage.locator, excerpt: passage.text.slice(0, 600) },
                    text: passage.text,
                    score: matched.length / queryTerms.length
                }];
            });
        }).sort((left, right) => right.score - left.score || left.citation.sourceId.localeCompare(right.citation.sourceId)
            || left.citation.locator.localeCompare(right.citation.locator)).slice(0, limit);
    };
    return storage;
}

module.exports = { attachMemoryKnowledgeIndex };
