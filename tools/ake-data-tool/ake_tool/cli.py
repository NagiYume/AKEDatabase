from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .config import CONFIG_FILE, load_runtime_config as load_config
from .errors import AkeToolError, CancelledError
from .models import ProgressEvent, CancellationToken
from .release import ReleaseManager
from .pipeline import PIPELINE_STAGES, Pipeline


def print_event(event: ProgressEvent) -> None:
    key = (event.stage, event.message)
    if getattr(print_event, "_last_key", None) == key:
        return
    print_event._last_key = key
    percent = ""
    if event.total > 0:
        percent = f" [{event.current / event.total * 100:5.1f}%]"
    print(f"[{event.stage}]{percent} {event.message}")


def command_check() -> int:
    latest = Pipeline(load_config(), progress=print_event).check_latest()
    print(
        json.dumps(
            {
                "game_version": latest.seed.game_version,
                "seed_version": latest.seed.seed_version,
                "rand_str": latest.seed.rand_str,
                "hotfix_res_version": latest.hotfix.res_version,
                "main_version": latest.hotfix.parts["main"].version,
                "initial_version": latest.hotfix.parts["initial"].version,
                "hotfix_url": latest.hotfix.request_url,
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    return 0


def command_run(stages: list[str] | None = None) -> int:
    pipeline = Pipeline(load_config(), progress=print_event)
    state = pipeline.run() if stages is None else pipeline.run_steps(stages)
    print(json.dumps(state, ensure_ascii=False, indent=2))
    return 0


def command_gui() -> int:
    try:
        from .gui import run_gui
    except ImportError as exc:
        print(f"无法启动 PyQt6 GUI：{exc}", file=sys.stderr)
        print("请运行：python -m pip install -r requirements.txt", file=sys.stderr)
        return 2
    return run_gui()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="AKE TableCfg 下载与解包工具")
    parser.add_argument("command", choices=["check", "run", "stage", "gui", "config", "prefabs", "narrative-index-plan", "narrative-index-apply"], nargs="?", default="gui")
    parser.add_argument("--prepared-vfs", action="store_true", help="从已有 Bundle VFS 离线提取 Prefab")
    parser.add_argument("--containers_filter", help="Prefab 容器正则")
    parser.add_argument("--scope", choices=["businesscard", "wiki-crafting-tree", "rules", "all"], help="Prefab 解析与上传范围")
    parser.add_argument("--include", action="append", default=[], help="包含的 Prefab 路径正则，可重复")
    parser.add_argument("--exclude", action="append", default=[], help="排除的 Prefab 路径正则，可重复")
    parser.add_argument("--plan", help="叙事索引元数据刷新计划文件；plan 生成，apply 读取已核对的计划")
    parser.add_argument("stage_name", choices=list(PIPELINE_STAGES), nargs="?")
    parser.add_argument(
        "--steps",
        help="为 run 指定逗号分隔的步骤，例如 download,unpack,validate",
    )
    return parser


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    args = build_parser().parse_args()
    try:
        if args.command == "prefabs":
            from .image_assets import ImageAssetPipeline
            from .image_paths import build_containers_filter
            from .config import CARD_REGEX, WIKI_CRAFT_REGEX
            config = load_config()
            rules = [{'mode': kind, 'content': expr} for kind in ('include', 'exclude') for expr in getattr(args, kind)]
            if args.containers_filter and (rules or args.scope):
                raise ValueError('请指定一种 Prefab 过滤方式')
            if rules and args.scope not in (None, 'rules'):
                raise ValueError('--include / --exclude 需要使用 rules 范围')
            if args.containers_filter:
                config.prefab_containers_filter = args.containers_filter
            elif rules:
                config.prefab_containers_filter = build_containers_filter(rules)
            elif args.scope == 'wiki-crafting-tree':
                config.prefab_containers_filter = WIKI_CRAFT_REGEX
            elif args.scope in ('all', 'businesscard'):
                config.prefab_containers_filter = '.*' if args.scope == 'all' else CARD_REGEX
            steps = ([s.strip() for s in args.steps.split(',')] if args.steps else
                     ['extract', 'publish'] if args.prepared_vfs else ['analyze', 'prepare', 'extract', 'publish'])
            result = ImageAssetPipeline(config, print_event).run_steps(['prefab_' + step for step in steps])
            print(json.dumps(result, ensure_ascii=False, indent=2))
            return 0
        if args.command in ("narrative-index-plan", "narrative-index-apply"):
            if not args.plan:
                raise ValueError("请通过 --plan 指定刷新计划文件")
            manager = ReleaseManager(load_config(), CancellationToken(), print_event)
            path = Path(args.plan).resolve()
            protected = [load_config().public_root / name for name in ("Json", "TableCfg")]
            if any(root.resolve() == path or root.resolve() in path.parents for root in protected):
                raise ValueError("计划文件不能写入只读游戏数据目录")
            if args.command == "narrative-index-plan":
                plan = manager.plan_narrative_metadata_refresh()
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(json.dumps(plan, ensure_ascii=False, indent=2), encoding="utf-8")
                print(json.dumps({"plan": str(path), "metadataUpdates": len(plan["updates"]), "contentUploads": 0, "deletes": 0}, ensure_ascii=False))
            else:
                print(json.dumps(manager.apply_narrative_metadata_refresh(json.loads(path.read_text(encoding="utf-8"))), ensure_ascii=False))
            return 0
        if args.command == "check":
            return command_check()
        if args.command == "run":
            stages = [value.strip() for value in args.steps.split(",") if value.strip()] if args.steps else None
            return command_run(stages)
        if args.command == "stage":
            if not args.stage_name:
                raise ValueError("stage 命令需要指定步骤名称")
            return command_run([args.stage_name])
        if args.command == "config":
            config = load_config()
            print(f"配置文件：{CONFIG_FILE}")
            print(json.dumps(config.to_dict(), ensure_ascii=False, indent=2))
            return 0
        return command_gui()
    except CancelledError:
        print("任务已取消", file=sys.stderr)
        return 130
    except (AkeToolError, FileNotFoundError, ValueError) as exc:
        print(f"错误：{exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
