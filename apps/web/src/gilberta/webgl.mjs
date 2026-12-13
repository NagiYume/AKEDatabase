// Receives the same indexed positions, atlas UVs and lighting as renderPixels.
// UV (0, 0) is the first row of our premultiplied, top-down atlas.
const meshVertex = `#version 300 es
layout(location=0) in vec2 position;
layout(location=1) in vec2 uv;
layout(location=2) in float light;
layout(location=3) in float depth;
layout(location=4) in float opacity;
out float coverage;
uniform vec3 camera;
out vec2 coords;
out float shade;
out vec3 barycentric;
void main() {
    vec2 p = (position - camera.xy) * vec2(2.0, -2.0) / camera.z;
    gl_Position = vec4(p, depth / 256.0 - 1.0, 1.0);
    coords = uv;
    shade = light;
    coverage = opacity;
    // Wire mode expands the indices into individual triangles.
    barycentric = vec3(0.0);
    barycentric[gl_VertexID % 3] = 1.0;
}`

const meshFragment = `#version 300 es
precision highp float;
uniform sampler2D atlas;
uniform bool wire;
uniform int pass;
in vec2 coords;
in float shade;
in float coverage;
in vec3 barycentric;
out vec4 result;
void main() {
    // The outline and eye highlights occupy only a few texels at full-body size.
    vec4 ink = texture(atlas, coords, -0.68) * coverage;
    vec3 rgb = ink.rgb * shade;
    if (wire) {
        vec3 lines = smoothstep(vec3(0.0), max(fwidth(barycentric), vec3(0.00001)), barycentric);
        float edge = 1.0 - min(lines.x, min(lines.y, lines.z));
        rgb = mix(rgb, vec3(0.153, 0.957, 0.855) * ink.a, edge * 0.68);
    }
    // The thin translucent seams on the glove must not mask the fingers.
    if (ink.a < 0.5 / 255.0 || (pass == 1 && ink.a < 127.0 / 255.0)
        || (pass == 2 && ink.a >= 127.0 / 255.0)) discard;
    result = vec4(min(rgb, vec3(ink.a)), ink.a);
}`

function meshProgram(gl) {
    const program = gl.createProgram()
    if (!program) throw Error('WebGL program allocation failed')
    try {
        for (const [type, source] of [[gl.VERTEX_SHADER, meshVertex], [gl.FRAGMENT_SHADER, meshFragment]]) {
            const shader = gl.createShader(type)
            if (!shader) throw Error('WebGL shader allocation failed')
            try {
                gl.shaderSource(shader, source)
                gl.compileShader(shader)
                if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
                gl.attachShader(program, shader)
            } finally {
                gl.deleteShader(shader)
            }
        }
        gl.linkProgram(program)
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
        return program
    } catch (error) {
        gl.deleteProgram(program)
        throw error
    }
}

// Recreate all device resources when the browser restores a lost context.
// The motion clock, rig and decoded atlas live independently of this renderer.
export function createWebGLRenderer(canvas, atlas) {
    const gl = canvas.getContext('webgl2', {
        alpha: true, premultipliedAlpha: true, antialias: true, depth: true,
        preserveDrawingBuffer: false, stencil: false
    })
    if (!gl || !gl.getContextAttributes()?.depth) throw Error('WebGL 2 unavailable')
    const program = meshProgram(gl)
    const vao = gl.createVertexArray()
    const map = gl.createTexture()
    const points = gl.createBuffer(), z = gl.createBuffer(), elements = gl.createBuffer()
    function dispose() {
        gl.deleteVertexArray(vao)
        gl.deleteTexture(map)
        for (const buffer of [points, z, elements]) gl.deleteBuffer(buffer)
        gl.deleteProgram(program)
    }
    const cameraId = gl.getUniformLocation(program, 'camera')
    const wireId = gl.getUniformLocation(program, 'wire')
    const passId = gl.getUniformLocation(program, 'pass')
    try {
        if (!(vao && map && points && z && elements)) throw Error('WebGL allocation failed')
        gl.useProgram(program)
        gl.bindVertexArray(vao)
        gl.bindBuffer(gl.ARRAY_BUFFER, points)
        const bytes = Float32Array.BYTES_PER_ELEMENT
        for (const [index, size, offset] of [[0, 2, 0], [1, 2, 2], [2, 1, 4], [4, 1, 5]]) {
            gl.enableVertexAttribArray(index)
            gl.vertexAttribPointer(index, size, gl.FLOAT, false, 6 * bytes, offset * bytes)
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, z)
        gl.enableVertexAttribArray(3)
        gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, map)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        // Eight texels separate neighboring drawings. Stop before they bleed.
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2)
        const data = new Uint8Array(atlas.data.buffer, atlas.data.byteOffset, atlas.data.byteLength)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, atlas.width, data.length / (4 * atlas.width),
            0, gl.RGBA, gl.UNSIGNED_BYTE, data)
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.uniform1i(gl.getUniformLocation(program, 'atlas'), 0)
        gl.clearColor(0, 0, 0, 0)
        gl.clearDepth(0)
        gl.depthFunc(gl.GEQUAL)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL initialization failed')
    } catch (error) {
        dispose()
        throw error
    }

    let lines, lineDepth
    function draw(frame, wire, camera) {
        const { vertices, indices, depth, gloveRanges } = frame
        let stream = vertices, values = depth.subarray(0, vertices.length / 6)
        if (wire) {
            if (!lineDepth || lineDepth.length < indices.length) {
                lines = new Float32Array(indices.length * 6)
                lineDepth = new Float32Array(indices.length)
            }
            for (let i = 0; i < indices.length; i++) {
                const j = indices[i]
                for (let k = 0; k < 6; k++) lines[6*i+k] = vertices[6*j+k]
                lineDepth[i] = depth[j]
            }
            stream = lines.subarray(0, indices.length * 6)
            values = lineDepth.subarray(0, indices.length)
        }
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        gl.useProgram(program)
        gl.bindVertexArray(vao)
        gl.bindTexture(gl.TEXTURE_2D, map)
        gl.uniform3f(cameraId, camera.x, camera.y, camera.span)
        gl.uniform1i(wireId, wire ? 1 : 0)
        gl.bindBuffer(gl.ARRAY_BUFFER, points)
        gl.bufferData(gl.ARRAY_BUFFER, stream, gl.STREAM_DRAW)
        gl.bindBuffer(gl.ARRAY_BUFFER, z)
        gl.bufferData(gl.ARRAY_BUFFER, values, gl.STREAM_DRAW)
        if (!wire) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STREAM_DRAW)
        function range(first, end, pass) {
            if (end <= first) return
            gl.uniform1i(passId, pass)
            if (wire) gl.drawArrays(gl.TRIANGLES, first, end - first)
            else gl.drawElements(gl.TRIANGLES, end - first, gl.UNSIGNED_SHORT, first * 2)
        }
        let start = 0
        for (let i = 0; i < gloveRanges.length; i += 2) {
            const first = gloveRanges[i], end = gloveRanges[i + 1]
            range(start, first, 0)
            gl.enable(gl.DEPTH_TEST)
            range(first, end, 1)
            gl.depthMask(false)
            range(first, end, 2)
            gl.depthMask(true)
            gl.disable(gl.DEPTH_TEST)
            start = end
        }
        range(start, indices.length, 0)
    }
    return { draw, dispose, antialias: gl.getContextAttributes().antialias }
}
