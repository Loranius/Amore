"""Тести двійника — ті самі догми, що в порталі (ADR-0217).

Запуск: cd tools/crystal_twin && python3 -m unittest discover -s tests
"""
from __future__ import annotations

import json
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from crystal_twin.calendar import anniversary, year_index  # noqa: E402
from crystal_twin.hashing import hash32  # noqa: E402
from crystal_twin.model import build_model  # noqa: E402
from crystal_twin.geometry import FOLD_DEG, body, colony, monarch_body, monarch_crown_height, monarch_profile  # noqa: E402

import numpy as np  # noqa: E402

# Еталонні значення: ті самі стоять у `crystalV2/hash.test.ts`.
HASH_EMPTY = 2872998923
HASH_AMORE = 1425516499
HASH_CYRILLIC = 3800902002


def fixture(name: str) -> dict:
    return json.loads((ROOT / "fixtures" / f"{name}.json").read_text(encoding="utf-8"))


def at(snapshot: dict, day: str) -> dict:
    return build_model(dict(snapshot, asOf=day))


class TimeIsTheCurrency(unittest.TestCase):
    """ДОГМА ВЛАСНИКА: з кожним роком кристал дорослішає навіть без подій."""

    def test_empty_history_grows_every_year(self):
        empty = fixture("empty")
        previous = None
        for year in range(2023, 2040):
            model = at(empty, f"{year}-12-27")
            size = (model["monarch"]["height"], model["monarch"]["radius"], len(model["children"]))
            if previous is not None:
                self.assertGreater(size[0], previous[0])
                self.assertGreater(size[1], previous[1])
                self.assertGreater(size[2], previous[2])
            previous = size

    def test_nothing_ever_shrinks_even_with_data(self):
        busy = fixture("busy")
        previous = None
        for month in range(1, 45):
            day = f"{2023 + (month - 1) // 12}-{(month - 1) % 12 + 1:02d}-15"
            model = at(busy, day)
            heights = {c["year"]: c["height"] for c in model["children"]}
            if previous is not None:
                self.assertGreaterEqual(model["monarch"]["height"], previous[0])
                self.assertGreaterEqual(model["monarch"]["radius"], previous[1])
                for year, h in previous[2].items():
                    self.assertGreaterEqual(heights[year], h - 1e-9)
            previous = (model["monarch"]["height"], model["monarch"]["radius"], heights)


class OneEffectPerModule(unittest.TestCase):
    """Три виміри монарха — три незалежні джерела (ADR-0004, ADR-0151)."""

    def setUp(self):
        self.base = fixture("empty")

    def test_monarch_is_slender_not_bulky(self):
        # Власник, 2026-09-28: «кристал занадто громіздкий». Жива історія
        # (≈3.75 року, 61 спогад) давала 2.1:1; стрункий монарх — від 2.8:1,
        # і навіть сто спогадів за двадцять років не роблять із нього брус.
        live = build_model({"startDate": "2022-12-26", "asOf": "2026-09-27", "partners": {},
                            "memories": [{"id": i, "date": "2024-01-01"} for i in range(61)]})
        m = live["monarch"]
        self.assertGreaterEqual(m["height"] / (2 * m["radius"]), 2.8)
        rich = build_model({"startDate": "2022-12-26", "asOf": "2042-12-26", "partners": {},
                            "memories": [{"id": i, "date": "2030-01-01"} for i in range(400)]})
        m = rich["monarch"]
        self.assertGreaterEqual(m["height"] / (2 * m["radius"]), 2.5)
        # Кристал року: тихий — тонка голка, насичений — товстий самоцвіт
        # (ADR-0291); ні той, ні той не «пеньок» (0.205 — межа).
        for child in live["children"]:
            self.assertGreaterEqual(child["radius"] / child["height"], 0.13 - 1e-5)
            self.assertLessEqual(child["radius"] / child["height"], 0.205 + 1e-5)
        by_year = {c["year"]: c for c in live["children"]}
        self.assertGreater(by_year[1]["radius"], by_year[2]["radius"] * 1.8)

    def test_memories_only_widen(self):
        a = build_model(self.base)
        b = build_model(dict(self.base, memories=[{"id": i, "date": "2024-05-01"} for i in range(20)]))
        self.assertGreater(b["monarch"]["radius"], a["monarch"]["radius"])
        self.assertEqual(b["monarch"]["height"], a["monarch"]["height"])
        self.assertEqual(b["monarch"]["tiers"], a["monarch"]["tiers"])

    def test_plans_only_add_facets(self):
        a = build_model(self.base)
        b = build_model(dict(self.base, plans=[{"id": i, "date": "2024-05-01"} for i in range(7)]))
        self.assertGreater(b["monarch"]["tiers"], a["monarch"]["tiers"])
        self.assertEqual(b["monarch"]["height"], a["monarch"]["height"])
        self.assertEqual(b["monarch"]["radius"], a["monarch"]["radius"])

    def test_media_only_glows(self):
        a = build_model(self.base)
        b = build_model(dict(self.base, media=[{"id": i, "date": "2024-05-01"} for i in range(50)]))
        self.assertGreater(b["monarch"]["glow"], a["monarch"]["glow"])
        self.assertEqual(b["monarch"]["radius"], a["monarch"]["radius"])

    def test_one_child_per_year(self):
        model = build_model(self.base)  # 3.75 року → 4 роки, четвертий триває
        self.assertEqual([c["year"] for c in model["children"]], [0, 1, 2, 3])

    def test_milestones_spark_their_own_year_and_places_lean_it(self):
        b = build_model(dict(self.base,
                             events=[{"id": 1, "date": "2024-03-01", "isMilestone": True}],
                             places=[{"id": 1, "date": "2024-03-02"}]))
        year1 = next(c for c in b["children"] if c["year"] == 1)
        year0 = next(c for c in b["children"] if c["year"] == 0)
        self.assertEqual(year1["sparks"], 1)
        self.assertEqual(year0["sparks"], 0)
        self.assertGreater(year1["lean"], year0["lean"])


class ThePastIsNotRewritten(unittest.TestCase):
    """Нова подія додає шар — дочірні минулих років не змінюються."""

    def test_new_event_changes_only_the_current_year_child(self):
        busy = fixture("busy")
        before = build_model(busy)
        after = build_model(dict(busy, memories=busy["memories"] + [{"id": 999, "date": "2026-09-20"}]))
        # ВЛАСНЕ ТІЛО кристала минулого року незмінне. Відстань до осі — ні:
        # монарх ширшає від спогадів, і дочірні стоять від нього на відступі,
        # інакше він би в них врізався. Це розстановка, а не переписане
        # минуле — і тест першої редакції, що вимагав рівності всього,
        # зловив саме цю різницю.
        own = ("year", "age", "activity", "mix", "height", "radius", "azimuth", "lean", "sparks", "sides")
        for old, new in zip(before["children"][:-1], after["children"][:-1]):
            self.assertEqual({k: old[k] for k in own}, {k: new[k] for k in own})
            self.assertGreaterEqual(new["distance"], old["distance"])
        self.assertNotEqual(before["children"][-1]["activity"], after["children"][-1]["activity"])


class ColourRule(unittest.TestCase):
    """ADR-0281: кожен кристал свого кольору; головний — за останніми бажаннями."""

    @staticmethod
    def wish(i, date, by):
        return {"id": i, "date": date, "isShared": by == "green",
                "ownerId": 1 if by == "red" else 2, "fulfilledById": 2 if by == "red" else 1}

    def build(self, *gifts, **extra):
        wishes = [self.wish(i, date, by) for i, (date, by) in enumerate(gifts)]
        return build_model(dict({"startDate": "2022-12-26", "asOf": "2026-12-20",
                                 "partners": {"red": 2, "blue": 1}, "wishes": wishes}, **extra))

    HISTORY = [("2023-06-01", "red")] * 3 + [("2024-06-01", "blue")] * 3 + [("2025-06-01", "green")] * 4

    def test_each_year_has_its_own_channel(self):
        model = self.build(*self.HISTORY)
        self.assertEqual([c["colour"]["channel"] for c in model["children"]], ["red", "blue", "green", None])

    def test_two_new_wishes_repaint_the_monarch(self):
        before = self.build(*self.HISTORY)["colour"]
        one = self.build(*self.HISTORY, ("2026-07-01", "red"))["colour"]
        two = self.build(*self.HISTORY, ("2026-07-01", "red"), ("2026-08-01", "red"))["colour"]
        self.assertEqual((before["channel"], one["channel"], two["channel"]), ("green", "green", "red"))
        self.assertGreater(before["saturation"] - one["saturation"], 0.05)

    def test_a_memory_deepens_only_its_own_year(self):
        before = self.build(*self.HISTORY)
        after = self.build(*self.HISTORY, memories=[{"id": 1, "date": "2026-07-01"}])
        self.assertEqual([c["colour"] for c in before["children"][:3]], [c["colour"] for c in after["children"][:3]])
        self.assertGreater(after["children"][3]["colour"]["saturation"], before["children"][3]["colour"]["saturation"])

    def test_never_citrine_never_violet(self):
        for name in ("empty", "busy", "gifts_red"):
            model = build_model(fixture(name))
            for colour in [model["colour"]] + [c["colour"] for c in model["children"]]:
                self.assertFalse(40 <= colour["hue"] <= 80, colour)
                self.assertFalse(230 <= colour["hue"] <= 335, colour)


class Determinism(unittest.TestCase):
    def test_same_input_same_output(self):
        busy = fixture("busy")
        self.assertEqual(json.dumps(build_model(busy), sort_keys=True), json.dumps(build_model(busy), sort_keys=True))

    def test_hash_matches_the_portal(self):
        # Ті самі числа стоять у `crystalV2/hash.test.ts`: хеш звірений побітово.
        self.assertEqual(hash32(""), HASH_EMPTY)
        self.assertEqual(hash32("amore"), HASH_AMORE)
        self.assertEqual(hash32("Кристал"), HASH_CYRILLIC)  # UTF-8, а не UTF-16

    def test_golden_files_are_current(self):
        for fixture_path in sorted((ROOT / "fixtures").glob("*.json")):
            golden = json.loads((ROOT / "golden" / fixture_path.name).read_text(encoding="utf-8"))
            model = build_model(json.loads(fixture_path.read_text(encoding="utf-8")))
            self.assertEqual(json.loads(json.dumps(model)), golden, fixture_path.name)


class Calendar(unittest.TestCase):
    def test_leap_day_start_uses_feb_28(self):
        from datetime import date
        start = date(2020, 2, 29)
        self.assertEqual(anniversary(start, 1), date(2021, 2, 28))
        self.assertEqual(year_index(start, date(2021, 2, 27)), 0)
        self.assertEqual(year_index(start, date(2021, 2, 28)), 1)


class Geometry(unittest.TestCase):
    """Грані пласкі за побудовою — перевіряється, а не мається на увазі."""

    def test_every_face_is_planar(self):
        model = build_model(fixture("busy"))
        m = model["monarch"]
        faces = monarch_body(model["startDate"], m["sides"], m["height"], sum(m["tierHeights"]),
                             m["tiers"], 0.3, monarch_profile(model["startDate"]))
        by_face: dict[int, list[np.ndarray]] = {}
        for tri, face, *_ in faces:
            by_face.setdefault(face, []).extend(tri)
        for face, points in by_face.items():
            pts = np.array(points)
            centred = pts - pts.mean(axis=0)
            smallest = np.linalg.svd(centred, compute_uv=False)[-1]
            self.assertLess(smallest, 1e-9, f"грань {face} не пласка")


    def test_rim_only_on_a_real_fold(self):
        """Кант лише на зламі від FOLD_DEG (ADR-0258), як у `geometry.test.ts`:
        до правки третина кантів лежала на майже пласкій поверхні."""
        for name in ("busy", "empty", "gifts_red", "leap_day"):
            for b in colony(build_model(fixture(name))):
                owners: dict[str, list] = {}
                for tri, _, edges, shade in b["faces"]:
                    n = np.cross(tri[1] - tri[0], tri[2] - tri[0])
                    n = n / np.linalg.norm(n)
                    for s in range(3):
                        a = ",".join(f"{x:.5f}" for x in tri[(s + 1) % 3])
                        c = ",".join(f"{x:.5f}" for x in tri[(s + 2) % 3])
                        owners.setdefault(min(a, c) + "|" + max(a, c), []).append((n, edges[s], shade))
                for pair in owners.values():
                    if len(pair) != 2:
                        continue
                    (n1, rim, s1), (n2, _, s2) = pair
                    fold = math.degrees(math.acos(min(1.0, float(np.dot(n1, n2)))))
                    if rim:
                        self.assertGreaterEqual(fold, FOLD_DEG)
                    elif s1 != s2:
                        self.assertLess(fold, FOLD_DEG)

    def test_year_crystal_tip_is_faceted(self):
        """Вершина кристала року з нерівних площин (ADR-0260), як у
        `geometry.test.ts`: граней угору не менше, ніж сторін, і найбільша
        щонайменше вдвічі більша за найменшу."""
        for name in ("busy", "empty", "gifts_red", "leap_day"):
            for b in colony(build_model(fixture(name)))[1:]:
                up: dict[int, float] = {}
                for tri, _, _, shade in b["faces"]:
                    n = np.cross(tri[1] - tri[0], tri[2] - tri[0])
                    # Тіла тут уже нахилені (`colony`), тож поріг нижчий, ніж у TS.
                    if n[1] / np.linalg.norm(n) > 0.05:
                        up[shade] = up.get(shade, 0.0) + float(np.linalg.norm(n)) / 2
                self.assertGreaterEqual(len(up), 6, b["kind"])
                self.assertGreater(max(up.values()) / min(up.values()), 2, b["kind"])

    def test_monarch_crown_is_a_gem_not_a_cap(self):
        """Корона самоцвіта (ADR-0247): та сама висота, корона — 20…30 %,
        шов клинами, плечі майже на всю ширину тіла."""
        for name in ("busy", "empty", "gifts_red", "leap_day"):
            model = build_model(fixture(name))
            m = model["monarch"]
            crown = monarch_crown_height(m["height"], sum(m["tierHeights"]))
            self.assertGreaterEqual(crown / m["height"], 0.2 - 1e-9)
            self.assertLessEqual(crown / m["height"], 0.3 + 1e-9)
            faces = monarch_body(model["startDate"], m["sides"], m["height"], sum(m["tierHeights"]),
                                 m["tiers"], 0.12 * m["height"], monarch_profile(model["startDate"]))
            pts = np.array([p for tri, *_ in faces for p in tri])
            self.assertAlmostEqual(float(pts[:, 1].max()), m["height"], places=6)
            y1 = m["height"] - crown
            seam = pts[(pts[:, 1] > y1 - crown * 0.3) & (pts[:, 1] < y1 + crown * 0.11)][:, 1]
            self.assertGreater(float(seam.max() - seam.min()), crown * 0.1)


if __name__ == "__main__":
    unittest.main()
