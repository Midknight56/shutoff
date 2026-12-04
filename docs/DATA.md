# Where the demo data came from

The demo house is invented. It is not a real home: no real address, no real person, no real client.

- Written by hand in `shutoff/house.py`: 17 rooms, 65 fixtures, 16 valves, 28 breakers, 2 panels, 4 service notes.
- `python -m shutoff build` writes it into Relate through Cypher. Relate's markdown codec writes the notes in
  `store/house/`.
- The picture cards in `pictures/` are drawn by `shutoff/cards.py`. The demo uses no photo and no outside picture. Photos only come in when an owner adds one to their own house in the page.
- Planted on purpose, so the Gaps list has something to find: 1 fixture with no way back to a main (`garden-tap`),
  1 fixture with no feed in the record (`attic-fan`), 1 breaker that feeds nothing (`spare-breaker`), 3 controls with
  no picture, and 1 breaker that carries a critical sump pump beside ordinary lights (`basement-circuit`). The list is
  in `tests/planted.json`.
- The cards are drawings, and each one says "Illustration" at the top. Water valves are drawn with a wheel handle and
  gas valves with a lever, and the spot text of each valve says the same.
- `store/house-fixed/` is the same house with those 7 gaps repaired.

No third party data is in this repo. Licence of the data: MIT, like the code.
