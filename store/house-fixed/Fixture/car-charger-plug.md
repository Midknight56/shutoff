---
type: Fixture
critical: false
heater: false
kind: appliance
name: car-charger-plug
needs:
  - power
IN:
  - "[[Room/garage]]"
POWER_FROM:
  - "[[Breaker/car-charger]]"
---
