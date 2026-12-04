# 🌱 Liqah’s Garden, version 2

A persistent 3D life sim grown from the original single-file game. This release is **Phase 1 (core simulation)** of your brief, with the house, the original farming and pets carried into it.

## Run it
- Easiest: open `dist/liqahs-garden.html` in Chrome, Edge, Firefox or Safari.
- From source: open `index.html`, or serve the folder with `python3 -m http.server` and visit `http://localhost:8000`.
- Internet is needed once to load three.js r128 (cdnjs) and the font.
- After editing source: `node build.js`.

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
build.js              makes dist/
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
node --test tests/*.test.js     # 17 simulation tests
python3 tests/browser.py        # interface test; needs Playwright
```
The browser test replaces three.js with a stand-in that draws nothing, because the build environment could not download it. **The 3D graphics, camera, tap accuracy and animations have not been seen running.**

## Not built yet
| Brief section | Status |
|---|---|
| Orchard, flower garden, forest, resource gathering, fishing | Not built. The trees and lake are scenery. |
| Soil types, fertilizer, plant disease, fruit trees, herbs, onions | Not built |
| Eight separate inventories | Three exist: food, seeds, pet supplies |
| Six shops, trading, unlockable areas, collectibles | Three shops: seeds, pets, general |
| House building, furniture buying and placement | Not built. The house is fixed. |
| Pregnancy and children | Not built |
| Clothing wardrobe, seasonal clothes | Only Liqah's hair or headscarf |
| Equipment, animal accessories, animal growth | Not built |
| Sound and music | Not built |

## Other limitations
- Animals move freely inside the yard without pathfinding.
- The two characters and animals can overlap each other.
- An activity in progress restarts from nothing after loading.
- Balance is tuned by simulation, not by long human play.
- Saves stay in one browser. Use export to move them.

## Suggested order for what comes next
1. Fix anything that looks or feels wrong in this version.
2. World expansion: orchard, flowers, forest, fishing, materials.
3. Full inventories and shops.
4. Building mode.
5. Family.
6. Sound and polish.
