# Interface localization

Use `const {t,locale,lang}=useLanguage()` in components. Use `t(ru,en)` for display copy only. English source strings trimmed at the edges are dictionary keys. Use explicit stable values for options and actions. Data stored in bilingual fields uses `lang` (ru or en). Use `locale` for display preferences and `intlLocale(locale)` for formatting. Never calculate amounts from formatted text.

French, German, Thai and Simplified Chinese dictionaries load one at a time. The initial dictionaries are machine translations with manual corrections. The Vite plugin maps plain JSX text to the same translation function. The static.json file contains English counterparts of Russian JSX labels. Unmatched copy falls back to its source. For dynamic sentences, translate complete templates and verify placeholders. Do not store customer content in these public dictionaries.

Administrator corrections in platformRegistries/ui_CODE apply to the same English phrase across screens. Clear a correction to restore bundled text. Adding a new supported language requires its bundle, locale metadata and editor option. Review financial, safety and legal terms with native speakers before rollout.

Generated offline using Argos packages en_fr 1.9, en_de 1.3, en_zh 1.9, en_th 1.9 and ru_en 1.9 from the [Argos model index](https://github.com/argosopentech/argospm-index). OPUS-MT by Jörg Tiedemann and Santhosh Thottingal, EAMT 2020 ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Russian-English package credits Aleksey Kutashov and OPUS. No weights are bundled.

User-requested local translation relies on browser Translator and optional LanguageDetector APIs. The browser may download language packs. Content is not posted to a translation server. No automatic translation or consent to send private data to third parties is implied.
