/**
 * @summary Neighborhood guide content for the four researched areas (Fenway, Allston, Brighton,
 *   Brookline), copied from Siyu's "NestQ Neighborhood Pages" PDF (16 Nov 2026).
 * Syntax: one typed object per area; the `Guide` type lists every section the page renders.
 * Logic: these are character notes from NestQ's neighborhood research. They are separate from the
 *   computed police-report rank the page also shows (SafetyCard), and the page says which is which. Facts with a public source (T lines, landmarks, Fenway home
 *   games, the Sept 1 turnover, Brookline's 2–6 am parking ban) are named in `sources`.
 *   Mission Hill and Back Bay were added on Dec 6 as drafts (see the comment above them). The
 *   Brookline guide is kept but Brookline is no longer offered in the interface (brief 11).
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
  /*
    Syntax: two more Guide objects in the same shape as Fenway, Allston and Brighton.
    Logic (brief 11, decisions 4 to 6): Mission Hill and Back Bay had no guide. These two are
      DRAFTS written on Dec 6, 2026 from public sources (City of Boston neighborhood pages, MBTA
      station pages, WBUR's Mission Hill field guide, Boston Planning) in the voice of Siyu's
      guides, authorised by Ved for these two areas only. They are listed in the PR for Siyu and
      Dhruv to review line by line. `feels` levels are judgement, as in the other guides; they are
      not Dhruv's computed scores. `map` is empty because no map image exists (v4 does not draw
      it); the Orange Line uses kind "rail" because the Guide type has no Orange value and v4 does
      not draw the transit list either. Back Bay's colour is the brown Siyu chose for Brookline.
    Connection: NeighborhoodsPage GuideSections; colours repeat interfaceAreas in pilotAreas.ts;
      live anchors in src/components/AreaRightNow.tsx (Brigham Circle, Copley).
  */
  {
    area: "Mission Hill",
    color: "#8A4B6E",
    map: "",
    title: "Mission Hill, through your lens.",
    lead: "Triple-deckers and brick row houses on a steep hill, with the hospitals at the bottom and the skyline from the top. Mission Hill is where Longwood's students and staff walk home.",
    transit: [
      { line: "Green E", stop: "Brigham Circle", kind: "green" },
      { line: "Green E", stop: "Fenwood Road · Mission Park", kind: "green" },
      { line: "Orange Line", stop: "Roxbury Crossing", kind: "rail" },
      { line: "Bus 39 · 66", stop: "Huntington Ave", kind: "bus" },
    ],
    transitNote: "Past Brigham Circle the E line runs in the street with traffic, and trains sometimes turn back there. Bus 39 covers the same stretch.",
    market: "Real listings from Sept 2026 are on the Explore map. Building records for Mission Hill are on Landlords.",
    story: {
      label: "The hill itself",
      title: "The view is the reward for the climb.",
      body: "Kevin W. Fitzgerald Park is one block up from Brigham Circle, with benches that look over the Longwood hospitals to the skyline. The twin spires of Mission Church on Tremont Street are how you find your way home.",
      stats: [["1878", "the year Mission Church was built"], ["¾ sq mi", "the whole neighborhood"], ["2 lines", "Green E and Orange, both a walk away"]],
    },
    dayTitle: "A weekday in Mission Hill",
    day: [
      ["Morning", "Walk to Longwood", "Hospitals, labs and colleges are a short walk downhill."],
      ["Afternoon", "Errands at Brigham Circle", "The supermarket, pharmacy and banks share one corner."],
      ["Evening", "Tremont Street", "Small restaurants and pubs along Tremont and Huntington."],
      ["Late", "Depends on the block", "Student streets can run late on weekends. Others go quiet early."],
    ],
    feels: [
      { label: "Hills", value: "Steep", level: 5, note: "Parker Hill is a real climb, harder with groceries or snow." },
      { label: "Walk to Longwood", value: "Very short", level: 5, note: "The medical area starts at Brigham Circle." },
      { label: "Student density", value: "High", level: 4, note: "Many students from nearby colleges live here." },
      { label: "Green space", value: "Some", level: 3, note: "Fitzgerald Park, McLaughlin Playground and Mission Hill Playground." },
    ],
    around: [
      ["Brigham Circle", "Groceries, food and the E line where Tremont meets Huntington"],
      ["Mission Church", "The basilica on Tremont Street that gives the hill its name"],
      ["Kevin W. Fitzgerald Park", "Hilltop paths and a skyline view"],
      ["Roxbury Crossing", "Orange Line station on Tremont Street"],
      ["Longwood Medical Area", "Hospitals, research and colleges next door"],
    ],
    love: ["You study or work in Longwood", "You want two T lines within a walk", "You will trade a climb for a view"],
    think: ["You don't want to carry groceries uphill", "You need a car: streets are resident-permit parking", "You want guaranteed quiet: ask about the block"],
    questions: ["How steep is the walk from the nearest T stop, and is it cleared in winter?", "Is this street resident-permit parking?", "How many tenants share the unit, and is the bedroom count legal?", "Any heat or pest complaints last winter, and what was fixed?"],
    sources: "City of Boston RentSmart · MAPC Sept 2026 · MBTA · OpenStreetMap",
  },
  {
    area: "Back Bay",
    color: "#6B4D3E",
    map: "",
    title: "Back Bay, through your lens.",
    lead: "Brownstone rows, the tree-lined Comm Ave Mall and the river a few blocks north. Back Bay is postcard Boston, and you share it with half the city.",
    transit: [
      { line: "Green B · C · D · E", stop: "Copley", kind: "green" },
      { line: "Green B · C · D · E", stop: "Arlington", kind: "green" },
      { line: "Green B · C · D", stop: "Hynes Convention Center", kind: "green" },
      { line: "Orange Line", stop: "Back Bay", kind: "rail" },
      { line: "Commuter Rail", stop: "Back Bay", kind: "rail" },
    ],
    transitNote: "Back Bay Station has the Orange Line, four commuter rail lines and Amtrak in one building.",
    market: "Real listings from Sept 2026 are on the Explore map. There are fewer here than in Allston or Brighton.",
    story: {
      label: "Everyone's neighborhood",
      title: "You share these streets with the whole city.",
      body: "Newbury Street's shops, Copley Square, the Marathon finish line and the Prudential Center bring crowds every day. That is also why police-report numbers here look high next to the number of people who actually live here.",
      stats: [["8 blocks", "of shops and cafés on Newbury Street"], ["1895", "the year the library on Copley Square was finished"], ["4", "commuter rail lines at Back Bay Station"]],
    },
    dayTitle: "A weekday in Back Bay",
    day: [
      ["Morning", "Run the Esplanade", "River paths a few blocks north of Beacon Street."],
      ["Afternoon", "Study at the library", "The Boston Public Library on Copley Square is free to use."],
      ["Evening", "Boylston and Newbury", "Restaurants and cafés, busiest on weekends."],
      ["Late", "Calmer on the side streets", "Marlborough and Beacon are mostly residential."],
    ],
    feels: [
      { label: "Crowds by day", value: "Very busy", level: 5, note: "Shoppers and visitors around Newbury, Boylston and Copley." },
      { label: "Transit choice", value: "Excellent", level: 5, note: "Green Line, Orange Line, commuter rail and Amtrak." },
      { label: "Green space", value: "Plenty", level: 4, note: "Comm Ave Mall, the Esplanade and the Public Garden." },
      { label: "Quiet streets", value: "Mixed", level: 3, note: "Residential blocks are calmer than the shopping streets." },
    ],
    around: [
      ["Newbury Street", "Shops, galleries and cafés in old brownstones"],
      ["Copley Square", "The public library and Trinity Church"],
      ["Commonwealth Avenue Mall", "A tree-lined walk down the middle of the avenue"],
      ["Charles River Esplanade", "Running and biking paths along the river"],
      ["Prudential Center", "Indoor shops and a landmark tower"],
    ],
    love: ["You want to walk to almost everything", "You ride the commuter rail or Amtrak", "You like a busy street outside and a park nearby"],
    think: ["You are looking for the lowest rent", "You need parking for a car", "Crowds and event days wear you out"],
    questions: ["Which floor is the unit on, and is there an elevator?", "Is heat included, and how old is the system?", "Is there laundry in the building?", "How loud is this street on weekend nights and event days?"],
    sources: "City of Boston RentSmart · MAPC Sept 2026 · MBTA · OpenStreetMap",
  },
];

/** Syntax: lookup by area name. Logic: undefined means "no guide yet" (none of the five offered areas today).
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
