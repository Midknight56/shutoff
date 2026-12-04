---
type: Fixture
critical: false
heater: false
kind: appliance
name: washer
needs:
  - cold
  - hot
  - power
HOT_FROM:
  - "[[Valve/laundry-hot-stop]]"
IN:
  - "[[Room/laundry]]"
POWER_FROM:
  - "[[Breaker/washer-circuit]]"
WATER_FROM:
  - "[[Valve/laundry-cold-stop]]"
---
