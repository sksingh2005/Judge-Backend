const ALLOWED_SNIPPET_LANGS = ['cpp', 'java', 'python', 'javascript'];
const MAX_TEST_CASES = 50;
const MAX_SNIPPET_LENGTH = 50000;

function sanitizeTestCases(testCases) {
    if (!Array.isArray(testCases)) return [];
    return testCases.slice(0, MAX_TEST_CASES).map((tc) => ({
        input: Array.isArray(tc.input) ? tc.input : [],
        output: tc.output !== undefined ? tc.output : null
    }));
}

function sanitizeSnippets(snippets) {
    if (!snippets || typeof snippets !== 'object') return {};

    const cleanSnippets = {};
    for (const lang of ALLOWED_SNIPPET_LANGS) {
        if (typeof snippets[lang] === 'string') {
            cleanSnippets[lang] = snippets[lang].substring(0, MAX_SNIPPET_LENGTH);
        }
    }
    return cleanSnippets;
}

module.exports = {
    sanitizeTestCases,
    sanitizeSnippets,
    ALLOWED_SNIPPET_LANGS,
    MAX_TEST_CASES,
    MAX_SNIPPET_LENGTH
};
