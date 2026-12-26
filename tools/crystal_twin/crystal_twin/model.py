"""Модель росту кристала v2 (ADR-0217) — по одному ефекту на модуль.

Уся модель — ця таблиця, і нічого поза нею:

    час разом (дні)        → висота монарха; кожен дочірній росте зі своїм віком
    роки разом             → по одному дочірньому кристалу на рік
    спогади                → ширина монарха
    виконані плани         → грані монарха (яруси вершини)
    виконані бажання       → колір: кристал року — за бажаннями свого року,
                             монарх — за останніми (ADR-0281)
    події «Нашого шляху»   → іскри всередині дочірнього кристала свого року
    місця на мапі          → нахил дочірнього кристала свого року назовні
    переглянуте (медіа)    → внутрішнє сяйво колонії (і нічого більше)
    спільні вихідні         → «добриво» року
    активність року        → розмір дочірнього кристала свого року й глибина
                             його кольору
                              (спогади, плани, бажання, події, місця, вихідні)

Події до початку стосунків і після дати знімка не враховуються.

Догми власника, які модель тримає за побудовою:
  * час — головна валюта: на ПОРОЖНІЙ історії кристал росте щороку;
  * активність множить ріст, але ніколи не є його умовою;
  * ніщо не меншає з часом;
  * минуле не переписується: дочірній кристал року k залежить лише від
    подій року k і від свого віку.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date
from typing import Any

from . import MODEL_VERSION
from .calendar import anniversary, days_between, parse_day, year_index, years_since, DAYS_PER_YEAR
from .hashing import unit

SIDES = 6

# Вага подій року в «добриві» дочірнього кристала.
ACTIVITY_WEIGHTS = {
    "memories": 1.0,
    "plans": 2.0,
    "wishes": 2.0,
    "events": 1.0,
    "milestones": 2.0,  # понад звичайну подію: віха важить утричі
    "places": 1.5,
    # Медіа НЕ добриво року: переглянуте вносять у застосунок оптом, і в
    # справжньому архіві всі 185 записів мають дати червня–вересня 2026 —
    # рік роздувався б фільмами, яких того року не дивились. Медіа дає
    # лише сяйво (сумою, де дата не важить).
    "media": 0.0,
    "daysOff": 0.25,
}

# Камені каналів (ADR-0281): відтінок, насиченість, світлота. Кристал завжди
# одного з цих кольорів, а не суміші, тож сіре й цитринове недосяжні.
CHANNELS = ("red", "blue", "green")
STONES = {"red": (350.0, 0.66, 1.0), "blue": (204.0, 0.66, 1.0), "green": (158.0, 0.6, 0.94)}
QUARTZ_HUE = 200.0  # камінь без бажань: чистий прозорий кварц (ADR-0291)
YEAR_DEPTH_HALF = 6
MONARCH_DEPTH_HALF = 24
# Монарх дивиться на останні бажання, кожне попереднє важить 0.7 від
# наступного: два нові переважують будь-яку історію, одне — ні.
RECENT_WISHES = 8
RECENT_DECAY = 0.7
# Скільки добрива дає рокові половину багатства (ADR-0291).
YEAR_RICH_HALF = 30.0
# Кристал року не вищий за цю частку монарха.
CHILD_HEIGHT_CAP = 0.66


def year_richness(activity: float) -> float:
    """Багатство року 0…1 — спільна міра кристала й дерева, без стелі."""
    a = max(0.0, activity)
    return a / (a + YEAR_RICH_HALF)


MATURE_FOOT = 0.6
MATURE_CHILD_HEIGHT = 3.7


def mature_radius(rich: float) -> float:
    """Товщина кристала року, коли він виросте."""
    return MATURE_CHILD_HEIGHT * (0.3 + 0.48 * rich) * (0.13 + 0.075 * rich)


def step_out(planted: list[tuple[float, float, float]], azimuth: float) -> float:
    """Найближче до монарха місце, де новий рік не росте крізь старші."""
    step = 0.06
    for _ in planted:
        moved = False
        for other_az, other_step, other_r in planted:
            reach = MATURE_FOOT + other_step + 0.85 * other_r
            turn = (azimuth - other_az) * math.pi / 180.0
            clear = 0.72 * other_r + 0.1
            chord = clear * clear - (reach * math.sin(turn)) ** 2
            if chord <= 0:
                continue
            near = reach * math.cos(turn) - math.sqrt(chord)
            far = reach * math.cos(turn) + math.sqrt(chord)
            at = MATURE_FOOT + step + 0.12
            if at <= near or at >= far - 1e-9:
                continue
            step = far - MATURE_FOOT - 0.12
            moved = True
        if not moved:
            break
    return step


def r6(x: float) -> float:
    """Округлення, однакове з TS: floor(x·10⁶ + ½) / 10⁶."""
    return math.floor(x * 1e6 + 0.5) / 1e6


@dataclass(frozen=True)
class Dated:
    kind: str
    day: date


def _dated_items(snapshot: dict[str, Any], start: date, as_of: date) -> list[Dated]:
    """Усі події, що вже сталися, — по одному запису на факт."""
    items: list[Dated] = []

    def add(kind: str, text: str | None) -> None:
        if not text:
            return
        day = parse_day(text)
        # До початку стосунків — не історія пари: у «Нашому шляху» лежать
        # дні народження батьків (1963, 1971), і вони лягали б у перший рік.
        if start <= day <= as_of:
            items.append(Dated(kind, day))

    for row in snapshot.get("memories", []):
        add("memories", row.get("date"))
    for row in snapshot.get("plans", []):
        add("plans", row.get("date"))
    for row in snapshot.get("wishes", []):
        add("wishes", row.get("date"))
    for row in snapshot.get("events", []):
        add("events", row.get("date"))
        if row.get("isMilestone"):
            add("milestones", row.get("date"))
    for row in snapshot.get("places", []):
        add("places", row.get("date"))
    for row in snapshot.get("media", []):
        add("media", row.get("date"))
    for text in snapshot.get("daysOff", []):
        add("daysOff", text)
    return items


def _gift_channel(wish: dict[str, Any], partners: dict[str, Any]) -> str:
    owner = wish.get("ownerId")
    giver = wish.get("fulfilledById")
    if wish.get("isShared") or owner is None or giver is None or owner == giver:
        return "green"
    if giver == partners.get("red"):
        return "red"
    if giver == partners.get("blue"):
        return "blue"
    return "green"


def _hsv_to_rgb(hue: float, saturation: float, value: float) -> list[float]:
    h = (hue % 360.0) / 60.0
    sector = math.floor(h)
    f = h - sector
    p = value * (1 - saturation)
    q = value * (1 - saturation * f)
    t = value * (1 - saturation * (1 - f))
    rgb = [
        (value, t, p), (q, value, p), (p, value, t),
        (p, q, value), (t, p, value), (value, p, q),
    ][int(sector) % 6]
    return [r6(c) for c in rgb]


def _gifts_in_order(wishes: list[dict[str, Any]], partners: dict[str, Any], start: date, as_of: date) -> list[tuple[date, str]]:
    """Виконані бажання від найстарішого; того самого дня — за номером запису."""
    rows = [(parse_day(w["date"]), w["id"], _gift_channel(w, partners)) for w in wishes if w.get("date")]
    return [(day, channel) for day, _, channel in sorted(r for r in rows if start <= r[0] <= as_of)]


def _stone(channel: str | None, share: float, strength: float, gifts: list[tuple[date, str]]) -> dict[str, Any]:
    hue, full, value = STONES[channel] if channel else (QUARTZ_HUE, 1.0, 0.93 + 0.04 * strength)
    saturation = full * share
    return {
        "hue": r6(hue),
        "saturation": r6(saturation),
        "channel": channel,
        "strength": r6(strength),
        "gifts": {name: sum(1 for _, c in gifts if c == name) for name in CHANNELS},
        "rgb": _hsv_to_rgb(hue, saturation, value),
    }


def year_colour(gifts: list[tuple[date, str]], activity: float) -> dict[str, Any]:
    """Канал — у кого того року більше бажань, нічия — за найновішим;
    глибина — від усіх записів року."""
    depth = activity / (activity + YEAR_DEPTH_HALF)
    if not gifts:
        return _stone(None, 0.02 + 0.05 * depth, depth, gifts)
    tally = [c for _, c in gifts]
    most = max(tally.count(c) for c in CHANNELS)
    leader = next(c for c in reversed(tally) if tally.count(c) == most)
    return _stone(leader, 0.65 + 0.35 * depth, depth, gifts)


def monarch_colour(gifts: list[tuple[date, str]], activity: float) -> dict[str, Any]:
    """Останні бажання, новіше важить більше."""
    if not gifts:
        depth = activity / (activity + MONARCH_DEPTH_HALF)
        return _stone(None, 0.02 + 0.05 * depth, depth, gifts)
    recent = [c for _, c in gifts[-RECENT_WISHES:]][::-1]
    weight = {name: 0.0 for name in CHANNELS}
    w, total = 1.0, 0.0
    for channel in recent:
        weight[channel] += w
        total += w
        w *= RECENT_DECAY
    ranked = sorted(CHANNELS, key=lambda name: (-weight[name], CHANNELS.index(name)))
    # Одне бажання за всю історію — ще не вся історія.
    trust = len(recent) / (len(recent) + 1)
    strength = (weight[ranked[0]] - weight[ranked[1]]) / total * trust
    return _stone(ranked[0], 0.68 + 0.32 * strength, strength, gifts)


def _sides(seed: str, tag: str, radius: float) -> list[list[float]]:
    """Шість вертикальних граней: кут і відстань кожної — трохи свої.
    Грані пласкі, але нерівні — дослівна вимога власника."""
    out = []
    for i in range(SIDES):
        angle = i * 60.0 + (unit(seed, f"{tag}:a{i}") - 0.5) * 14.0
        reach = radius * (0.86 + 0.28 * unit(seed, f"{tag}:r{i}"))
        out.append([r6(angle), r6(reach)])
    return out


def build_model(snapshot: dict[str, Any]) -> dict[str, Any]:
    start_text = snapshot["startDate"]
    start = parse_day(start_text)
    as_of = parse_day(snapshot["asOf"])
    partners = snapshot.get("partners", {})
    seed = start_text[:10]

    days = max(0, days_between(start, as_of))
    years = days / DAYS_PER_YEAR
    items = _dated_items(snapshot, start, as_of)

    counts = {kind: 0 for kind in ACTIVITY_WEIGHTS}
    for item in items:
        counts[item.kind] += 1

    # ── Монарх ────────────────────────────────────────────────
    height = 1.4 + 1.25 * math.log1p(years)                       # час
    # Ширина — спогади, але й час додає трохи: без цього порожня історія
    # давала стовп 3.9:1 — саме той «рожевий стовп», на який власник уже
    # скаржився (навичка crystal-look).
    # Стрункіше, ніж спершу (власник, 2026-09-28: «кристал занадто
    # громіздкий»): 0.40 + 0.10·ln + 0.06·ln давало живій історії 2.1:1.
    # Рівний доданок часу тримає пропорцію біля 3:1 до сорокового року (ADR-0291).
    radius = 0.30 + 0.06 * math.log1p(years) + 0.012 * years + 0.035 * math.log1p(counts["memories"])
    tiers = 1 + min(3, int(math.floor(math.log2(1 + counts["plans"]))))                # плани
    tip = radius * 1.28  # ~52°: кут кварцової вершини, а не пропорція тіла
    weights = [0.8 + 0.4 * unit(seed, f"monarch:tier{j}") for j in range(tiers)]
    total_w = sum(weights)
    tier_heights = [r6(tip * w / total_w) for w in weights]
    apex = [
        r6((unit(seed, "monarch:apex:x") - 0.5) * 0.16 * radius),
        r6((unit(seed, "monarch:apex:z") - 0.5) * 0.16 * radius),
    ]
    glow = 0.18 + 0.4 * (1 - math.exp(-counts["media"] / 40.0))    # медіа

    # ── Дочірні: по одному на рік ─────────────────────────────
    last_year = year_index(start, as_of) if as_of >= start else 0
    per_year: dict[int, dict[str, int]] = {}
    for item in items:
        k = year_index(start, item.day)
        per_year.setdefault(k, {kind: 0 for kind in ACTIVITY_WEIGHTS})[item.kind] += 1

    gifts = _gifts_in_order(snapshot.get("wishes", []), partners, start, as_of)
    children = []
    planted: list[tuple[float, float, float]] = []
    for k in range(last_year + 1):
        began = anniversary(start, k)
        age = years_since(began, as_of)
        if age <= 0 and k > 0:
            continue
        mix = per_year.get(k, {kind: 0 for kind in ACTIVITY_WEIGHTS})
        activity = sum(ACTIVITY_WEIGHTS[kind] * mix[kind] for kind in ACTIVITY_WEIGHTS)
        # Один рік — один самоцвіт (ADR-0291): насичений рік високий і
        # товстий, тихий — низька тонка голка.
        rich = year_richness(activity)
        grown = 0.55 + 0.45 * (1.0 - math.exp(-age / 0.8))
        child_h = min(CHILD_HEIGHT_CAP * height, (2.2 + 0.3 * height) * (0.3 + 0.48 * rich) * grown)
        child_r = child_h * (0.13 + 0.075 * rich)
        places_share = (ACTIVITY_WEIGHTS["places"] * mix["places"]) / activity if activity > 0 else 0.0
        azimuth = (k * 137.508 + (unit(seed, f"child{k}:az") - 0.5) * 20.0) % 360.0
        step = step_out(planted, azimuth)
        planted.append((azimuth, step, mature_radius(rich)))
        children.append({
            "year": k,
            "age": r6(age),
            "activity": r6(activity),
            "mix": mix,
            "height": r6(child_h),
            "radius": r6(child_r),
            "azimuth": r6(azimuth),
            # Біля ніг монарха, у вільне місце (`step_out`); нахил дають місця.
            "distance": r6(0.66 * radius + 0.85 * child_r + step),
            "lean": r6(16.0 + 25.0 * places_share),
            "sparks": min(5, mix["milestones"]),
            "sides": _sides(seed, f"child{k}", child_r),
            "colour": year_colour([g for g in gifts if year_index(start, g[0]) == k], activity),
        })

    return {
        "version": MODEL_VERSION,
        "startDate": seed,
        "asOf": snapshot["asOf"][:10],
        "days": days,
        "years": r6(years),
        "counts": counts,
        "monarch": {
            "height": r6(height),
            "radius": r6(radius),
            "tiers": tiers,
            "tierHeights": tier_heights,
            "apex": apex,
            "sides": _sides(seed, "monarch", radius),
            "glow": r6(glow),
        },
        "colour": monarch_colour(gifts, sum(ACTIVITY_WEIGHTS[kind] * counts[kind] for kind in ACTIVITY_WEIGHTS)),
        "children": children,
        # Спільні вихідні — друзи-самоцвіти на острові (ADR-0237 §3).
        "druses": min(24, counts["daysOff"]),
    }
