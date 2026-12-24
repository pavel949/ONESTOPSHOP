import { useEffect, useRef, useState } from 'react';
import { Globe, Send } from 'lucide-react';
import type { PhuketAiQuestion, VisaType } from '../types';
import { tripChecklist, tripQuestion } from '../domain/bundle';
import { useLanguage } from '../i18n';
import { authHeaders } from '../services/ledgerClient';
import { useTripBundle } from '../tripBundle';

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  sources?: { title: string; uri: string }[];
}

/** Questions about moving, answered by the AI helper. */
export function LifeAdvisor({ destinationId, destinationName, name, visaType, onChangeVisaType }: {
  destinationId: string;
  destinationName: string;
  name: string;
  visaType: VisaType;
  onChangeVisaType: (type: VisaType) => void;
}) {
  const { lang, t } = useLanguage();
  const { items, setDrawerOpen } = useTripBundle();
  const checklist = tripChecklist(items, destinationId, lang === 'ru');
  const question = tripQuestion(items, destinationId, lang === 'ru');
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>(() => [
    {
      id: 'init',
      sender: 'ai',
      text:
        lang === 'ru'
          ? `Здравствуйте${name ? `, ${name}` : ''}. Помогу разобраться с визами, жильём, выбором школы и открытием счёта. Перед подачей документов уточните требования в консульстве или миграционной службе.\n\nВыберите вопрос или задайте свой.`
          : `Hello${name ? ` ${name}` : ''}. I can help you work through visas, housing, schools and opening a bank account in ${destinationName}. Check the requirements with your consulate or immigration before you file.\n\nPick a question or ask your own.`,
    },
  ]);
  const [chatLoading, setChatLoading] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Scroll the conversation only. scrollIntoView moved the whole page to the chat on arrival.
    if (chatHistory.length < 2 && !chatLoading) return;
    const box = chatRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [chatHistory, chatLoading]);

  const quickQuestions: PhuketAiQuestion[] =
    lang === 'ru'
      ? [
          { question: `Как выбрать визу для переезда? Место назначения — ${destinationName}.`, category: 'visa' },
          { question: `Какие международные школы есть в выбранном регионе?`, category: 'school' },
          { question: 'На каких условиях иностранцы могут арендовать недвижимость на долгий срок?', category: 'property' },
          { question: `Какие документы нужны иностранцу для открытия счёта в местном банке?`, category: 'general' },
        ]
      : [
          { question: `What are the ${destinationName} visa requirements?`, category: 'visa' },
          { question: `Best international schools in ${destinationName}?`, category: 'school' },
          { question: 'How do foreign leasehold rules work?', category: 'property' },
          { question: `How do I open a local bank account in ${destinationName}?`, category: 'general' },
        ];

  const handleSendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || chatLoading) return;

    const userMessage: ChatMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: textToSend,
    };

    setChatHistory((prev) => [...prev, userMessage]);
    setChatInput('');
    setChatLoading(true);

    try {
      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({
          message: textToSend,
          visaType,
          destinationName,
          lang,
        }),
      });

      if (response.status === 401 || response.status === 429) {
        const reason =
          response.status === 401
            ? t('Войдите в аккаунт, чтобы задать вопрос консультанту.', 'Sign in to ask the advisor.')
            : t('Лимит вопросов на этот час исчерпан. Попробуйте позже.', 'Question limit reached for this hour. Try again later.');
        setChatHistory((prev) => [...prev, { id: `ai_${Date.now()}`, sender: 'ai', text: reason }]);
        return;
      }
      if (!response.ok) {
        throw new Error('Chat failed');
      }

      const data = await response.json();

      setChatHistory((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          sender: 'ai',
          text: data.text,
          sources: data.groundingSources,
        },
      ]);
    } catch (error) {
      console.error('LifeAdvisor operation failed');
      setChatHistory((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          sender: 'ai',
          text: t(
            'Сейчас не удалось получить ответ. Попробуйте позже или задайте вопрос специалисту в разделе «Услуги на месте».',
            'Unable to reach the relocation advisory service right now. Please try again.'
          ),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
        <div className="bg-white rounded-card border border-line flex flex-col min-h-[560px] max-h-[680px] overflow-hidden">
          <div className="bg-mist px-6 py-4 border-b border-line flex items-center justify-between gap-4">
            <div>
              <h3 className="text-subhead text-ink">
                {t(`ИИ-помощник по переезду · ${destinationName}`, `AI relocation helper · ${destinationName}`)}
              </h3>
              <p className="text-xs text-muted mt-0.5">
                {t(
                  'Ответы о визах, школах, банках и недвижимости. Важные сведения сверяйте с официальными источниками.',
                  'Answers about visas, schools, banks and property. Check anything important with official sources.'
                )}
              </p>
            </div>
            <span className="text-xs text-brand font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Globe className="w-3.5 h-3.5 text-gold" />
              <span>{t('Поиск по источникам', 'Answers with sources')}</span>
            </span>
          </div>

          <label className="flex flex-wrap items-center gap-2 border-b border-line px-6 py-3 text-sm">
            {t('Зачем Вы переезжаете?', 'What brings you here?')}
            <select value={visaType} onChange={(e) => onChangeVisaType(e.target.value as VisaType)} className="min-h-11 rounded-ctl border border-line bg-white px-3 text-base">
              <option value="nomad">{t('Удалённая работа', 'Remote work')}</option>
              <option value="family">{t('Семья с детьми', 'Family')}</option>
              <option value="retiree">{t('Переезд на пенсии', 'Retirement')}</option>
            </select>
          </label>

          <div ref={chatRef} role="region" tabIndex={0} aria-label={t("Переписка с помощником", "Advisor conversation")} className="flex-1 overflow-y-auto p-6 space-y-5 bg-white focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
            {chatHistory.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 max-w-[88%] ${msg.sender === 'user' ? 'ml-auto flex-row-reverse' : ''}`}
              >
                <div
                  className={`w-7 h-7 rounded-ctl shrink-0 flex items-center justify-center text-xs font-mono font-semibold ${
                    msg.sender === 'user'
                      ? 'bg-brand text-white'
                      : 'bg-wash text-ink border border-line'
                  }`}
                >
                  {msg.sender === 'user' ? t('Вы', 'You') : 'AI'}
                </div>

                <div className="space-y-2 min-w-0">
                  <div
                    className={`p-4 rounded-card text-sm leading-relaxed border ${
                      msg.sender === 'user'
                        ? 'bg-brand border-brand text-white'
                        : 'bg-mist border-line text-ink'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-1 text-xs text-muted">
                      <span>{t('Источники:', 'Sources:')}</span>
                      {msg.sources.map((src, idx) => (
                        <a
                          key={idx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-brand font-medium hover:underline truncate max-w-[200px]"
                          title={src.title}
                        >
                          {src.title}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {chatLoading && (
              <div className="flex gap-3 max-w-[80%]">
                <div className="w-7 h-7 rounded-ctl bg-wash text-ink border border-line flex items-center justify-center text-xs font-mono font-semibold">
                  AI
                </div>
                <div className="bg-mist border border-line px-4 py-3 rounded-card text-xs text-muted">
                  {t(
                    'Готовим ответ…',
                    'Checking immigration rules and local sources...'
                  )}
                </div>
              </div>
            )}

            {checklist.length > 0 && (
              <details className="rounded-card border p-3 text-sm">
                <summary className="cursor-pointer font-semibold">{t('Что проверить перед оформлением маршрута', 'Before booking your trip')}</summary>
                <ul className="mt-2 list-disc space-y-2 pl-5">
                  {checklist.map(line => <li key={line}>{line}</li>)}
                </ul>
                <p className="mt-2">{t('Это памятка. Даты и цены нужно проверить при оформлении.', 'This is a checklist. Verify availability and prices at checkout.')}</p>
              </details>
            )}
          </div>

          <div className="bg-mist px-5 py-3 border-t border-line flex gap-2 overflow-x-auto shrink-0">
            {question && <>
              <button type="button" className="rounded-ctl shrink-0 bg-brand text-white px-3 text-xs" disabled={chatLoading||!!chatInput} onClick={()=>setChatInput(question)}>{t('Подготовить вопрос по маршруту','Draft trip question')}</button>
              <button type="button" className="shrink-0 text-xs underline" onClick={()=>setDrawerOpen(true)}>{t('Проверить маршрут','Review trip')}</button>
            </>}
            {quickQuestions.map((qq, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(qq.question)}
                className="px-3 py-1.5 bg-white hover:bg-wash text-ink rounded-ctl border border-ink/[0.1] text-xs shrink-0 transition-colors cursor-pointer whitespace-nowrap font-medium"
              >
                {qq.question}
              </button>
            ))}
          </div>

          <div className="bg-white p-4 border-t border-line flex gap-2.5 shrink-0">
            <input
              type="text"
              placeholder={t(
                `Задайте вопрос о визах, жилье, школах или банках`,
                `Ask about ${destinationName} visas, schools, or TM30 filing...`
              )}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage(chatInput)}
              disabled={chatLoading}
              className="flex-1 px-4 py-2.5 border border-ink/[0.14] bg-mist text-ink placeholder-subtle rounded-ctl text-sm focus:border-brand transition-colors"
            />
            <button
              type="button"
              onClick={() => handleSendMessage(chatInput)}
              disabled={chatLoading || !chatInput.trim()}
              aria-label={t('Отправить', 'Send message')}
              className="px-4 py-2.5 bg-brand hover:bg-brand-hover disabled:bg-sand text-white disabled:text-subtle rounded-ctl transition-colors flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
  );
}
