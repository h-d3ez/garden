# 🌱 Liqah’s Garden, version 2

A persistent 3D life sim grown from the original single-file game. This release is **Phase 1 (core simulation)** of your brief, with the house, the original farming and pets carried into it.

## Run it
- Solo and multiplayer locally: `node build.js && node server/dev.js`, then visit `http://localhost:8787`.
- Easiest for solo: open `dist/liqahs-garden.html` in Chrome, Edge, Firefox or Safari.
- From source: open `index.html`, or serve the folder with `python3 -m http.server` and visit `http://localhost:8000`.
- Internet is needed once to load three.js r128 (cdnjs) and the font.
- After editing source: `node build.js`.

## Newest improvements
- **Fishing** at the lake (tap the water). Better odds in rain and around dawn and dusk, worse in winter, none in storms.
- **Berry bushes** at the edge of the woods. Each regrows after a day; bare in winter.
- Fish and berries can be eaten, cooked, gifted or sold.
- **Water all dry plots** and **Harvest all ripe** (tap a plot, or World, then Jobs). ✋ Stop ends the round.
- **💡 Tip button**: suggests the most useful thing to do and does it when tapped.
- **Sell spares**: sells everything above 6 of each food.
- **Sound**: rain, birds, crickets and small effects, made in the browser. Game, then Sound to turn off.
- The AI character now sells spare food when storage is nearly full, buys carrot seeds when out, picks berries or fishes when food is low, and makes time to talk even when the garden is busy.
- A loaded game continues what each character was doing.
- Fixed: some long walks could freeze the game or run out of memory.
- Fixed: a multiplayer guest who stopped against a corner could be unable to move with the keyboard.

## Multiplayer
Solo is the default and needs no network (apart from loading three.js and the font).

**Play:** press **👥 Play together**. One player creates a room (with a copy of their garden, or a new one) and sends the invite link or code. The other opens the link and presses **Join**. The host plays the character they had; the guest gets the other. 💬 or Enter opens chat.

| | Host (player 1) | Guest (player 2) |
|---|---|---|
| Runs the simulation | Yes | No, receives about 7 updates a second |
| Move, act, plant, feed, buy, sell, chat | Yes | Yes, checked by the host |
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

Vercel closes a socket when the function reaches its maximum duration; the game reconnects by itself. Connection time and data count towards your Vercel usage, and Redis has its own limits. A busy room sends roughly 40 KB a second.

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
js/actions.js         every activity, shared by you and Liqah
js/ai.js              Liqah's decision system
js/sim.js             time, needs, weather, plants, animals, offline progress
js/characters.js      3D people and animals, animation
js/world.js           3D environment, camera, picking
js/ui.js              menus and HUD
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
tests/                simulation tests, browser test, your original file
```
Everything lives under one global, `LG`. The simulation files never touch the screen, so they run headless in tests.

## Choosing a character
A new garden asks whether you play **Hamdhan** or **Liqah**. The other one is run by the AI with the same needs and rules. You can switch at any time under Game, then Play as. In the notes below, "Liqah" as the AI character means whichever one you did not pick.

## Controls
| Action | Desktop | Phone |
|---|---|---|
| Walk | click ground, or W A S D / arrows | tap ground |
| Interact | click a person, animal, plot, feeder, bowl or furniture | tap it |
| Rotate / zoom | drag / scroll | drag / pinch |
| Eat, drink | E, F, or buttons | buttons |
| Pause | Space or ⏸ | ⏸ |

**First minutes:** tap an empty plot to plant, water it, keep your character fed, watered and rested, buy an animal and keep its feeder and bowl filled, and spend time with your partner.

## How the simulation works
- **Time:** at normal speed 1 real second is 1.5 game minutes, so a day lasts 16 minutes. Seasons last 7 days. Weather changes every 3 to 9 game hours.
- **Needs:** hunger, thirst, energy, hygiene and social fall over time. Empty hunger or thirst drains health. Empty energy makes a character collapse. Low needs and a dirty house drain happiness. Long unhappiness causes depression (slower movement, weaker joy and sleep) until mood stays good for 8 hours.
- **Difficulty:** Relaxed has slow needs and no deaths. Normal can be fatal. Survival is faster and harsher. Dry plants die (not in Relaxed). Neglected animals die in Survival and are taken by a rescue in Normal.
- **Liqah:** every option (drink, eat, cook, sleep, bathe, harvest, water, plant, clear, feed animals, wash, play, tidy, approach Hamdhan, craft, rest, stroll) gets a score from her needs, the world and the hour. She takes the best possible one, walks there, and is interrupted by critical hunger or thirst. The People panel shows why she is doing it. She can buy bread and pet food from the shared coins.
- **Relationship:** love, affection, trust and relationship happiness. Talking, hugs, kisses, gifts, picnics and shared meals raise them, with less effect when repeated quickly. Long absence and missed chores lower them and can start an argument, which you end by apologising.
- **Farming:** 12 plots, expandable to 24, seven crops. Growth depends on water, plant health and season. Rain waters the soil. A healthy harvest returns one seed.
- **Saving:** automatic every 5 seconds and when you leave, with a backup copy. Manual save/load, file export/import, reset with confirmation. A save from your original game is converted on first load if it is in the same browser storage (same site address or file location rules).
- **Time away:** 1 real minute counts as 2 game minutes, up to 2 game days. Needs fall at half rate, both characters look after basic needs, Liqah keeps up chores, and nobody dies.

## Tests
```
node --test tests/*.test.js     # 42 simulation and multiplayer tests
python3 tests/browser.py        # solo interface test; needs Playwright
python3 tests/browser_mp.py     # two browsers playing together
```
The browser test replaces three.js with a stand-in that draws nothing, because the build environment could not download it. **The 3D graphics, camera, tap accuracy and animations have not been seen running.**

## Not built yet
| Brief section | Status |
|---|---|
| Orchard, flower garden, forest, wood and stone gathering | Not built. Fishing and berry picking are in. |
| Soil types, fertilizer, plant disease, fruit trees, herbs, onions | Not built |
| Eight separate inventories | Three exist: food, seeds, pet supplies |
| Six shops, trading, unlockable areas, collectibles | Three shops: seeds, pets, general |
| House building, furniture buying and placement | Not built. The house is fixed. |
| Pregnancy and children | Not built |
| Clothing wardrobe, seasonal clothes | Only Liqah's hair or headscarf |
| Equipment, animal accessories, animal growth | Not built |
| Music and voices | Not built. There are ambient sounds and effects. |

## Other limitations
- Multiplayer: two players only. If the host's phone suspends the browser, the room pauses until they return.
- Multiplayer has been tested with the local server on one computer, not on a live Vercel deployment, with a real Redis, or over a slow network. The `ws` and `redis` packages were replaced by stand-ins in tests.
- Animals move freely inside the yard without pathfinding.
- The two characters and animals can overlap each other.
- Coins pile up in a long game: there is not yet enough to spend them on.
- Sound has been checked for errors only; nobody has listened to it.
- Balance is tuned by simulation, not by long human play.
- Saves stay in one browser. Use export to move them.

## Suggested order for what comes next
1. Fix anything that looks or feels wrong in this version.
2. More world expansion: orchard, flowers, forest materials.
3. Full inventories and shops.
4. Building mode.
5. Family.
6. Music and polish.
