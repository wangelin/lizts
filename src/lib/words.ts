const ENDINGS = ['ar', 'er', 'or', 'n', 'en', 'et', 'r', 'ter', 'na', 'arna', 'erna'];

/** Vanliga böjningar av ett substantiv. Hellre några påhittade former för mycket än att missa en. */
export function formsOf(word: string) {
	const forms = [word];
	if (word.length > 2) forms.push(...ENDINGS.map((ending) => word + ending));
	if (word.endsWith('a')) forms.push(word.slice(0, -1) + 'or', word.slice(0, -1) + 'orna');
	if (word.endsWith('e')) forms.push(word.slice(0, -1) + 'ar', word.slice(0, -1) + 'arna');
	if (word.endsWith('el')) forms.push(word.slice(0, -2) + 'lar', word.slice(0, -2) + 'larna');
	return forms;
}

/** Slår upp ett ord, eller slutet av det: "lättmjölk" hittar mjölk. */
export function lookup<T>(forms: Map<string, T>, word: string): T | undefined {
	const lower = word.toLocaleLowerCase('sv').replace(/[^\p{L}]/gu, '');
	const exact = forms.get(lower);
	if (exact !== undefined) return exact;
	for (let i = 2; i <= lower.length - 4; i++) {
		const found = forms.get(lower.slice(i));
		if (found !== undefined) return found;
	}
}
