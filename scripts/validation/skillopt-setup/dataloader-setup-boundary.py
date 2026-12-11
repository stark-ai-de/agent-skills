import json
import runpy
import sys
import types
from pathlib import Path

base = types.ModuleType("skillopt.datasets.base")

class SplitDataLoader:
    def __init__(self, split_dir="", **kwargs):
        self.split_dir = split_dir
        self._splits = {}

    def setup(self, cfg):
        if not self.split_dir:
            self.split_dir = cfg.get("split_dir", "")
        for name in ("train", "val", "test"):
            self._splits[name] = self.load_split_items(Path(self.split_dir) / name)

    def get_split_items(self, split):
        return list(self._splits.get(split, []))

base.SplitDataLoader = SplitDataLoader
skillopt = types.ModuleType("skillopt")
datasets = types.ModuleType("skillopt.datasets")
sys.modules["skillopt"] = skillopt
sys.modules["skillopt.datasets"] = datasets
sys.modules["skillopt.datasets.base"] = base

module = runpy.run_path(sys.argv[1])
root = Path(sys.argv[2])

def item(identifier, family, group, fixtures=None, skill_name="test-skill"):
    return {
        "id": f"{skill_name}/{identifier}",
        "skill_name": skill_name,
        "case_path": f"cases/{identifier}.md",
        "prompt": "Test prompt",
        "expected_behavior": ["Produce a result."],
        "rubric_path": None,
        "fixtures": list(fixtures or []),
        "split_family": family,
        "split_group": f"sha256:{group * 64}",
        "expected_artifacts": [],
        "deterministic_assertions": ["contains: result"],
        "visual_assertions": [],
        "tags": ["positive"],
        "should_trigger": True,
        "workspace_policy": "text-only",
        "source_hash": f"sha256:{identifier}",
    }

def scenario(name, train, val, test, expected=None):
    split_root = root / name
    for split, values in (("train", train), ("val", val), ("test", test)):
        target = split_root / split / "items.json"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(values), encoding="utf-8")
    loader = module["AgentSkillsDataLoader"](split_dir=str(split_root))
    try:
        loader.setup({})
    except ValueError as error:
        if expected is None:
            raise
        assert expected in str(error), error
    else:
        if expected is not None:
            raise AssertionError(f"setup accepted invalid {name} dataset")

scenario(
    "valid",
    [item("train", "family-train", "a", ["fixtures/train.svg"])],
    [item("val", "family-val", "b", ["fixtures/val.svg"])],
    [item("test", "family-test", "c", ["fixtures/test.svg"])],
)
scenario(
    "group-crossing",
    [item("train", "family-train", "a")],
    [item("val", "family-val", "a")],
    [item("test", "family-test", "c")],
    "split_group",
)
scenario(
    "fixture-alias",
    [item("train", "family-train", "a", ["fixtures/shared.svg"])],
    [item("val", "family-val", "b", ["./fixtures/shared.svg"])],
    [item("test", "family-test", "c")],
    "fixture",
)
scenario(
    "family-bridge",
    [
        item("train-a", "family-one", "a", ["fixtures/shared.svg"]),
        item("train-b", "family-two", "a", ["fixtures/shared.svg"]),
    ],
    [item("val", "family-two", "b", ["fixtures/other.svg"])],
    [item("test", "family-test", "c")],
    "split_family",
)
for index, invalid_fixture in enumerate((
    " ./fixtures/shared.svg",
    "fixtures/shared.svg ",
    "C:/private.svg",
    "https://example.invalid/icon.svg",
    "../outside.svg",
    "fixtures\\shared.svg",
    "fixtures/a|b.svg",
)):
    scenario(
        f"invalid-fixture-{index}",
        [item("train", "family-train", "a", [invalid_fixture])],
        [item("val", "family-val", "b")],
        [item("test", "family-test", "c")],
        "fixture",
    )
scenario(
    "family-whitespace",
    [item("train", " family-train", "a")],
    [item("val", "family-val", "b")],
    [item("test", "family-test", "c")],
    "split_family",
)
scenario(
    "skill-name-mismatch",
    [item("train", "family-train", "a")],
    [item("val", "family-val", "b", skill_name="other-skill")],
    [item("test", "family-test", "c")],
    "skill_name",
)
