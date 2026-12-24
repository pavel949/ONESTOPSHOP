# Initialize the catalogue structure (not inventory)

Admin → catalogue verticals → Catalogue in Firebase → Check database → Add missing categories to Firebase. The operation checks real server data (not demo or cached defaults), adds missing canonical sections and editorial registry fields, and reads back from the server. It is safe to repeat. It does not run the demo seeding tool.

- `catalogVerticals`: 12 stable existing section IDs. Newly added sections are inactive with 0% and 30-minute placeholder terms, not a supplier agreement. Review the rates/SLA and activate explicitly after approving real offers.
- `platformRegistries/taxonomies`: property classes, project and unit amenities, provider categories. Existing values (including intentionally empty arrays) are preserved. Payment guarantees and commission registries are excluded.
- `platformRegistries/storefrontLabels`: existing editable labels and ordering; missing canonical keys only.
- `platformRegistries/catalogStructure`: reference snapshot of routes, aliases, groups and labels. Not a replacement for validated routing IDs or booking logic. Stored labels already feed guest presentation; more migration is necessary before arbitrary hierarchy changes can drive booking/settlement.
- This does not import providers, offers, property units or inquiry-only editorial cards. The latter need their own reviewed draft migration; never make fake priced offerings just to fill the database.

No production writes occur as part of this code change or automated tests. Admin authorization is enforced by existing Firestore rules.
