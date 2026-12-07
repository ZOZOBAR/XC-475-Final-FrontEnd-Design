# Pre-written listing summaries

One short, plain-language summary for each of the 1,220 shown listings, written once and saved as a static file, so the site or a database can load it later without calling a model.

- **File:** `public/ai/listing-summaries.json` (the path the AI review session reads; served with the site; not bundled into the Worker, so the 3 MB Worker limit is untouched).
- **Written by:** Claude (claude-opus-5-5) in a Claude Code session on 2026-12-06, reading one fact packet per listing. No API key, no API calls. The 20-listing pilot was written in the main session; batches 1–31 by Claude subagents (same model) from a fixed brief, then merged and sampled in the main session. Every summary passed the checker before it was saved. Exception to "written one by one": 21 summaries in batch 25 (ads all matched to 146 Commercial St, identical building facts) were assembled from four hand-written variants. Two pairs of summaries are word-for-word identical because the two ads in each pair are the same ad posted twice (same building, rent and bedrooms; pins a few metres apart).
- **Generic:** no persona. The persona review (`backend/persona.mjs`) stays the place for "does this fit me".
- **Not wired to a screen yet.** Loading it is a follow-up (see "Loading it" below).

## File shape

```json
{
  "dataVersion": "evidence 2026-12-05T09:43:06.564Z · shown 2026-12-06T09:51:16.815Z · violations 2026-12-06T09:11:04.390Z",
  "model": "claude-opus-5-5",
  "generatedAt": "<ISO time of the last save>",
  "summaries": {
    "mapc-00e0fb40a2394b72": { "text": "This ad for a one-bedroom in Brighton asked $2,195 a month ...", "factsHash": "<16 hex>" }
  }
}
```

- `dataVersion` names the capture times of the three inputs: `public/evidence/*.json`, `src/data/listing-quality.json` (which listings are shown) and `public/buildings/violations.json`. If any of them is rebuilt, `verify` reports it.
- `factsHash` is sha256 of the fact packet the summary was written from. If a listing's facts change, its hash no longer matches and `verify` (and the backend test) fails for that listing, so a stale summary is never trusted silently. Rewrite the changed ones with the same steps.
- Who wrote it and under which rules is recorded here and in the `listing-summaries` row of `backend/data/manifest.json`, not in the file (the shape is fixed by the AI review session).

## How it was made

```sh
node scripts/prewrite-summaries.mjs status            # saved count, next batch, verify result
node scripts/prewrite-summaries.mjs packets 5         # tmp/prewrite/batch-05.packets.json (unsaved only)
# write tmp/prewrite/batch-05.drafts.json  →  { "<listingId>": "<summary>", ... }
node scripts/prewrite-summaries.mjs check tmp/prewrite/batch-05.drafts.json
node scripts/prewrite-summaries.mjs merge tmp/prewrite/batch-05.drafts.json   # saves passing ones
node scripts/prewrite-summaries.mjs verify            # re-check the whole saved file
```

`node scripts/prewrite-summaries.mjs flags` writes `docs/review/non-housing-matches.csv`: the shown listings whose "verified" parcel has a tax type that is not a home (179 on 2026-12-06: repair garages, offices, tax-exempt buildings...). Flagged for Dhruv: a verified match to a repair garage may be a matching problem, not just an odd building.

Order: the five interface areas first (Allston, Brighton, Fenway, Back Bay, Mission Hill: batches 1–16, 640 listings), then the other 19 areas A to Z (batches 17–31, 580). A 20-listing pilot (4 per area, picked for hard cases) was written and reviewed first. `tmp/` is git-ignored; packets can be rebuilt at any time.

### The fact packet (`buildSummaryPacket()` in `backend/summaries.mjs`)

Copied from the listing's record in `public/evidence/<area>.json`; nothing is computed. Kept: bedrooms, rent, advertised date, availability note, matched building (address, type, year built and remodelled, units or the tax-class range, assessor's condition, heating, air conditioning, parking, owner-occupied, condo unit count), HUD fair rent and the % difference, the same-month median for that bedroom count, RentSmart report counts by type and dates, the high-violation flag text, open City building-code violations for the matched building from `public/buildings/violations.json` (count and latest open date, only when there is at least one), the routed walk to the nearest T stop, straight-line distances to the nearest park, grocery, café and major road, noise-report count. A `missing` list names facts that are null.

Left out on purpose:

- **Safety.** The rank and police counts are neighbourhood-wide and provisional; the generic summary is not a safety rating.
- **All 1–10 ranks.** No score in a summary (no overall score, and no single-category ranks either).
- **Owner names.** An owner of record is not the responsible party; the summary only says the building is a condo with N separately owned units, when it is.
- **Closed building-code violations and RentSmart open/closed:** only open building-code cases are added. RentSmart has no open/closed status, so every summary that mentions its reports says the records don't show whether anything was fixed.

### The checker (`checkSummary()`)

Rejects a summary when:

1. It is not 2–4 sentences or 25–120 words, or has markdown, line breaks or period abbreviations.
2. **Any number** (digits or number words two…thousand) is not in the packet. The packet is checked to be a subset of the full record, so this is "every number appears in the record". Dates count only by year, so a day of the month can't excuse an invented number.
3. The asking rent is missing, or the availability caveat is dropped ("may no longer be available" or "not verified"). Required wording (Ved, 2026-12-06): the word "matched" (the building is a match, not a fact); "HUD's fair-rent guide (a federal benchmark)" whenever HUD has a figure, because each summary is read on its own; for open building-code violations, one sentence with "open", "building-code", the count, the latest year and a "whether" caveat; for a non-housing tax type, "exact … address".
4. It says "from the door", "steps from" or similar (listing locations are approximate), turns a distance into time ("less than a minute on foot"; a 0-minute T walk is given in metres), or says "it is in a … building". It gives advice (recommend, worth it, good deal, avoid, ideal for…), a score or rank, a safety word, a quiet/noisy judgement, or a unit feature no source gives (laundry, renovated, bright…).
5. It uses repair words (fixed, resolved, closed…) outside a negated sentence, or mentions City reports without saying they don't show whether problems were fixed.
6. It says "landlord", or manager/responsible words except as "the owner of record is not …".
7. It states a fact that the packet lists as missing (heating, air conditioning, parking, year built, condition, bathrooms) outside a negated sentence.
8. It gives a distance in metres without "about", "within" or "in a straight line", names the owner, or turns a unit range ("4-6 units") into one number.

Tests: `backend/summaries.test.mjs` (rule tests plus a full re-check of the saved file, part of `npm run test:backend` and `npm run verify`).

## Writing guide (what every summary follows)

Audience: someone new to Boston, maybe new to the U.S. rental market. Friendly, plain, short. Write like a helpful friend who read the records, not like an ad.

**Shape (2–4 sentences, about 70–110 words):**

1. What and where, the rent, when, and that it may no longer be available.
   *"This ad for a one-bedroom in Brighton asked $2,195 a month in September 2026, and it may no longer be available."*
2. Price context: always "HUD's fair-rent guide (a federal benchmark) of $X" and the % above/below; optionally the same-month middle rent for that bedroom count. If HUD has no figure: "HUD has no fair-rent figure for it", then the middle rent if there is one.
3. The building, as a match: *"The ad was matched to a 69-unit apartment building from 1930 at 1687 Commonwealth Av, where City records list 7 reports since 2023, including 3 housing violations, but they don't say whether these were fixed."* Type, year built, units (or the range, or "N separately owned units" for a condo), City reports with the caveat. If none: "the City has no reports on file for it since 2021" (absence is not proof of condition, so don't call it good).
   Open building-code violations, when the packet has them, in one sentence: *"City building-code records also show 2 open violations there, the latest from March 2025, and they don't say whether the work has since been done."* Give month and year only (a day of the month is not a usable number).
4. Getting around: *"Sutherland Road T stop is about a 1-minute walk away."* Walk minutes when the record has them; for a 0-minute walk give the distance only ("about 27 meters away"). At most one nearby place, "about … meters away in a straight line". Never "from the door".

**Plain words:** "built in 1910" not "constructed"; "middle asking rent" for a median; "trash and sidewalk tickets" for enforcement violations; "housing violations" as is; "hot water or steam heat" for "Ht Water/Steam"; "with shops or offices too" for "Residential + commercial".

**Keep the caveats:** "may no longer be available"; heating and air conditioning are "for the building, not this exact unit"; straight-line distances say so; reports "don't say whether anything was fixed".

**Odd records, said plainly:** if the matched building's tax type is not housing (repair garage, parking garage, medical office, tax-exempt building), say what the record says and suggest asking for the exact unit address. Don't guess why.

**Condo year 1999:** 132 of the 217 shown condo buildings have year built 1999 in the City's condo record, often with a remodel year before it. It is a placeholder, so the packet treats it as unknown (`yearBuilt` missing, with a note) and the checker rejects "built in 1999" for those buildings. Flagged for Dhruv.

**Data quirks:** skip a remodel year that is not later than the build year; skip a unit count that contradicts the building type (1 unit in a "7+ units" building); if the grocery has no name, say "a convenience store"; a 0-minute T walk is given as the distance in metres only; heating and air conditioning "None" means the tax record lists none (say "no air conditioning on the tax record").

**Never:** advice to rent or not, scores or ranks, safety, quiet/noisy, owner names, "landlord", bathrooms (always unknown; only "the ad doesn't list bathrooms"), anything about the unit's inside, numbers you worked out yourself (sums, differences, conversions to feet or miles).

## Loading it

- **Site:** `fetch(import.meta.env.BASE_URL + "ai/listing-summaries.json")` once, then `summaries[listingId]?.text`; a missing id shows nothing (no fallback text is invented). About 0.5 MB, about 150 kB gzip.
- **Database:** one row per entry of `summaries`: `(listing_id PRIMARY KEY, text, facts_hash, model, data_version, generated_at)`; re-check `facts_hash` against `buildSummaryPacket()` after each evidence refresh.
