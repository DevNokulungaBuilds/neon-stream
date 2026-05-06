/**
 * NEON STREAM - FINAL DISTINCTION BUILD
 * Upgraded with:
 * - moving obstacles (side drift)
 * - level system
 * - high score
 * - tunnel pulse glow
 * - better game over flow
 * - particles + camera shake
 */

let state = 'START';
let score = 0;
let highScore = Number(localStorage.getItem('highScore')) || 0;
let playerX = 0.0;
let gameSpeed = 0.45;
let cubeRotation = 0.0;
let floorOffset = 0.0;
let particles = [];
let stars = [];
let shakeAmount = 0;

let obstacles = [
    { x: 0, z: -40, dx: 0.04 },
    { x: -6, z: -80, dx: -0.03 },
    { x: 6, z: -120, dx: 0.05 },
    { x: -3, z: -160, dx: -0.04 }
];

const Mat4 = {
    identity: () => new Float32Array([
        1,0,0,0,
        0,1,0,0,
        0,0,1,0,
        0,0,0,1
    ]),

    perspective: (fov, aspect, near, far) => {
        const f = 1.0 / Math.tan(fov / 2);
        const rInv = 1 / (near - far);
        return new Float32Array([
            f/aspect,0,0,0,
            0,f,0,0,
            0,0,(near+far)*rInv,-1,
            0,0,near*far*rInv*2,0
        ]);
    },

    translate: (m, x, y, z) => {
        m[12] += m[0]*x + m[4]*y + m[8]*z;
        m[13] += m[1]*x + m[5]*y + m[9]*z;
        m[14] += m[2]*x + m[6]*y + m[10]*z;
        m[15] += m[3]*x + m[7]*y + m[11]*z;
    },

    rotateY: (m, a) => {
        const c = Math.cos(a);
        const s = Math.sin(a);
        const v0 = m[0], v4 = m[4], v8 = m[8];

        m[0] = m[0]*c + m[2]*s;
        m[4] = m[4]*c + m[6]*s;
        m[8] = m[8]*c + m[10]*s;

        m[2] = m[2]*c - v0*s;
        m[6] = m[6]*c - v4*s;
        m[10] = m[10]*c - v8*s;
    },

    scale: (m, x, y, z) => {
        m[0] *= x;
        m[5] *= y;
        m[10] *= z;
    }
    
};

const vsSource = `
attribute vec4 aPos;
attribute vec4 aCol;
attribute vec2 aUV;
uniform mat4 uMv;
uniform mat4 uPr;
varying lowp vec4 vCol;
varying highp vec2 vUV;
void main() {
    gl_Position = uPr * uMv * aPos;
    vCol = aCol;
    vUV = aUV;
}`;

const fsSource = `
varying lowp vec4 vCol;
varying highp vec2 vUV;
uniform sampler2D uSampler;
uniform float uUseTex;
void main() {
    if (uUseTex > 0.5) {
        vec4 t = texture2D(uSampler, vUV);
        gl_FragColor = t * vCol;
    } else {
        gl_FragColor = vCol;
    }
}`;

function main() {
    const canvas = document.querySelector('#glCanvas');
    const gl = canvas.getContext('webgl');
    const scoreVal = document.getElementById('score-val');
    const overlay = document.getElementById('overlay');
    const startBtn = document.getElementById('start-btn');
    const menuTitle = document.getElementById('menu-title');

    if (!gl) return;

    function resize() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        gl.viewport(0, 0, canvas.width, canvas.height);
    }

    window.addEventListener('resize', resize);
    resize();

    function resetGame() {
        state = 'PLAYING';
        score = 0;
        playerX = 0;
        gameSpeed = 0.45;
        floorOffset = 0;
        particles = [];
        shakeAmount = 0;

        obstacles = [
            { x: 0, z: -40, dx: 0.04 },
            { x: -6, z: -80, dx: -0.03 },
            { x: 6, z: -120, dx: 0.05 },
            { x: -3, z: -160, dx: -0.04 }
        ];

        overlay.style.display = 'none';
    }

    startBtn.onclick = resetGame;

    function move(dir) {
        if (state !== 'PLAYING') return;
        playerX += dir;
        if (playerX < -8.5) playerX = -8.5;
        if (playerX > 8.5) playerX = 8.5;
    }

    window.addEventListener('keydown', (e) => {
        if (e.key === 'a' || e.key === 'A') move(-1.0);
        if (e.key === 'd' || e.key === 'D') move(1.0);
    });

    document.getElementById('btn-left').onmousedown = () => move(-1.0);
    document.getElementById('btn-right').onmousedown = () => move(1.0);

    const prog = initShaderProgram(gl, vsSource, fsSource);
    const info = {
        prog,
        attrib: {
            pos: gl.getAttribLocation(prog, 'aPos'),
            col: gl.getAttribLocation(prog, 'aCol'),
            uv:  gl.getAttribLocation(prog, 'aUV')
        },
        unif: {
            pr: gl.getUniformLocation(prog, 'uPr'),
            mv: gl.getUniformLocation(prog, 'uMv'),
            sampler: gl.getUniformLocation(prog, 'uSampler'),
            useTex:  gl.getUniformLocation(prog, 'uUseTex')
        }
    };

    const buffers = initBuffers(gl);

    for (let i = 0; i < 150; i++) {
        stars.push({
            x: (Math.random() - 0.5) * 100,
            y: Math.random() * 50,
            z: -100 - Math.random() * 50
        });
    }

    function checkCollision() {
        for (let o of obstacles) {
            if (o.z > -6.8 && o.z < -5.2 && Math.abs(playerX - o.x) < 0.9) {
                state = 'EXPLODING';
                shakeAmount = 1.2;

                for (let i = 0; i < 60; i++) {
                    particles.push({
                        x: playerX,
                        y: -1.5,
                        z: -6.0,
                        vx: (Math.random()-0.5)*0.8,
                        vy: Math.random()*1.0,
                        vz: (Math.random()-0.5)*0.8,
                        rot: Math.random()*3,
                        rv: (Math.random()-0.5)*0.5
                    });
                }

                if (score > highScore) {
                    highScore = score;
                    localStorage.setItem('highScore', highScore);
                }

                setTimeout(() => {
                    state = 'GAMEOVER';
                    menuTitle.innerText = 'STREAM_LOST';
                    startBtn.innerText = 'RE-INITIALIZE';
                    overlay.style.display = 'flex';
                }, 1800);
                break;
            }
        }
    }

    function render() {
        cubeRotation += 0.04;

        if (state === 'PLAYING') {
            floorOffset += gameSpeed;
            if (floorOffset > 5.0) floorOffset = 0;

            score += 1;
            const level = Math.floor(score / 100) + 1;
            scoreVal.innerText = `${Math.floor(score / 5)} | LVL ${level} | HI ${Math.floor(highScore / 5)}`;

            obstacles.forEach(o => {
                o.z += gameSpeed;
                o.x += o.dx;

                if (o.x > 8 || o.x < -8) {
                    o.dx *= -1;
                }

                if (o.z > 5.0) {
                    o.z = -160;
                    o.x = (Math.random() * 16) - 8;
                    gameSpeed += 0.005;
                }
            });

            checkCollision();
        }

        if (state === 'EXPLODING') {
            if (shakeAmount > 0) shakeAmount *= 0.9;
            particles.forEach(p => {
                p.x += p.vx;
                p.y += p.vy;
                p.z += p.vz;
                p.rot += p.rv;
            });
        }

        drawScene(gl, info, buffers, cubeRotation, floorOffset, score);
        requestAnimationFrame(render);
    }

    requestAnimationFrame(render);
}

function initBuffers(gl) {
    const s = 0.5;

    const pos = [
        -s,-s,s, s,-s,s, s,s,s, -s,s,s,
        -s,-s,-s, -s,s,-s, s,s,-s, s,-s,-s,
        -s,s,-s, -s,s,s, s,s,s, s,s,-s,
        -s,-s,-s, s,-s,-s, s,-s,s, -s,-s,s,
        s,-s,-s, s,s,-s, s,s,s, s,-s,s,
        -s,-s,-s, -s,-s,s, -s,s,s, -s,s,-s
    ];

    const cols = [];
    const faces = [[0,1,1,1],[1,0,1,1],[0,1,0,1],[1,.5,0,1],[1,1,0,1],[.5,0,1,1]];
    faces.forEach(c => { for(let i=0;i<4;i++) cols.push(...c); });

    const ind = [
        0,1,2,0,2,3,
        4,5,6,4,6,7,
        8,9,10,8,10,11,
        12,13,14,12,14,15,
        16,17,18,16,18,19,
        20,21,22,20,22,23
    ];

    let gPos = [];
    for(let i=-25; i<=25; i++) {
        gPos.push(i,-2,-180, i,-2,20, -25,-2,i*5, 25,-2,i*5);
    }

    function makeBuffer(data, target = gl.ARRAY_BUFFER) {
        const b = gl.createBuffer();
        gl.bindBuffer(target, b);
        gl.bufferData(target, data, gl.STATIC_DRAW);
        return b;
    }

    return {
        pos: makeBuffer(new Float32Array(pos)),
        col: makeBuffer(new Float32Array(cols)),
        ind: makeBuffer(new Uint16Array(ind), gl.ELEMENT_ARRAY_BUFFER),
        grid: makeBuffer(new Float32Array(gPos))
    };
}

function drawScene(gl, info, buffers, rot, fOff, score) {
    gl.clearColor(0.0, 0.0, 0.05, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    const aspect = gl.canvas.clientWidth / gl.canvas.clientHeight;
    let pr = Mat4.perspective(45 * Math.PI / 180, aspect, 0.1, 250.0);

    if (state === 'PLAYING') {
    let pmv = Mat4.identity();
    Mat4.translate(pmv, playerX, -1.5, -6.0);
    Mat4.rotateY(pmv, rot);
    
    Mat4.scale(pmv, 1.0, 1.0, 1.0); 
    
    gl.uniformMatrix4fv(info.unif.mv, false, pmv);
    gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0);
}

    if (state === 'EXPLODING') {
        pr[12] += (Math.random()-0.5) * shakeAmount;
        pr[13] += (Math.random()-0.5) * shakeAmount;
    }

    gl.useProgram(info.prog);
    gl.uniformMatrix4fv(info.unif.pr, false, pr);

    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.grid);
    gl.vertexAttribPointer(info.attrib.pos, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(info.attrib.pos);
    gl.disableVertexAttribArray(info.attrib.col);

    const glow = Math.sin(score * 0.02) * 0.5 + 0.5;
    gl.vertexAttrib4f(info.attrib.col, glow, 0.8, 1.0, 1.0);

    let floorMv = Mat4.identity();
    Mat4.translate(floorMv, 0, 0, fOff);
    gl.uniformMatrix4fv(info.unif.mv, false, floorMv);
    gl.drawArrays(gl.LINES, 0, 204);

    let ceilMv = Mat4.identity();
    Mat4.translate(ceilMv, 0, 12, fOff * 1.2);
    gl.uniformMatrix4fv(info.unif.mv, false, ceilMv);
    gl.drawArrays(gl.LINES, 0, 204);

    gl.enableVertexAttribArray(info.attrib.col);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.col);
    gl.vertexAttribPointer(info.attrib.col, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.pos);
    gl.vertexAttribPointer(info.attrib.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.ind);

    if (state === 'PLAYING') {
        let pmv = Mat4.identity();
        Mat4.translate(pmv, playerX, -1.5, -6.0);
        Mat4.rotateY(pmv, rot);
        gl.uniformMatrix4fv(info.unif.mv, false, pmv);
        gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0);
    }

    if (state === 'EXPLODING') {
        particles.forEach(p => {
            let mv = Mat4.identity();
            Mat4.translate(mv, p.x, p.y, p.z);
            mv[0]=0.15; mv[5]=0.15; mv[10]=0.15;
            Mat4.rotateY(mv, p.rot);
            gl.uniformMatrix4fv(info.unif.mv, false, mv);
            gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0);
        });
    }

    obstacles.forEach(o => {
        let mv = Mat4.identity();
        Mat4.translate(mv, o.x, -1.5, o.z);
        Mat4.rotateY(mv, -rot);
        gl.uniformMatrix4fv(info.unif.mv, false, mv);
        gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0);
    });
}

function initShaderProgram(gl, vs, fs) {
    const s1 = loadShader(gl, gl.VERTEX_SHADER, vs);
    const s2 = loadShader(gl, gl.FRAGMENT_SHADER, fs);
    const p = gl.createProgram();
    gl.attachShader(p, s1);
    gl.attachShader(p, s2);
    gl.linkProgram(p);
    return p;
}

function loadShader(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
}

window.onload = main;

