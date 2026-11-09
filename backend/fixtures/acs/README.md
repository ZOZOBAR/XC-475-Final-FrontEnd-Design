# ACS fixture (synthetic)

Three made-up census tracts drawn as squares and one made-up planning area, used only by
`backend/datasets.test.mjs` to check the area-weighting arithmetic in `scripts/import-acs.mjs`.
None of these numbers are real Census estimates. Tract A sits fully inside the area, tract B
is half inside, tract C is outside. Tract C's median rent uses the Census suppression sentinel
so the parser's null handling is exercised.
