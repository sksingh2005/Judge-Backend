const validator = require('validator');

function sanitizeString(str, maxLength = 1000) {
    if (typeof str !== 'string') return '';
    return validator.escape(str.trim()).substring(0, maxLength);
}

function sanitizeText(str, maxLength = 10000) {
    if (typeof str !== 'string') return '';
    return str.trim().substring(0, maxLength);
}

function sanitizeDifficulty(val) {
    const valid = ['Easy', 'Medium', 'Hard'];
    return valid.includes(val) ? val : 'Medium';
}

function sanitizeTopic(val) {
    const valid = ['Arrays', 'Strings', 'LinkedList', 'Trees', 'Graphs', 'DP', 'Heaps', 'Backtracking', 'System Design', 'Matrix', 'Other'];
    if (typeof val !== 'string') return 'Other';
    const normalized = val.trim();
    if (normalized === 'String') return 'Strings';
    if (normalized === 'Linked List') return 'LinkedList';
    if (normalized === 'Dynamic Programming') return 'DP';
    return valid.includes(normalized) ? normalized : 'Other';
}

function sanitizeSlug(str) {
    if (typeof str !== 'string') return '';
    return str.toLowerCase().replace(/[^a-z0-9-]/g, '').substring(0, 200);
}

module.exports = {
    sanitizeString,
    sanitizeText,
    sanitizeDifficulty,
    sanitizeTopic,
    sanitizeSlug
};
