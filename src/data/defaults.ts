import type { InventoryCategory, Place } from '../domain/inventory';
import type { FinanceCategory } from '../domain/money';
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
          { id: `${d.id}-p2`, question: q2, order: 1 },
          ...(d.rating ? [{ id: `${d.id}-rating`, question: lang === 'id' ? 'Berapa nilainya?' : 'How would I rate it?', order: 2, type: 'rating' as const }] : [])
        ],
        order: i,
        archived: false
      }
    };
  });
}

/** Default money categories (M04 grid). Deterministic ids, like the journal ones. */
const MONEY: { id: string; icon: string; colour: string; kind: 'expense' | 'income'; en: string; id_: string }[] = [
  { id: 'fin-food', icon: 'utensils', colour: '#E0752F', kind: 'expense', en: 'Food', id_: 'Makanan' },
  { id: 'fin-transport', icon: 'car', colour: '#3F7FE0', kind: 'expense', en: 'Transport', id_: 'Transportasi' },
  { id: 'fin-bills', icon: 'zap', colour: '#C99A06', kind: 'expense', en: 'Bills', id_: 'Tagihan' },
  { id: 'fin-shopping', icon: 'shopping-bag', colour: '#E0527A', kind: 'expense', en: 'Shopping', id_: 'Belanja' },
  { id: 'fin-health', icon: 'heart-pulse', colour: '#2FA37A', kind: 'expense', en: 'Health', id_: 'Kesehatan' },
  { id: 'fin-fun', icon: 'sparkles', colour: '#8A63E0', kind: 'expense', en: 'Fun', id_: 'Hiburan' },
  { id: 'fin-salary', icon: 'banknote', colour: '#2FA37A', kind: 'income', en: 'Salary', id_: 'Gaji' },
  { id: 'fin-other-income', icon: 'circle-dollar-sign', colour: '#0E9AA7', kind: 'income', en: 'Other', id_: 'Lainnya' }
];

const INV_CATS = [
  { id: 'inv-food', en: 'Food', id_: 'Makanan', icon: 'apple' },
  { id: 'inv-drinks', en: 'Drinks', id_: 'Minuman', icon: 'milk' },
  { id: 'inv-toiletries', en: 'Toiletries', id_: 'Perlengkapan mandi', icon: 'droplets' },
  { id: 'inv-cleaning', en: 'Cleaning', id_: 'Kebersihan', icon: 'spray-can' },
  { id: 'inv-medicine', en: 'Medicine', id_: 'Obat', icon: 'pill' },
  { id: 'inv-clothes', en: 'Clothes', id_: 'Pakaian', icon: 'shirt' },
  { id: 'inv-electronics', en: 'Electronics', id_: 'Elektronik', icon: 'plug' },
  { id: 'inv-other', en: 'Other', id_: 'Lainnya', icon: 'package' }
];
const PLACES = [
  { id: 'loc-kitchen', en: 'Kitchen', id_: 'Dapur', icon: 'cooking-pot' },
  { id: 'loc-bathroom', en: 'Bathroom', id_: 'Kamar mandi', icon: 'bath' },
  { id: 'loc-bedroom', en: 'Bedroom', id_: 'Kamar tidur', icon: 'bed' },
  { id: 'loc-living', en: 'Living room', id_: 'Ruang tamu', icon: 'sofa' },
  { id: 'loc-storage', en: 'Storage', id_: 'Gudang', icon: 'warehouse' }
];
export function defaultInventoryCategories(lang: Lang): { id: string; data: InventoryCategory }[] {
  return INV_CATS.map((c) => ({ id: c.id, data: { name: lang === 'id' ? c.id_ : c.en, icon: c.icon, parentId: null } }));
}
export function defaultPlaces(lang: Lang): { id: string; data: Place }[] {
  return PLACES.map((c) => ({ id: c.id, data: { name: lang === 'id' ? c.id_ : c.en, icon: c.icon, parentId: null, qrLabelId: null, tags: [], links: [] } }));
}

export function defaultFinanceCategories(lang: Lang): { id: string; data: FinanceCategory }[] {
  return MONEY.map((c, i) => ({ id: c.id, data: { name: lang === 'id' ? c.id_ : c.en, icon: c.icon, colour: c.colour, kind: c.kind, monthlyBudget: null, order: i } }));
}
