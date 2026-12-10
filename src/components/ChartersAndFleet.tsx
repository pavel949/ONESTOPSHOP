import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Anchor,
  CarFront,
  Calendar,
  ShieldCheck,
  Users,
  Plus,
  X,
  Check,
  MapPin,
} from 'lucide-react';
import { CharterListing } from '../types';
import PropertyMedia from './PropertyMedia';
import { useCurrency } from '../currency';
import { useLanguage } from '../i18n';
import CurrencyConverterWidget, { InstantPriceConverter } from './CurrencyConverterWidget';

interface ChartersAndFleetProps {
  charters: CharterListing[];
  destinationId: string;
  destinationName: string;
  isAuthenticated: boolean;
  isAdmin: boolean;
  onRequireAuth: () => void;
  onBookCharter: (params: {
    charter: CharterListing;
    durationDays: number;
    startDate: string;
    notes?: string;
  }) => Promise<void>;
  onCreateCharter: (input: {
    destinationId: string;
    title: string;
    category: 'yacht' | 'car';
    area: string;
    pricePerDay: number;
    pricePerWeek: number;
    capacity: number;
    specs: string;
    description: string;
  }) => Promise<void>;
  bookingLoading: string | null;
}

export default function ChartersAndFleet({
  charters,
  destinationId,
  destinationName,
  isAuthenticated,
  isAdmin,
  onRequireAuth,
  onBookCharter,
  onCreateCharter,
  bookingLoading,
}: ChartersAndFleetProps) {
  const { currency, formatPrice } = useCurrency();
  const { t } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'yacht' | 'car'>('all');
  const [selectedCharter, setSelectedCharter] = useState<CharterListing | null>(null);
  const [durationDays, setDurationDays] = useState(3);
  const [startDate, setStartDate] = useState(
    new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0]
  );
  const [notes, setNotes] = useState('');
  const [bookSuccess, setBookSuccess] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createMsg, setCreateMsg] = useState<string | null>(null);
  const [newForm, setNewForm] = useState({
    title: '',
    category: 'yacht' as 'yacht' | 'car',
    area: '',
    pricePerDay: 2800,
    pricePerWeek: 16500,
    capacity: 12,
    specs: '',
    description: '',
  });

  const scopedCharters = useMemo(
    () => charters.filter((c) => c.destinationId === destinationId),
    [charters, destinationId]
  );

  const filtered = useMemo(
    () =>
      scopedCharters.filter(
        (c) => selectedCategory === 'all' || c.category === selectedCategory
      ),
    [scopedCharters, selectedCategory]
  );

  const calculateEstimate = (c: CharterListing, days: number) => {
    if (days >= 7) {
      return Math.round((c.pricePerWeek / 7) * days);
    }
    return Math.round(c.pricePerDay * days);
  };

  const handleOpenBook = (c: CharterListing) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setSelectedCharter(c);
    setDurationDays(c.category === 'yacht' ? 1 : 3);
    setNotes('');
    setBookSuccess(false);
  };

  const handleConfirmBook = async () => {
    if (!selectedCharter) return;
    await onBookCharter({
      charter: selectedCharter,
      durationDays,
      startDate,
      notes,
    });
    setBookSuccess(true);
    setTimeout(() => {
      setSelectedCharter(null);
      setBookSuccess(false);
    }, 2000);
  };

  const handleOpenCreate = () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setCreateMsg(null);
    setShowCreateModal(true);
  };

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.title.trim() || !newForm.area.trim() || !newForm.description.trim()) {
      return;
    }
    setCreating(true);
    try {
      await onCreateCharter({
        destinationId,
        title: newForm.title.trim(),
        category: newForm.category,
        area: newForm.area.trim(),
        pricePerDay: Number(newForm.pricePerDay) || 200,
        pricePerWeek: Number(newForm.pricePerWeek) || 1200,
        capacity: Number(newForm.capacity) || 4,
        specs: newForm.specs.trim() || 'Insured · Vetted Operator',
        description: newForm.description.trim(),
      });
      setCreateMsg(
        isAdmin
          ? t('Судно/авто опубликовано в каталоге.', 'Charter asset published live.')
          : t('Заявка отправлена на модерацию.', 'Asset submitted for verification.')
      );
      setNewForm({
        title: '',
        category: 'yacht',
        area: '',
        pricePerDay: 2800,
        pricePerWeek: 16500,
        capacity: 12,
        specs: '',
        description: '',
      });
      setTimeout(() => {
        setShowCreateModal(false);
        setCreateMsg(null);
      }, 1700);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/[0.08] pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-[#E5B84B]">
            {destinationName} · High-Ticket Mobility &amp; Marine Charters
          </p>
          <h2 className="font-display font-bold text-3xl tracking-tight text-[#F4F4F0]">
            Private Yachts &amp; Luxury Vehicles
          </h2>
          <p className="text-sm text-[#A1A6B0] leading-relaxed">
            Book crewed motor yachts, catamarans, and insured executive vehicles delivered directly to your villa or marina in {destinationName} with escrow protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <CurrencyConverterWidget compact />
          <div className="inline-flex gap-1 bg-[#141619] p-1 rounded-lg border border-white/[0.08]">
            {[
              { id: 'all' as const, label: t('Весь флот', 'All Fleet') },
              { id: 'yacht' as const, label: t('Частные яхты', 'Private Yachts') },
              { id: 'car' as const, label: t('Премиум авто', 'Luxury Cars') },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === tab.id
                    ? 'bg-[#23272F] text-[#F4F4F0]'
                    : 'text-[#9CA3AF] hover:text-[#F4F4F0]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2 border border-white/[0.14] hover:border-[#E5B84B] text-[#F4F4F0] hover:text-[#E5B84B] rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('Добавить яхту / авто', 'List Yacht / Vehicle')}</span>
          </button>
        </div>
      </div>

      {/* Fleet Grid */}
      {filtered.length === 0 ? (
        <div className="bg-[#141619] border border-dashed border-white/[0.12] rounded-xl p-12 text-center space-y-2">
          <p className="text-sm text-[#F4F4F0] font-medium">
            No fleet listings in this category for {destinationName} yet.
          </p>
          <p className="text-xs text-[#9CA3AF]">
            Add a verified yacht or luxury car listing to start accepting escrow reservations.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="bg-[#141619] border border-white/[0.08] rounded-xl overflow-visible flex flex-col justify-between hover:border-white/[0.22] transition-colors group"
            >
              <div>
                <div className="aspect-[4/3] relative overflow-hidden bg-[#101215] rounded-t-xl">
                  <PropertyMedia
                    id={item.id}
                    title={item.title}
                    area={item.area}
                    destinationId={item.destinationId}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-white/90">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      {item.category === 'yacht' ? (
                        <Anchor className="w-3.5 h-3.5 text-[#E5B84B]" />
                      ) : (
                        <CarFront className="w-3.5 h-3.5 text-[#E5B84B]" />
                      )}
                      <span>{item.category === 'yacht' ? 'Yacht Charter' : 'Luxury Vehicle'}</span>
                    </span>
                    <span className="font-mono tabular-nums inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {item.capacity}
                    </span>
                  </div>
                </div>

                <div className="p-6 space-y-3">
                  <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
                    <MapPin className="w-3.5 h-3.5 text-[#E5B84B]" />
                    <span>{item.area}</span>
                    {item.approvalStatus !== 'approved' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-400 capitalize">{item.approvalStatus}</span>
                      </>
                    )}
                  </div>

                  <h3 className="font-display font-semibold text-lg text-[#F4F4F0] leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-xs text-[#E5B84B] font-medium">{item.specs}</p>
                  <p className="text-sm text-[#9CA3AF] leading-relaxed line-clamp-2">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="px-6 pb-6 pt-4 border-t border-white/[0.06] flex items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] text-[#9CA3AF] block mb-0.5">
                    {t('Дневной чартер', 'Daily charter rate')}
                  </span>
                  <InstantPriceConverter
                    usdAmount={item.pricePerDay}
                    suffix={t('/ день', '/ day')}
                    compact
                    priceClassName="font-display font-bold text-lg text-[#F4F4F0] font-mono tabular-nums"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenBook(item)}
                  className="px-4 py-2.5 bg-[#E5B84B] hover:bg-[#EFC866] text-[#0B0C0E] font-semibold text-xs rounded-md transition-colors shrink-0 cursor-pointer"
                >
                  {t('Забронировать', 'Reserve')}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Local Maritime & Fleet Rules (GEO Trust Block) */}
      <section className="bg-[#141619] border border-white/[0.08] rounded-xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
        <div className="space-y-1.5">
          <h4 className="font-display font-semibold text-sm text-[#F4F4F0]">
            Maritime Licensing &amp; Crew Compliance
          </h4>
          <p className="text-[#9CA3AF] leading-relaxed">
            Every yacht charter in {destinationName} includes Thai/Indonesian Marine Department commercial registration, licensed captain, passenger liability insurance, and fuel transparency.
          </p>
        </div>
        <div className="space-y-1.5">
          <h4 className="font-display font-semibold text-sm text-[#F4F4F0]">
            First-Class Expat Auto Insurance
          </h4>
          <p className="text-[#9CA3AF] leading-relaxed">
            Luxury SUVs and MPVs carry full Type-1 commercial rental coverage, accept International Driving Permits (IDP), and include airport or villa delivery.
          </p>
        </div>
        <div className="space-y-1.5">
          <h4 className="font-display font-semibold text-sm text-[#F4F4F0]">
            {t('Защита оплаты и погодная гарантия', 'Payment Protection & Weather Guarantee')}
          </h4>
          <p className="text-[#9CA3AF] leading-relaxed">
            {t(
              'Средства защищены на весь срок чартера с гарантией переноса или возврата при штормовом предупреждении.',
              'Charter payments are protected against marine weather cancellations or unfulfilled handoffs.'
            )}
          </p>
        </div>
      </section>

      {/* Booking Modal */}
      <AnimatePresence>
        {selectedCharter && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <div className="bg-[#141619] border border-white/[0.12] rounded-xl max-w-md w-full p-6 space-y-5">
              <div className="flex justify-between items-start gap-4">
                <div>
                  <span className="text-xs font-medium text-[#E5B84B] block">
                    {t('Бронирование с защитой оплаты', 'Protected Charter Reservation')}
                  </span>
                  <h3 className="font-display font-bold text-lg text-[#F4F4F0]">
                    {selectedCharter.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCharter(null)}
                  className="text-[#9CA3AF] hover:text-[#F4F4F0] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {bookSuccess ? (
                <div className="py-8 text-center space-y-2">
                  <div className="w-10 h-10 bg-emerald-500/15 text-emerald-400 rounded-full flex items-center justify-center mx-auto">
                    <Check className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-[#F4F4F0]">
                    {t('Чартер успешно забронирован', 'Charter Reservation Confirmed')}
                  </p>
                  <p className="text-xs text-[#9CA3AF]">
                    {t(
                      'Статус заявки и детали подачи доступны в вашем личном кабинете.',
                      'Track your itinerary and booking status anytime in My Hub.'
                    )}
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="text-[#9CA3AF] block mb-1">Start date</label>
                      <div className="relative">
                        <Calendar className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-2.5" />
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md pl-9 pr-3 py-2 font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[#9CA3AF] block mb-1">Duration (days)</label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={durationDays}
                        onChange={(e) => setDurationDays(Math.max(1, Number(e.target.value)))}
                        className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md px-3 py-2 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[#9CA3AF] block mb-1">
                        Delivery location, route, or chauffeur request
                      </label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="e.g. Deliver to Bangtao villa by 09:00 or Phi Phi sunrise itinerary"
                        className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <CurrencyConverterWidget
                    compact
                    showRateHint
                    usdReferenceAmount={calculateEstimate(selectedCharter, durationDays)}
                  />

                  <div className="bg-[#0B0C0E] p-4 rounded-lg border border-white/[0.06] space-y-1.5 text-xs">
                    <div className="flex justify-between text-[#9CA3AF]">
                      <span>
                        {durationDays >= 7
                          ? t('Тариф (недельная скидка)', 'Rate (Weekly discounted)')
                          : t('Тариф (посуточный)', 'Rate (Daily)')}
                      </span>
                      <span className="font-mono text-[#F4F4F0] tabular-nums">
                        {formatPrice(calculateEstimate(selectedCharter, durationDays))} {currency}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] pt-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        {t(
                          'Включена координация команды на острове и защита оплаты',
                          'On-island coordination & Payment Protection included'
                        )}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={bookingLoading === selectedCharter.id}
                    onClick={handleConfirmBook}
                    className="w-full py-2.5 bg-[#E5B84B] hover:bg-[#EFC866] text-[#0B0C0E] font-semibold text-xs rounded-md transition-colors cursor-pointer"
                  >
                    {bookingLoading === selectedCharter.id
                      ? t('Подтверждаем бронь...', 'Confirming booking...')
                      : `${t('Подтвердить бронь', 'Confirm Booking')} · ${formatPrice(
                          calculateEstimate(selectedCharter, durationDays)
                        )}`}
                  </button>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Create Yacht / Vehicle Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <form
              onSubmit={handleSubmitNew}
              className="bg-[#141619] border border-white/[0.12] rounded-xl max-w-lg w-full p-6 space-y-4"
            >
              <div className="flex justify-between items-center">
                <h3 className="font-display font-bold text-lg text-[#F4F4F0]">
                  List Yacht or Luxury Vehicle in {destinationName}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="text-[#9CA3AF] hover:text-[#F4F4F0] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {createMsg && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-xs text-emerald-400">
                  {createMsg}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-[#9CA3AF] block mb-1">Asset type</label>
                  <select
                    value={newForm.category}
                    onChange={(e) =>
                      setNewForm({ ...newForm, category: e.target.value as 'yacht' | 'car' })
                    }
                    className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md p-2"
                  >
                    <option value="yacht">Private Yacht / Catamaran</option>
                    <option value="car">Luxury SUV / Van / EV</option>
                  </select>
                </div>
                <div>
                  <label className="text-[#9CA3AF] block mb-1">Marina or pickup area</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ao Po Marina / Bangtao"
                    value={newForm.area}
                    onChange={(e) => setNewForm({ ...newForm, area: e.target.value })}
                    className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md p-2"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="text-[#9CA3AF] block mb-1">Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Princess 64 Motor Yacht or Porsche Cayenne E-Hybrid"
                  value={newForm.title}
                  onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
                  className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md p-2"
                />
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="text-[#9CA3AF] block mb-1">Day rate ($)</label>
                  <input
                    type="number"
                    required
                    value={newForm.pricePerDay}
                    onChange={(e) => setNewForm({ ...newForm, pricePerDay: Number(e.target.value) })}
                    className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md p-2 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[#9CA3AF] block mb-1">Week rate ($)</label>
                  <input
                    type="number"
                    required
                    value={newForm.pricePerWeek}
                    onChange={(e) => setNewForm({ ...newForm, pricePerWeek: Number(e.target.value) })}
                    className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md p-2 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[#9CA3AF] block mb-1">Capacity (pax)</label>
                  <input
                    type="number"
                    required
                    value={newForm.capacity}
                    onChange={(e) => setNewForm({ ...newForm, capacity: Number(e.target.value) })}
                    className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md p-2 font-mono"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="text-[#9CA3AF] block mb-1">Key specs</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 64 ft · 3 Crew · Full Marine Insurance"
                  value={newForm.specs}
                  onChange={(e) => setNewForm({ ...newForm, specs: e.target.value })}
                  className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md p-2"
                />
              </div>

              <div className="text-xs">
                <label className="text-[#9CA3AF] block mb-1">Description</label>
                <textarea
                  rows={2}
                  required
                  value={newForm.description}
                  onChange={(e) => setNewForm({ ...newForm, description: e.target.value })}
                  className="w-full bg-[#0B0C0E] text-[#F4F4F0] border border-white/[0.1] rounded-md p-2"
                />
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full py-2.5 bg-[#E5B84B] hover:bg-[#EFC866] text-[#0B0C0E] font-semibold text-xs rounded-md transition-colors cursor-pointer"
              >
                {creating
                  ? t('Публикуем...', 'Publishing...')
                  : t('Опубликовать в каталоге', 'Publish Listing')}
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
