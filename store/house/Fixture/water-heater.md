---
type: Fixture
critical: false
heater: true
kind: appliance
name: water-heater
needs:
  - cold
  - power
IN:
  - "[[Room/utility-room]]"
POWER_FROM:
  - "[[Breaker/heater-breaker]]"
WATER_FROM:
  - "[[Valve/heater-cold-in]]"
---
