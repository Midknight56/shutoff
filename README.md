# Shutoff

The tap leaks or the breaker trips. Tap it, and Shutoff shows the valve or breaker that stops it, with its picture, and everything else that goes off with it.

Try it: **https://midknight56.github.io/shutoff/** (no sign in, no key, works offline after the first visit)

![The shower leaks: the route lights up from the shower to the hot water valve in the basement](docs/pictures/02-shower-leak.png)

## Judging criteria at a glance

**Relate and connected context.** A house is four supply graphs in one: water, hot water, power and gas, each a chain from a main to a fixture. "What stops this leak" is a bounded walk up the chain ([queries/01-stop-leak.cypher](queries/01-stop-leak.cypher)). "What goes off" is a walk down ([queries/04-goes-off.cypher](queries/04-goes-off.cypher)). The answer for the upstairs shower crosses two supplies in 4 steps: shower, hot valve, water heater, heater breaker, main breaker. Relate runs in all three of its forms here: a folder of notes (`store/house/`), one `.rl` file (`store/house.rl`) and the WebAssembly build in the page, which keeps your own house in the browser's durable `opfs://` store.

**Functionality and completeness.** 173 things and 303 links in the demo house, 24 query files, a CLI with 8 commands, and a page that answers every question with no server. 59 Python tests and 8 browser tests pass. The page restarts its engine when a question takes over 2 seconds, and a test proves it.

**Usefulness.** In the bad minute you need one answer: which valve. The nearest valve keeps the rest of the house running: the kitchen tap's own stop turns off 2 things, the main turns off 15. A house sitter or the next owner gets the same answers with the picture of each valve. The Gaps list shows what the record is missing before you need it.

**Documentation and reproducibility.** Every command below shows its real output, and a test runs each one on a fresh copy of the repo and compares ([tests/test_readme.py](tests/test_readme.py)). The notes in `store/house/` read like a house binder on GitHub, one note per valve, breaker and fixture.

**Creativity.** A house record as a graph that answers in the basement with no signal, and that goes with the house as one file when it is sold.

## Use case

You see water on the floor. You do not know which valve under which sink, or which breaker in which panel, turns it off. Shutoff knows, because the house is written down as what feeds what. It shows the nearest control first, with a picture card of it, how many steps up the line it is, and the list of everything that loses supply when you close it. It also answers the slow questions: what to switch off before two weeks away, what a tripped breaker carries, and where the record has gaps.

Safety: Shutoff only says close or switch off. For gas it says to leave and call a licensed gas fitter. For wiring it says to call a licensed electrician.

## How it uses Relate

**Mode: all three.** A directory store with the markdown codec (`store/house/`), a single file store (`store/house.rl`), and the in memory and `opfs://` stores of the WebAssembly build in the page.

**Why this mode.** The notes folder is the house binder: a person can read and edit `store/house/Valve/water-main.md` on GitHub or in any notes app, and Relate reads the edit at the next open. The `.rl` file is the one file that goes with the house to the next owner, and the file the `relate` CLI and its MCP server open. The browser cannot open either of them, so the page loads the same house from `web/public/seed.cypher`; a test proves all three hold the same 173 things, 303 links and 7 gaps. Your own house, added in the page, lives in `opfs://house` and stays after a reload.

**What the graph models.**

| Node | Holds |
| --- | --- |
| `Room` | name, floor |
| `Fixture` | name, kind, critical (a freezer or sump pump must not lose power) |
| `Valve` | name, supply, main |
| `Breaker` | name, amps, main |
| `Panel` | name |
| `Picture` | name, file (a picture card of a control) |
| `Service` | name, date, what, who |

| Link | Means |
| --- | --- |
| `WATER_FROM`, `HOT_FROM`, `POWER_FROM`, `GAS_FROM` | this thing is fed by that one, by that supply |
| `IN` | in a room |
| `IN_PANEL` | a breaker in a panel |
| `SHOWS` | a picture shows a control |
| `ON` | a service note is about a thing |

Each supply has its own link type, so no query needs a filter inside a path. Every walk is bounded at 12 steps and closes its set before it filters.

## Setup and run

You need Python 3.9 or newer. The `relate` CLI is only for the last step.

```text
git clone https://github.com/Midknight56/shutoff
cd shutoff
python -m venv .venv
.venv\Scripts\activate        (on macOS or Linux: source .venv/bin/activate)
```

```bash
pip install -r requirements.txt --quiet
```

Check the house and list the gaps in its record:

```bash
python -m shutoff check
```

```text
17 rooms, 65 fixtures, 16 valves, 28 breakers, 2 panels
gap: attic-fan no way back to a main
gap: garden-tap no way back to a main
gap: spare-breaker feeds nothing
gap: bedroom-three-circuit has no picture
gap: dryer-gas-cock has no picture
gap: kids-bath-toilet-stop has no picture
gap: basement-circuit carries a critical thing beside ordinary ones
7 gaps
```

The shower upstairs leaks. What stops it?

```bash
python -m shutoff stop main-bath-shower
```

```text
close hot-main-out in the utility room
picture: pictures/hot-main-out.svg
goes off with it (9): dishwasher, half-bath-sink, kids-bath-sink, kids-bath-tub, kitchen-tap, main-bath-shower, main-bath-sink, utility-sink, washer
the main, water-main, would turn off 15 things
```

Everything the shower depends on, across water and power:

```bash
python -m shutoff depends main-bath-shower
```

```text
1 step: hot-main-out (valve)
1 step: upstairs-cold-branch (valve)
2 steps: water-main (valve, main)
3 steps: heater-breaker (breaker)
3 steps: heater-cold-in (valve)
4 steps: main-breaker (breaker, main)
```

What if the upstairs branch valve were closed? This runs in a transaction and rolls back:

```bash
python -m shutoff whatif close upstairs-cold-branch
```

```text
if upstairs-cold-branch were closed, 6 supplies are cut:
  kids-bath-sink loses water
  kids-bath-toilet loses water
  kids-bath-tub loses water
  main-bath-shower loses water
  main-bath-sink loses water
  main-bath-toilet loses water
rolled back: the house is unchanged
```

Away for two weeks:

```bash
python -m shutoff away
```

```text
close: water-main
switch off: bedroom-three-circuit, bedroom-two-circuit, dining-room-circuit, dishwasher-circuit, dryer-circuit, entry-lights, garage-subpanel-feed, half-bath-circuit, heater-breaker, kids-bath-circuit, kitchen-counter-1, kitchen-counter-2, living-room-circuit, main-bath-circuit, microwave-circuit, primary-bedroom-circuit, range-circuit, washer-circuit
keep on: basement-circuit, freezer-circuit, fridge-circuit, furnace-circuit, smoke-alarms
gas: leave it as it is. If it is closed, a licensed gas fitter turns it back on.
```

The same query files run in the `relate` CLI you already have ([install it](https://relatedb.ai/docs/get-started/install/)):

```bash
relate query -d store/house.rl --read-only --mode table --param control=kitchen-cold-stop < queries/04-goes-off.cypher
```

```text
+--------------------+-------------+----------+
| name               | kind        | critical |
+--------------------+-------------+----------+
| "fridge-ice-maker" | "appliance" | false    |
| "kitchen-tap"      | "tap"       | false    |
+--------------------+-------------+----------+
```

All commands: `python -m shutoff check | stop <fixture> [--supply water|hot|power|gas] | off <control> | depends <fixture> | away | whatif close <control> | import <house.cypher> --to <folder> | build`.

### The page on your own machine

You need Node 18 or newer.

```text
cd web
npm ci
npm run build
npm run serve
```

Then open http://127.0.0.1:5174/. Tap a fixture. Tap a diamond (a valve) or a panel. Open "My house" to add your own; "Save as house.cypher" gives a file that `python -m shutoff import house.cypher --to store/mine` turns into notes and a `.rl` file.

### Ask it from an agent

Relate's own MCP server opens the house read only, with no code of ours:

```json
{"mcpServers": {"shutoff-house": {"command": "relate", "args": ["serve", "--mcp", "stdio", "--database", "store/house.rl", "--read-only"]}}}
```

[docs/AGENT.md](docs/AGENT.md) lists 5 questions an agent can ask, each with its Cypher. A test starts this server and asks it what goes off with the kitchen stop ([tests/test_mcp.py](tests/test_mcp.py)).

### Tests

```text
pip install -r requirements-dev.txt
python -I tools/guard.py --mem-mb 1500 --secs 240 -- .venv\Scripts\python.exe -m pytest -q
cd web && npx playwright test
```

`tools/guard.py` runs a command under a hard memory cap and a time limit. Every test that touches Relate runs through it.

## Where the data lives

| Path | What |
| --- | --- |
| `store/house/` | The demo house as notes (Relate markdown codec), one note per thing. The source of truth. |
| `store/house.rl` | The same house as one file, for the `relate` CLI and the MCP server |
| `store/house-fixed/`, `store/house-fixed.rl` | The same house with every gap repaired: 0 gaps |
| `web/public/seed.cypher` | The same house as a script, for the page |
| `queries/` | Every question, one statement per file, shared by the CLI, the tests and the page |
| `pictures/` | The picture cards of the valves and breakers |
| `opfs://house` | Your own house, in your browser only. Nothing is sent anywhere. |

`python -m shutoff build` makes the stores, the seed and the cards from `shutoff/house.py`. The demo house is invented: no real address, person or home ([docs/DATA.md](docs/DATA.md)).

## Before and during the contest

| Part | When |
| --- | --- |
| All code, data, queries, pictures and tests in this repo | Written during the contest, from 3 Dec 2026 |
| Relate (`relate-db` 1.5.0, `@relate/relate-wasm` 1.5.0) | Open source, by Neo4j |
| pytest, Playwright | Open source test tools |

## License

MIT. See [LICENSE](LICENSE).
