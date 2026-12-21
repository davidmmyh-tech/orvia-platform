# Egyptian Arabic

Every Arabic text of the product is Egyptian Arabic, decided 2026-12-21: the product is for Egypt. Never formal Arabic (فصحى). The one exception is the legal pages (`packages/content/src/legal.ts`), which stay formal.

The voice is the English one: calm, clear, in control. It is how a good Egyptian app writes to its customers: everyday words, short sentences, no slang jokes, no street words, no exclamation marks, no "يا فندم". Write what the English means, the way an Egyptian would say it; do not swap words in a formal sentence. The reader is addressed as "إنت" in the masculine, as before.

| Not | Write |
| --- | --- |
| الآن | دلوقتي |
| لم يتم الحفظ، لم نتمكن من | ما اتحفظش، ما قدرناش |
| ليس، ليست، غير متاح | مش، مش متاح |
| لا يمكنك | مش هتقدر، ما ينفعش |
| يمكنك | تقدر |
| سوف، سـ (سنرسل) | هـ (هنبعت) |
| تريد | عايز |
| يجب، ينبغي | لازم |
| ماذا، لماذا، كيف، متى، أين، من (question) | إيه، ليه، إزاي، إمتى، فين، مين |
| هذا، هذه، هؤلاء | ده، دي، دول (after the noun: المتجر ده) |
| الذي، التي، الذين | اللي |
| لا يوجد، لا توجد | مفيش |
| لم … بعد | لسه ما … |
| أيضًا | كمان |
| فقط | بس |
| حتى الآن | لحد دلوقتي |
| قم بـ، تم + مصدر | the verb itself: احفظ، اتحفظ |
| حاول مرة أخرى | جرّب تاني |
| أضف، أزل، أرسل، ادفع | ضيف، شيل، ابعت، ادفع |
| خاص بك، لديك | بتاعك، عندك |
| عند، حين، عندما | لما |
| سيتم حذف | هيتحذف |
| انظر، شاهد | شوف |
| اثنان، ثلاثة أيام | اتنين، 3 أيام |

- Present habits take بـ: "بنراجع الطلبات"، not "نراجع".
- Labels and names of things stay the short nouns Egyptians already know from apps: الإعدادات، الطلبات، المنتجات، الفواتير، الخصومات، الباقة، المتجر، الحساب، الحملة، النطاق (الدومين on first mention is fine: "الدومين بتاعك"). One English term has one Arabic term everywhere.
- Buttons are short commands: احفظ، إلغاء، امسح، ضيف منتج، جرّب تاني.
- Keep every placeholder, `{count}` form, link, Latin name and number exactly as it was. Never add or lose meaning.
- Spelling: مش، ده، دي، دلوقتي، لسه، عشان، إيه، ليه، إزاي، فين، بتاع. Keep hamzas and ة/ه right; no Franco.
