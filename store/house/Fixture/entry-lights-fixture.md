---
type: Fixture
critical: false
heater: false
kind: lights
name: entry-lights-fixture
needs:
  - power
IN:
  - "[[Room/entry]]"
POWER_FROM:
  - "[[Breaker/entry-lights]]"
---
