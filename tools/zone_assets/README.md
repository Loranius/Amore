# Ресурси «Зони»

Збирають центр Прип'яті для `zone.html` (ADR-0303, поправка 1). Гра бачить лише результат —
`src/features/zone/locations/pripyat/assets/`. Потрібні `bpy`, `numpy`, `scipy`, `pillow`, `shapely`.

```bash
W=/tmp/zone   # робоча тека
G=src/features/zone/locations/pripyat/assets
python tools/zone_assets/textures.py $W/tex          # фактури
python tools/zone_assets/foliage.py  $W              # атлас рослин
python tools/zone_assets/wheel.py model.glb $W       # колесо з моделі CC BY (див. CREDITS.md)
python tools/zone_assets/pripyat.py  $W              # будівлі
python tools/zone_assets/props.py    $W              # букет, щит афіші, пелюстки
python tools/zone_assets/scene.py    $W plant        # рослини й маска асфальту
python tools/zone_assets/scene.py    $W bake near 40
python tools/zone_assets/scene.py    $W bake ground 40
cp $W/tex/*.webp $G/ && python tools/zone_assets/scene.py $W pack $G
```

Змінилась форма чи рослини — світло запекти знову. `places.json` спільний із грою: точки огляду,
лінії, які рослини не мають закривати, місця знахідок, напрямок сонця.
