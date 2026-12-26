"""Offline unit tests for the RepoHealth CLI. No network: fixtures only.

Run: python3 -m unittest discover -s cli -v
"""
import json
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import repohealth  # noqa: E402

FIXTURES = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 12, 26, 10, 0, tzinfo=timezone.utc)


def load(name):
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))["repo"]


class ParseInputTests(unittest.TestCase):
    def test_owner_repo(self):
        self.assertEqual(repohealth.parse_repo_input("facebook/react"), ("facebook", "react"))

    def test_full_url(self):
        self.assertEqual(
            repohealth.parse_repo_input("https://github.com/vuejs/core.git"),
            ("vuejs", "core"),
        )

    def test_rejects_garbage(self):
        self.assertIsNone(repohealth.parse_repo_input("justoneword"))
        self.assertIsNone(repohealth.parse_repo_input("-bad/repo"))
        self.assertIsNone(repohealth.parse_repo_input(""))


class ScoreTests(unittest.TestCase):
    def test_healthy_fixture_scores_97(self):
        score = repohealth.compute_score(load("healthy.json"), now=NOW)
        self.assertEqual(score["total"], 97)
        self.assertEqual(score["grade"], "Excellent")
        points = {row["key"]: row["points"] for row in score["breakdown"]}
        self.assertEqual(points, {"activity": 25, "community": 20, "issues": 12,
                                  "docs": 20, "hygiene": 20})

    def test_neglected_fixture_scores_low(self):
        score = repohealth.compute_score(load("neglected.json"), now=NOW)
        self.assertLess(score["total"], 40)
        self.assertEqual(score["grade"], "At risk")

    def test_archived_scores_zero_activity(self):
        repo = load("healthy.json")
        repo["archived"] = True
        score = repohealth.compute_score(repo, now=NOW)
        activity = next(r for r in score["breakdown"] if r["key"] == "activity")
        self.assertEqual(activity["points"], 0)

    def test_breakdown_maxima_sum_to_100(self):
        score = repohealth.compute_score(load("healthy.json"), now=NOW)
        self.assertEqual(sum(r["max"] for r in score["breakdown"]), 100)

    def test_grade_bands(self):
        self.assertEqual(repohealth.grade_for(85), "Excellent")
        self.assertEqual(repohealth.grade_for(70), "Healthy")
        self.assertEqual(repohealth.grade_for(55), "Fair")
        self.assertEqual(repohealth.grade_for(40), "Needs attention")
        self.assertEqual(repohealth.grade_for(39), "At risk")


class CliTests(unittest.TestCase):
    def test_fixture_mode_offline(self):
        result = repohealth.analyze_fixture(str(FIXTURES / "healthy.json"))
        self.assertEqual(result["repo"]["full_name"], "demo/healthy-project")
        self.assertIn("total", result["score"])

    def test_render_text_mentions_score_and_categories(self):
        result = repohealth.analyze_fixture(str(FIXTURES / "healthy.json"))
        text = repohealth.render_text(result)
        self.assertIn("Score:", text)
        for label in ("Activity", "Community", "Issue load", "Documentation", "Hygiene"):
            self.assertIn(label, text)

    def test_normalise_maps_github_payload(self):
        repo = repohealth.normalise(
            {"full_name": "a/b", "stargazers_count": 5, "forks_count": 1,
             "open_issues_count": 2, "license": {"spdx_id": "MIT"},
             "archived": False, "fork": False, "pushed_at": "2026-12-25T00:00:00Z",
             "description": "demo"},
            [{"login": "x"}], {"size": 3000}, {"name": "SECURITY.md"},
        )
        self.assertEqual(repo["license"], "MIT")
        self.assertTrue(repo["has_readme"])
        self.assertTrue(repo["has_security_policy"])
        self.assertEqual(repo["contributors_count"], 1)


if __name__ == "__main__":
    unittest.main()
