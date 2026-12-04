---
type: Fixture
critical: false
heater: false
kind: lights
name: porch-light
needs:
  - power
IN:
  - "[[Room/entry]]"
POWER_FROM:
  - "[[Breaker/entry-lights]]"
---
