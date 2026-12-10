import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  MapPin,
  Building2,
  Check,
  CreditCard,
  X,
  Eye,
  Calendar,
  ArrowRight,
  ShieldCheck,
  Plus,
} from 'lucide-react';
import { StayListing } from '../types';
import { DESTINATION_HERO_MEDIA } from '../assets/media';
import PropertyMedia from './PropertyMedia';

interface StayAndLiveProps {
  stays: StayListing[];
  destinationId: string;
  destinationName: string;
  isAuthenticated: boolean;
  isAdmin: boolean;
  onRequireAuth: () => void;
  onBookStay: (params: {
    stay: StayListing;
    durationMonths: number;
    checkInDate: string;
    notes?: string;
  }) => Promise<void>;
  onCreateStay: (input: {
    destinationId: string;
    title: string;
    type: StayListing['type'];
    area: string;
    pricePerNight: number;
    pricePerMonth: number;
    occupancyRate: number;
    adr: number;
    amenities: string[];
    description: string;
  }) => Promise<void>;
  bookingLoading: string | null;
  onOpenQuiz: () => void;
}

export default function StayAndLive({
  stays,
  destinationId,
  destinationName,
  isAuthenticated,
  isAdmin,
  onRequireAuth,
  onBookStay,
  onCreateStay,
  bookingLoading,
  onOpenQuiz,
}: StayAndLiveProps) {
  const [selectedArea, setSelectedArea] = useState<string>('All');
  const [selectedType, setSelectedType] = useState<'All' | 'villa' | 'condo' | 'serviced_apartment'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTourStay, setActiveTourStay] = useState<StayListing | null>(null);
  const [activeBookingStay, setActiveBookingStay] = useState<StayListing | null>(null);
  const [durationMonths, setDurationMonths] = useState(3);
  const [checkInDate, setCheckInDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]
  );
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSuccessMsg, setBookingSuccessMsg] = useState(false);

  // Real listing submission modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingStay, setCreatingStay] = useState(false);
  const [createSuccessMsg, setCreateSuccessMsg] = useState<string | null>(null);
  const [newStayForm, setNewStayForm] = useState({
    title: '',
    type: 'villa' as StayListing['type'],
    area: '',
    pricePerNight: 220,
    pricePerMonth: 4200,
    occupancyRate: 80,
    adr: 200,
    amenitiesText: 'Private Pool, Fiber Wi-Fi, Workspace, 24/7 Security',
    description: '',
  });

  const areaOptions = useMemo(() => {
    const uniqueAreas = Array.from(new Set(stays.map((s) => s.area)));
    return ['All', ...uniqueAreas];
  }, [stays]);

  const effectiveSelectedArea = areaOptions.includes(selectedArea) ? selectedArea : 'All';

  const filteredStays = stays.filter((stay) => {
    const matchesArea = effectiveSelectedArea === 'All' || stay.area === effectiveSelectedArea;
    const matchesType = selectedType === 'All' || stay.type === selectedType;
    const matchesSearch =
      stay.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      stay.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      stay.area.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesArea && matchesType && matchesSearch;
  });

  const featuredStay = stays[0];
  const heroImage = DESTINATION_HERO_MEDIA[destinationId] || DESTINATION_HERO_MEDIA.phuket;

  const handleOpenBookModal = (stay: StayListing) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setActiveBookingStay(stay);
    setBookingNotes('');
    setBookingSuccessMsg(false);
  };

  const handleOpenCreateModal = () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setCreateSuccessMsg(null);
    setShowCreateModal(true);
  };

  const handleConfirmBooking = async () => {
    if (!activeBookingStay) return;
    try {
      await onBookStay({
        stay: activeBookingStay,
        durationMonths,
        checkInDate,
        notes: bookingNotes,
      });
      setBookingSuccessMsg(true);
      setTimeout(() => {
        setActiveBookingStay(null);
        setBookingSuccessMsg(false);
      }, 2200);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmitNewStay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStayForm.title.trim() || !newStayForm.area.trim() || !newStayForm.description.trim()) {
      return;
    }
    setCreatingStay(true);
    try {
      const amenities = newStayForm.amenitiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await onCreateStay({
        destinationId,
        title: newStayForm.title.trim(),
        type: newStayForm.type,
        area: newStayForm.area.trim(),
        pricePerNight: Number(newStayForm.pricePerNight) || 0,
        pricePerMonth: Number(newStayForm.pricePerMonth) || 1000,
        occupancyRate: Number(newStayForm.occupancyRate) || 75,
        adr: Number(newStayForm.adr) || 150,
        amenities: amenities.length ? amenities : ['Fiber Wi-Fi'],
        description: newStayForm.description.trim(),
      });
      setCreateSuccessMsg(
        isAdmin
          ? 'Residence published live to the Firestore catalog.'
          : 'Residence submitted for Admin approval in the Operations Queue.'
      );
      setNewStayForm({
        title: '',
        type: 'villa',
        area: '',
        pricePerNight: 220,
        pricePerMonth: 4200,
        occupancyRate: 80,
        adr: 200,
        amenitiesText: 'Private Pool, Fiber Wi-Fi, Workspace, 24/7 Security',
        description: '',
      });
      setTimeout(() => {
        setShowCreateModal(false);
        setCreateSuccessMsg(null);
      }, 1800);
    } catch (err) {
      console.error(err);
    } finally {
      setCreatingStay(false);
    }
  };

  const formatTypeLabel = (type: StayListing['type']) => {
    if (type === 'serviced_apartment') return 'Serviced Apartment';
    if (type === 'condo') return 'Condominium';
    return 'Private Villa';
  };

  const scrollToInventory = () => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .getElementById('residence-inventory')
      ?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  return (
    <div className="space-y-12">
      {/* MAIN OFFER HERO SPLIT */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 bg-[#141619] border border-white/[0.08] rounded-xl p-8 md:p-10 flex flex-col justify-between gap-8">
          <div className="space-y-5">
            <p className="text-xs font-medium text-[#E5B84B] tracking-wide">
              {destinationName} · Vetted Residences &amp; Relocation
            </p>

            <h1 className="font-display font-bold text-[clamp(2.15rem,3.4vw,3.15rem)] leading-[1.08] tracking-tight text-[#F4F4F0]">
              Your complete base abroad, from first stay to title deed.
            </h1>

            <p className="text-base text-[#A1A6B0] leading-relaxed max-w-xl">
              Lease verified villas and condominiums in {destinationName} with automated TM30 registration,
              escrow-protected deposits, and seamless handoff to local visa counsel and property management.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={onOpenQuiz}
                className="px-6 py-3 bg-[#E5B84B] hover:bg-[#EFC866] active:translate-y-px text-[#0B0C0E] font-semibold text-sm rounded-md transition-all inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Build Your Relocation Plan</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={scrollToInventory}
                className="px-5 py-3 border border-white/[0.14] hover:border-white/30 hover:bg-white/[0.04] text-[#F4F4F0] font-medium text-sm rounded-md transition-colors cursor-pointer"
              >
                Browse Residences
              </button>
            </div>
          </div>

          <div className="pt-6 border-t border-white/[0.08] grid grid-cols-3 gap-6">
            <div>
              <span className="block font-display font-bold text-xl text-[#F4F4F0] tabular-nums">100%</span>
              <span className="text-xs text-[#9CA3AF]">Escrow-protected leases</span>
            </div>
            <div>
              <span className="block font-display font-bold text-xl text-[#F4F4F0] tabular-nums">48h</span>
              <span className="text-xs text-[#9CA3AF]">TM30 address filing</span>
            </div>
            <div>
              <span className="block font-display font-bold text-xl text-[#E5B84B] tabular-nums">15%</span>
              <span className="text-xs text-[#9CA3AF]">Flat intermediary fee</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-white/[0.08] min-h-[340px] lg:min-h-full bg-[#141619] group">
          <img
            src={heroImage}
            alt={`Featured residence in ${destinationName}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover lg:absolute lg:inset-0 transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0C0E]/90 via-[#0B0C0E]/25 to-transparent" />

          {featuredStay && (
            <div className="relative lg:absolute lg:inset-x-0 lg:bottom-0 p-6 md:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4 h-full lg:h-auto justify-end">
              <div className="space-y-1">
                <span className="text-xs text-[#E5B84B] font-medium">
                  Featured in {featuredStay.area}
                </span>
                <h2 className="font-display font-semibold text-xl text-[#F4F4F0]">
                  {featuredStay.title}
                </h2>
                <p className="text-sm text-[#D1D5DB] font-mono tabular-nums">
                  ${featuredStay.pricePerMonth.toLocaleString()} / month
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenBookModal(featuredStay)}
                className="px-4 py-2.5 bg-[#F4F4F0] hover:bg-white text-[#0B0C0E] font-semibold text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Inspect &amp; Lease
              </button>
            </div>
          )}
        </div>
      </section>

      {/* THREE-PILLAR INTERMEDIARY OFFER STRIP */}
      <section aria-label="How the platform works" className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            num: '01.',
            title: 'Lease with TM30 Protection',
            desc: 'Dual-signature agreements and automated immigration address registration included on every long-stay booking.',
          },
          {
            num: '02.',
            title: 'Relocate with Vetted Counsel',
            desc: 'Connect directly with pre-screened visa specialists, school advisors, and local bank onboarding partners.',
          },
          {
            num: '03.',
            title: 'Invest with Audited Yields',
            desc: 'Stress-test occupancy scenarios and transition seamlessly into turnkey property management at a 15% flat rate.',
          },
        ].map((pillar) => (
          <div
            key={pillar.num}
            className="bg-[#141619] border border-white/[0.08] hover:border-white/[0.18] rounded-xl p-6 transition-colors space-y-2"
          >
            <span className="font-mono text-xs text-[#E5B84B] tabular-nums">{pillar.num}</span>
            <h3 className="font-display font-semibold text-base text-[#F4F4F0]">{pillar.title}</h3>
            <p className="text-sm text-[#9CA3AF] leading-relaxed">{pillar.desc}</p>
          </div>
        ))}
      </section>

      {/* RESIDENCE INVENTORY & FILTERS */}
      <section id="residence-inventory" className="space-y-6 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-2xl tracking-tight text-[#F4F4F0]">
              Verified Residences in {destinationName}
            </h2>
            <p className="text-sm text-[#9CA3AF] mt-1">
              {filteredStays.length} {filteredStays.length === 1 ? 'residence' : 'residences'} available for lease.
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="px-4 py-2 border border-white/[0.14] hover:border-[#E5B84B] text-[#F4F4F0] hover:text-[#E5B84B] rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>List Property</span>
          </button>
        </div>

        {/* Search & Segmented Filters */}
        <div className="bg-[#141619] border border-white/[0.08] rounded-xl p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="relative w-full lg:max-w-xs">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]" />
            <input
              type="text"
              placeholder="Search neighborhood or residence..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-white/[0.1] bg-[#0B0C0E] text-[#F4F4F0] placeholder-[#9CA3AF]/60 rounded-md text-sm focus:outline-none focus:border-[#E5B84B] transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap gap-1 bg-[#0B0C0E] p-1 border border-white/[0.08] rounded-lg">
              {areaOptions.map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => setSelectedArea(area)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    effectiveSelectedArea === area
                      ? 'bg-[#23272F] text-[#F4F4F0]'
                      : 'text-[#9CA3AF] hover:text-[#F4F4F0]'
                  }`}
                >
                  {area}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1 bg-[#0B0C0E] p-1 border border-white/[0.08] rounded-lg">
              {[
                { id: 'All', label: 'All Types' },
                { id: 'villa', label: 'Villa' },
                { id: 'condo', label: 'Condo' },
                { id: 'serviced_apartment', label: 'Apartment' },
              ].map((type) => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setSelectedType(type.id as any)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedType === type.id
                      ? 'bg-[#23272F] text-[#F4F4F0]'
                      : 'text-[#9CA3AF] hover:text-[#F4F4F0]'
                  }`}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Grid of Listings */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredStays.length === 0 ? (
            <div className="col-span-full bg-[#141619] border border-dashed border-white/[0.14] rounded-xl p-12 text-center">
              <Building2 className="w-10 h-10 mx-auto text-[#9CA3AF]/40 mb-3" />
              <p className="font-display font-semibold text-[#F4F4F0]">No residences match your filters</p>
              <p className="text-sm mt-1 text-[#9CA3AF]">
                Adjust your neighborhood filter or list a new property in {destinationName}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedArea('All');
                  setSelectedType('All');
                  setSearchQuery('');
                }}
                className="mt-4 px-4 py-2 bg-[#23272F] hover:bg-[#2C313B] text-[#F4F4F0] text-xs font-medium rounded-md transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredStays.map((stay) => (
              <article
                key={stay.id}
                className="bg-[#141619] rounded-xl border border-white/[0.08] overflow-hidden flex flex-col justify-between hover:border-white/[0.22] hover:-translate-y-0.5 transition-all duration-200 group"
              >
                <div>
                  <div className="relative aspect-[4/3] overflow-hidden bg-[#1B1E23]">
                    <PropertyMedia
                      id={stay.id}
                      title={stay.title}
                      area={stay.area}
                      destinationId={destinationId}
                      className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                    />
                  </div>

                  <div className="p-6 space-y-3">
                    <div className="flex items-center flex-wrap gap-2 text-xs text-[#9CA3AF]">
                      <span className="text-[#E5B84B] font-medium">{stay.area}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTypeLabel(stay.type)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums text-[#F4F4F0]">★ {stay.rating}</span>
                      {stay.approvalStatus !== 'approved' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-400 capitalize">{stay.approvalStatus}</span>
                        </>
                      )}
                    </div>

                    <h3 className="font-display font-semibold text-[#F4F4F0] text-lg leading-snug line-clamp-1 group-hover:text-[#E5B84B] transition-colors">
                      {stay.title}
                    </h3>

                    <p className="text-sm text-[#9CA3AF] line-clamp-2 leading-relaxed">
                      {stay.description}
                    </p>

                    <p className="text-xs text-[#9CA3AF]/80 pt-1 line-clamp-1">
                      {stay.amenities.slice(0, 3).join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-white/[0.06] bg-[#101215] flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] text-[#9CA3AF] block">Long-stay rate</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-lg font-display font-bold text-[#F4F4F0] tabular-nums">
                        ${stay.pricePerMonth.toLocaleString()}
                      </span>
                      <span className="text-xs text-[#9CA3AF]">/mo</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTourStay(stay)}
                      className="p-2.5 border border-white/[0.12] hover:border-white/30 hover:bg-white/[0.05] rounded-md text-[#F4F4F0] transition-colors cursor-pointer"
                      title="Neighborhood guide"
                      aria-label={`Neighborhood guide for ${stay.area}`}
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenBookModal(stay)}
                      className="px-4 py-2 bg-[#E5B84B] hover:bg-[#EFC866] text-[#0B0C0E] font-semibold text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Lease Unit
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </section>

      {/* MODAL 1: Neighborhood Guide */}
      <AnimatePresence>
        {activeTourStay && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#141619] text-[#F4F4F0] border border-white/[0.12] rounded-xl max-w-lg w-full overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
                <span className="font-display font-semibold text-sm">
                  Neighborhood Guide · {activeTourStay.area}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTourStay(null)}
                  className="text-[#9CA3AF] hover:text-[#F4F4F0] transition-colors cursor-pointer"
                  aria-label="Close guide"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                <div className="aspect-[16/9] rounded-lg overflow-hidden border border-white/[0.08]">
                  <PropertyMedia
                    id={activeTourStay.id}
                    title={activeTourStay.title}
                    area={activeTourStay.area}
                    destinationId={destinationId}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="space-y-2.5">
                  <h4 className="font-display font-semibold text-[#F4F4F0] text-lg">
                    Living in {activeTourStay.area}
                  </h4>
                  <p className="text-sm text-[#A1A6B0] leading-relaxed">
                    {activeTourStay.description}
                  </p>

                  <div className="bg-[#0B0C0E] border border-white/[0.08] rounded-lg p-4 flex items-start gap-3 text-xs text-[#A1A6B0]">
                    <ShieldCheck className="w-4 h-4 text-[#E5B84B] shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      Every lease booked through One-Stop Abroad logs an escrow booking record in Firestore and updates your TM30 compliance checklist.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTourStay(null)}
                    className="px-4 py-2 border border-white/[0.12] hover:border-white/25 text-[#F4F4F0] rounded-md text-xs font-medium cursor-pointer transition-colors"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeTourStay;
                      setActiveTourStay(null);
                      handleOpenBookModal(target);
                    }}
                    className="px-4 py-2 bg-[#E5B84B] hover:bg-[#EFC866] text-[#0B0C0E] font-semibold rounded-md text-xs cursor-pointer transition-colors"
                  >
                    Lease This Unit
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 2: Real Escrow Lease Booking */}
      <AnimatePresence>
        {activeBookingStay && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#141619] text-[#F4F4F0] border border-white/[0.12] rounded-xl max-w-md w-full overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
                <span className="font-display font-semibold text-sm">Escrow Lease Application</span>
                <button
                  type="button"
                  onClick={() => setActiveBookingStay(null)}
                  className="text-[#9CA3AF] hover:text-[#F4F4F0] transition-colors cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {bookingSuccessMsg ? (
                <div className="p-8 text-center space-y-4">
                  <div className="w-12 h-12 rounded-lg bg-[#E5B84B]/15 border border-[#E5B84B]/40 text-[#E5B84B] flex items-center justify-center mx-auto">
                    <Check className="w-6 h-6" />
                  </div>
                  <h4 className="font-display font-semibold text-lg text-[#F4F4F0]">
                    Booking Saved to Firestore
                  </h4>
                  <p className="text-sm text-[#9CA3AF] leading-relaxed">
                    Your escrow lease application and invoice are now persisted in the platform ledger and your TM30 checklist is updated.
                  </p>
                </div>
              ) : (
                <div className="p-6 space-y-4">
                  <div className="flex gap-4 items-center">
                    <div className="w-20 h-16 rounded-lg overflow-hidden border border-white/[0.08] shrink-0">
                      <PropertyMedia
                        id={activeBookingStay.id}
                        title={activeBookingStay.title}
                        area={activeBookingStay.area}
                        destinationId={destinationId}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <h5 className="font-display font-semibold text-[#F4F4F0] text-sm truncate">
                        {activeBookingStay.title}
                      </h5>
                      <p className="text-xs text-[#9CA3AF] flex items-center gap-1 mt-1">
                        <MapPin className="w-3.5 h-3.5 text-[#E5B84B]" />
                        <span>{activeBookingStay.area}, {destinationName}</span>
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <label className="text-xs font-medium text-[#A1A6B0] block mb-1.5">
                        Preferred move-in date
                      </label>
                      <input
                        type="date"
                        value={checkInDate}
                        onChange={(e) => setCheckInDate(e.target.value)}
                        className="w-full px-3 py-2 border border-white/[0.1] bg-[#0B0C0E] text-[#F4F4F0] rounded-md text-xs font-mono tabular-nums focus:outline-none focus:border-[#E5B84B]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-[#A1A6B0] block">
                        Lease commitment
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { val: 1, label: '1 Month' },
                          { val: 3, label: '3 Months' },
                          { val: 12, label: '12 Months' },
                        ].map((item) => (
                          <button
                            key={item.val}
                            type="button"
                            onClick={() => setDurationMonths(item.val)}
                            className={`py-2 px-3 rounded-md border text-xs font-medium text-center transition-colors cursor-pointer ${
                              durationMonths === item.val
                                ? 'border-[#E5B84B] bg-[#E5B84B]/10 text-[#F4F4F0]'
                                : 'border-white/[0.1] hover:border-white/25 text-[#9CA3AF]'
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-[#A1A6B0] block mb-1">
                        Applicant notes / TM30 requests (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        placeholder="e.g. Airport pickup + early check-in"
                        value={bookingNotes}
                        onChange={(e) => setBookingNotes(e.target.value)}
                        className="w-full px-3 py-2 border border-white/[0.1] bg-[#0B0C0E] text-[#F4F4F0] rounded-md text-xs focus:outline-none focus:border-[#E5B84B]"
                      />
                    </div>
                  </div>

                  <div className="bg-[#0B0C0E] border border-white/[0.08] rounded-lg p-4 text-xs space-y-2">
                    <div className="flex justify-between text-[#9CA3AF]">
                      <span>Monthly lease rate</span>
                      <span className="text-[#F4F4F0] font-mono tabular-nums">
                        ${activeBookingStay.pricePerMonth.toLocaleString()} USD
                      </span>
                    </div>
                    <div className="flex justify-between text-[#9CA3AF]">
                      <span>Duration</span>
                      <span className="text-[#F4F4F0] tabular-nums">
                        {durationMonths} month{durationMonths > 1 ? 's' : ''}
                      </span>
                    </div>
                    <div className="h-px bg-white/[0.08]" />
                    <div className="flex justify-between text-sm font-semibold text-[#F4F4F0]">
                      <span>Escrow commitment</span>
                      <span className="text-[#E5B84B] font-mono tabular-nums">
                        ${(activeBookingStay.pricePerMonth * durationMonths).toLocaleString()} USD
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveBookingStay(null)}
                      className="px-4 py-2.5 border border-white/[0.12] hover:bg-white/[0.04] rounded-md text-xs font-medium text-[#F4F4F0] transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmBooking}
                      disabled={bookingLoading !== null}
                      className="px-4 py-2.5 bg-[#E5B84B] hover:bg-[#EFC866] text-[#0B0C0E] rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {bookingLoading === activeBookingStay.id ? (
                        <>
                          <Calendar className="w-3.5 h-3.5 animate-spin" />
                          <span>Submitting...</span>
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Submit Lease Escrow</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 3: List Real Property Form */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              transition={{ duration: 0.16 }}
              className="bg-[#141619] text-[#F4F4F0] border border-white/[0.12] rounded-xl max-w-lg w-full overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
                <span className="font-display font-semibold text-sm">
                  Publish Residence in {destinationName}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="text-[#9CA3AF] hover:text-[#F4F4F0] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {createSuccessMsg ? (
                <div className="p-8 text-center space-y-3">
                  <Check className="w-8 h-8 text-emerald-400 mx-auto" />
                  <p className="font-display font-semibold text-base text-[#F4F4F0]">Listing Saved</p>
                  <p className="text-xs text-[#9CA3AF]">{createSuccessMsg}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmitNewStay} className="p-6 space-y-4 text-xs">
                  <div>
                    <label className="text-[#9CA3AF] block mb-1">Property title *</label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      placeholder="e.g. Layan Hillside 3BR Pool Villa"
                      value={newStayForm.title}
                      onChange={(e) => setNewStayForm({ ...newStayForm, title: e.target.value })}
                      className="w-full px-3 py-2 bg-[#0B0C0E] border border-white/[0.1] rounded-md text-[#F4F4F0] focus:border-[#E5B84B] outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[#9CA3AF] block mb-1">Property type</label>
                      <select
                        value={newStayForm.type}
                        onChange={(e) =>
                          setNewStayForm({ ...newStayForm, type: e.target.value as StayListing['type'] })
                        }
                        className="w-full px-3 py-2 bg-[#0B0C0E] border border-white/[0.1] rounded-md text-[#F4F4F0] outline-none"
                      >
                        <option value="villa">Private Villa</option>
                        <option value="condo">Condominium</option>
                        <option value="serviced_apartment">Serviced Apartment</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[#9CA3AF] block mb-1">Neighborhood / Area *</label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        placeholder="e.g. Bangtao"
                        value={newStayForm.area}
                        onChange={(e) => setNewStayForm({ ...newStayForm, area: e.target.value })}
                        className="w-full px-3 py-2 bg-[#0B0C0E] border border-white/[0.1] rounded-md text-[#F4F4F0] focus:border-[#E5B84B] outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[#9CA3AF] block mb-1">Monthly rate ($ USD) *</label>
                      <input
                        type="number"
                        required
                        min={100}
                        value={newStayForm.pricePerMonth}
                        onChange={(e) =>
                          setNewStayForm({ ...newStayForm, pricePerMonth: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 bg-[#0B0C0E] border border-white/[0.1] rounded-md font-mono text-[#F4F4F0] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[#9CA3AF] block mb-1">Nightly rate ($ USD)</label>
                      <input
                        type="number"
                        min={0}
                        value={newStayForm.pricePerNight}
                        onChange={(e) =>
                          setNewStayForm({ ...newStayForm, pricePerNight: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 bg-[#0B0C0E] border border-white/[0.1] rounded-md font-mono text-[#F4F4F0] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[#9CA3AF] block mb-1">Amenities (comma-separated)</label>
                    <input
                      type="text"
                      value={newStayForm.amenitiesText}
                      onChange={(e) =>
                        setNewStayForm({ ...newStayForm, amenitiesText: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-[#0B0C0E] border border-white/[0.1] rounded-md text-[#F4F4F0] outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[#9CA3AF] block mb-1">Description *</label>
                    <textarea
                      required
                      rows={3}
                      maxLength={2000}
                      placeholder="Key features, TM30 eligibility, proximity to beaches/schools..."
                      value={newStayForm.description}
                      onChange={(e) =>
                        setNewStayForm({ ...newStayForm, description: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-[#0B0C0E] border border-white/[0.1] rounded-md text-[#F4F4F0] focus:border-[#E5B84B] outline-none"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(false)}
                      className="px-4 py-2 border border-white/[0.12] rounded-md text-[#F4F4F0] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creatingStay}
                      className="px-5 py-2 bg-[#E5B84B] hover:bg-[#EFC866] text-[#0B0C0E] font-semibold rounded-md cursor-pointer disabled:opacity-60"
                    >
                      {creatingStay ? 'Saving...' : isAdmin ? 'Publish Live' : 'Submit for Approval'}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
