"""SOURCE_OF_TRUTH.md catalogues what the engine has, and the BRD cites it. Each test fails when
one side moves without the other."""

import re
from pathlib import Path

from engine import params
from engine.output_check import RULE_ID
from engine.workflow import TRANSITIONS

ROOT = Path(__file__).resolve().parents[3]
SOURCE = (ROOT / "SOURCE_OF_TRUTH.md").read_text(encoding="utf-8")
BRD = (ROOT / "deliverables" / "brd" / "BRD.md").read_text(encoding="utf-8")
ENGINE = Path(params.__file__).parent

CODE = re.compile(rf"\b(?:BR|UC|SU)-\d{{2}}\b|{RULE_ID.pattern}")
CODE_TOKEN = re.compile(r"`([^`]+)`")


def section(number: str) -> str:
    """The text under heading `number` (such as "5.1"), up to the next heading of its level or above."""
    lines = SOURCE.splitlines()
    start = next(i for i, line in enumerate(lines) if re.match(rf"#+ {re.escape(number)}\.? ", line))
    level = len(lines[start]) - len(lines[start].lstrip("#"))
    end = next(
        (i for i in range(start + 1, len(lines)) if re.match(rf"#{{1,{level}}} ", lines[i])),
        len(lines),
    )
    return "\n".join(lines[start + 1 : end])


def rows(text: str) -> list[list[str]]:
    """The body rows of the Markdown tables in text, as stripped cells."""
    cells = [[c.strip() for c in line.strip("|").split("|")] for line in text.splitlines() if line.startswith("|")]
    rules = {i for i, row in enumerate(cells) if set(row[0]) <= set("-: ")}
    headers = {i - 1 for i in rules}
    return [row for i, row in enumerate(cells) if i not in rules | headers]


def test_rule_catalogue_lists_exactly_the_engines_rules():
    # A rule id is written in the engine as a quoted string where the rule records its evidence.
    quoted = re.compile('"(' + RULE_ID.pattern.replace(r"\b", "") + ')"')
    in_engine = {m for path in ENGINE.glob("*.py") for m in quoted.findall(path.read_text(encoding="utf-8"))}
    catalogued = [row[0] for row in rows(section("5.1"))]

    assert len(catalogued) == len(set(catalogued)), "a rule id is listed twice"
    assert set(catalogued) == in_engine


def test_parameters_named_in_the_catalogue_exist():
    named = set(re.findall(r"`([A-Z][A-Z0-9_]+)`", section("5")))
    assert named, "the catalogue names no parameter"
    assert not {name for name in named if not hasattr(params, name)}


def test_event_table_is_the_transition_table():
    listed = {}
    for event, role, source, target, *_ in rows(section("4.3")):
        targets = CODE_TOKEN.findall(target)
        key = (CODE_TOKEN.findall(source)[0], CODE_TOKEN.findall(event)[0])
        assert key not in listed, f"{key} is listed twice"
        # run_checks picks its target from the O rules, so its row names both.
        listed[key] = (CODE_TOKEN.findall(role)[0], targets[0] if len(targets) == 1 else None)

    assert listed == TRANSITIONS


def test_documents_name_the_current_rule_set():
    stamp = f"`RULE_SET_VERSION = {params.RULE_SET_VERSION}`"
    assert stamp in SOURCE
    assert stamp in BRD, "the rule set changed: review BRD section 5 and its version line"


def test_brd_cites_only_codes_this_file_issues():
    issued = {m.group() for n in ("5.1", "6", "7.1", "7.2") for row in rows(section(n)) for m in CODE.finditer(row[0])}
    cited = {m.group() for m in CODE.finditer(BRD)}
    assert not cited - issued
