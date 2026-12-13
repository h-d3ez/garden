# 🌱 Our Garden, version 3

A persistent 3D life sim grown from the original single-file game. It covers core simulation, a wider world, inventories and shops, building, upper floors, family, soil and plant care, music and voices. See **Limitations** for what is simple or unproven.

## Run it
- Solo and multiplayer locally: `node build.js && node server/dev.js`, then visit `http://localhost:8787`.
- Easiest for solo: open `dist/our-garden.html` in Chrome, Edge, Firefox or Safari.
- From source: open `index.html`, or serve the folder with `python3 -m http.server` and visit `http://localhost:8000`.
- Internet is needed once to load three.js r128 (cdnjs) and the font.
- After editing source: `node build.js`.

## Newest additions
- **Soil and disease:** plots are sandy, loam or clay, which changes growth and how fast they dry. Crops marked ★ like that soil. Tap a plot, then **Prepare soil** to change it or add compost (buy it, or craft it from wood). Plants can catch mildew, blight or pests, which spreads to neighbours: treat it with a remedy (seed shop) or pull the plant up. Nothing falls sick while you are away.
- **Bridges:** a stream now runs along the north edge. Build the Forest or Garden bridge (20 wood, 12 stone each; tap the bridge site or use World) to reach the North meadow, with ore, old wood and rare blooms.
- **Storage buildings:** pantry, shed and barn raise your storage limits. One that is still needed cannot be removed.
- **Upper floors:** tap stairs and choose **Go upstairs**. You can walk about up there and use furniture; **Go downstairs** brings you back.
- **Redecorating:** under Build, **Redecorate** changes the first house's wall colour, each room's floor and the colour of the main furniture, and adds plants, lamps, rugs, toy boxes and cribs in set places.
- **Growing animals:** new animals start small and grow up, faster when well kept. Only grown birds lay eggs.
- **Voices:** characters speak their lines and animals make calls. Turn Voices off in the Game menu.

## Earlier additions
- **World:** a forest with trees to chop, rocks, mushrooms and a sand bank; an **orchard** (open for 150 coins, six kinds of fruit tree); a **flower garden** (90 coins, twelve beds). Onions, herbs and five new flowers.
- **Storage:** seven bags (food, seeds, animal supplies, materials, furniture, wardrobe, general), each with a limit, sorting and descriptions.
- **Shops:** seeds and saplings, pets and equipment, furniture, building materials, clothing, general, and a trader with three new offers each day. Rare finds can be sold. Tools improve gathering and fishing.
- **Building:** a grid south of the house for floors, walls, windows, doors, roofs, stairs, fences, paths and furniture, plus four ready-made houses. Beds, seats, bookshelves and baths can be used.
- **Family:** pregnancy, then baby, toddler and child, each with needs. Feed, bathe, play, teach, tuck in and rename. Needs a crib per child, a close relationship, and a bigger home for more than one (up to three). Neglected children are never lost; a doctor visits and charges coins.
- **Clothes:** outfits, hats and shoes. Coats matter in winter.
- **Music** (generated in the browser) and a **Graphics** setting, both under Game.
- Fixed: gaps and overlaps in the outdoor paths.

## Multiplayer lag
- The host now sends small movement messages about 9 times a second and the whole garden once a second, or sooner when something changes. In a headless measurement this was about 6 KB a second for a new garden and 12 KB a second for a built-up one (previously roughly 40).
- The guest's character starts walking as soon as you tap, and walkers are drawn ahead along their path to hide delay.
- Old messages are dropped on a slow connection instead of queuing.
- Scenery is merged to raise the frame rate, and Graphics: Automatic lowers quality if frames stay slow.
- **Both players must reload after you deploy** (the protocol version changed again with this update).
- It has not been measured on your live site. If it still lags, check under Game for the connection delay and frames per second. A high delay points at the network: putting the Vercel function and Redis in a region near both players helps. A low frame rate points at the device: choose Graphics: Fast.

## Multiplayer
Solo is the default and needs no network (apart from loading three.js and the font).

**Play:** press **👥 Play together**. One player creates a room (with a copy of their garden, or a new one) and sends the invite link or code. The other opens the link and presses **Join**. The host plays the character they had; the guest gets the other. 💬 or Enter opens chat.

| | Host (player 1) | Guest (player 2) |
|---|---|---|
| Runs the simulation | Yes | No, receives about 10 updates a second |
| Move, act, plant, shop, build, care for children, chat | Yes | Yes, checked by the host |
| Pause, speed, difficulty, swap characters, save, load, reset | Yes | No |
| Saves | Room save on their device | Copy of the room on their device |

- If a player leaves, the AI runs their character until they return. If the host leaves, the guest waits and reconnects.
- Reloading the page rejoins the room.
- Your solo save is never written while you are in a room, and stays frozen until you return. A guest can choose **Copy to my solo save** (undo available once from Play together).
- To resume a room later, open its link and choose **Re-open as host**.
- Anyone who has the room code can join if the second seat is free, and can read the room's traffic. Share codes privately.

### Deploy on Vercel
1. Put these files at the root of your project, including `api/`, `server/`, `package.json` and `vercel.json`.
2. Check that **Fluid compute** is enabled in the project settings (WebSockets need it).
3. Add a Redis database from the Vercel Marketplace and make sure the project has a `REDIS_URL` environment variable. Without it, two players only meet if both happen to reach the same server instance.
4. Redeploy, open the site on two devices and create a room.

Vercel closes a socket when the function reaches its maximum duration; the game reconnects by itself. Connection time and data count towards your Vercel usage, and Redis has its own limits. A busy room sends roughly 6 to 12 KB a second from the host.

### Another server
`server/dev.js` is dependency-free but meant for local play. To host the relay elsewhere, run something with the same behaviour and build with `LG_RELAY_URL=wss://your-host/api/ws node build.js`. To use a different realtime service, add an adapter in `js/transport.js` with `open()` returning `send` and `close`.

Without any server (for example opening the file directly), **two-tab mode** links two tabs of one browser.

## Anger
Each character has an Anger bar (People). It rises with hunger, thirst, tiredness, a messy house and arguments, and fades with comfort, sleep and apologies. At 40 they look annoyed, at 70 furious. **Shout**, **Stomp**, **Storm off** and **Take a breath** are in the Us panel and when you tap a character. The AI partner uses them too. Nobody ever hits anyone.

## Files
```
index.html            page shell
styles.css            interface styles (desktop and phone)
js/data.js            crops, animals, difficulty, seasons, world layout
js/util.js            clock, seeded random, events
js/state.js           versioned save, validation, backup, migration
js/nav.js             pathfinding around walls, furniture, fences, lake
js/economy.js         storage limits and trading
js/relationship.js    relationship values, memories, dialogue
js/actions.js         every activity, shared by you and your partner
js/ai.js              the partner's decision system
js/catalog.js         wider-world items, areas, building pieces
js/homestead.js       gathering, orchard, shops, building, family
js/estate.js          soil, disease, bridges, upper floors, redecorating, animal growth
js/sim.js             time, needs, weather, plants, animals, offline progress
js/characters.js      3D people and animals, animation
js/world.js           3D environment, camera, picking
js/world2.js          forest, orchard, buildings and children in 3D
js/ui.js              menus and HUD
js/ui2.js             storage, shops, building, family, map
js/audio.js           music, ambient sound and effects
js/voice.js           spoken lines
js/main.js            startup, input, saving
js/transport.js       relay address, WebSocket and two-tab transports
js/net.js             host and guest protocol, validation, interpolation
js/multiplayer.js     room menus, chat, room saves
api/ws.js             Vercel WebSocket function
server/relay-core.js  room relay, memory or Redis
server/dev.js         local server (with server/mini-ws.js)
package.json          dependencies for the Vercel function
vercel.json           build settings
build.js              makes dist/ (dist/index.html is the deployed game)
tests/                rule tests, browser tests, scene previews, your original file
```
Everything lives under one global, `LG`. The simulation files never touch the screen, so they run headless in tests.

## Choosing a character
A new garden opens a creator: name the garden, name each of the two characters (or press Randomize), pick pronouns, skin, hair, outfit and voice, and choose which one you play as. The other is run by the AI. Everything can be changed later with the mirror button in People. You can switch who you play under Game, then Play as. Below, “the partner” means whichever one you did not pick.

## Controls
| Action | Desktop | Phone |
|---|---|---|
| Walk | click ground, or W A S D / arrows | tap ground |
| Interact | click a person, child, animal, plot, tree, rock, feeder or furniture | tap it |
| Build | Build panel, choose a piece, click the grid (near an edge for walls) | same, by tapping |
| Leave build mode | Esc or Done | Done |
| Rotate / zoom | drag / scroll | drag / pinch |
| Eat, drink | E, F, or buttons | buttons |
| Pause | Space or ⏸ | ⏸ |

**Building:** gather or buy materials, open **Build**, choose a piece or a ready-made house, then tap inside the white grid. Pick Floor 2 or 3 to build upward on top of walls. Remove returns the materials.

**First minutes:** tap an empty plot to plant, water it, keep your character fed, watered and rested, buy an animal and keep its feeder and bowl filled, and spend time with your partner.

## How the simulation works
- **Time:** at normal speed 1 real second is 1.5 game minutes, so a day lasts 16 minutes. Seasons last 7 days. Weather changes every 3 to 9 game hours.
- **Needs:** hunger, thirst, energy, hygiene and social fall over time. Empty hunger or thirst drains health. Empty energy makes a character collapse. Low needs and a dirty house drain happiness. Long unhappiness causes depression (slower movement, weaker joy and sleep) until mood stays good for 8 hours.
- **Difficulty:** Relaxed has slow needs and no deaths. Normal can be fatal. Survival is faster and harsher. Dry plants die (not in Relaxed). Neglected animals die in Survival and are taken by a rescue in Normal.
- **The AI partner:** every option (drink, eat, cook, sleep, bathe, harvest, water, plant, clear, feed animals, wash, play, tidy, approach the other character, craft, rest, stroll) gets a score from its needs, the world and the hour. It takes the best possible one, walks there, and is interrupted by critical hunger or thirst. The People panel shows why she is doing it. It can buy bread and pet food from the shared coins.
- **Relationship:** love, affection, trust and relationship happiness. Talking, hugs, kisses, gifts, picnics and shared meals raise them, with less effect when repeated quickly. Long absence and missed chores lower them and can start an argument, which you end by apologising.
- **Orchard:** a tree needs water and time to mature, then fruits repeatedly except in winter. Fertilizer speeds up plots and beds.
- **Gathering:** each tree, rock or patch needs time to recover.
- **Homes:** roofed and floored cells count as a home. Bigger homes and varied furniture raise happiness; cabinets add storage.
- **Children:** pregnancy takes 3 game days, the baby stage 3 and the toddler stage 5. The AI partner helps care for them.
- **Farming:** 12 plots, expandable to 24, plus 12 flower beds. Growth depends on water, plant health and season. Rain waters the soil. A healthy harvest returns one seed.
- **Saving:** automatic every 5 seconds and when you leave, with a backup copy. Manual save/load, file export/import, reset with confirmation. A save from your original game is converted on first load if it is in the same browser storage (same site address or file location rules).
- **Time away:** 1 real minute counts as 2 game minutes, up to 2 game days. Needs fall at half rate, both characters look after basic needs, the partner keeps up chores, and nobody dies.

## Tests
```
node --test tests/*.test.js          # 82 rule and multiplayer tests
python3 tests/browser.py             # interface test, desktop and phone size; needs Playwright
python3 tests/browser_mp.py          # two browsers playing together
python3 tests/preview.py shots       # scene pictures through a simple stand-in renderer
```
three.js could not be downloaded in the build environment. The browser tests use a stand-in that draws nothing; the preview uses a simple software renderer that shows shapes and layout only. **Real 3D lighting, shadows, performance, tap accuracy and animation have not been seen running.**

## Version 3 status
**Phase 1 (done):** the game is "Our Garden", with no personal names, generic `p1` and `p2` slots, and the creator and mirror. Old saves from earlier versions do not carry over.

**Phase 2 (done, new in this build):**
- **Cooking:** the 🍳 Kitchen tab holds a cookbook of 25 recipes. Cook at the stove (tap the counter) or over the campfire in the garden (tap it; it will not light in rain). Five dishes are campfire only. Meals restore much more than raw food and give a buff for 5 to 7 game hours: 👟 Swift Steps (+20% walking speed), ⚡ Energized (30% slower energy drain), 🧣 Warmth (no winter cold, like a coat), 💞 Romantic Spark (+25% closeness from time together, while either of you has it). Milk and honey are sold in the General shop. The partner now cooks recipes too.
- **Machines:** buy from the Furniture shop and place on the building grid: Beehive (honey, twice as fast with a growing flower bed within 10 paces, 6 stored at most), Cheese press (2 milk to cheese), Preserve jars (2 of one fruit to jam), Loom (2 wool or cotton to cloth, 8 hours). Tap a machine to start it or collect. Wool and cotton are bought in the Materials shop. Cloth is sewn into a Woven tunic or Cosy knit (Build, crafting).
- **Fishing:** 15 species. The lake (south) and the north stream (cross a bridge; tap the lake and pick the stream) have different fish, depending on season, time of day and weather. The Silver eel and Rainbow trout appear only in rain. The Kitchen > Fish tab has a fish book, the daily trader (rare fish pay 1.8x, today's wanted fish 2.6x) and your ponds. A Garden pond holds 4 fish and an Aquarium 3 (indoors); they appear in the 3D model.
- **Festivals:** on the last day of every season (Spring Flower Bloom Show, Summer Harvest and Fishing Fair, Autumn Grand Cook-Off, Winter Lantern Festival) you can enter one item in Kitchen > Festival. It is judged against three local rivals. Everyone gets coins; first place also gets a placeable trophy and a prize (rare seeds, or the Chef jacket or Lantern cape). The lantern is crafted from wood and glass.
- **Companion dogs and cats:** the dogs and cats from the pet shop now follow the characters around (they walk round walls using the same paths as people), eat from a Pet bowl when hungry, sleep on a ground-floor rug at night and cheer people up (social and happiness) when they are near.

**Phase 3 (done, new in this build):**
- **Partner focus** (People panel): Balanced, Farm & Garden, Animals & Foraging, Home & Family bias what the AI partner picks. The partner climbs stairs, uses upstairs beds and bookshelves, tends orchard and flower beds and cooks.
- **Family:** a placeable Picnic Blanket for shared outdoor meals, storytime and yard play for babies and toddlers, and kids who follow you, water nearby flowers and pet animals.
- **Free indoor placement:** furniture now goes anywhere on a built floor of any storey (quarter-pace snapping, rotate, move, put away, no overlapping solid pieces, never on a person, never in a doorway or over stairs). Up to 120 pieces. The built-in furniture of the first house stays fixed.
- **Greenhouse:** pick Greenhouse among the ready-made houses (wood, stone and glass), or build with Glass wall, Glass roof and Planter bed. In winter nights frost hurts every tender crop outside (carrots and potatoes are hardy); a glass-roofed room whose every edge is closed by a wall, window or door is sheltered, so crops and flowers in its planter beds are safe, keep growing and do not get rained on (water them). The AI partner plants in empty greenhouse beds.

**Phase 4 (done, new in this build):**
- **Easier tapping:** if a tap lands on bare ground, the nearest small thing (plant, animal, stairs, bush, tree, resource) within about a thumb's width on screen is chosen instead. A yellow ring appears under whatever the mouse hovers over, and flashes where you tap.
- **Crowd separation:** free-moving people, children and animals gently drift apart instead of stacking; anyone busy at a task, asleep or on another floor is left alone.
- **Particles:** water droplets while watering, dark spores over sick plants, smoke over the stove or campfire while cooking, and fireflies on warm clear nights (off on the Low graphics setting).
- **Sound:** the music now passes through a warm low-pass filter. Footsteps (grass outside, wood indoors and upstairs), axe and pickaxe blows, splashes, sizzling and coin chimes are generated live. Only things within about 14 paces make sound.
- **Honest limits for Phase 4:** the particles and the selection ring were checked to run without errors but the software preview cannot draw point sprites, so nobody has seen them; the sound has only been tested against a mock audio context, nobody has heard it. There is no chimney model: cooking smoke rises from the stove spot.

## Growing children, bedtimes and hired help

**Growing up.** Children pass through baby, toddler, child and teen (a day is 1440 game minutes, a season 7 days). Babies and toddlers never do chores. Children (2 a day) water, plant, collect eggs, fill the feeder and bowl and tidy up; teens (4 a day) also harvest, pick and water trees, feed, play with and read to younger siblings, and clear dead plants. They do real work through the same actions the parents use, and develop a small daily routine.

**Beds.** Each child has an assigned bed or crib (shown on the Family card, changeable), a bedtime and a wake time that depend on stage. At bedtime they walk to their bed, lie down in it and wake on their own. A parent can tuck a child in or wake them; the AI partner will tuck children in too. A child with no bed of their own uses the parents' big bed, and never sleeps on the floor while a bed exists. Bed assignment, `tucked`, chore counts and sleep state are saved and validated on load.

**Staff (Staff tab).** Eight jobs: farm worker, gardener, animal caretaker, house cleaner, cook, builder and maintenance, household helper, childcare assistant. At most 6 workers, 2 per job. Hiring costs one day's wage as an agency fee; wages are paid each evening; a worker unpaid for three days quits. Three shifts (6–14, 8–16, 14–22). Workers appear at the gate, walk to real jobs found from the real state, do them with the game's own actions (cooks use your stored food, builders gather materials), gain skill, and walk home at the end of the shift. Hiring, firing and changing hours work for both players in multiplayer through the host.

**Worker AI (revised).** Every job has a workplace and a post (`LG.chores.POSTS`): farm worker at the vegetable field, gardener at the flower beds, animal caretaker in the animal yard, house cleaner and household helper at the front hall, cook in the kitchen, childcare assistant in the living room, builder at the building ground. A worker appears at their post when the shift starts (never at a shared gate), walks back to it when the shift ends and rests there, and disappears only overnight (22:00–05:30). Two workers of one job get neighbouring posts and never take the same task. Each task knows where its object is (plot, tree, animal, child, resource node, or a house station), and the worker turns to face it on arrival and keeps facing it while working; children and animals that wander off are followed. Cleaners go round eight house stations (counter, sink, dining table, sofa, bed, bath, workbench, floor). With nothing to fix, a worker makes rounds in their own workplace (checking crops, pruning, checking animals, dusting, wiping the kitchen, keeping an eye on a child) or waits at the post facing the work area. A task whose spot cannot be reached is set aside and another is chosen; a worker who has not arrived after 150 minutes gives up and re-plans.
- Builders: construction in this game is instant, so there are no half-built sites. Builders gather materials, keep the animal bowls and house in order, and make rounds at your buildings on the building ground.
- Rounds have small real effects only where stated (crop and flower health +5, animal happiness +3); dusting and wiping the kitchen have none.
- Tests: the "AI:" tests in `tests/staff.test.js` check posts, facing, work location, idle behaviour, unreachable tasks, rest at shift end and two-worker sharing.

**Honest limits.**
- Workers and chore-doing children act through a temporary stand-in character so the existing action rules apply. Their work speed is not tuned against the parents' speed.
- A child asleep in an upstairs bed is carried between floors rather than climbing stairs.
- Worker and child figures reuse the people model, so they look like smaller or recoloured adults. Their rendering was checked with the stand-in 3D library and screenshots, not with a real GPU.
- Cook and builder balance (how much food or material they produce per wage) is untested over a long game.
- Workers are not yet counted in the personal-space separation that keeps the family from overlapping, so a worker can briefly overlap someone.
- Tests: `tests/growing.test.js`, `tests/staff.test.js` (headless), `tests/browser_staff.py` (UI).

## Multiplayer for up to six players

- **Limit.** The relay allows 6 connections per room, and a room's host plays too, so the cap is 6 humans. The host chooses how many are allowed (2–6 when creating a room, default 4; the − / + in the room window changes it later). Lowering it never removes anyone; it only refuses newcomers. **Solo is still the default** (`maxPlayers` 1, the partner is run by the AI and nobody has to join).
- **Characters.** The first guest takes the partner character, exactly as before (the AI stops while they are connected and resumes when they leave). Further guests get new housemate characters p3–p6, created when they join. Nobody can control two characters, and a guest can only act as, or rename, their own.
- **Reconnecting.** Each guest has a stable id. The host keeps their seat for 3 minutes after they drop out (their character is put away, frozen and hidden). Reloading or reconnecting returns the same character with no duplicate. The seat list is saved with the host's room, so players also find their characters after a host restart. After the grace time the seat and housemate are released.
- **Host tools.** The room window lists everybody (also shown as coloured names in the top bar and as name tags in the world) and has a Remove button per player. Loading or resetting the garden re-seats everyone connected.
- **Sync.** Protocol 5: one broadcast snapshot says which seat belongs to which guest, plus light position ticks for every character, so traffic does not grow per guest. Each guest's moves are applied to their own character on the host. If half the guests are on slow links, updates slow down for everyone instead of building a delay.
- **Housemates can** do everything except the couple's own actions (talking, hugging, dates, arguments, storms), do not appear in the relationship, and never end the world: if one collapses from hunger or thirst they are taken home to recover. Pregnancy and the child bonds belong to the couple.
- **Limits.** Only the six-person cap and the 3-minute seat time were checked against the relay's code; I have not tested six real people on a real network. Beds, seats and fishing spots for the third to sixth player are fixed spots beside the couple's, so they can overlap furniture or each other in a heavily rebuilt house. The room code is the only access control: anyone with the code can join while seats are free. Tests: `tests/members.test.js`, the "many players" tests in `tests/net.test.js`, and `tests/browser_mp4.py` (four real browsers).

## Limitations
- Pronouns change the words in spoken and written lines; a few older message lines still avoid pronouns altogether.
- The first house's built-in furniture can be recoloured but not moved. Extra indoor items go anywhere free; they count for comfort, cribs and toys.
- Bridges can only be built at the two marked sites.
- Storage buildings add room to the shared bags; they do not hold separate contents.
- You go upstairs by tapping stairs; the keyboard does not climb them. Children and animals stay on the ground floor. The AI partner follows you up when needed but does not pick upstairs furniture on its own.
- The AI partner treats sick plants and uses compost, but never builds bridges or changes soil types.
- Voices use the speech voices on your device, so they differ between phones and computers; with none, you hear a murmur. Nobody has listened to them.
- Multiplayer: two players only. If the host's phone suspends the browser, the room pauses until they return.
- Multiplayer has been tested with the local server on one computer, not on a live Vercel deployment, with a real Redis, or over a slow network. The `ws` and `redis` packages were replaced by stand-ins in tests.
- Animals move freely inside the yard without pathfinding. Characters, children and animals can overlap.
- Building is checked for support under upper floors and roofs, not for realistic architecture.
- Sound and music have been checked for errors only; nobody has listened to them.
- Prices, growth times and family pacing are not balanced by long human play.
- Saves stay in one browser. Use export to move them.
- Phase 2 limits: there are no cows or sheep, so milk, wool and cotton come from the market. Festivals are a judged entry, not a mini-game. Machines do not glow when ready (tap them to see). Companion pets stay on the ground floor, and only a ground-floor rug counts for sleeping. The north stream is only reachable once a bridge is built. None of the new models, animation or sounds has been looked at in a real 3D browser, only in my software preview.
- Phase 3 limits: the first house's built-in furniture cannot be moved; furniture placement has no ghost preview (tap a spot, and a message says why it failed); there is no cancel button for a pending placement (pick another piece or tap Furniture layout again). A greenhouse planter needs its south side open and only works as a frost shelter when its glass roof is sealed by walls, windows or doors. Frost only affects outdoor tender crops on winter nights and is not applied while you are away.

## Multiplayer audit (2026-12-09)

Tested with the real relay code, six real browsers and fuzzing. Fixed during the audit:
- A guest could rename another player's character when the partner seat was free, and could dress other players with `wear`/`undress`. Both are now refused. Only the host renames the garden.
- A big garden could not reach guests: the relay drops messages over 64 KB. Snapshots over 16,000 characters are now sent in pieces and rebuilt by the guest. The largest possible garden (600 build pieces, 120 furniture items) measures about 46,000 characters.
- A seventh person trying a full room waited forever, because the relay closes the socket with code 4002 and the client just retried. They now see "This room is full", and the client keeps trying every 8 seconds.
- Two players starting to plant the last seed at once: the loser's work was lost silently. They now get a message.
- Idle workers are now included in personal-space separation.

Tests: `tests/net.test.js` (audit tests: 1, 2, 3 and 6 players, AI never controls a human, ownership spoofing, random join/leave, reconnection after a host restart, big snapshots, old saves, performance, workers and children sync), `tests/browser_mp6.py` (six browsers).
Measured: 0.15 ms per simulation step with 6 players, 6 workers, 4 children and 6 pets; about 28 messages/s in all; 16.5 ms per frame in headless software rendering.

Known limits: spots for players 3-6 are fixed offsets and can overlap rebuilt furniture; the room code is the only access control; no test over a real internet connection or real GPU; builders have no construction sites.

## Realistic time and energy

- **Clock.** The game clock runs at 0.6 game minutes per real second (it was 1.5), so a day takes 40 real minutes and an hour 100 seconds. Speed buttons: pause, 1x, 3x and a new 8x. The host sets the speed and guests follow it; a guest cannot change it.
- **Pace.** Walking speeds of people, children, pets and workers are scaled by `D.PACE` (2.5), so everyone moves at the same pace on screen as before. Tasks keep their game-time length, so they take about 2.5 times longer in real time than before.
- **Energy.** Awake drain fell from 4.6 to 2.4 per hour. One-off effort costs are halved (`D.ENERGY.cost`), so hard work (bridges, digging, gathering) still costs far more than light tasks. A walk costs 0.002 per unit, so crossing the garden costs about 0.1. A meal gives back up to 8 energy. This applies to players, AI characters, workers' charges and children alike.
- **Sleep.** A full sleep lasts 8 game hours (`D.SLEEP_MIN`) and ends once rested; a daytime sleep ends when rested. The AI goes to bed at 21:30 when below 88 energy and wakes by itself (about 05:30-06:00); the player's sleep at 22:00 also lasts 8 hours. Characters use their assigned beds. Children keep stage-based windows: babies 19:00-06:00, toddlers 19:30-06:30, children 20:30-07:00, teens 22:00-07:30.
- **Tests:** `tests/timeenergy.test.js` and one test in `tests/net.test.js`.
- **Limits.** Average energy over five AI days is above 50, but on the first day, when the AI sets everything up, it can fall to about 20 by evening. Tasks take longer in real time, so use 3x or 8x for waiting.

## Animal husbandry and meat

- **Butchering.** Grown chickens and ducks (not chicks, dogs or cats) can be butchered from the Animals panel (🔪 Butcher…) or by tapping the bird. A confirmation window comes first, and the action itself also needs the word `confirm`, so no ordinary interaction (play, wash, collect, treat) or autonomous care can ever butcher an animal; the AI partner and workers never do. The bird leaves the farm, its collar or bow goes back to the animal supplies, the others are a little upset, and 2 raw meat go into the food basket.
- **Raw meat.** `chickenmeat` and `duckmeat` are raw: they cannot be eaten, gifted or counted as a meal, and are skipped by the auto-eat choice. They can be sold.
- **Recipes (8 new).** Roast Chicken, Campfire Drumsticks (campfire only), Chicken Soup, Chicken Pie, Chicken Stir-fry, Chicken Sandwich, Roast Duck, Duck and Root Stew. Each needs its exact ingredients, uses them up, and goes into the basket. Players, the AI partner and a hired cook cook and eat them. Meals restore some energy.
- **Animal health.** Each animal has hunger, thirst, cleanliness, happiness, energy and health, plus a new sick state. The yard has a cleanliness value that falls with every animal; below 40 it dirties the animals. Neglect (a filthy yard, a dirty or starving animal) can make an animal ill: it loses health, is unhappy and stops laying. Animal medicine (💊, in the shop, one dose to start) cures it; a well-kept sick animal can also recover alone.
- **Caretaker.** The animal caretaker now also mucks out the yard (below 65%) and treats sick animals, as well as filling the feeder and bowl, collecting eggs, washing and playing. The AI partner does the same for a filthy yard (below 35%) or a sick animal.
- **Saving.** Old saves load: they get a clean yard, no sickness and one dose of medicine.
- **Tests:** `tests/husbandry.test.js` (14 tests), a network test in `tests/net.test.js`, `tests/browser_husbandry.py` (the real UI).
- **Limits.** Only chickens and ducks can be butchered, and each gives 2 portions. Other meats (beef, pork) do not exist because there are no larger livestock. Meat does not spoil. A butchered bird gives no feathers or bones.

## Pregnancy, birth and growing up

- **Starting.** In the Family tab the couple choose who carries the baby ("🤰 name carries"). The usual conditions apply: relationship, a free crib, room in the house, no argument. At most three children under adulthood live at home; grown children no longer count, so the family can grow again.
- **Length.** Nine months is 21 game days (a year is 28 days, so a month is 2 1/3 days; 30,240 game minutes). At 1x that is about 14 real hours, about 1 hour 45 at 8x. Old saves keep the length of their own pregnancy.
- **Stages.** Months 1-3, 4-6 and 7-9 are the three trimesters, and the last game day is "Due any day now". The Family tab shows the month, a progress bar, days left and a care bar, and toasts mark months 4, 7 and 9. The expecting character grows a visible belly.
- **Needs.** The carrier is hungrier and more tired than the partner (more so in the third trimester), has a queasy morning in the first trimester, and gets a craving every two days from month 2. A craving is met by eating that food or by being brought it. An ignored one fades after two days and lowers mood. In the third trimester heavy work (gathering, felling trees, bridges, clearing, mucking out, butchering) is refused, walking is 15 percent slower and a toddler cannot be lifted.
- **Support.** The other parent can give a back rub, talk to the baby and bring the craved snack. Each has a cooldown. Care fades by about a quarter a day, and a carrier who feels alone gets low. The AI partner does these things by itself, and an AI carrier eats what it craves and rests when tired.
- **Labour and birth.** When the nine months end the carrier goes to bed in labour. It cannot be cancelled or commanded, and it ends in a birth even if the carrier cannot get to bed (after 300 minutes at most). A birth with care of 35 or more, counting the partner being close by, is smooth: a healthy baby with good bonds. A lonely one is harder: health 75 and lower bonds. Talking to the baby raises the bonds a little. The mother or father then tires more for two game days.
- **Carrying.** Babies and toddlers can be picked up and put down. A carried child follows the parent, is soothed (mood and bond rise) and is shown in the arms. Heavy farm, animal and forest work is refused while holding a child. The child is put down by itself at bedtime, when the parent goes to sleep, when the parent is away, or after six hours.
- **Growing up.** Baby (0-3 days), toddler (to 8), child (to 16), teenager (to 28) and adult (28 days and over, one game year). Each stage has its own sleeping hours and chores (children 2 a day, teenagers 4, adults 6). Adults look after themselves, help around the house and sleep 22:30-06:30.
- **Family autonomy.** AI parents feed, wash, play, tell stories, tuck in and carry a fussing baby, set it down before heavier work, and a sleeping AI parent gets up for a hungry baby or toddler. Children follow a parent, visit and play with a sibling (each pair has a bond, shown in the Family tab) and help with chores.
- **Saving.** Carrier, progress, cravings, care, labour, recovery, carried children, sibling bonds and adult status are all saved and repaired on load. A pregnancy from before these rules loads with its own short length and still ends in a birth.
- **Multiplayer.** The host runs it all. Guests see who is expecting, the baby and who is holding it, and any guest can carry a child. Labour cannot be commanded by a player.
- **Limits.** The AI never decides to have a baby by itself: only a player starts a pregnancy. There are no twins, no miscarriage or complications, no feeding by breast and no growing-up appearance changes beyond size. A grown child stays in the house. Housemates (players 3-6) cannot give couple-only support.
