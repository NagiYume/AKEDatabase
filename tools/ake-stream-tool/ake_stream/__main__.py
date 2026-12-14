"""Local entry point for the AKE Stream Tool development workspace."""
import argparse
import json
from pathlib import Path
import sys

from ake_tool.config import load_runtime_config


def main():
    parser = argparse.ArgumentParser(prog='ake-stream-tool', description='按官方索引获取游戏资源到独立工作区')
    parser.add_argument('kind', choices=('gui', 'table', 'image'),
                        help='gui 打开桌面界面，table 同时导出全量表，其余类型准备解析输入')
    parser.add_argument('--work-dir', type=Path, help='流式工作目录的父目录')
    parser.add_argument('--baseline', type=Path, help='可选，只读的历史 VFS 目录')
    parser.add_argument('--filter', dest='pattern', help='图片 的容器路径正则')
    parser.add_argument('--concurrency', type=int, help='下载并发上限，默认使用共享配置')
    parser.add_argument('--strict-ranges', action='store_true', default=True,
                        help='CHK 只请求缺失区间，不合并间隙或回退整包')
    parser.add_argument('--export', action='store_true',
                        help='准备后直接导出，随后移除解码器临时输入。TableCfg 始终直接导出')
    args = parser.parse_args()
    if args.kind == 'gui':
        from .gui import run_gui
        return run_gui()
    from .session import run
    from ake_tool.errors import AkeToolError
    import requests

    def log(text):
        print(text, file=sys.stderr, flush=True)

    try:
        log('[配置] 正在读取云端共享配置…')
        cfg = load_runtime_config()
        log(f"[配置] {getattr(cfg, '_cloud_status', '离线配置')}")
        opts = cfg.stream_options
        parent = args.work_dir or cfg.work_root
        baseline = args.baseline or (Path(opts['baseline']) if opts.get('baseline') else None)
        pattern = args.pattern
        if pattern is None and args.kind == 'image':
            profile = cfg.image_config('standard')
            if cfg.image_read_cloud_config:
                from ake_tool.image_config_cloud import CloudImageConfigLoader
                local = {p: cfg.image_config(p) for p in ('standard', 'full')}
                log('[配置] 正在读取云端图片配置…')
                resolved = CloudImageConfigLoader(cfg.request_timeout, retries=cfg.retries).load(local)['standard']
                profile = resolved.config
                log(f'[配置] 标准图片配置读取完成 · {resolved.detail}')
            pattern = profile.image_containers_filter
        result = run(args.kind, parent / 'ake-stream', baseline=baseline, config=cfg,
                     pattern=pattern, concurrency=args.concurrency or cfg.download_concurrency,
                     strict_ranges=True,
                     export=args.export,
                     progress=lambda event: log(event.message))
    except KeyboardInterrupt:
        return 130
    except (AkeToolError, ValueError, OSError, requests.RequestException) as exc:
        parser.exit(1, f'获取失败 {exc}\n')
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 2 if result['partial'] else 0


if __name__ == '__main__':
    raise SystemExit(main())
