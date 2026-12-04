---
type: Fixture
critical: false
heater: false
kind: lights
name: primary-bedroom-lights
needs:
  - power
IN:
  - "[[Room/primary-bedroom]]"
POWER_FROM:
  - "[[Breaker/primary-bedroom-circuit]]"
---
