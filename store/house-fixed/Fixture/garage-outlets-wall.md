---
type: Fixture
critical: false
heater: false
kind: outlets
name: garage-outlets-wall
needs:
  - power
IN:
  - "[[Room/garage]]"
POWER_FROM:
  - "[[Breaker/garage-outlets]]"
---
