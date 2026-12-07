import type { JournalCategory } from '../domain/types';
import type { Lang } from '../i18n';

/** Default journal categories. Deterministic ids so two devices seeding at once converge. */
const DEFAULTS: { id: string; colour: string; rating: boolean; en: [string, string, string, string]; id_: [string, string, string, string] }[] = [
  { id: 'cat-work', colour: '#3F7FE0', rating: true, en: ['Work', 'briefcase', 'What did I just finish?', "What's next?"], id_: ['Kerja', 'briefcase', 'Apa yang baru selesai?', 'Apa selanjutnya?'] },
  { id: 'cat-travel', colour: '#0E9AA7', rating: false, en: ['Travel', 'plane', 'Where am I heading?', 'Anything to remember for this trip?'], id_: ['Perjalanan', 'plane', 'Mau ke mana?', 'Ada yang perlu diingat untuk perjalanan ini?'] },
  { id: 'cat-eat', colour: '#E0752F', rating: true, en: ['Eat', 'utensils', 'What did I eat?', 'How do I feel after eating?'], id_: ['Makan', 'utensils', 'Makan apa?', 'Bagaimana rasanya setelah makan?'] },
  { id: 'cat-personal', colour: '#E0527A', rating: false, en: ['Personal', 'user', 'What did I just do?', 'How do I feel?'], id_: ['Pribadi', 'user', 'Apa yang baru kulakukan?', 'Bagaimana perasaanku?'] },
  { id: 'cat-health', colour: '#2FA37A', rating: true, en: ['Health', 'heart-pulse', 'What did I do for my health?', 'How do I feel now?'], id_: ['Kesehatan', 'heart-pulse', 'Apa yang kulakukan untuk kesehatan?', 'Bagaimana rasanya sekarang?'] }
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
        inputs: d.rating ? [{ id: `${d.id}-rating`, type: 'rating', label: lang === 'id' ? 'Nilai' : 'Rating' }] : [],
        order: i,
        archived: false
      }
    };
  });
}
