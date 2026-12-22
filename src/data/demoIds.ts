// Exact, collection-scoped ids of the demo seed's top-level documents, so live code can hide them
// without loading the 110 kB seed catalog. tests/demoIds.test.ts fails when this list drifts from
// seedDocumentPaths(); regenerate it by copying the printed expected value.
export const DEMO_DOCUMENT_IDS: Record<string, readonly string[]> = {
 "catalogOfferings": [
  "off_beachclub_phuket",
  "off_biz_company_phuket",
  "off_biz_pma_bali",
  "off_biz_tax_phuket",
  "off_boattransfer_phuket",
  "off_care_clean_phuket",
  "off_care_pest_phuket",
  "off_care_repair_phuket",
  "off_care_turnkey_phuket",
  "off_concierge_fasttrack_phuket",
  "off_concierge_transfer_phuket",
  "off_cookclass_phuket",
  "off_dive_phuket",
  "off_elephants_phuket",
  "off_fishing_phuket",
  "off_food_chef_phuket",
  "off_foodtour_phuket",
  "off_icebath_phuket",
  "off_island_phuket",
  "off_jungle_phuket",
  "off_massage_phuket",
  "off_mtfitness_phuket",
  "off_muaythai_phuket",
  "off_nature_golf_phuket",
  "off_poolgarden_phuket",
  "off_rentalbike_phuket",
  "off_sea_bali_penida",
  "off_sea_catamaran_phuket",
  "off_sea_yacht_phuket",
  "off_show_carnival_phuket",
  "off_sunsetdinner_phuket",
  "off_temples_phuket",
  "off_visafiling_phuket",
  "off_wellness_ubud",
  "off_wellness_villa_phuket",
  "off_wine_phuket",
  "off_yoga_phuket"
 ],
 "charters": [
  "ch_car_1",
  "ch_car_2",
  "ch_car_bal_1",
  "ch_car_cm_1",
  "ch_yacht_1",
  "ch_yacht_bal_1"
 ],
 "investmentProperties": [
  "inv_1",
  "inv_2",
  "inv_bal_1",
  "inv_cm_1"
 ],
 "properties": [
  "prop_bali_newbuild_1",
  "prop_bali_resort_1",
  "prop_cm_condo_1",
  "prop_phuket_condo_layan",
  "prop_phuket_newbuild_1",
  "prop_phuket_newbuild_2",
  "prop_phuket_resort_1",
  "prop_phuket_villa_resale"
 ],
 "serviceProviders": [
  "prov_1",
  "prov_2",
  "prov_3",
  "prov_bal_1",
  "prov_bal_fasttrack",
  "prov_business_bali",
  "prov_business_phuket",
  "prov_cm_1",
  "prov_cm_transfer",
  "prov_fasttrack_phuket",
  "prov_household_phuket",
  "prov_tax_phuket",
  "prov_transfer_phuket"
 ],
 "staffRoster": [
  "staff_bal_1",
  "staff_care_1",
  "staff_cm_1",
  "staff_conc_1",
  "staff_eng_1",
  "staff_leg_1",
  "staff_med_1"
 ],
 "stays": [
  "stay_1",
  "stay_2",
  "stay_3",
  "stay_bal_1",
  "stay_cm_1"
 ]
};

let reserved: Set<string> | undefined;
// Same exact, collection-scoped matching as the seed and purge. Never hide a whole prefix.
export function isDemoDocument(collection: string, id: string): boolean {
  reserved ??= new Set(Object.entries(DEMO_DOCUMENT_IDS).flatMap(([c, ids]) => ids.map((i) => c + '/' + i)));
  return reserved.has(collection + '/' + id);
}
