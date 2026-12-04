---
type: Fixture
critical: false
kind: appliance
name: washer
HOT_FROM:
  - "[[Valve/laundry-hot-stop]]"
IN:
  - "[[Room/laundry]]"
POWER_FROM:
  - "[[Breaker/washer-circuit]]"
WATER_FROM:
  - "[[Valve/laundry-cold-stop]]"
---
