/**
 * Builds an HTML-escaped word diff of two strings, wrapping removed and added words in the given markers.
 *
 * @param {unknown} oldString
 * @param {unknown} newString
 * @param {string} [markerAddition] HTML template for added words; `{{text}}` is replaced with the words
 * @param {string} [markerDeletion] HTML template for removed words; `{{text}}` is replaced with the words
 * @returns {string} HTML string with newlines converted to `<br>`
 */
export function formatDifference(
    oldString,
    newString,
    markerAddition = '<span class="x-text-added">{{text}}</span>',
    markerDeletion = '<span class="x-text-removed">{{text}}</span>'
) {
    const [oldText, newText] = [oldString, newString].map((value) =>
        String(value ?? '')
            .replaceAll(/&/g, '&amp;')
            .replaceAll(/</g, '&lt;')
            .replaceAll(/>/g, '&gt;')
            .replaceAll(/"/g, '&quot;')
            .replaceAll(/'/g, '&#039;')
            .replaceAll(/\n/g, '<br>')
    );

    const oldWords = oldText.split(/\s+/).flatMap((word) => word.split(/(<br>)/));
    const newWords = newText.split(/\s+/).flatMap((word) => word.split(/(<br>)/));

    function findLongestMatch(oldStart, oldEnd, newStart, newEnd) {
        let bestOldStart = oldStart;
        let bestNewStart = newStart;
        let bestSize = 0;

        const lookup = new Map();
        for (let i = oldStart; i < oldEnd; i++) {
            const word = oldWords[i];
            if (!lookup.has(word)) lookup.set(word, []);
            lookup.get(word).push(i);
        }

        for (let j = newStart; j < newEnd; j++) {
            const word = newWords[j];
            if (!lookup.has(word)) continue;

            for (const i of lookup.get(word)) {
                let size = 0;
                while (i + size < oldEnd && j + size < newEnd && oldWords[i + size] === newWords[j + size]) {
                    size++;
                }
                if (size > bestSize) {
                    bestOldStart = i;
                    bestNewStart = j;
                    bestSize = size;
                }
            }
        }

        return { oldStart: bestOldStart, newStart: bestNewStart, size: bestSize };
    }

    function buildDiff(oldStart, oldEnd, newStart, newEnd) {
        const result = [];
        const match = findLongestMatch(oldStart, oldEnd, newStart, newEnd);

        if (match.size > 0) {
            if (oldStart < match.oldStart || newStart < match.newStart) {
                result.push(...buildDiff(oldStart, match.oldStart, newStart, match.newStart));
            }

            result.push(oldWords.slice(match.oldStart, match.oldStart + match.size).join(' '));

            if (match.oldStart + match.size < oldEnd || match.newStart + match.size < newEnd) {
                result.push(...buildDiff(match.oldStart + match.size, oldEnd, match.newStart + match.size, newEnd));
            }
        } else {
            function build(words, start, end, pattern) {
                const output = [];
                const lines = words
                    .slice(start, end)
                    .filter((word) => word.length > 0)
                    .join(' ')
                    .split('<br>');
                for (let i = 0; i < lines.length; i++) {
                    if (i > 0) output.push('<br>');
                    if (lines[i].length < 1) continue;
                    output.push(pattern.replace('{{text}}', lines[i]));
                }
                return output;
            }

            if (oldStart < oldEnd) result.push(...build(oldWords, oldStart, oldEnd, markerDeletion));
            if (newStart < newEnd) result.push(...build(newWords, newStart, newEnd, markerAddition));
        }

        return result;
    }

    return buildDiff(0, oldWords.length, 0, newWords.length)
        .join(' ')
        .replace(/<br>[ ]+<br>/g, '<br><br>')
        .replace(/<br> /g, '<br>');
}
