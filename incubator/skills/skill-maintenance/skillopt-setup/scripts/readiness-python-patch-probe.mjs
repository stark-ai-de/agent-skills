export const SAFE_MODEL_ENV_PLACEHOLDERS = [
  "SKILLOPT_OPTIMIZER_MODEL",
  "SKILLOPT_TARGET_MODEL",
  "SKILLOPT_JUDGE_MODEL",
  "SKILLOPT_REFLECTION_MODEL",
];

export const PYTHON_PATCH_AST_PROBE = String.raw`
import ast
import json
import sys

safe_names = set(json.loads(sys.argv[1]))
files = {
    "registry_train": sys.argv[2],
    "registry_eval": sys.argv[3],
    "safe_env": sys.argv[4],
    "trainer_steps": sys.argv[5],
}


def parse_file(filename):
    with open(filename, "r", encoding="utf-8") as handle:
        return ast.parse(handle.read(), filename="<live-skillopt-patch>")


def string_value(node):
    return node.value if isinstance(node, ast.Constant) and isinstance(node.value, str) else None


def subscript_key(node):
    return string_value(node.slice) if isinstance(node, ast.Subscript) else None


def is_name(node, name):
    return isinstance(node, ast.Name) and node.id == name


def is_os_environ(node):
    return (
        isinstance(node, ast.Attribute)
        and node.attr == "environ"
        and is_name(node.value, "os")
    )


def registry_assignment(tree):
    register = next(
        (
            node
            for node in tree.body
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
            and node.name == "_register_builtins"
        ),
        None,
    )
    if register is None:
        return False
    for candidate in ast.walk(register):
        if not isinstance(candidate, ast.Try):
            continue
        imported = any(
            isinstance(node, ast.ImportFrom)
            and node.module == "skillopt.envs.agent_skills.adapter"
            and any(alias.name == "AgentSkillsAdapter" for alias in node.names)
            for statement in candidate.body
            for node in ast.walk(statement)
        )
        assigned = any(
            isinstance(node, (ast.Assign, ast.AnnAssign))
            and any(
                isinstance(target, ast.Subscript)
                and is_name(target.value, "_ENV_REGISTRY")
                and subscript_key(target) == "agent_skills"
                for target in (
                    node.targets
                    if isinstance(node, ast.Assign)
                    else [node.target]
                )
            )
            and is_name(node.value, "AgentSkillsAdapter")
            for statement in candidate.body
            for node in ast.walk(statement)
        )
        if imported and assigned:
            return True
    return False


def literal_string_set(node):
    if isinstance(node, ast.Call) and is_name(node.func, "frozenset") and len(node.args) == 1:
        node = node.args[0]
    if not isinstance(node, (ast.Set, ast.List, ast.Tuple)):
        return None
    values = [string_value(item) for item in node.elts]
    return set(values) if all(value is not None for value in values) else None


def safe_env_expansion(tree):
    allowlist = None
    for node in tree.body:
        if not isinstance(node, (ast.Assign, ast.AnnAssign)):
            continue
        targets = node.targets if isinstance(node, ast.Assign) else [node.target]
        if any(is_name(target, "_ENV_PLACEHOLDER_ALLOWLIST") for target in targets):
            allowlist = literal_string_set(node.value)
    helper = next(
        (
            node
            for node in tree.body
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
            and node.name == "_expand_safe_env_placeholders"
        ),
        None,
    )
    if allowlist != safe_names or helper is None:
        return False

    guarded_read = False
    for node in ast.walk(helper):
        if not isinstance(node, ast.If):
            continue
        membership = any(
            isinstance(part, ast.Compare)
            and is_name(part.left, "env_name")
            and len(part.ops) == 1
            and isinstance(part.ops[0], ast.In)
            and len(part.comparators) == 1
            and is_name(part.comparators[0], "_ENV_PLACEHOLDER_ALLOWLIST")
            for part in ast.walk(node.test)
        )
        presence_check = any(
            isinstance(part, ast.Call)
            and isinstance(part.func, ast.Attribute)
            and part.func.attr == "get"
            and is_os_environ(part.func.value)
            and len(part.args) == 1
            and is_name(part.args[0], "env_name")
            for part in ast.walk(node.test)
        )
        guarded_return = any(
            isinstance(part, ast.Return)
            and isinstance(part.value, ast.Subscript)
            and is_os_environ(part.value.value)
            and is_name(part.value.slice, "env_name")
            for statement in node.body
            for part in ast.walk(statement)
        )
        if membership and presence_check and guarded_return:
            guarded_read = True
            break

    applied_to_cfg = any(
        isinstance(node, ast.Assign)
        and any(is_name(target, "cfg") for target in node.targets)
        and isinstance(node.value, ast.Call)
        and is_name(node.value.func, "_expand_safe_env_placeholders")
        and len(node.value.args) == 1
        and is_name(node.value.args[0], "cfg")
        for node in ast.walk(tree)
    )
    return guarded_read and applied_to_cfg


def expression_dump(source):
    return ast.dump(ast.parse(source, mode="eval").body, include_attributes=False)


def trainer_step_logic(tree):
    assignments = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            assignments.setdefault(node.targets[0].id, []).append(
                ast.dump(node.value, include_attributes=False)
            )
    expected = {
        "requested_steps_per_epoch": expression_dump('int(cfg.get("steps_per_epoch", 0) or 0)'),
        "auto_steps_per_epoch": expression_dump("math.ceil(train_size / (batch_size * accumulation))"),
        "steps_per_epoch": expression_dump(
            "requested_steps_per_epoch if requested_steps_per_epoch > 0 else auto_steps_per_epoch"
        ),
        "batches_per_epoch": expression_dump("steps_per_epoch * accumulation"),
        "total_steps": expression_dump("num_epochs * steps_per_epoch"),
        "steps_source": expression_dump(
            '"configured" if requested_steps_per_epoch > 0 else "auto"'
        ),
    }
    return all(value in assignments.get(name, []) for name, value in expected.items())


checks = {}
errors = {}
for key, filename in files.items():
    try:
        tree = parse_file(filename)
        if key.startswith("registry_"):
            checks[key] = registry_assignment(tree)
        elif key == "safe_env":
            checks[key] = safe_env_expansion(tree)
        else:
            checks[key] = trainer_step_logic(tree)
    except (OSError, SyntaxError, UnicodeError):
        checks[key] = False
        errors[key] = "unparseable"

print(json.dumps({"checks": checks, "errors": errors}, sort_keys=True))
`;
