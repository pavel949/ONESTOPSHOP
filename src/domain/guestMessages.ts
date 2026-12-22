/** Only reminder preferences are public. No key codes or contacts in the listing. */
export interface GuestMessageSettings {
  beforeDays: 0 | 1 | 3;
  afterDeparture: boolean;
}

export const beforeText = {
  ru: 'Перед поездкой уточните у хозяина время заезда и как получить ключи.',
  en: 'Please confirm your arrival time and key collection details with your host.',
};
export const afterText = {
  ru: 'Спасибо, что остановились у нас. Если вы что-то забыли, напишите нам в поддержку.',
  en: 'Thank you for staying with us. If you left something behind, please contact support.',
};
