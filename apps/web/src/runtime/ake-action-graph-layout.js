// Large timelines have hundreds of fan-out edges. Bound the work to a few
// passes over actual nodes and ports instead of expanding long edges into
// intermediate nodes for crossing minimization. Never modify the edge list.
export function positionActionLayers(scene, pitch) {
    const { nodes, byId } = scene;
    const ranks = new Map();
    const waiting = new Map();
    const queue = [];
    for (const node of nodes) {
        ranks.set(node, 0);
        waiting.set(node, node.incoming.length);
        if (!node.incoming.length) queue.push(node);
    }
    for (let i = 0; i < queue.length; ++i) {
        const node = queue[i];
        for (const edge of node.outputs) {
            const child = byId.get(edge.to);
            ranks.set(child, Math.max(ranks.get(child), ranks.get(node) + 1));
            waiting.set(child, waiting.get(child) - 1);
            if (!waiting.get(child)) queue.push(child);
        }
    }
    // Predicates and parameter reads belong immediately left of their first
    // consumer. Keep entry points in the leftmost column.
    for (let i = queue.length - 1; i >= 0; --i) {
        const node = queue[i];
        if (node.kind === 'entry' || node.incoming.length || !node.outputs.length) continue;
        const first = node.outputs.reduce((min, edge) => Math.min(min, ranks.get(byId.get(edge.to))), Infinity);
        ranks.set(node, Math.max(0, first - 1));
    }

    // Visit branches in native port order, including conditions whose display
    // edges point back towards the owning action. Shared tails get one slot.
    const columns = [];
    const seen = new Set();
    const stack = nodes.slice().reverse();
    for (let i = nodes.length - 1; i >= 0; --i) if (nodes[i].kind === 'entry') stack.push(nodes[i]);
    while (stack.length) {
        const node = stack.pop();
        if (seen.has(node)) continue;
        seen.add(node);
        const rank = ranks.get(node);
        (columns[rank] ??= []).push(node);
        for (let i = node.outputs.length - 1; i >= 0; --i) {
            const edge = node.outputs[i];
            if (edge.inputIndex < 0) stack.push(byId.get(edge.to));
        }
        for (let i = node.inputs.length - 1; i >= 0; --i) stack.push(byId.get(node.inputs[i].from));
    }
    // Pack each column without overlaps, then align connected ports. The
    // reverse pass also places input-only nodes close to their consumers.
    function align(column, forward) {
        let bottom = 40;
        for (const node of column) {
            const edges = forward ? node.incoming : node.outputs;
            let desired = 0;
            for (const edge of edges) {
                const delta = (edge.outputIndex - edge.inputIndex - 1) * pitch;
                desired += forward ? byId.get(edge.from).y + delta : byId.get(edge.to).y - delta;
            }
            node.y = Math.max(bottom, edges.length ? desired / edges.length : node.y);
            bottom = node.y + node.height + 42;
        }
    }
    let x = 40;
    for (const column of columns) {
        if (!column) continue;
        let width = 0;
        for (const node of column) {
            node.x = x;
            node.y = 40;
            width = Math.max(width, node.width);
        }
        x += width + 110;
        align(column, true);
    }
    for (let i = columns.length - 1; i >= 0; --i) if (columns[i]) align(columns[i], false);
}
