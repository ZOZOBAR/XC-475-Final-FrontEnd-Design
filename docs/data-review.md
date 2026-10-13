# Data and email review — October 13, 2026

## What the four emails say
All are August 11, 2023 messages in the same project thread; quoted history goes back to June 2023.
- **No suffix:** Ian asked ISD about adding unit/parcel identifiers. Wayne's quoted reply distinguishes owner of record from everyone with an ownership interest.
- **(1):** Ian explains the condo problem: an address/SAM-linked violation cannot automatically identify the unit or owner at fault. Show that uncertainty.
- **(2) and (3):** Wayne explains PID (parcel/subparcel), CM_ID (condo main) and GIS_ID. Assessment helps distinguish condos, but it does not repair a missing violation-to-unit join. These newest contributions are duplicates.
- Earlier history: start by neighborhood; show a dated fixed snapshot; the historical project was intended to demonstrate a dashboard the City could publish authoritatively.

The emails discuss a **proposed 2023 ordinance**, not proof of an enacted rule or official current blacklist. Do not classify a landlord from a count alone. Raw email headers, contact details and quoted correspondence are not bundled in the app or uploaded to team Drive.

## Repositories checked
| Source | Useful here | Limit |
| --- | --- | --- |
| ds-bad-landlords-data-pipeline | SAM → parcel → recorded owner workflow; documented court/ownership gaps | Historic SAM snapshot; narrow code filters and owner-occupied assumptions need review. No code copied. |
| se-bad-landlords | Existing UI/data model and joined CSV | CSV joins lack current ownership proof and usable event dates; not a landlord ranking. |
| ds-councilor-breadon-bad-landlords2 | Historic violation-by-neighborhood CSV and 2023 HUD ZIP rent references | Neighborhood joins may disagree with address fields. Rent references are voucher benchmarks, not asking rents. |
| ds-councilor-louijeune-small-landlord | Affordable-housing/parcel/census research | Different project; small-owner or affordable status does not imply bad management. No voter/demographic ranking reused. |

## Demo changes planned
1. Add a smaller/default map and adjustable evidence sidebar with keyboard controls.
2. Add Allston, Fenway, Brookline demo palettes/lifestyle labels, explicitly illustrative.
3. Add real dated snapshot charts and a separate landlord/property-evidence page.
4. Keep fictional homes separate from official public-record examples; mark unmatched owners/units.
5. Show per-source dates, records versus cases, and no complaint/violation double-counting.

## Live source notes
Boston CKAN API works even though web-page reads returned 403. RentSmart combines ISD and 311; do not sum it with the raw feeds. The 311 portal documents a new/legacy-system transition. Assessment owner and bedroom fields may describe a whole parcel, not a rental unit. MAPC/Reddit are research references until access and matching are checked; no scraped allegations become verdicts.

Next: source snapshot extraction, graphs and frontend checks. Branch only: mvp1Demo; main stays untouched.
