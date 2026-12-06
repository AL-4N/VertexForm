# VertexForm design

How VertexForm looks, sounds and reads. Follow this for any change to the
site (`public/index.html`) or the trainer (`public/app.html`). The values here
are the real ones in `public/css/theme.css`, `site.css`, `app.css` and
`marks.css`; if you change a token, change it here too.

## The idea

VertexForm measures bodies, so it looks like a measuring instrument: a
drafting board. Stick figures sit on a faint grid, joints get protractor
marks with the angle in a boxed mono label, and the coach writes notes by
hand with an arrow to the body part. Everything else stays quiet navy so the grade
colours carry the meaning. (A graphite-and-paper palette was tried in
Oct 2026 and dropped: the owner prefers this navy.)

The grade scale is the brand. Coral is an F, green is an A, and that
gradient appears wherever a score lives: the logo, primary buttons, score
numbers, figures, the side rail.

## Colour

| Token | Value | Use |
|---|---|---|
| `--ink` / `--bg` | `#090d1c` | page background |
| `--ink-2` | `#0d1326` | alternate sections, figure heads |
| `--surface` / `--panel` | `#121a32` | cards, panels |
| `--surface-2` / `--panel-hi` | `#18223f` | raised controls, selected states |
| `--line` / `--border` | `#222c4e` | borders, dividers |
| `--line-2` | `#2e3a63` | stronger rules, floor lines, ruler ticks |
| `--text` | `#eef1fb` | body text |
| `--text-dim` | `#a6aecb` | secondary text |
| `--text-faint` | `#808aac` | hints, inactive labels. At least 4.5:1 on every surface, panels included (AA for small text) |
| `--paper` | `#eef1fb` | the light circle that fills a primary button on hover |

Grade scale (keep in sync with `public/js/grade.js`, which maps any score to
its exact colour):

| Score | Colour | |
|---|---|---|
| 0 | `#ff4d6d` | F, coral |
| 55 | `#ff7a45` | |
| 70 | `#ffbe3d` | C, amber |
| 85 | `#c6ef4e` | B, lime |
| 100 | `#2ee59d` | A, green |

- `--grade-gradient`: the full scale, F to A. Score bars, the thin F to A
  bar over the closing heading.
- `--go-gradient`: amber to green. The logo's "Form", the circle that fills
  a button on hover, small marks (the eyebrow rule, the rail). Never as a
  resting fill: primary buttons and selected toggles are solid paper
  (`--paper` with `--ink` text), the current nav link is white with its
  rule drawn. The grade colours are for scores; when buttons wore them
  too, they stopped meaning anything (Nov 2026, after comparing with
  Linear, Raycast and Apple).
- Letters: 90+ A, 80 B, 70 C, 60 D, below 60 F. The trainer shows A+ from 95.
- A score is always drawn in its own colour (`gradeColor(score)`), never a
  fixed "good" or "bad" colour. Colour is never the only signal: the number
  or letter is always shown too.
- No purple, no blue-to-purple gradients.
- Light: only where it's physical. The lit 3D figure, the hero's wash in
  the live grade colour and the glow behind the Form Lab figure stay. The
  Oct 2026 glows (a light following the pointer, glowing chips, haloed
  scores, cards glowing on hover, a glow under the primary button) were
  removed in Nov 2026: next to pro sites they read as a template.
- Section labels are eyebrows, not chips: mono uppercase, `--text-dim`,
  after a short lime rule (`.tag-live`).
- Trainer panels open like the homepage's sections (Dec 2026): every
  panel heading (`h2.label`) is its number in lime ("01", counted per
  screen), its name in mono capitals and a hairline to the edge. On a
  wide screen (1100 px and up) Settings and Workouts are two columns of
  panels, not one narrow stack in the middle.
- History is an instrument board (`ui/stats.js`): the overview is a strip
  of readings across the top (mono label, big number, a gauge each: the
  average's marker on the grade scale, the share of good reps, a tick per
  exercise lit when tried), and each exercise with sets is a plate: FIG
  number, its figure in its best score's colour, three readings, its chart
  on a drafting grid with the 70 and 90 lines labelled, its faults as ruled
  rows with the trend in green or amber. The gauges read in as the board
  flips (`flipBoard`).
- Results speak the same mono: the score big beside its dial, the score's
  parts as mono labels over their bars, the coach's notes labelled in mono
  after a short tick in their tone (green strengths, amber fix, lime
  target; not filled grade-colour pills, since grade colours mean scores),
  and the rep table's measurements in mono.
- The setup screen is a control panel: the demo is a plate on the drafting
  grid captioned like the library ("FIG 01 · SQUAT · GOOD FORM", set in
  `main.js openMode`), its tips ruled rows; each mode card reads out what
  it will do with the current setup ("TARGET A 90 · 1 GOOD REP", "SET OF 5
  REPS · GRADED BREAKDOWN", updated as you change it); on a wide screen
  (900 px and up) the session's controls are three columns of groups, a
  mono label over each group's choices.
- The live HUD reads from across the room (`ui/live.js`): the session
  named like a trainer screen (the mode and goal in mono, "PRACTICE · 1 REP
  AT A (90+)", the exercise below in Unbounded; a workout's step label
  takes the mode's place); the score as the hero shows it, a big number
  and letter in its grade colour on the F to A scale with a tick at the
  target and a bead that rides to each score as the needle settles; the
  counts as three mono readouts (best, reps or hold, time or resting) with
  the good-rep count under them and the rep chips as boxed readings. The
  panels are dark glass with a hairline so they read over any picture.
  (The clock's stopwatch emoji went with it.)
- The menu's side column is numbered panels that end with the ring: this
  session (only as tall as its contents), nearest unlocks, the challenge,
  and "Your numbers", one panel of three mono readouts (your average in
  its grade colour, your streak in days, your total reps) with the week's
  dots under them, where there used to be three loose stat cards.
- The workout builder is a programme sheet (`ui/workouts.js`): each step a
  ruled row with its number in mono, the exercise's figure (plain strokes),
  its choice and the amount in mono with its unit; under the steps the
  routine's real totals in mono ("3 EXERCISES · 20 REPS · 60 S HELD · 2
  RESTS OF 2 MIN"), updated as you type. Saved routines are ruled entries,
  their steps in mono. Figures hide on phones (480 px and down).
  **"Plan my next unlocks" writes the routine in front of you** (Dec
  2026, `buildIn`): the name types itself, the sheet waits with its
  numbered lines empty, then each step is written across its row piece by
  piece (figure drawing, choice, amount counting up), the totals growing
  as it lands, under a lime mono line saying what it's doing ("STEP 2 OF
  3 · DEAD HANG × 30 SECONDS · FOR DEAD HANG"). It's the real plan from
  `unlockRoutine`; any click or key finishes it at once.
- **Kept and lost** (`ui/vanish.js`, Dec 2026). Deleting for good comes
  apart: a lime cut crosses the thing and it breaks into points behind it
  that drift off and fade. A replay breaks into points along its own
  bones in its grade colour (the body turning back into tracking data), a
  routine into dust in its text colours. Only for deletions that can't be
  undone. Keeping a rep pours it into the thumbnail it's kept as: it bends
  into a funnel (far edge full size, near edge pinched to the thumbnail),
  then slides down it slice by slice, nearest first; the thumbnail settles
  with a flash. Canvas overlays for under a second; reduced motion skips
  both.
- Buttons: on hover a circle of ink grows from where the pointer came in
  until it fills the button, and shrinks back toward where it left
  (`js/ui/hover-fill.js` + `.btn::before` clip-path). Every button fills
  with the go gradient; the primary is solid paper at rest. Danger
  buttons fill coral. (A scanning beam with rolling letters was tried in
  Nov 2026 and dropped: the owner prefers this fill.)
- Texture: a fine static film grain and a vignette (the edges fall into
  the dark) over the whole page, drawn in the atmosphere's last pass
  (`site/atmosphere.js`), so they cost nothing while scrolling. The smoke
  is brightest over the hero and quiet behind words (Nov 2026: the haze
  behind every section made nothing crisp).
- Tones: sections alternate the two navies (`--ink`, `--ink-2`), and the
  page glides from one to the other as you scroll (`site/tones.js`, a fixed
  `body::before` layer fading in and out).
  Cards, figures and 3D views keep their own panel colours.

## Type

| Role | Face | Notes |
|---|---|---|
| Display | Unbounded 500–800 | section headings in two weights (the fact 700, the rest 500 and dim, `-.055em`), the hero's "every rep" 800, h3 and names at 600. At display scale: `--display-xl` (up to 7.4rem, about 6.8vw) for full-width statements, `--display-l` (up to 3.7rem, where the 1200 px column stops growing: at 4.8rem a heading beside something wrapped to five lines on a 1920 screen) for a heading beside something (the coach's cues, the Form Lab, the exercise ring); line height .92, at most 13 to 14 characters a line. The heading is the picture (Nov 2026: at 3.5rem the page looked like a template) |
| Body | Instrument Sans 400–700 | everything else |
| Measurements | system mono (`--mono`) | angles, times, readouts, rail labels. Tabular numbers |
| Coach notes | system handwriting (`--hand`) | only for the coach's notes on figures |

- Fonts are self-hosted (`public/fonts/`). Never load fonts from a CDN.
- Headings are sentence case. Never Title Case.
- Two-weight headings: the fact in white at 700, the rest of the sentence
  in `--text-faint` at 500 (`<span class="dim">`): "Eighteen exercises,
  each measured its own way." Short ones stay one weight.
- Questions, list labels and other small headings use the body face
  (Instrument Sans 600), not Unbounded.
- Body lines under 75 characters (`max-width: 60–70ch`).

## Shape

- Buttons and tabs: rounded rectangles, 9–10px radius. **No pill buttons.**
- Cards: `--r-lg` 22px (site) / `--radius` 14px (trainer). Small chips 6–8px.
- Pills (`999px`) only for things that aren't buttons: progress tracks, dots.
- Cards are outlined with 1px hairlines (`inset 0 0 0 1px var(--line)`), not
  soft drop shadows, with a faint light along the top edge (a 1px inset
  highlight and a short top-down sheen) so surfaces read machined, not
  flat. Primary buttons get a lit top edge too. Headings wrap balanced
  (`text-wrap: balance`), body text `pretty`; changing numbers are tabular. (The hero frame's single shadow is the exception.)
- Kit is drawn like the floor (`prop` on a pose, `propMarkup` in
  `figures/draw.js`): the bench under a split squat's back foot, the bar
  under a dip or a row, low parallettes under an L-sit or V-sit, the pull-up bar overhead (the pull-up hangs free,
  so it has no floor line: `ground: false`). The exercise library (`exercises.html`) is the same plates,
  one per exercise, generated from the code.
- Figures sit in ruled plates (exercises, camera setup): hairlines between
  cells, no card background or radius, a drafting grid behind the drawing
  and a mono caption (FIG 01…), like plates in a manual.
- Don't make everything the same card. Vary it: a ruled list (`.also`),
  panels, a calendar grid. Empty states share one small card (History's
  "Not tried yet") rather than one empty card each.
- Buttons that start something look like it: the setup screen's Practice /
  Analyze cards carry an arrow that fills with the go gradient on hover.
- The homepage tells the story; reference material lives on its own page.
  Camera setup, how the scoring is tested and what it can't do yet moved
  to the Guide (`guide.html`, Nov 2026), linked from the questions, the
  header and the footer.
- Say each thing once. The homepage had privacy in four places and three
  3D squats in a row (Oct 2026); now privacy is in the hero badges and the
  questions, and the 3D squat is the hero plus the pinned story. Before
  adding a section, check what already says it.

## Figures and marks

The stick figures (`js/figures/`) are the main visual. Keep them consistent:

- Limbs 7px, round caps and joins, stroked in the live grade colour.
  Far-side limbs at 38% opacity. Head: radius 19, filled `--ink-2`.
- Floor: `--line-2`, 2px. The ideal form is green `#2ee59d`.
- Drawn in light: the 2D figures (exercise plates, the small drawings, the
  Form Lab) glow in their own stroke colour (`#fig-glow`, an SVG filter
  in the page's defs), so they read as the same light as the 3D figure.
- Drafting grid behind figures: 1px lines every 24px at 6% opacity.
- Protractor (`angleMark`): thin arc, a tick every 10° (longer every 30°),
  the angle in a boxed mono label.
- Dimension marks (`levelLine`, `offsetMark`): dashed reference lines,
  uppercase mono labels ("PARALLEL", "12° OFF LINE") in a box.
- Coach notes (`coachNote`): handwriting, slightly rotated, a hand-drawn
  arrow to the body part. Green arrow for a good rep, amber for a fix. The
  note says the real cue, never filler.
- Icons are drawn SVG (stroke `currentColor`). **No emoji icons.**

## Motion

- **Every curve is a named easing graph** (`js/ui/ease.js`, from
  easings.net): in / out / in-out × sine, quad, cubic, quart, quint, expo,
  circ, back, plus `outBackSoft` (a smaller overshoot). In CSS they're
  custom properties (`var(--ease-out-cubic)`, in theme.css and site.css);
  in the Web Animations API `CURVE.outCubic`; per-frame code uses the
  exact functions (`ease.outCubic(t)`). Pick by what the motion does:
  arriving and settling: cubic-out or quart-out; fast arrivals that land
  softly: expo-out; pops and stamps: back-out (soft for small things);
  leaving: cubic-in or quart-in; travelling from A to B: in-out cubic;
  pulses: in-out sine; linear only for constant motion (spinners, timers,
  live meters). No unnamed `cubic-bezier()` or keyword `ease` in the code:
  `tests/ease.test.mjs` fails on them and keeps the CSS and JS in step.
- Every screen change and moving element slides with a directional motion
  blur (`js/ui/motion.js`, `slide()`).
- Scrolling: menu-link glides and fast hand scrolls blur vertically
  (`js/site/motion-nav.js`); slow reading-speed scrolling stays sharp.
- The side rail's fill eases toward the scroll position every frame, so it
  never jumps. The rail rests as a thin strip (the ruler, ticks, fill) and
  pops out over the page only when pointed at or focused (an automatic
  pop-out on each new section was dropped in Nov 2026). Opening: the panel opens out on
  cubic-out and the labels slide in one after another on quart-out;
  closing is cubic-in.
- Signature moments (each tied to what VertexForm does, not decoration):
  - **"It finds you"** (`site/hero3d.js`): once per visit, after the
    calibration intro, the hero figure's tracked points pop in, then its
    bones of light draw out between them. When the engine grades a rep,
    its score counts up the scale and the figure, and the smoke around it,
    take that grade's colour.
  - **Written notes** (`coachNote` with `write`): the coach's note is penned
    in line by line, then its arrow draws to the body part. Only when the
    cue is new.
  - **Gauge settle** (`spring` in `ui/motion.js`): values that jump (a Form
    Lab preset, the live grade badge) swing a little past and settle, like a
    needle.
  - **Count up the scale** (`results.js`): the final score counts from 0,
    taking each grade colour on the way, the letter dropping in at each grade.
  - **Rolling digits** (`ui/digits.js`): changed digits roll up or down with
    a vertical motion blur (dashboard stats, the live rep counter).
  - **Gliding toggles** (`ui/segmented.js`): one highlight slides between a
    toggle group's options with a horizontal motion blur.
  - **Five skill paths** (`js/skills.js`): Push, Pull, Legs, Core and
    Conditioning, 32 skills. Tracked ones unlock from real saved sets
    (push-ups, pike push-ups, dips, squats, lunges, Bulgarian split squats,
    pistol squats, planks, side planks, hollow holds, mountain climbers,
    jumping jacks, dead hangs, Australian rows, negative pull-ups, pull-ups,
    L-sits, V-sits); the rest say "Not tracked yet". The menu's
    "Nearest unlocks" card names the two you're closest to, what's left in
    words ("3 more reps, 2 more points on the average") and a Train button.
    The workout builder's "Plan my next unlocks" fills a routine with the
    exercises behind your nearest unlocks at their goal amounts
    (`unlockRoutine`). Tree cards are large (236 px, 42 px flowers) on a wide
    screen (up to 1600 px), with a thicker trunk.
  - **A skill's panel shows your best try as meters** (`progressOf` in
    `skills.js`): reps or seconds, and the average, each against the goal,
    from your closest real set; they fill as the panel opens, "met" when
    reached. Its Train button opens that exercise.
  - **Path cards show their tree in small** (`miniTree` in `ui/skills.js`):
    trunk, branches and the same blossoms, buds and twigs as the full tree.
  - **A path card zooms into its tree** (`zoomIntoTree` in `ui/skills.js`):
    one continuous move (0.82 s, in-out cubic): the tree's panel opens out
    of the card's little map by a clip while the little tree grows with it
    toward where the 3D tree stands and fades as that takes over; the other
    cards part away from the one you pressed. The 3D tree is mounted held
    and starts growing as the move lands (`play()`), while the header and
    the skill panel assemble round it. (Nov 2026: it used to stop on the
    card for half a second and fly with a blur.) Use this
    for any card that opens a screen of its own: the card becomes the
    thing it opens.
  - **The exercise picker is an instrument** (`ui/menu.js`), not a list of
    cards: a drafting-board stage where the exercise you point at does its
    rep live (big outlined index number rolling, a gauge of your best in
    its grade colour, a Train button), beside a dial of huge outlined names
    on a ruler. The pointed-at name fills with the go gradient and shows
    its hint while a glowing marker springs to it; the others tip back and
    fade by distance like a drum. The chosen name fills with ink left to
    right; the marker stretches like a needle as it travels; the old figure
    leaves through a blur as the new one arrives; the best score counts up
    the scale with its arc; the stage leans to the pointer with its grid
    sliding behind the figure. Clicking a name trains it at once, and its
    stage becomes the setup panel: the flying figure keeps doing its rep in
    step with the stage (`mountLoop`'s `start`), and lands on the setup
    demo's figure in the same pose and size.
    On a wide screen (≥1180 px, motion allowed) the names become a **ring
    of cards** (`ui/picker-ring.js`), the same instrument as the homepage's
    ring: the stage stands above the centre of a tilted, elliptical ring of
    18 cards (each with its figure, number, name and best) that always
    face you; the back of the ring passes behind the stage. It turns on its
    own (0.06 rad/s), stops under the pointer, and the wheel, a drag, the
    arrow buttons or the arrow keys turn it and settle a card at the front.
    The front card is the one on the stage; a focused card turns to the
    front; Enter or a click trains it. The first time, the cards fly out
    from the stage and wind into place, then a glint runs round the ring
    both ways from the front card. A card catches a glint (a diagonal band
    of light with a faint lime edge, on its `::after`) as it turns to the
    front and when you point at it. Narrower screens and reduced motion
    keep the dial.
  - **Trainer screen moments** (`ui/flair.js`), each different:
    an **exercise card becomes its setup panel** (the card stretches to the
    demo panel while its stick figure hops into the demo figure, then the
    rest drops in like dominoes); the **results grade lands like a stamp**
    (slams down, a ring of its colour shocks out, the card jolts); the
    **history board flips** (stat cards flip down in turn, charts draw their
    lines and pop their dots, unlocked achievements catch a glint); and
    **challenges deal out** from a stacked deck while the calendar's days pop
    in as a wave.
    A **new best** lands just after the grade's stamp ("New best!" pops in
    with a green pulse and amber-to-green sparks, `bestBadge`), and each
    **skill unlocked** toast carries the tree's blossom and a spark burst
    (`sparkle`).
  - **The results grade sits in a dial** (`results.js`): a protractor-style
    gauge round the letter (ticks every 10, the F to A bands marked) sweeps
    with the count-up, a bead riding its end in the live grade colour and
    each band's letter lighting as it passes; the letter it counted up to
    lifts off and slams down (`stamp(..., { lift: true })`, never blanking
    the dial), and the dial flashes as the stamp lands and "Go again" catches a glint. The **rep chart draws
    itself** when it comes on screen (`drawRepChart`'s `p`): the target
    line runs across, each bar grows a little past its height and
    settles, its number pops, then the best rep gets a "BEST" bracket.
    The cards below land like sheets laid on the board (a slight turn,
    settling); the coach's tip rises in word by word; each fault shows
    the set as a row of dots that light on the reps it was flagged in.
  - **Results bars grow in** one after another, numbers counting up with them;
    the **menu's exercise cards rise in** the first time it shows; the **rest
    ring** refills with a spring on "+15 s" and its last 3 seconds stamp.
  - **The countdown stamps** (`ui/live.js`): 3, 2 and 1 land like the results
    grade, each with a ring climbing the scale (amber, lime, green).
  - **The skill tree blooms** (`ui/skills.js`, `.tree.growing` in
    `app.css`): each path is drawn as a tree growing up from a trunk.
    Opening one grows the branches tier by tier, then flowers open on the
    unlocked skills (paper petals, green heart), the next skill shows an
    amber bud, untracked and locked ones are bare twigs. A small blossom
    sits on each branch between two unlocked skills.
    On a wide screen (>900 px, motion allowed) the tree is **a real tree in
    3D** (`ui/tree3d.js`, Three.js): a trunk from the ground and tapered
    branches spread round it by tier, lit green out of unlocked skills,
    dashed toward ones that can't be tracked yet. Every skill grows its
    own short stem out of the wood (skills on the trunk alternate sides),
    so nothing sits inside the trunk, and the stem carries a spray that
    faces you and sways a little: three flowers of different sizes
    (cupped petals, pale green at the base to paper white, a green heart
    and amber stamens) with two buds when unlocked, a big amber bud with
    its petals just parting when next, dormant buds on a bare twig when
    locked. A branch between two unlocked skills flowers along its length.
    Leaves along the
    branches you've earned, so the tree leafs out as you unlock; roots and
    a protractor ring on the drafting floor. Opening it grows the trunk,
    then each tier, each flower opening as its branch arrives, while the
    camera cranes up from the roots, about two seconds from the ground to
    the last flower. Each skill has a label pinned by a
    leader line: its name, **the workout that trains it** ("Push-up × 15 ·
    avg 90+", with that exercise's figure in the status colour) and its
    status. As a label arrives its leader draws out, the name's letters
    rise one by one from their word's mask, the workout line wipes in and
    the status follows; the panel's heading rises letter by letter each
    time a skill is picked; a label's box wipes open from its leader as
    its name rises, rather than showing empty first. It turns slowly; drag to turn it, pointing at
    a label stops it, and picking a skill swings it to the front and
    lights its branches down to the trunk. Labels on the far side dim and
    can't be clicked. Narrow screens, reduced motion or no WebGL keep the
    flat tree.
- **The hero can grade a half squat**: under the readout, a Full / Half
  squat switch (squat only) swaps in the half-squat clip, so you watch the
  same engine score it in the 70s (coral to amber) with a fix note.
- **The hero is a 3D scene** (`site/hero3d.js`, `figures/scene3d.js`): a
  simulated person does each exercise on the drafting floor; the camera
  leans toward the pointer and drag spins it; picking an exercise whips
  the camera round (about 100°) and lets it coast to a stop. Every score shown is the
  real engine's (`tools/make-rep3d.mjs`, `tests/rep3d.test.mjs`).
- **"How it works" is a pinned scroll story** (`site/story.js`): the
  section holds still while scrolling walks one 3D squat, drawn in light
  like the hero's (a WebGL layer over the story's 2D canvas, which keeps
  the floor, points, angle and note), through the four steps and moves the
  camera round it. Progress is eased, so a flick glides.
  Changing step is impossible to miss: the old step's words fly up out of
  their line masks while the new step's rise in (reversed when scrolling
  back), a big outlined step number rolls over like an odometer, the fact
  chip flips, and the meter lights the step. About 3.3 screens of scroll.
- **Tones blend** (`site/tones.js`): the page colour glides between the two
  navies to the tone of the section under the middle of the screen. The
  alternate navy is a fixed layer whose opacity fades (GPU only, no page
  repaint), so section boundaries never stutter.
- **Skill paths roll past like a project carousel** (`site/paths.js`):
  the section pins and scrolling rolls through the five paths one at a
  time. A big card holding the path's real tree (the trainer's `miniTree`,
  this browser's progress if any) tips back over a drum, bending with
  scroll speed (its top and bottom edges bow in) and blurring as it goes;
  the middle column ("N°01 / 05", the name, real counts, a button into
  that tree via `app.html#tree-<id>`) swaps with it; a glossy tile with a
  grade-colour rim shows the goal skill's flower, tumbles past the other
  way and leans toward the pointer. When scrolling stops between two
  paths it glides to the nearer one. Each arriving path grows its tree
  (trunk, then branches from the ground up, then flowers and buds pop),
  its name rises in letter by letter, its tags pop and a light band
  sweeps the glass; a glare follows the pointer and the tree sits a
  little behind the frame. A tick rail along the bottom fills as you go.
  Reduced motion: a plain list.
- **Homepage setup and questions**: the trainer's three camera-setup
  steps, each a small plan drawn in stroke by stroke as it arrives; the
  questions open with a height glide while the answer unblurs (`site/faq.js`).

- **Reading progress** (`site/progress.js`): under 1400 px, where there's
  no side rail, a 2 px hairline under the header fills with the go
  gradient as you scroll, easing so jumps glide; its tip is a bead that
  brightens while moving and dims at rest.
- **Loops idle when nothing moves**: every per-frame loop on the homepage
  stops, or skips its writes, once its inputs stop changing.
- **Smooth first**: a fast scroll through the whole homepage drops about one
  frame in 660 on a normal machine (Nov 2026). Nothing reads the page's
  layout while it scrolls (no ScrollTrigger; reveals use IntersectionObserver;
  scroll effects write from the one scroll measure), off-screen plain scenes
  are skipped by the browser, and the scene edges have no glow filter.
  At rest the page does no style, layout or paint work except where
  something is moving (the hero's figure, the ring turning).
- **A frame budget** (`site/budget.js`, Dec 2026): on a machine that can't
  keep up (60% of the last 2.5 seconds on frames slower than 24 ms), the
  extras step down one at a time and come back after a long run of good
  frames: first the ink goes and headings and leads arrive as whole blocks
  instead of letter by letter, then the depth field goes and the exercise
  ring only turns with the scroll, then the smoke holds still. The figures,
  the scenes and every score stay. A fast machine never sees it. Measured
  with the CPU slowed 8× on a fast scroll: frames over 50 ms down by about
  a third against the previous build, and by half with every extra held
  off (`?budget=3`).
- **One scroll measure** (`site/scroll-progress.js`): everything that moves
  with the scroll reads the same 0 to 1 numbers (overall, and per section),
  and the page is measured only when its layout changes, so scrolling never
  re-measures the page every frame. **The 3D stage** (`site/stage.js`) is a
  fixed canvas behind the content for a model that travels down the page;
  it shows nothing until a model is plugged in (`?stage` shows a stand-in).
- **Links land where they point**: `index.html#faq` from another page ends
  with the section under the header, even though the story and skill paths
  grow after the page loads.
- **Smooth scrolling** (Lenis, `site/smooth.js`): wheel and trackpad
  scrolling glide; touch stays native. Paused while a popup is open.
- **Headings rise in letter by letter** from their line's mask, no blur,
  each letter tipping back slightly and settling as it lands (GSAP
  SplitText, `site/scroll-fx.js`): the hero's on load, each section's the
  first time it comes on screen. **Lead paragraphs light up word by
  word** (dim to full, at reading pace) as their section lands, and each
  **section rule's name** rises letter by letter as its hairline draws.
- **Cards rise in** group by group as they enter (ScrollTrigger batch), and
  the hero has depth on the way out: the copy drifts up faster than the
  page while the 3D scene sinks and fades.
- **The figure is drawn in light** (`figures/glow.js`, used by the hero's
  `figures/figure-gl.js` and the stage): the same stick figure as the
  drawings, in 3D. Each bone is a thin white-hot core inside a soft tube
  of light in the live grade colour, the head a ring that always faces
  you, a bright point on every tracked joint, a pool of its light on the
  floor, and faint trails behind the hands and feet, so a rep leaves a
  light-painting of its path. Additive, so it reads on the dark page. (A
  realistic MakeHuman mannequin was tried in Nov 2026 and dropped: the
  owner prefers the stick figure.)
- **The hero is a lit set** (`figures/light-stage.js`, via `GLFigure` with
  `{ stage: true }`): a cone of light falls from above onto the figure in
  its live colour, dust drifts up through it, the figure is mirrored as a
  short faint smear in a glossy floor, and the whole render blooms (its
  light spills softly into the dark: two blurred levels added back, written
  in plain Three.js, no post-processing library). A machine that can't keep
  up for about two seconds loses the bloom and keeps the rest.
- **The page has depth** (`site/depth-field.js`, on the stage after the
  smoke): a tunnel of faint tracking points and, at middle distance, six
  stick figures made of 33 points standing along the way, as if other
  people were being measured. The camera flies forward through it as you
  scroll (the page scrolls in) and leans toward the pointer. Points fade
  in out of the distance and out as they near; sparse in the middle where
  the words are. Wide screens; still with reduced motion.
  **Hyperspace** (Dec 2026): when the camera flies fast (a flick, or a
  menu link that jumps several scenes) every point streaks back toward
  you into a line as long as the speed, brightest at the point, so a jump
  reads as travel through the tunnel; reading-pace scrolling stays
  points. Gone at budget level 2 with the rest of the field.
- **The hero is an instrument** (wide screens, `index.html` + `site.css`):
  full screen, its corners spreading with the screen up to 1680 px (the
  homepage header lines up with them; everything below keeps the 1200 px
  column), its foot (the lead, the depth switch) on screen at rest, the figure in the middle on its protractor floor, a horizon
  line through it carrying live readings in mono (points, the measured
  angle, the rep, the view angle to a tenth of a degree), three quarters
  of an orbit round it that turns with the camera, faint crosshairs. Top
  left a mono tag; top right a two-line spec, the exercise as one huge
  lowercase word that rolls in when the figure changes exercise, the
  exercise index (01 SQUAT…) and the buttons; bottom left the headline in
  two weights ("every rep" huge); bottom right the score, big, glowing in
  its grade colour. Narrow screens stack it in reading order.
- **The atmosphere** (`site/atmosphere.js`, on the stage): slow smoke
  behind the whole page in deep navy, teal, blue and green with a faint
  warm vein (domain-warped noise at a quarter of the screen's resolution),
  brightest over the hero, drifting as you scroll, leaning away from the
  pointer, lit around the hero figure in its live grade colour. Over it,
  **ink** (`site/ink.js`, a stable-fluids simulation on the GPU): moving
  the pointer pours ink in the brand's colours along its path and stirs
  it, scrolling stirs it, and now and then a drop falls in on its own. It
  stays faint ink in dark water: a thin trail, one colour at a time
  changing slowly, gentle eddies, gone in about a second, never more than
  32% cover, a drop every 5 to 9 seconds. (Nov 2026: the first version
  was too busy behind the text.) Never purple. Reduced motion: one
  still frame of smoke, no ink.
- **The figure on the stage** (`site/stage-body.js`, wide screens): beside
  the questions its bones draw out, then your scroll scrubs one squat (a
  boxed tag on the knee reads the angle) while the camera walks round it;
  beside "Try it on your next set" it raises its arms in a jumping jack,
  ending in green at the bottom of the page. It travels with its section,
  in the free space measured beside the text.
- **The calibration intro** (`site/boot.js`): the first visit in a
  session (not a link into a section, not reduced motion). It powers on
  in CSS from the first paint (the drafting grid spreads out from the
  middle, crosshairs draw across, the wordmark rises letter by letter
  behind, huge and outlined; that markup is in index.html), then
  MediaPipe's 33 points come in from a cloud scattered in 3D depth and
  lock onto a standing figure one by one, top to bottom, each with a
  small ring pulse, while the figure turns from side-on to face you, a
  big outlined counter climbs to 33 and a mono readout gives each
  point's coordinates. The bones draw in, the head's ring closes, a soft
  scan line passes down. At 1.9 s it locks: viewfinder brackets snap
  round the figure ("Locked · 33 / 33"), the counter flashes green, the
  horizon brightens and "Form" fills faintly from the bottom up. Then
  the screen splits along the horizon (the hero's own) while the figure
  turns into the hero's figure joint for joint (`morphIntoHero`, a canvas
  for a second): every point travels to its joint on the hero in the hero
  camera's view (`scene-state.js` `heroJoints`, from hero3d.js), the body
  turning on the way (the offset from the middle swings round, cos/sin, so
  the shoulders and hips narrow into the side view), the head's ring
  settling onto the hero's, lime easing to the hero's colour, a three-frame
  motion-blur trail while it moves fast; it keeps following the moving
  hero while it fades as the hero's figure assembles under it. The
  wordmark's letters fly off.
  At least 2.5 s, at most 5 s; it waits for the hero's 3D and the fonts.
- **Trainer screens change without an empty frame** (`ui/screen-fx.js`,
  called by `showScreen`): the old screen is held where it was and sinks
  back (forward: up and smaller; back: to the right) while the new one
  opens out of the button you pressed on a solid backdrop (or slides in
  from the left, going back). Then the header assembles: the back button
  slides in with a motion blur, the title's letters rise from their mask,
  the header buttons pop in, the grade-scale rule draws left to right.
  Then each screen's own pieces: the skill-path cards deal in (a slight
  tip settling) and grow their little trees (the wood draws up from the
  ground, the flowers and buds pop); workout steps slide in one after
  another; settings cards rise and their rows cascade; History keeps its
  flip board; the tree's skill panel comes in from the right.
- **Things grow out of what you clicked** (`ui/popup.js`): exercise-card
  popups, the trainer's confirms and onboarding (the page behind blurs and
  dims; closing runs back into the trigger); trainer screens grow out of
  the button or card that opened them (`showScreen`, `growFrom`), or out
  of the middle when nothing was pressed, as a panel that dissolves while
  the content rises (`wash`), so there's never an empty pause; the skill-tree panel grows out of
  the skill you picked; "Target reached" bursts out as a circle; toasts pop
  open from a dot and close back into one.
- **The footer wordmark** is as wide as the page, outlined "Vertex" and a
  gradient "Form", cut off by the bottom edge, and rises into view as you
  reach the end (scrubbed by scroll). The closing scene steps back and
  fades as the footer comes up, so nothing stands half under the header
  at the very bottom.
- **Blur only where something is moving fast**: directional motion blur on
  slides, screen changes, nav glides and rolling digits (the owner's rule).
  Things arriving (headings, cards, answers, section numbers) rise cleanly
  with no blur: blur-in reveals were the most "AI template" thing on the
  page. Live background blur (a
  frosted nav) is not used: it costs every frame.
- **Stages open out of a frame** (`scroll-fx.js`): the Form
  Lab stage grows from a narrow, rounder frame to full size as you scroll
  to them (clip-path, scrubbed).
- **Coach cues show the voice** (`site/coach.js`): while a cue plays, its
  card lights in its score's colour and the play button becomes five bars
  moved by the real audio (an analyser on the coach's output).
- **Scores count up the scale on the homepage too** (`scroll-fx.js`): the
  scoring test results and example chips climb from 0 through each grade
  colour as they come into view; the example chart's bars grow up in turn.
- **The page scrolls in, not down** (`site/scenes.js`, ≥1100 px wide and
  ≥620 px tall, motion allowed). Every section is one full-screen scene,
  and you never scroll down through one to read it: a plain section's
  content sits in a sticky frame that holds still for half a screen of
  scroll, fitted to the screen (scaled down a little if taller); a pinned
  section (the exercise ring, the story, the skill paths) rests where its
  stage fills the screen, its rule pinned at the top, and the story's and
  paths' heading is a title card over the dimmed stage that zooms out
  past you as you go on. Between scenes the page holds still for one
  screen of scroll while the next scene is revealed over the last
  through a measuring shape, with a glowing instrument edge riding it
  (one fixed SVG, `makeEdge`), while the old scene falls back into the
  dark under it. They take turns: a protractor sweep (a wedge opening
  clockwise from twelve o'clock, its angle read in a boxed label), a
  calibration scan (a line passing down, "SCAN 62%"), a portal (a circle
  with protractor ticks), ruler slats (nine bands opening from their
  middles, left to right) and the horizon opening from the middle line.
  From the hero the portal opens out of the figure itself while the hero
  grows round it and its 3D camera swings round the figure
  (`site/scene-state.js` `heroTurn`, read by hero3d.js). (Nov 2026: a
  cube / door / flip set came first; the owner wanted it more creative.)
  Text leaves and arrives with the scene, every time (each section's
  `data-scene`: before / in / after, set by scenes.js, turned into CSS
  transitions): as a scene goes its heading letters fly up out of their
  masks (cubic-in), its lead's words drop away and its label lifts out,
  then the rest of it fades (gone by 70% of the reveal, so it never shows
  through the next); once the next lands its letters rise in (expo-out),
  its words light up in turn and its label lifts in. Scroll back up and
  the letters drop back below their masks. Stop between two
  scenes and the page glides to the nearer one. Links land at a scene's
  top (`scroll-padding-top: 0` with scenes). One transform and one opacity
  on the two sections at a boundary; scroll-progress.js measures layout
  boxes (offsets) so a measure mid-transition isn't thrown off. Narrow
  screens and reduced motion keep the plain page. Measured 60 fps.
- **An ink trail shows you're moving through words** (`site/ink-trail.js`):
  where a screen is only text, a hand-drawn line of ink runs down the
  left margin as you scroll (a faint bleed, the ink in the go gradient
  from amber to green, a wet highlight), its tip a drop that stretches
  while it runs, splatter landing (back-out) as it passes, over a dotted
  guide showing how far is left. In a homepage text scene (scoring,
  coaching, setup, limits, the closing band; not the Form Lab
  or the questions, which have a figure) it measures the scene's hold,
  "Scroll" at its head and "Next" plus the next scene's name at its foot,
  reading up the margin beside the line (written across, it ran into the
  content next to it).
  On the info pages (exercise library, What's new, Privacy; wide screens)
  it runs the whole page in the margin with a blot at each heading that
  fills once you've reached it. The drawn ink follows the scroll with a
  short lag, so it flows.
- **Spin blur**: the trainer's picker ring blurs its cards a little with
  their speed when flicked fast (CSS blur per card, in half-pixel steps,
  gone as it settles). Not on the homepage's ring, which the scroll turns:
  blurring its 18 3D cards every frame made fast scrolling stutter.
- Animations move transforms and opacity, not layout: the results bars and
  the skill meters grow by scale, the intro's scan moves by translate.
- **The exercise ring** (`site/ex-ring.js`, wide screens, motion allowed):
  all eighteen exercises as cards on a tilted ring round the section's
  heading. The section holds still while the scroll turns the ring; it
  also turns slowly on its own, pauses under the pointer, and a card that
  gets keyboard focus turns to the front. Cards always face you; the back
  of the ring fades behind the heading. The five main cards open their 3D
  popup; the other thirteen link to their plate in the library. A mono
  reading names the card at the front. Narrow screens and reduced motion
  keep the grid. **It has weight** (Dec 2026): drag it sideways and the
  front card follows your hand; let go mid-swing and it keeps that speed,
  slows on friction and settles a card at the front. A drag never counts
  as a click; holding still before letting go throws nothing.
  **The small cards turn over** (Dec 2026): click one of the thirteen
  and it comes to the front, grows a little and turns on its vertical
  axis like a part turned over to read its label. The back is a spec
  plate in the library's language: FIG number, name, view and kind in
  mono, then ruled rows of what the engine scores, what it flags and the
  skills it counts toward (generated from the trainer's code,
  `site/ex-facts.js`), with Train and the library plate. A turn-back
  button, Esc, a click on the plate, scrolling on or a drag turn it back;
  one at a time.
- **Section rules** (`site/sections.js`): each section opens like the
  hero's instrument: "N°01" and the section name in mono on the left, a
  hairline that the scroll draws across as the section arrives, ending in
  a dot, and on the right a reading counted from the section itself ("18
  exercises", "4 steps"). Numbered as the side rail numbers them. (They
  replaced the big outlined section numbers in Nov 2026.)
- **Exercise cards do their rep on hover** (`site/card-reps.js`): the
  still figure is swapped for the trainer's live loop, coloured by its live
  score (coral at the top, green at depth), and swapped back on leave.
- **Reaching an A in the Form Lab** (`site/lab.js`): the moment your
  sliders take the score from below 90 into an A, the number stamps down,
  and a green ring shocks out.
- **The tracker's lens** (`site/lab-lens.js`, Dec 2026, fine pointers):
  point at the Form Lab's figure and a drop of liquid follows the pointer,
  showing what the tracker sees under it instead of the coach's drawing:
  each joint as its MediaPipe landmark number (25 the near knee, 26 the
  far one), its position in the frame as the 0 to 1 numbers the engine
  reads, the bones as dashed links, on a dark grid with a lime edge. The
  drop is four circles chasing the pointer at different speeds merged by a
  goo filter, so it stretches when you move fast and pulls back round when
  you stop. Every number is measured from the figure on screen.
- **The story hands over**: as "How it works" ends, its pinned scene shrinks
  back and fades while the next section comes up. **The hero's scroll cue**
  is a short gradient line that empties as you scroll out (wide screens).
- **A drawing becomes the 3D model** (`site/expop.js`): opening an
  exercise card, its flat figure flies into the popup and lands on the 3D
  figure, which waits in the same pose seen from the side (the webcam's
  view), dissolves into it, then the camera swings round as the floor and
  protractor come up and it starts moving. Closing runs it backwards: the figure
  turns back to the flat side view and the floor fades, then the popup
  folds into the card (`openPopup(..., { beforeClose })`).
- **Page changes open as a circle** from where you clicked (home ↔
  trainer), .9 s on one smooth curve that moves from the first frame,
  sized to just reach the farthest corner, with a glowing green rim riding
  its edge (scaled by transform); the old page sinks back toward the click
  and dims. No blur: blurring two full-page snapshots every frame made it
  stutter. Hovering a link to the trainer pre-renders it (speculation
  rules), so the circle opens onto a page that's already there: the inline
  `pagereveal` script in each page's head + `css/transitions.css`.
  **Between the reading pages** (home, library, guide, What's new,
  Privacy; Dec 2026) it's a flight instead: the page you leave rushes
  past you toward the point you clicked, growing and thinning out, while
  the next comes up out of the distance, dim at first. You step into the
  trainer, but move through the site. (`page-transition.js` stores which
  kind with the click.)
- **The library's figures are found by the camera** (`site/library.js`,
  Dec 2026): as a plate reaches the screen its figure opens out of the
  middle like a viewfinder (clip-path) while four lime corner brackets
  spread to the cell and dim, then its strokes draw in.
- **No custom cursor.** Tried twice in Oct 2026 and removed at the owner's
  request: the Mac pointer kept showing alongside it. Use the system pointer;
  `cursor: grab` on things you can drag.
- **Removed in Nov 2026, don't bring back**: click sparks and magnetic
  buttons (`sparks.js`, `magnet.js`), the scrolling fact strip
  (`ticker.js`: it repeated the hero and its clip count went stale), cards
  that tilt toward the pointer with a sheen (`tilt.js`), text that decodes
  from random glyphs (`decrypt.js`, `ui/scramble.js`), and the light that
  followed the pointer (`glow.js`). All were React Bits style effects; side
  by side with Linear, Raycast and Apple they were what made the page look
  generated. The closing band was a full grade-gradient wall; it's now a
  quiet close with the scale as one thin bar.
- **The hero's exercise switch is a ruler**: a hairline with the chosen
  exercise marked by a short bar in the live grade colour, not boxed tabs.
- **Not the template look.** Before adding motion, check it isn't one of
  the stock "AI site" tells: blur-in on every reveal, sparkles or confetti
  on every click, scrambled text everywhere, glow on everything, the same
  fade-up stagger on every block. Each effect should belong to one place
  and say something about measuring a body.
- Nothing loops just for decoration: the figures are always doing an
  exercise, and only while on screen.
- `prefers-reduced-motion`: everything jumps straight to its end state.
- Nothing flashes on load: the hero headline is hidden from the first
  paint until it rises (`split-wait`, set inline, never longer than 2.5 s),
  the flat fallback figure only shows if the 3D hero hasn't loaded within
  2 s, and placeholders are dim dashes, not made-up scores.
- Popups that fly a figure land it on the same pose: the exercise popup
  flies the card's still drawing (the bottom of the rep), not whichever
  frame its hover loop was on.

## Layout

- Content width 1200px, gutter `clamp(1.25rem, 4vw, 2.75rem)`.
- 1400px and up: the side rail (a ruler with one tick per section) replaces
  the header links; it rests as a 44px strip and pops out over the page.
- 860px and down: header links hide. 480px and down: Settings is just a gear.
- Every page works at 375px wide with no sideways scroll.
- Short screens are designed too (Dec 2026): on a 1280 by 800 laptop the
  scenes that were scaled down to fit (the Form Lab to 76%, too small to
  read) put their lead beside the heading, editorial style, the Form
  Lab's figure takes the height it has: each scene is now at 92 to 100%
  of its size, and full size from 1440 by 900.
- Coaching and training are one scene (Dec 2026: seven scenes were a long
  scroll). The heading runs across the top, the lead heads the voice
  switch and its three cues, and beside them the ways to train are a
  ruled sheet: a lime number, the name, one line on what it does and a
  reading on the right in mono (example scores, or the real limits: "UP
  TO 10 STEPS"), like the trainer's setup cards. Full size on a 1280 by
  800 laptop. The old training section's `#progress` is the right
  column, and links to it land on the scene (`motion-nav.js`).
- Safari is checked (Nov 2026, Playwright's WebKit 26.6): every page at
  390 and 1440 px loads with no errors or overflow, the scenes, WebGL
  (half-float ink, bloom), clip-path reveals and the trainer's 3D tree
  render as in Chrome, and the e2e suite passes on it
  (`E2E_BROWSER=webkit`). Firefox is not checked yet.
- Long single words never break mid-word: the skill path names are
  separate letter spans, so a long one ("Conditioning") is sized to fit
  its column (container units) instead of wrapping.
- Phones are designed, not a fallback (Nov 2026): under 1000 px the hero's
  figure fills the first screen (about two thirds of it, in its cone of
  light) and the headline sits over the foot of its stage on a fade; at
  620 px and below the exercise cards and the smaller exercise figures
  are rows you swipe, snapping card by card, edge to edge,
  the next card peeking in, and the rows bend round a cylinder (Dec 2026,
  the phone's version of the exercise ring): each card turns away and
  dims toward the edges and lies flat where it snaps, a scroll-driven
  animation on the row's own scroll (nothing on the main thread; flat
  where the browser lacks it). The homepage is about 3,000 px shorter on a
  phone.
- Phones (480px and down) in the trainer: header buttons never wrap (the
  title wraps and centres; a row of actions drops below it), option rows
  put the label above its choices, and the menu's links scroll in one row.
- Loading: a skeleton of the same shape and height as the real content,
  shown only if loading takes over 150 ms.
- The footer is a small sitemap on every site page: the brand line, then
  Train, Learn and About columns of links (mono uppercase heads), and a
  credit line under a hairline. Generated pages copy it from `index.html`
  (`tools/page-shell.mjs`), so change it there.
- Other pages: the exercise library, What's new and Privacy share the
  homepage's header and footer (`tools/page-shell.mjs`); the 404 is a
  single centred block on the drafting grid with a solid homepage button
  and two outlined ones, every path absolute.
- Fonts used above the fold are preloaded in each page's head (the
  homepage: Unbounded 800, 700, 500 and Instrument Sans 400; the trainer:
  Unbounded 700, 600 and Instrument Sans 400, 600), and each family has a
  fallback sized to match it (`css/fonts.css`: Arial with size-adjust and
  metric overrides, measured against the real fonts), so text takes the
  same room before and after the web fonts arrive. Measured Nov 2026:
  homepage layout shift 0.03 on desktop (was 0.14), the trainer's first
  screen at 1.5 s on a 4G phone (was 3.9 s: its static title used to wait
  for JavaScript as a skeleton). Module preloading was tried and dropped:
  on a slow phone it took bandwidth from the CSS and fonts.
- Share card: `public/og.png` (1200 by 630), drawn by `tools/make-og.mjs`
  in the hero's language (Dec 2026): the headline in its two weights with
  "every rep" huge, mono labels in the corners, the squat drawn in light
  under a cone with its knee protractor (the angle measured from the pose)
  and a plate caption, the F to A scale with its letters along the foot.
  The exercise count is the real one. Canonical and share URLs are the clean
  ones (`/exercises`, not `/exercises.html`: Cloudflare redirects those).
- Icons: `favicon.svg`, plus `favicon.ico` (16, 32 and 48 px, rendered from
  it by `tools/make-favicon.mjs`) for browsers without SVG icons and
  anything asking for `/favicon.ico`; every page links both and the
  touch icon. `color-scheme: dark` on the root, so native scrollbars and
  form controls are dark. Focus is a 2px lime ring on every page, the 404
  included; selection is green at 30%.

## Voice

- Spoken lines are the recorded Kokoro clips (`public/audio/`), never the
  browser's speech. All spoken text lives in `public/js/coaching.js`; new
  text needs `npm run voice`.
- Personalities: Chill (Heart, calm), Hype (Bella, energetic), Coach
  (Michael, firm).

## Writing

- Say what it does, in plain words. "Your webcam grades every rep from 0 to
  100", not a slogan.
- Headings state a fact ("How the scoring is tested"), not a slogan
  ("A score that means something").
- **No em dashes.** Use a colon, comma or full stop.
- Avoid: delve, leverage, seamless, robust, elevate, empower, unlock (except
  achievements), game-changer, "it's not X, it's Y", "In an era of".
- Don't force groups of three. Use as many items as there really are.
- No rhetorical questions, no filler transitions (Additionally, Moreover).
- Buttons say exactly what happens: "Save rep", "Start training".
- Errors say what went wrong and how to fix it.

## Honesty

- Every number shown is real (from the engine or the tests) or labelled as
  an example. No made-up stats, reviews or user counts.
- No "made with AI" tags, no fake testimonials.
- Nothing leaves the device: no uploads, accounts, analytics or server code.
  (Accounts and leaderboards wait until the owner asks for them.)
- The Privacy page (`privacy.html`, `tools/make-privacy.mjs`) says this in
  plain words, and `tests/privacy.test.mjs` holds the code to it: no
  cookies, no analytics beacons, nothing POSTed. If what's stored changes,
  change the page.
