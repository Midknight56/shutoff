---
type: Fixture
critical: false
heater: false
kind: lights
name: utility-lights
needs:
  - power
IN:
  - "[[Room/utility-room]]"
POWER_FROM:
  - "[[Breaker/basement-circuit]]"
---
