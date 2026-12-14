"""AKE Stream Tool, an in-repository client for indexed VFS downloads."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
DATA_TOOL = ROOT.parent / 'ake-data-tool'

# Keep the dependency one-way. The desktop and server tools do not import this package.
if not (DATA_TOOL / 'ake_tool' / 'downloader.py').is_file():
    raise ImportError('请在 AKEDatabase 仓库中保留相邻的 tools/ake-data-tool 目录')
if str(DATA_TOOL) not in sys.path:
    sys.path.insert(0, str(DATA_TOOL))
