// Where a text is seen, for the console. The first match wins, so staff screens go first.
const sections: [string, RegExp][] = [
  ['Админка и CRM', /Admin|ContentDesk|Console|Crm|CRM|Desk\.|Editor|Staff|Business[A-Z]|Operator|KycReview|Stripe|BankRecon|SettlementBanner|SupplyAudit|MarketSignals|NightlyPerformance|InviteLinks|PartnerLanes|Showcase|Shelf\.|LocalMarkets|CategorySales|OnboardingSignals|PublisherDraft|LaunchStatus|CashCheck|RateLibrary|Canonical|GoogleDrive|DestinationConfig|ReferenceImport|enumLabels|SaleFinance|SaleCancellation|Bulk|StockTools|TourPrograms|YachtTerms|VehicleTerms|DeveloperInventory|DeveloperSources|DailyInbox|IncidentSummary|HostBoard|UnitBoard|UnitEconomics|SharedCalendar|LifestyleIssue|LifestyleMedia/],
  ['Жизнь на острове и SOS', /Situation|situation|Island|Life(Request|Plan|Advisor)|domain\/life|Relocation|relocation|Sos|sosTopics|Safety|PhuketHelp|GeoKnowledge|FieldGuide|domain\/guides/],
  ['Главная и меню', /^App|\/Home|FirstScreen|Search(Categories|Assistance)|DestinationDiscovery|heroDestinations|HeaderP|HeaderC|Brand|Discover\.|TripPlan|StorageNotice|marketCopy|MarketplaceTrust|CurrencyConverter/],
  ['Журнал', /Lifestyle|lifestyle|Edition|edition|editorial/],
  ['Покупка жилья', /RealEstate|Investment|Purchase|Buyer|Developer|Development|Resale|project|Project|Residence|dealRoom|deals|sudara|OwnHere|Broker/],
  ['Аренда жилья', /Stay|Rental|Bang|bang|Layantara|Resort|resort|ManagedHomes|phuketHomes|Housing|Period|Property|DatePicker|DateRange/],
  ['Впечатления', /Experience|Dining|Yacht|Tour|Trip|trip|VisitPlanner/],
  ['Услуги', /Service|Browse|MarketBar|marketHubs|Flower|flower|Airport|airport|Vehicle|Delivery|Facet|Filter|Marketplace|MarketResults|Catalog|platformRegistries/],
  ['Заявки, заказы и кабинет', /Guest|guest|Request|Order|Account|Profile|Checkout|Voucher|Journey|Resolution|resolution|Customer|Notification|CaseAttach|Contact|ConfirmDialog|Agent|Settlement/],
  ['Партнёрам и собственникам', /Partner|partner|Owner|owner|Supplier|supplier|Host|Slot|Fleet|Stock|Portfolio|Arrival|Onboarding|Calendar|Ical|Supply|Listing|Regional/],
  ['О компании и страницы', /About|company|Legal|legal|pageMeta|Faq/],
];
export const textSections = [...sections.map(([name]) => name), 'Прочее'];
export const textSection = (file: string) => sections.find(([, match]) => match.test(file))?.[0] ?? 'Прочее';
