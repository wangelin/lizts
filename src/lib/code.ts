// Bara vänliga ord som är lätta att säga och stava, och som inte blir konstiga ihop.
const MOODS =
	'happy calm brave clever sunny merry gentle swift cosy lucky bright jolly witty quiet kind wild nimble cheerful curious dreamy eager friendly humble lively mellow patient playful sleepy snowy starry tidy warm'.split(
		' '
	);
const CREATURES =
	'otter fox robin panda koala badger hedgehog rabbit squirrel dolphin penguin owl puffin seal turtle tiger lion heron falcon swallow sparrow finch deer moose lynx hare pony lamb kitten puppy pixie dragon unicorn whale walrus parrot pelican flamingo giraffe zebra gecko beetle firefly dragonfly ladybird bumblebee starfish seahorse'.split(
		' '
	);
const COLORS =
	'blue green gold silver amber coral mint teal indigo violet peach lemon ruby olive turquoise lavender'.split(' ');

/** Ett namn som "happy-otter-blue". Samma lista får alltid samma namn, i alla telefoner. */
export function codeOf(id: string) {
	let hash = 2166136261;
	for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
	const pick = (words: string[]) => {
		const word = words[hash % words.length];
		hash = Math.floor(hash / words.length);
		return word;
	};
	return [pick(MOODS), pick(CREATURES), pick(COLORS)].join('-');
}

/** Är det här bara namnet på en delad lista, som "Handla (happy-otter-blue)"? Så såg texten bredvid länken ut. */
export function isOnlyName(text: string) {
	const [, mood, creature, color] = text.trim().match(/^[^\n]*\((\w+)-(\w+)-(\w+)\)$/) ?? [];
	return MOODS.includes(mood) && CREATURES.includes(creature) && COLORS.includes(color);
}
