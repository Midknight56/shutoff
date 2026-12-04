---
type: Fixture
critical: false
heater: false
kind: lights
name: laundry-lights
needs:
  - power
IN:
  - "[[Room/laundry]]"
POWER_FROM:
  - "[[Breaker/washer-circuit]]"
---
