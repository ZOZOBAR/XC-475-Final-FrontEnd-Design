/**
 * @summary Neighborhood guide content for the four researched areas (Fenway, Allston, Brighton,
 *   Brookline), copied from Siyu's "NestQ Neighborhood Pages" PDF (16 Nov 2026).
 * Syntax: one typed object per area; the `Guide` type lists every section the page renders.
 * Logic: these are character notes from NestQ's neighborhood research, not scores or safety
 *   ratings, and the page says so. Facts with a public source (T lines, landmarks, Fenway home
 *   games, the Sept 1 turnover, Brookline's 2–6 am parking ban) are named in `sources`.
 *   Mission Hill has no guide yet; the page falls back to the existing evidence dashboard.
 * Connection: read only by src/pages/NeighborhoodsPage.tsx. Map images live in public/guides/.
 */
export type Guide = {
  area: string;
  color: string;
  map: string;
  title: string;
  lead: string;
  transit: { line: string; stop: string; kind: "green" | "rail" | "bus" }[];
  transitNote: string;
  market: string;
  story: { label: string; title: string; body: string; stats: [string, string][] };
  dayTitle: string;
  day: [string, string, string][];
  feels: { label: string; value: string; level: number; note: string }[];
  around: [string, string][];
  love: string[];
  think: string[];
  questions: string[];
  sources: string;
};

export const guides: Guide[] = [
  {
    area: "Fenway",
    color: "#1F6B45",
    map: "guides/fenway-map.jpg",
    title: "Fenway, through your lens.",
    lead: "Game nights at the ballpark, museums on a Tuesday, and the quiet Fens two blocks away. Fenway is campus energy with a park in the middle.",
    transit: [
      { line: "Green B · C · D", stop: "Kenmore", kind: "green" },
      { line: "Green D", stop: "Fenway", kind: "green" },
      { line: "Green E", stop: "MFA", kind: "green" },
      { line: "Commuter Rail", stop: "Lansdowne", kind: "rail" },
    ],
    transitNote: "BU's campus starts just past Kenmore.",
    market: "Real listings from Sept 2026 are pinned on the Explore map. A neighborhood median is not shown yet.",
    story: {
      label: "Game day mode",
      title: "When the Sox are home, the neighborhood changes.",
      body: "About 81 home games a year, April to September, plus summer concerts. Streets around Lansdowne and Kenmore fill up and the T gets packed. Some people love it. Some plan around it.",
      stats: [["~81", "home games a year"], ["Apr–Sep", "when crowds shape your evenings"], ["Kenmore", "the station to avoid after the last out"]],
    },
    dayTitle: "A weekday in Fenway",
    day: [
      ["Morning", "Run the Fens", "A loop along the Muddy River paths before class."],
      ["Afternoon", "Study with a view", "The MFA and the Gardner sit at the edge of the neighborhood."],
      ["Evening", "Boylston Street", "Dinner for every budget, a short walk from most blocks."],
      ["Late", "Lansdowne nights", "Concerts and clubs behind the ballpark. Loud on weekends."],
    ],
    feels: [
      { label: "Noise on game nights", value: "Very lively", level: 5, note: "Crowds near Lansdowne until late." },
      { label: "Green space", value: "Plenty", level: 4, note: "The Fens are in the middle of the neighborhood." },
      { label: "Student density", value: "Very high", level: 5, note: "Berklee, Northeastern, Simmons and BU are close." },
      { label: "Quiet streets", value: "Mixed", level: 3, note: "The West Fens side is calmer than the ballpark blocks." },
    ],
    around: [
      ["Fenway Park", "Red Sox home and summer concerts"],
      ["Back Bay Fens", "Olmsted parkland and the Victory Gardens"],
      ["Museum of Fine Arts", "One of the country's biggest art museums"],
      ["Gardner Museum", "A palace museum with a courtyard"],
      ["Kenmore Square", "T hub, food and the gateway to BU"],
    ],
    love: ["You want to walk to class and to the T", "Big-game energy sounds fun, not stressful", "You like a park and museums close by"],
    think: ["You are a light sleeper near the ballpark", "You need a car: game-day parking is hard", "You want a slow, residential feel everywhere"],
    questions: ["How loud does this block get on game and concert nights?", "Is there resident parking, and what happens on game days?", "Which windows face the street, and are they double-paned?", "Any heat or pest complaints last winter, and what was fixed?"],
    sources: "MAPC listings Sept 2026 · City of Boston RentSmart · MBTA · OpenStreetMap",
  },
  {
    area: "Allston",
    color: "#3F5FA0",
    map: "guides/allston-map.jpg",
    title: "Allston, through your lens.",
    lead: "Cheap eats, basement shows, thrift finds and a lot of other students. Allston is loud, young and up late, and it is the most student neighborhood in Boston.",
    transit: [
      { line: "Green B", stop: "Comm Ave", kind: "green" },
      { line: "Bus 57", stop: "Brighton Ave", kind: "bus" },
      { line: "Bus 66", stop: "Harvard Ave", kind: "bus" },
    ],
    transitNote: "The B branch runs along Commonwealth Ave straight to BU. It stops often, so it can be slow at rush hour.",
    market: "Real listings from Sept 2026 are on the Explore map. Building records for Allston are on Landlords.",
    story: {
      label: "Allston Christmas",
      title: "September 1 is a holiday here.",
      body: "Most Boston leases turn over on September 1, and in Allston the sidewalks fill with couches, lamps and desks people leave behind. It is chaotic, it is free furniture, and it is a reason to check your apartment's pest history before you move in.",
      stats: [["Sept 1", "the city-wide lease turnover day"], ["Harvard Ave", "the heart of food, bars and thrift"], ["Comm Ave", "live music venues and the B line"]],
    },
    dayTitle: "A weekday in Allston",
    day: [
      ["Morning", "B line to class", "Ride the Green Line down Comm Ave or bike the protected lanes."],
      ["Afternoon", "Cheap lunch", "Ramen, dumplings and burritos around Harvard and Brighton Ave."],
      ["Evening", "A show", "Small and mid-size live music venues along Commonwealth Ave."],
      ["Late", "Still going", "Bars and late food keep Harvard Ave busy past midnight."],
    ],
    feels: [
      { label: "Noise at night", value: "Very lively", level: 5, note: "Busiest around Harvard Ave and Brighton Ave on weekends." },
      { label: "Student density", value: "Very high", level: 5, note: "BU is next door, and many other students live here too." },
      { label: "Food on a budget", value: "Excellent", level: 5, note: "One of the best spots in Boston for cheap, late food." },
      { label: "Green space", value: "Limited", level: 2, note: "Smaller parks; the Charles River paths are a short walk north." },
    ],
    around: [
      ["Harvard Ave and Brighton Ave", "The food, bar and thrift crossroads"],
      ["Commonwealth Avenue", "B line, live music and the route to BU"],
      ["Charles River paths", "Running and biking along the river"],
      ["Lower Allston", "Quieter streets near Harvard's Allston campus"],
    ],
    love: ["You want to live where your friends live", "You care more about rent and food than quiet", "You ride the B line to BU"],
    think: ["You need quiet nights to sleep or study", "You are moving in on Sept 1 without a plan", "You want newer buildings: many are older triple-deckers"],
    questions: ["When was the last pest treatment, and is there a record?", "Was the heating fixed after any complaints last winter?", "Is the lease start Sept 1, and can move-in be earlier?", "How many tenants share the unit, and is the bedroom count legal?"],
    sources: "City of Boston RentSmart (snapshot 2026-10-14) · MAPC Sept 2026 · MBTA · MassGIS · OpenStreetMap",
  },
  {
    area: "Brighton",
    color: "#2F6D7D",
    map: "guides/brighton-map.jpg",
    title: "Brighton, through your lens.",
    lead: "A step quieter than Allston, with the Chestnut Hill Reservoir for morning runs and the B and C lines at your door. Brighton is where students go when they want a little more space.",
    transit: [
      { line: "Green B", stop: "Boston College", kind: "green" },
      { line: "Green C", stop: "Cleveland Circle", kind: "green" },
      { line: "Commuter Rail", stop: "Boston Landing", kind: "rail" },
      { line: "Bus 57", stop: "Brighton Center", kind: "bus" },
    ],
    transitNote: "The B and C lines end here, so you often get a seat.",
    market: "Real listings from Sept 2026 are on the Explore map. A neighborhood median is not shown yet.",
    story: {
      label: "The reservoir loop",
      title: "Your morning run is already planned.",
      body: "The Chestnut Hill Reservoir has a loop path of about a mile and a half, right by Boston College and Cleveland Circle. Runners at sunrise, readers on the benches, sunsets over the water.",
      stats: [["~1.5 mi", "loop around the reservoir"], ["2 lines", "B and C end here, so seats are easier"], ["Boston Landing", "commuter rail and sports"]],
    },
    dayTitle: "A weekday in Brighton",
    day: [
      ["Morning", "The reservoir loop", "A run or walk around Chestnut Hill Reservoir before the day starts."],
      ["Afternoon", "Get a seat on the T", "Start near the end of the B or C line and actually sit down."],
      ["Evening", "Brighton Center", "Neighborhood restaurants, pubs and groceries without the crowds."],
      ["Late", "Quiet by midnight", "Mostly residential. Allston is one stop away when you want noise."],
    ],
    feels: [
      { label: "Noise at night", value: "Mostly quiet", level: 2, note: "Livelier near Cleveland Circle and Brighton Center." },
      { label: "Green space", value: "Plenty", level: 4, note: "The reservoir, Rogers Park and Chandler Pond." },
      { label: "Student density", value: "Moderate", level: 3, note: "Many grad students, BC students and young professionals." },
      { label: "Space for the money", value: "Better", level: 4, note: "Units tend to be roomier than closer-in neighborhoods." },
    ],
    around: [
      ["Chestnut Hill Reservoir", "Loop path, benches and sunsets"],
      ["Cleveland Circle", "C line end with food and shops"],
      ["Brighton Center", "Main street with groceries and local spots"],
      ["Boston Landing", "Commuter rail and sports facilities"],
    ],
    love: ["You want quiet nights but city access", "You run, walk or need green space", "You are a grad student or want more room"],
    think: ["Your classes are downtown: the B line is long", "You want nightlife on your street", "You don't want to rely on one T branch"],
    questions: ["Which T stop is closest, and is it on the B or C line?", "Is there a yard or porch, and who maintains it?", "Are heat and hot water included?", "Any open code or housing complaints on this building?"],
    sources: "City of Boston RentSmart · MAPC Sept 2026 · MBTA · OpenStreetMap",
  },
  {
    area: "Brookline",
    color: "#6B4D3E",
    map: "guides/brookline-map.jpg",
    title: "Brookline, through your lens.",
    lead: "Tree-lined streets, an indie cinema, a bookstore that has been there for decades, and a café on every corner of Beacon Street. Brookline is where Boston slows down.",
    transit: [
      { line: "Green C", stop: "Coolidge Corner", kind: "green" },
      { line: "Green D", stop: "Brookline Village", kind: "green" },
      { line: "Buses", stop: "Harvard St", kind: "bus" },
    ],
    transitNote: "The C branch runs down Beacon Street. The D branch is quicker downtown.",
    market: "Brookline is a separate town, so Boston's records don't cover it. We are sourcing Brookline's own records.",
    story: {
      label: "The café corridor",
      title: "Coolidge Corner is your living room.",
      body: "Beacon and Harvard Streets meet at Coolidge Corner: coffee, bakeries, the Coolidge Corner Theatre for indie films and Brookline Booksmith for slow Sunday browsing.",
      stats: [["1933", "the year the Coolidge Corner Theatre opened"], ["Beacon St", "cafés and bakeries along the C line"], ["2–6 am", "no overnight street parking"]],
    },
    dayTitle: "A slow Saturday in Brookline",
    day: [
      ["Morning", "Bakery and a book", "Pastries on Beacon Street, then an hour at Brookline Booksmith."],
      ["Afternoon", "Café study session", "Long tables, good Wi-Fi and a quiet crowd around Coolidge Corner."],
      ["Evening", "An indie film", "A screening at the Coolidge Corner Theatre, then dinner nearby."],
      ["Late", "Lights out early", "Residential streets go quiet. Most people head home by eleven."],
    ],
    feels: [
      { label: "Noise at night", value: "Very quiet", level: 1, note: "Mostly residential streets with little nightlife." },
      { label: "Café density", value: "Everywhere", level: 5, note: "Coolidge Corner and Brookline Village are full of cafés." },
      { label: "Green space", value: "Plenty", level: 4, note: "Larz Anderson Park and the Brookline Reservoir." },
      { label: "Student density", value: "Low to moderate", level: 2, note: "More families and grad students than undergrads." },
    ],
    around: [
      ["Coolidge Corner", "Shopping and café crossroads on the C line"],
      ["Coolidge Corner Theatre", "Non-profit indie cinema"],
      ["Brookline Booksmith", "Independent bookstore with author events"],
      ["Larz Anderson Park", "Hilltop park with skyline views"],
    ],
    love: ["You want calm streets and a café routine", "You study better somewhere quiet", "You don't need a car overnight"],
    think: ["You want nightlife within walking distance", "You need overnight street parking (2–6 am ban)", "You want the lowest rent in the area"],
    questions: ["Is there off-street parking, given the overnight ban?", "Which town office handles code complaints for this building?", "Is heat included, and how old is the boiler?", "How long have the current tenants stayed?"],
    sources: "Town of Brookline (pending) · MBTA · OpenStreetMap",
  },
];

/** Syntax: lookup by area name. Logic: undefined means "no guide yet" (Mission Hill).
 * Connection: NeighborhoodsPage decides between the guide and the evidence dashboard. */
export const guideFor = (area: string) => guides.find((g) => g.area === area);

/** Syntax: string list. Logic: every Boston neighborhood the app's area list knows, for the
 * "All Boston neighborhoods" section. Connection: NeighborhoodsPage bottom section. */
export const allBostonAreas = [
  "Allston", "Brighton", "Fenway", "Mission Hill", "Back Bay", "Bay Village", "Beacon Hill",
  "Charlestown", "Chinatown", "Dorchester", "Downtown", "East Boston", "Harbor Islands",
  "Hyde Park", "Jamaica Plain", "Leather District", "Longwood", "Mattapan", "North End",
  "Roslindale", "Roxbury", "South Boston", "South Boston Waterfront", "South End", "West End",
  "West Roxbury", "Brookline (next door)",
];
