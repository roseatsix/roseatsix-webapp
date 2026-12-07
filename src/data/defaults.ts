import type { JournalCategory } from '../domain/types';
import type { Lang } from '../i18n';

/** Default journal categories. Deterministic ids so two devices seeding at once converge. */
const DEFAULTS: { id: string; colour: JournalCategory['colour']; en: [string, string, string, string]; id_: [string, string, string, string] }[] = [
  { id: 'cat-work', colour: 'accent', en: ['Work', 'W', 'What did I just finish?', "What's next?"], id_: ['Kerja', 'K', 'Apa yang baru selesai?', 'Apa selanjutnya?'] },
  { id: 'cat-travel', colour: 'study', en: ['Travel', 'T', 'Where am I heading?', 'Anything to remember for this trip?'], id_: ['Perjalanan', 'P', 'Mau ke mana?', 'Ada yang perlu diingat untuk perjalanan ini?'] },
  { id: 'cat-eat', colour: 'personal', en: ['Eat', 'E', 'What did I eat?', 'How do I feel after eating?'], id_: ['Makan', 'M', 'Makan apa?', 'Bagaimana rasanya setelah makan?'] },
  { id: 'cat-personal', colour: 'hol', en: ['Personal', 'P', 'What did I just do?', 'How do I feel?'], id_: ['Pribadi', 'P', 'Apa yang baru kulakukan?', 'Bagaimana perasaanku?'] },
  { id: 'cat-health', colour: 'health', en: ['Health', 'H', 'What did I do for my health?', 'How do I feel now?'], id_: ['Kesehatan', 'K', 'Apa yang kulakukan untuk kesehatan?', 'Bagaimana rasanya sekarang?'] }
];

export function defaultCategories(lang: Lang): { id: string; data: JournalCategory }[] {
  return DEFAULTS.map((d, i) => {
    const [name, icon, q1, q2] = lang === 'id' ? d.id_ : d.en;
    return {
      id: d.id,
      data: {
        name,
        colour: d.colour,
        icon,
        prompts: [
          { id: `${d.id}-p1`, question: q1, order: 0 },
          { id: `${d.id}-p2`, question: q2, order: 1 }
        ],
        promptSchedule: { everyMinutes: null, from: '09:00', to: '17:00', days: [1, 2, 3, 4, 5] },
        order: i,
        archived: false
      }
    };
  });
}
