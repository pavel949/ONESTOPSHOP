import {useTripBundle} from '../tripBundle';
import {tripChecklist,tripQuestion} from '../domain/bundle83';
import React, { useState, useRef, useEffect } from 'react';
import { authHeaders } from '../services/ledgerClient';
import {
  Send,
  CheckSquare,
  Square,
  Globe,
  Clock,
  Milestone,
  HelpCircle,
  Plus,
  ArrowRight,
} from 'lucide-react';
import { RelocationTask, VisaType, PhuketAiQuestion } from '../types';
import { useLanguage } from '../i18n';

interface RelocationHubProps {
  tasks: RelocationTask[];
  destinationId: string;
  destinationName: string;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onToggleTask: (task: RelocationTask) => Promise<void>;
  onAddTask: (input: {
    destinationId: string;
    title: string;
    category: RelocationTask['category'];
    dueDate: string;
    details: string;
  }) => Promise<void>;
  visaType: VisaType;
  onChangeVisaType: (type: VisaType) => void;
  userContext: { name: string; nationality: string; email: string };
  onOpenLegalServices?: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  sources?: { title: string; uri: string }[];
}

const CATEGORY_RU_LABELS: Record<RelocationTask['category'], string> = {
  visa: 'Визы и вид на жительство',
  housing: 'Жильё и регистрация',
  schools: 'Школы',
  banking: 'Банки и счета',
  healthcare: 'Медицина',
  arrival: 'Прилёт',
};

export default function RelocationHub({
  tasks,
  destinationId,
  destinationName,
  isAuthenticated,
  onRequireAuth,
  onToggleTask,
  onAddTask,
  visaType,
  onChangeVisaType,
  userContext,
  onOpenLegalServices,
}: RelocationHubProps) {
  const { lang, t } = useLanguage();
  const {items,setDrawerOpen}=useTripBundle();
  const checklist=tripChecklist(items,destinationId,lang==='ru');
  const question=tripQuestion(items,destinationId,lang==='ru');
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>(() => [
    {
      id: 'init',
      sender: 'ai',
      text:
        lang === 'ru'
          ? `Здравствуйте${userContext.name && userContext.name !== 'Guest' ? `, ${userContext.name}` : ''}. Вы выбрали направление «${destinationName}». Помогу разобраться с визами, жильём, выбором школы и открытием счёта. Перед подачей документов уточните требования в консульстве или миграционной службе.\n\nВыберите вопрос или задайте свой.`
          : `Hello ${userContext.name || 'there'}. I can help you plan your relocation to ${destinationName} with up-to-date visa rules, international school options, banking setup, and TM30 lease compliance.\n\nAsk about the Destination Thailand Visa (DTV), Retirement Non-O/OA pathways, or neighborhood recommendations.`,
    },
  ]);
  const [chatLoading, setChatLoading] = useState(false);
  const [activeTaskLoading, setActiveTaskLoading] = useState<string | null>(null);

  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCategory, setNewTaskCategory] = useState<RelocationTask['category']>('visa');
  const [addingTask, setAddingTask] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    chatEndRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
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

  const handleToggleChecklist = async (task: RelocationTask) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setActiveTaskLoading(task.id);
    try {
      await onToggleTask(task);
    } catch (err) {
      console.error('RelocationHub operation failed');
    } finally {
      setActiveTaskLoading(null);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!newTaskTitle.trim()) return;
    setAddingTask(true);
    try {
      await onAddTask({
        destinationId,
        title: newTaskTitle.trim(),
        category: newTaskCategory,
        dueDate: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
        details:
          lang === 'ru'
            ? `План переезда · ${destinationName}`
            : `Custom ${destinationName} relocation milestone added by ${userContext.name}.`,
      });
      setNewTaskTitle('');
      setShowAddTask(false);
    } catch (err) {
      console.error('RelocationHub operation failed');
    } finally {
      setAddingTask(false);
    }
  };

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
      console.error('RelocationHub operation failed');
      setChatHistory((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          sender: 'ai',
          text: t(
            'Сейчас не удалось получить ответ. Попробуйте позже или задайте вопрос специалисту в разделе «Услуги».',
            'Unable to reach the relocation advisory service right now. Please try again.'
          ),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const completedCount = tasks.filter((item) => item.status === 'completed').length;

  return (
    <div className="space-y-8 text-[#14171A]">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#14171A]/[0.08] pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A57A22]">
            {destinationName} · {t('Документы для переезда', 'Visas, Documents & Relocation')}
          </p>
          <h1 className="text-page text-[#14171A]">
            {t('Переезд и визы', 'Visas & relocation')}
          </h1>
          <p className="text-sm text-[#5E666E] leading-relaxed">
            {t(
              'Составьте план переезда, отмечайте выполненные задачи и задавайте вопросы о визах, жилье и школах.',
              'Track immigration milestones saved to your account and ask destination-specific questions.'
            )}
          </p>
        </div>
        <div className="text-left md:text-right">
          <span className="text-xs text-[#5E666E] block">
            {t('Выполнение плана', 'Checklist progress')}
          </span>
          <span className="font-display font-bold text-xl text-[#0F4C4C] tabular-nums">
            {completedCount} / {tasks.length} {t('выполнено', 'completed')}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#14171A]/[0.08] shadow-[0_2px_14px_rgba(20,23,26,0.04)] overflow-hidden flex flex-col justify-between">
          <div>
            <div className="p-6 space-y-4 border-b border-[#14171A]/[0.08] bg-[#FAF8F4]">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-[#A57A22] flex items-center gap-1.5">
                  <Milestone className="w-4 h-4" />
                  <span>{t('Цель переезда', 'Relocation track')}</span>
                </span>
                <span className="text-[#5E666E] font-medium">{destinationName}</span>
              </div>

              <div>
                <h3 className="text-card text-[#14171A]">
                  {t('Зачем вы переезжаете?', 'Select your pathway')}
                </h3>
                <p className="text-xs text-[#5E666E] mt-0.5">
                  {t(
                    'Выберите цель, чтобы увидеть рекомендации. Список ваших задач не изменится.',
                    'Choose a goal for tailored suggestions. Your saved tasks will stay in place.'
                  )}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-1 bg-[#F2EFE9] p-1 border border-[#14171A]/[0.08] rounded-xl">
                {[
                  { id: 'nomad' as const, ru: 'Удалённая работа', en: 'Digital Nomad' },
                  { id: 'family' as const, ru: 'Семья с детьми', en: 'Expat Family' },
                  { id: 'retiree' as const, ru: 'Переезд на пенсии', en: 'Retiree / LTR' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={visaType === item.id}
                    onClick={() => onChangeVisaType(item.id)}
                    className={`py-2 px-2 rounded-lg text-xs font-medium transition-colors break-words cursor-pointer ${
                      visaType === item.id
                        ? 'bg-[#0F4C4C] text-white font-semibold shadow-xs'
                        : 'text-[#5E666E] hover:text-[#14171A]'
                    }`}
                  >
                    {t(item.ru, item.en)}
                  </button>
                ))}
              </div>
              <ul aria-live="polite" className="list-disc pl-4 space-y-1.5 text-sm text-[#424950]">
                {(visaType === 'family'
                  ? [
                      t('Запросите список документов для зачисления детей в школу.', 'Ask your school for its enrolment checklist.'),
                      t('Уточните правила пребывания для каждого члена семьи.', 'Check stay requirements for each family member.'),
                    ]
                  : visaType === 'retiree'
                    ? [
                        t('Уточните требования к подтверждению пенсионного дохода.', 'Check the requirements for documenting pension income.'),
                        t('Сравните условия страхования и проверьте, в каких клиниках принимают нужные вам врачи.', 'Compare health plans and access to your specialists.'),
                      ]
                    : [
                        t('Уточните условия удалённой работы у работодателя и в консульстве.', 'Confirm remote work conditions with your employer and consulate.'),
                        t('Проверьте скорость интернета и условия аренды рабочего места.', 'Check broadband speeds and workspace rental terms.'),
                      ]
                ).map(step => <li key={step}>{step}</li>)}
              </ul>
            </div>

            <div className="p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-eyebrow text-[#5E666E]">
                  {t('План переезда', 'Recommended milestones')}
                </h4>
                <button
                  type="button"
                  onClick={() => (isAuthenticated ? setShowAddTask(!showAddTask) : onRequireAuth())}
                  className="text-xs font-semibold text-[#0F4C4C] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('Добавить шаг', 'Add step')}</span>
                </button>
              </div>

              {showAddTask && (
                <form
                  onSubmit={handleCreateTask}
                  className="bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded-xl p-3 space-y-2 text-xs"
                >
                  <input
                    type="text"
                    required
                    maxLength={200}
                    placeholder={t(
                      'Например, открыть счёт в банке',
                      'New milestone (e.g. Open Bangkok Bank account)'
                    )}
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#14171A]/[0.12] rounded-lg text-[#14171A] outline-none focus:border-[#0F4C4C]"
                  />
                  <div className="flex gap-2">
                    <select
                      value={newTaskCategory}
                      onChange={(e) =>
                        setNewTaskCategory(e.target.value as RelocationTask['category'])
                      }
                      className="flex-1 px-2.5 py-1.5 bg-white border border-[#14171A]/[0.12] rounded-lg text-[#14171A] outline-none"
                    >
                      <option value="visa">{t('Визы и вид на жительство', 'Visa')}</option>
                      <option value="housing">{t('Жильё и регистрация', 'Housing')}</option>
                      <option value="schools">{t('Школы и детские сады', 'Schools')}</option>
                      <option value="banking">{t('Банки и счета', 'Banking')}</option>
                      <option value="healthcare">{t('Медицина', 'Healthcare')}</option>
                      <option value="arrival">{t('Прилёт', 'Arrival')}</option>
                    </select>
                    <button
                      type="submit"
                      disabled={addingTask}
                      className="px-4 py-1.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold rounded-lg cursor-pointer"
                    >
                      {addingTask ? t('Сохраняем…', 'Saving...') : t('Сохранить', 'Save')}
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {tasks.map((task) => {
                  const isCompleted = task.status === 'completed';
                  const isLoading = activeTaskLoading === task.id;
                  return (
                    <div
                      key={task.id}
                      className={`p-3.5 rounded-xl border text-left transition-colors flex items-start gap-3 ${
                        isCompleted
                          ? 'bg-[#FAF8F4] border-[#14171A]/[0.06] text-[#8A929A]'
                          : 'bg-white border-[#14171A]/[0.1] text-[#14171A] hover:border-[#0F4C4C]/35'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleChecklist(task)}
                        disabled={isLoading}
                        aria-label={`Toggle ${task.title}`}
                        className="shrink-0 mt-0.5 text-[#8A929A] hover:text-[#0F4C4C] transition-colors cursor-pointer"
                      >
                        {isLoading ? (
                          <Clock className="w-4 h-4 animate-spin text-[#5E666E]" />
                        ) : isCompleted ? (
                          <CheckSquare className="w-4 h-4 text-[#157F56]" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <div className="space-y-1 min-w-0">
                        <span
                          className={`text-sm font-medium block leading-snug ${
                            isCompleted ? 'line-through text-[#8A929A]' : 'text-[#14171A]'
                          }`}
                        >
                          {task.title}
                        </span>
                        <p className="text-xs text-[#5E666E] leading-relaxed">{task.details}</p>
                        <div className="flex items-center gap-2 pt-1 text-[11px] text-[#5E666E]">
                          <span className="font-semibold text-[#A57A22]">
                            {lang === 'ru' ? CATEGORY_RU_LABELS[task.category] || task.category : task.category}
                          </span>
                          {task.dueDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {t('Срок:', 'Due')} {task.dueDate}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="p-5 border-t border-[#14171A]/[0.08] bg-[#FAF8F4]">
            <div className="flex items-start gap-3 text-xs">
              <HelpCircle className="w-4 h-4 text-[#A57A22] shrink-0 mt-0.5" />
              <div className="space-y-2">
                <span className="font-semibold text-[#14171A] block">
                  {t('Нужна помощь юриста или визового агента?', 'Need legal or immigration filing help?')}
                </span>
                <p className="text-[#5E666E] leading-relaxed">
                  {t(
                    'В разделе «Услуги» можно оставить заявку на консультацию по визам или недвижимости. До заказа уточните стоимость и условия.',
                    'Book vetted visa agents and real-estate attorneys directly inside Services with Payment Protection.'
                  )}
                </p>
                {onOpenLegalServices && (
                  <button
                    type="button"
                    onClick={onOpenLegalServices}
                    className="inline-flex items-center gap-1 font-semibold text-[#0F4C4C] hover:underline cursor-pointer"
                  >
                    <span>{t('Услуги по визам и юридическая помощь', 'Open Legal & Visa Services')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#14171A]/[0.08] shadow-[0_2px_14px_rgba(20,23,26,0.04)] flex flex-col min-h-[560px] max-h-[680px] overflow-hidden">
          <div className="bg-[#FAF8F4] px-6 py-4 border-b border-[#14171A]/[0.08] flex items-center justify-between gap-4">
            <div>
              <h3 className="text-subhead text-[#14171A]">
                {t(`ИИ-помощник по переезду · ${destinationName}`, `${destinationName} Relocation Advisor`)}
              </h3>
              <p className="text-xs text-[#5E666E] mt-0.5">
                {t(
                  'Ответы о визах, школах, банках и недвижимости. Важные сведения сверяйте с официальными источниками.',
                  'Grounded immigration, school, and property regulations'
                )}
              </p>
            </div>
            <span className="text-xs text-[#0F4C4C] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Globe className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>{t('Поиск по источникам', 'Search grounded')}</span>
            </span>
          </div>

          <div role="region" tabIndex={0} aria-label={t("Переписка с помощником", "Advisor conversation")} className="flex-1 overflow-y-auto p-6 space-y-5 bg-white focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-800">
            {chatHistory.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 max-w-[88%] ${msg.sender === 'user' ? 'ml-auto flex-row-reverse' : ''}`}
              >
                <div
                  className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-[11px] font-mono font-semibold ${
                    msg.sender === 'user'
                      ? 'bg-[#0F4C4C] text-white'
                      : 'bg-[#F2EFE9] text-[#14171A] border border-[#14171A]/[0.08]'
                  }`}
                >
                  {msg.sender === 'user' ? t('Вы', 'You') : 'AI'}
                </div>

                <div className="space-y-2 min-w-0">
                  <div
                    className={`p-4 rounded-2xl text-sm leading-relaxed border ${
                      msg.sender === 'user'
                        ? 'bg-[#0F4C4C] border-[#0F4C4C] text-white'
                        : 'bg-[#FAF8F4] border-[#14171A]/[0.08] text-[#14171A]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-1 text-xs text-[#5E666E]">
                      <span>{t('Источники:', 'Sources:')}</span>
                      {msg.sources.map((src, idx) => (
                        <a
                          key={idx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#0F4C4C] font-medium hover:underline truncate max-w-[200px]"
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
                <div className="w-7 h-7 rounded-lg bg-[#F2EFE9] text-[#14171A] border border-[#14171A]/[0.08] flex items-center justify-center text-[11px] font-mono font-semibold">
                  AI
                </div>
                <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] px-4 py-3 rounded-2xl text-xs text-[#5E666E]">
                  {t(
                    'Готовим ответ…',
                    'Checking immigration rules and local sources...'
                  )}
                </div>
              </div>
            )}

            {checklist.length > 0 && (
              <details className="rounded-xl border p-3 text-sm">
                <summary className="cursor-pointer font-semibold">{t('Что проверить перед оформлением маршрута', 'Before booking your trip')}</summary>
                <ul className="mt-2 list-disc space-y-2 pl-5">
                  {checklist.map(line => <li key={line}>{line}</li>)}
                </ul>
                <p className="mt-2">{t('Это памятка. Даты и цены нужно проверить при оформлении.', 'This is a checklist. Verify availability and prices at checkout.')}</p>
              </details>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="bg-[#FAF8F4] px-5 py-3 border-t border-[#14171A]/[0.08] flex gap-2 overflow-x-auto shrink-0">
            {question && <>
              <button type="button" className="rounded-lg shrink-0 bg-teal-900 text-white px-3 text-xs" disabled={chatLoading||!!chatInput} onClick={()=>setChatInput(question)}>{t('Подготовить вопрос по маршруту','Draft trip question')}</button>
              <button type="button" className="shrink-0 text-xs underline" onClick={()=>setDrawerOpen(true)}>{t('Проверить маршрут','Review trip')}</button>
            </>}
            {quickQuestions.map((qq, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(qq.question)}
                className="px-3 py-1.5 bg-white hover:bg-[#F2EFE9] text-[#14171A] rounded-lg border border-[#14171A]/[0.1] text-xs shrink-0 transition-colors cursor-pointer whitespace-nowrap font-medium"
              >
                {qq.question}
              </button>
            ))}
          </div>

          <div className="bg-white p-4 border-t border-[#14171A]/[0.08] flex gap-2.5 shrink-0">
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
              className="flex-1 px-4 py-2.5 border border-[#14171A]/[0.14] bg-[#FAF8F4] text-[#14171A] placeholder-[#8A929A] rounded-xl text-sm focus:outline-none focus:border-[#0F4C4C] transition-colors"
            />
            <button
              type="button"
              onClick={() => handleSendMessage(chatInput)}
              disabled={chatLoading || !chatInput.trim()}
              aria-label={t('Отправить', 'Send message')}
              className="px-4 py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] disabled:bg-[#E7E2D8] text-white disabled:text-[#8A929A] rounded-xl transition-colors flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
