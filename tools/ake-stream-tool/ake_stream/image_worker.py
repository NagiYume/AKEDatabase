"""Translate the checked delta to the existing desktop runner's regular-expression interface."""
from collections import defaultdict
import json
from pathlib import Path
import re
import sys


def exact_filter(paths):
    # Factor common directories so large selections stay fast. Build this in
    # the child process to avoid the Windows command-line length limit.
    def branch(names):
        groups = defaultdict(list)
        values = []
        for name in names:
            head, slash, tail = name.partition('/')
            if slash:
                groups[head].append(tail)
            else:
                values.append(re.escape(head))
        for head, children in groups.items():
            values.append(re.escape(head) + '/' + branch(children))
        return '(?:' + '|'.join(values) + ')'

    if not paths or not all(isinstance(p, str) and p for p in paths):
        raise ValueError('图片差异清单为空或格式错误')
    return r'\A' + branch(paths) + r'\Z'


if __name__ == '__main__':
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'ake-data-tool'))
    from ake_tool.image_memory_runner import main
    sys.argv[4] = exact_filter(json.loads(Path(sys.argv[4]).read_bytes()))
    main()
