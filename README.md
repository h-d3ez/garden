# 🌱 Liqah’s Garden, version 2

A persistent 3D life sim grown from the original single-file game. It covers core simulation, a wider world, inventories and shops, building, upper floors, family, soil and plant care, music and voices. See **Limitations** for what is simple or unproven.

## Run it
- Solo and multiplayer locally: `node build.js && node server/dev.js`, then visit `http://localhost:8787`.
- Easiest for solo: open `dist/liqahs-garden.html` in Chrome, Edge, Firefox or Safari.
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
js/actions.js         every activity, shared by you and Liqah
js/ai.js              Liqah's decision system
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
A new garden asks whether you play **Hamdhan** or **Liqah**. The other one is run by the AI with the same needs and rules. You can switch at any time under Game, then Play as. In the notes below, "Liqah" as the AI character means whichever one you did not pick.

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
- **Liqah:** every option (drink, eat, cook, sleep, bathe, harvest, water, plant, clear, feed animals, wash, play, tidy, approach Hamdhan, craft, rest, stroll) gets a score from her needs, the world and the hour. She takes the best possible one, walks there, and is interrupted by critical hunger or thirst. The People panel shows why she is doing it. She can buy bread and pet food from the shared coins.
- **Relationship:** love, affection, trust and relationship happiness. Talking, hugs, kisses, gifts, picnics and shared meals raise them, with less effect when repeated quickly. Long absence and missed chores lower them and can start an argument, which you end by apologising.
- **Orchard:** a tree needs water and time to mature, then fruits repeatedly except in winter. Fertilizer speeds up plots and beds.
- **Gathering:** each tree, rock or patch needs time to recover.
- **Homes:** roofed and floored cells count as a home. Bigger homes and varied furniture raise happiness; cabinets add storage.
- **Children:** pregnancy takes 3 game days, the baby stage 3 and the toddler stage 5. The AI partner helps care for them.
- **Farming:** 12 plots, expandable to 24, plus 12 flower beds. Growth depends on water, plant health and season. Rain waters the soil. A healthy harvest returns one seed.
- **Saving:** automatic every 5 seconds and when you leave, with a backup copy. Manual save/load, file export/import, reset with confirmation. A save from your original game is converted on first load if it is in the same browser storage (same site address or file location rules).
- **Time away:** 1 real minute counts as 2 game minutes, up to 2 game days. Needs fall at half rate, both characters look after basic needs, Liqah keeps up chores, and nobody dies.

## Tests
```
node --test tests/*.test.js          # 82 rule and multiplayer tests
python3 tests/browser.py             # interface test, desktop and phone size; needs Playwright
python3 tests/browser_mp.py          # two browsers playing together
python3 tests/preview.py shots       # scene pictures through a simple stand-in renderer
```
three.js could not be downloaded in the build environment. The browser tests use a stand-in that draws nothing; the preview uses a simple software renderer that shows shapes and layout only. **Real 3D lighting, shadows, performance, tap accuracy and animation have not been seen running.**

## Limitations
- The first house's built-in furniture can be recoloured but not moved. Extra indoor items go in 12 fixed places; they are mainly decoration, though they count for comfort, cribs and toys.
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
