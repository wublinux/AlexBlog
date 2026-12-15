import { readSavedState, writeSavedState } from '../data/pet/state';

function mountStation(root) {
	const q = (selector) => root.querySelector(selector);
	const stage = q('.stage'),
		board = q('.departures'),
		pet = q('.pet'),
		motion = q('.motion'),
		scenic = q('.scenic');
	const menu = q('#station-menu');
	const prefs = matchMedia('(prefers-reduced-motion: reduce)');
	const display = { motion: !prefs.matches };
	let photo = false,
		sleeping = false;
	const scope = new AbortController();
	const { signal } = scope;
	const modalOpen = () => !!document.querySelector('dialog[open]');
	q('[aria-controls="station-menu"]').onclick = () => menu.showModal();
	menu.onclick = (e) => {
		if (e.target === menu) menu.close();
	};
	const entries = [...board.children];
	for (const link of entries) {
		link.onpointerenter = link.onfocus = () =>
			entries.forEach((a) => a.classList.toggle('active', a === link));
		link.onkeydown = (e) => {
			if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
			e.preventDefault();
			entries[
				(entries.indexOf(link) + (e.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length
			].focus();
		};
	}
	let rideTimer;
	board.addEventListener('click', (event) => {
		const link = event.target.closest('a');
		if (
			!link ||
			event.defaultPrevented ||
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			event.altKey ||
			!display.motion ||
			prefs.matches
		)
			return;
		event.preventDefault();
		if (stage.classList.contains('riding')) return;
		stage.classList.add('riding');
		rideTimer = setTimeout(() => {
			location.assign(link.href);
		}, 375);
	});
	stage.addEventListener('animationend', () => stage.classList.remove('riding'));
	document.addEventListener(
		'keydown',
		(e) => {
			if (e.key === 'Escape' && photo && !modalOpen()) scenic.click();
		},
		{ signal },
	);
	const bubble = q('.pet-bubble');
	let bubbleTimer,
		lastPat = 0,
		pats = 0,
		dialogues;
	fetch(root.dataset.pidanConfig, { signal })
		.then((r) => (r.ok ? r.json() : null))
		.then((data) => {
			dialogues = data?.dialogues;
		})
		.catch(() => {});
	function say(key) {
		const options = dialogues?.[key];
		if (!Array.isArray(options) || !options.length) return;
		const value = options[Math.floor(Math.random() * options.length)];
		if (typeof value !== 'string') return;
		bubble.textContent = value;
		bubble.hidden = false;
		clearTimeout(bubbleTimer);
		bubbleTimer = setTimeout(() => (bubble.hidden = true), 2900);
	}
	function finishMeal() {
		const saved = readSavedState();
		K.served = Math.max(Number.isSafeInteger(saved.fishFed) ? saved.fishFed : 0, K.served) + 1;
		writeSavedState({ ...saved, fishFed: K.served });
		say('feed');
	}
	function sceneMode() {
		stage.classList.toggle('photo', photo);
		if (w) resize();
		scenic.setAttribute('aria-pressed', String(photo));
		scenic.setAttribute('aria-label', photo ? '显示站牌' : '只看风景');
		q('.scenic path:last-of-type').style.opacity = photo ? '.25' : '1';
	}
	scenic.onclick = () => {
		photo = !photo;
		sceneMode();
	};
	const canvas = q('canvas'),
		ctx = canvas.getContext('2d'),
		art = q('.art');
	let scaleY = 0,
		frame = 0,
		visible = true,
		t = 0,
		prev = 0,
		w = 0,
		h = 0,
		s = 0,
		x0 = 0,
		y0 = 0;
	const texture = q('.pigment');
	const particles = Array.from({ length: 110 }, (_, i) => [
		Math.random(),
		Math.random(),
		Math.random() * 6,
		i % 4,
	]);
	// Artwork and character masks share a 1585 × 992 coordinate space.
	let seatX;
	function resize() {
		w = art.clientWidth;
		h = art.clientHeight;
		if (!w || !h) return;
		const d = Math.min(devicePixelRatio || 1, 2);
		canvas.width = w * d;
		canvas.height = h * d;
		ctx.setTransform(d, 0, 0, d, 0, 0);
		s = Math.max(w / 1585, h / 992);
		x0 = (w - s * 1585) * (w <= 680 ? (photo ? 0.83 : 0.88) : 0.67);
		scaleY = w > 680 ? Math.min(s, h / 992) : s;
		y0 = (h - 992 * scaleY) * 0.5;
		art.firstElementChild.style.objectFit = scaleY < s ? 'fill' : 'cover';
		// Keep the hit area on the bench when the background is cropped.
		seatX = x0 + 295 * s;
		bench.hidden = w < 860 || seatX < 75;
		bench.style.left = seatX - 160 * s + 'px';
		bench.style.width = 320 * s + 'px';
		paint();
	}
	function glow(x, y, r, color) {
		const g = ctx.createRadialGradient(x, y, 0, x, y, r);
		g.addColorStop(0, color);
		g.addColorStop(1, 'transparent');
		ctx.fillStyle = g;
		ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
	}
	const C = ctx,
		{ sin, cos, PI, abs, min, max, pow, sqrt } = Math,
		TAU = 2 * PI;
	const clamp = (v, a = 0, b = 1) => max(a, min(b, v)),
		ease = (v) => {
			v = clamp(v);
			return v * v * (3 - 2 * v);
		},
		lerp = (a, b, u) => a + (b - a) * u;
	const path = (p, fill, edge, width = 1) => {
		const a = typeof p === 'string' ? new Path2D(p) : p;
		if (fill) {
			C.fillStyle = fill;
			C.fill(a);
		}
		if (edge) {
			C.strokeStyle = edge;
			C.lineWidth = width;
			C.stroke(a);
		}
	};
	function ellipse(x, y, rx, ry, f, a = 0) {
		C.beginPath();
		C.ellipse(x, y, max(0.01, rx), max(0.01, ry), a, 0, TAU);
		C.fillStyle = f;
		C.fill();
	}
	function ramp(x, y, X, Y, ...colors) {
		const g = C.createLinearGradient(x, y, X, Y);
		colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
		return g;
	}
	function line(x, y, X, Y, c, l = 1) {
		C.strokeStyle = c;
		C.lineWidth = l;
		C.beginPath();
		C.moveTo(x, y);
		C.lineTo(X, Y);
		C.stroke();
	}
	function poly(points, col, stroke, l) {
		const p = new Path2D();
		for (const [x, y] of points) p.lineTo(x, y);
		p.closePath();
		path(p, col, stroke, l);
	}
	let dt = 0,
		offset = 0,
		shark = null;
	// A 36-second loop includes approach, stop, departure and a quiet platform.
	const phase = () => (t + offset + 3600) % 36;
	const fishOutline =
		'M721 263 Q731 241 798 222 Q974 158 1131 154 C1184 154 1204 165 1228 142 Q1301 74 1330 80 Q1334 82 1326 94 Q1299 140 1321 174 L1300 175 Q1340 185 1377 194 Q1416 171 1410 191 L1407 199 L1441 207 L1459 200 L1459 211 Q1480 222 1495 201 Q1525 147 1585 114 L1585 154 Q1546 210 1544 227 Q1547 261 1560 298 Q1523 278 1492 246 Q1483 237 1455 241 L1454 250 L1433 241 L1403 243 L1393 252 L1367 244 L1311 246 L1295 255 L1265 251 Q1190 260 1146 273 Q1172 319 1207 341 Q1194 353 1114 323 L1058 297 Q1000 318 935 320 Q892 341 874 376 Q851 365 875 318 Q802 310 741 285 Q719 278 721 263Z';
	// The tail follows a travelling wave. Fall back to 2D when WebGL is unavailable.
	function whaleRig() {
		const map = document.createElement('canvas');
		map.width = 950;
		map.height = 340;
		const pen = map.getContext('2d');
		pen.translate(-701, -54);
		pen.save();
		pen.clip(new Path2D(fishOutline));
		pen.drawImage(texture, 0, 0);
		pen.restore();
		const tip = pen.createLinearGradient(1584, 143, 1621, 105);
		tip.addColorStop(0, '#318fc6');
		tip.addColorStop(1, '#8aeaff');
		pen.fillStyle = tip;
		pen.fill(new Path2D('M1583 115 Q1603 99 1625 92 Q1611 120 1583 155 Z'));
		const view = document.createElement('canvas');
		view.width = 1152;
		view.height = 496;
		const gl = view.getContext('webgl', {
			alpha: true,
			antialias: true,
			premultipliedAlpha: true,
			depth: false,
		});
		function simple() {
			C.save();
			C.translate(1150 + 95 * cos(t * 0.29 + 1.7), 222 + 20 * sin(t * 0.7));
			C.rotate(0.04 * sin(t * 0.55));
			C.drawImage(map, -449, -168);
			C.restore();
		}
		if (!gl) return simple;
		const prog = gl.createProgram();
		const vert = `precision highp float;
   attribute vec2 uv; uniform float sec; varying vec2 tex; varying float lit;
   void main(){
     tex=uv;
     vec2 a=uv*vec2(950.,340.)+vec2(701.,54.);
     float u=clamp((a.x-720.)/900.,0.,1.);
     float center=266.-49.*sin(2.02*u);
     float h=a.y-center;
     float rad=max(9.,83.*pow(max(.001,sin(3.14159*pow(u,.72))),.7)*(1.-.47*u));
     float z=sqrt(max(0.,rad*rad-h*h))*.92;
     float angle=sec*2.27-u*5.8;
     float wave=sin(angle)*u*u;
     float yaw=.23*sin(sec*.51)-.22;
     float turn=.6*cos(angle)*u*u;
     float bank=.13*sin(sec*1.36-u*3.1);
     float fin=smoothstep(1002.,1145.,a.x)*(1.-smoothstep(1195.,1240.,a.x))*smoothstep(268.,339.,a.y);
     float finbeat=sin(sec*1.55-.2);
     z+=fin*(48.+finbeat*38.);
     float yy=h*cos(bank)-z*sin(bank)+fin*finbeat*18.;
     float zz=z*cos(bank)+h*sin(bank);
     float xx=a.x-1140.-zz*sin(turn)-u*u*u*42.*(1.+cos(angle*2.));
     zz=zz*cos(turn)+wave*137.;
     float X=xx*cos(yaw)-zz*sin(yaw);
     float Z=xx*sin(yaw)+zz*cos(yaw);
     float scale=1900./(1900.-Z);
     float Y=yy+center-220.+wave*17.+xx*.045*cos(sec*.72);
     gl_Position=vec4((X*scale+7.)/543.,-Y*scale/232.,0.,1.);
     lit=1.+.09*sin(8.*u-sec*1.35)+.04*bank+.14*wave;
   }`;
		const frag = `precision mediump float;
   varying vec2 tex; varying float lit; uniform sampler2D skin;
   void main(){vec4 c=texture2D(skin,tex);gl_FragColor=vec4(c.rgb*lit,c.a);}`;
		for (const [kind, source] of [
			[gl.VERTEX_SHADER, vert],
			[gl.FRAGMENT_SHADER, frag],
		]) {
			const sh = gl.createShader(kind);
			gl.shaderSource(sh, source);
			gl.compileShader(sh);
			if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
				console.warn(gl.getShaderInfoLog(sh));
				return simple;
			}
			gl.attachShader(prog, sh);
		}
		gl.linkProgram(prog);
		if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return simple;
		gl.useProgram(prog);
		const buf = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, buf);
		const verts = [];
		for (let j = 0; j < 32; j++)
			for (let i = 0; i < 88; i++)
				for (const [k, l] of [
					[0, 0],
					[0, 1],
					[1, 1],
					[0, 0],
					[1, 1],
					[1, 0],
				])
					verts.push((i + k) / 88, (j + l) / 32);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
		const id = gl.getAttribLocation(prog, 'uv');
		gl.enableVertexAttribArray(id);
		gl.vertexAttribPointer(id, 2, gl.FLOAT, false, 0, 0);
		const skin = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, skin);
		gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, map);
		const tim = gl.getUniformLocation(prog, 'sec');
		return () => {
			if (gl.isContextLost()) return simple();
			gl.clear(gl.COLOR_BUFFER_BIT);
			gl.uniform1f(tim, t);
			gl.drawArrays(gl.TRIANGLES, 0, verts.length / 2);
			const mobile = w <= 680;
			const cx = 1158 + (mobile ? 61 : 109) * cos(t * 0.245 + 1.55),
				cy = 225 + 18 * sin(t * 0.63) + 12 * sin(t * 0.245);
			const size = (mobile ? 0.91 : 0.95) + 0.06 * sin(t * 0.42);
			C.save();
			C.translate(cx, cy);
			C.scale(size, size);
			C.drawImage(view, -543, -232, 1086, 464);
			C.restore();
		};
	}
	function world() {
		if (!texture.naturalWidth) return;
		if (!shark) shark = whaleRig();
		C.save();
		C.clip(new Path2D('M948 0H1585V685H811L552 257L699 191L833 136L898 110Z'));
		shark();
		C.restore();
		train();
		traveller();
	}
	const rail = q('.train'),
		status = q('.train span');
	let lastRail = '';
	rail.onclick = () => {
		offset = -(t % 36) + 0.65;
		K.cue = -1;
		if (!display.motion) {
			if (prefs.matches) {
				offset = -(t % 36) + 10;
			} else display.motion = true;
		}
		refresh();
	};
	function train() {
		const p = phase(),
			isStop = p >= 6 && p < 20;
		const label =
			p < 6
				? '进站中'
				: isStop
					? '停靠 ' + Math.ceil(20 - p) + 's'
					: p < 28
						? '驶离中'
						: '下一班 ' + Math.ceil(36 - p) + 's';
		if (label !== lastRail) {
			status.textContent = lastRail = label;
			rail.setAttribute('aria-label', label + '，点击重播进站');
		}
		if (p >= 28) return;
		const front =
			p < 6 ? 0.39 + 17 * pow(1 - p / 6, 2.6) : p < 20 ? 0.39 : 0.39 - 17 * pow((p - 20) / 8, 2.5);
		const door = ease((p - 6.4) / 1.4) * (1 - ease((p - 17.75) / 1.42));
		const vx = 826,
			vy = 732;
		const pt = (z, y) => [vx + 765 / z, vy + (y - 400) / z];
		const section = (z, Z, y, Y, fill, stroke, l) => {
			if (Z < 0.99 || z > 17) return;
			z = max(0.985, z);
			poly([pt(z, y), pt(Z, y), pt(Z, Y), pt(z, Y)], fill, stroke, l);
		};
		function litWindow(z, Z, isDoor, open, n) {
			if (Z < 0.99 || z > 8.5) return;
			const mid = (z + Z) / 2;
			const bottom = isDoor ? 474 : 303,
				top = isDoor ? 72 : 93;
			const [x, y] = pt(mid, top),
				Y = pt(mid, bottom)[1];
			const light = ramp(x, y, x, Y, '#a5673e', '#ffe99f', '#ffbf6e', '#cc8150', '#f9af52');
			section(z - 0.008, Z + 0.008, top - 9, bottom + 7, '#172238', '#95a5ac', 1.4 / mid);
			section(z, Z, top, bottom, light, '#372324', 3 / mid);
			section(z, Z, top + 9, top + 15, '#fff8bd');
			section(z, Z, top + 36, top + 42, '#94582f');
			section(z, Z, top + 45, top + 47, '#ffffdc');
			section(z + 0.014, Z - 0.02, top + 65, top + 68, '#855643');
			for (let j = 1; j < 4; j++) {
				const a = lerp(z, Z, j / 4);
				section(a - 0.0018, a + 0.0018, top + 42, top + 66, '#674234');
				const [X, H] = pt(a, top + 72);
				C.beginPath();
				C.ellipse(X, H, 2.9 / mid, 6 / mid, 0, 0, TAU);
				C.lineWidth = 1.6 / mid;
				C.strokeStyle = '#774630';
				C.stroke();
			}
			section(z + 0.01, z + 0.016, top + 40, bottom - 3, '#75452e');
			section(z + 0.019, z + 0.022, top + 43, bottom - 2, '#ffedaf');
			section(z, Z, 245, 250, '#633f37');
			section(z, Z, 250, 300, '#9d6f54');
			section(z, Z, 257, 263, '#ffc66e');
			if (isDoor) {
				section(z, Z, 303, 379, '#836358');
				section(z, Z, 379, 388, '#5b4542');
				section(z + 0.012, Z - 0.012, 308, 311, '#bd9372');
				section(z + 0.012, Z - 0.012, 367, 370, '#62463e');
				for (const v of [0.12, 0.83]) {
					const zz = lerp(z, Z, v);
					section(zz, zz + 0.0045, 92, 399, '#67442f');
					section(zz + 0.001, zz + 0.003, 93, 394, '#ffeda7');
				}
				section(z, Z, 389, 470, ramp(0, pt(mid, 389)[1], 0, Y, '#b97841', '#ffcd73', '#fff6a5'));
				section(z, Z, 450, 454, '#996144');
				section(z, Z, 468, 474, '#fff7c5');
				for (const side of [-1, 1]) {
					const edge = side === -1 ? z : Z,
						a = lerp(mid, edge, open);
					if (open > 0.995) continue;
					const l = min(edge, a),
						r = max(edge, a);
					section(l, r, top, 474, '#536e89', '#142637', 1.6 / mid);
					section(l, r, 315, 360, '#0a5269');
					section(l, r, 316, 319, '#5ba3b6');
					section(l + 0.006 * (1 - open), r - 0.006 * (1 - open), 105, 273, light, '#192d43', 3 / mid);
					section(l, r, 195, 201, '#805844');
					section(l, r, 459, 461, '#213444');
				}
				section(mid - 0.011, mid + 0.011, 35, 54, open > 0.05 ? '#ffcc65' : '#bce5e8');
			} else {
				section(z, Z, 193, 198, '#825630');
				section(mid - 0.003, mid + 0.003, top, bottom, '#41363a');
				if (n % 5 === 1) {
					const [u, v] = pt(mid + 0.02, 247);
					ellipse(u, v, 11 / mid, 14 / mid, '#42353a', -0.2);
					ellipse(u + 1 / mid, v + 2 / mid, 9 / mid, 11 / mid, '#654641');
					ellipse(u - 3 / mid, v - 4 / mid, 10 / mid, 12 / mid, '#362b33');
					ellipse(u, v + 34 / mid, 17 / mid, 24 / mid, '#4e4041');
				}
			}
			const k = isDoor ? 1 + open : 1;
			C.save();
			C.globalCompositeOperation = 'screen';
			C.globalAlpha = 0.32 * k;
			glow(x, y + 44 / mid, 78 / mid, '#ffbb54');
			if (isDoor && open > 0.2) {
				C.globalAlpha = 0.35 * open;
				glow(x, Y, 135 / mid, '#ffb54a');
			}
			const xy = pt(mid, 514),
				length = (isDoor ? 244 : 152) / mid;
			const r = abs(pt(max(1, z), 0)[0] - pt(Z, 0)[0]) * 0.44;
			C.globalAlpha = 0.34 * k;
			poly(
				[
					[xy[0] - r, xy[1]],
					[xy[0] + r, xy[1]],
					[xy[0] + r * 1.4 - 86 / mid, xy[1] + length],
					[xy[0] - r * 1.4 - 100 / mid, xy[1] + length],
				],
				ramp(0, xy[1], 0, xy[1] + length, '#ffbf50', '#f3923655', '#ffad4c00'),
			);
			for (let j = 0; j < 32; j++) {
				const row = xy[1] + length * (j / 32) ** 1.52;
				const X = x - (row - xy[1]) * 0.47 + sin(j * 76 + n * 31 + t * 0.8) * r * 0.55;
				C.globalAlpha = (0.47 + 0.27 * cos(t * 2 + j + n * 417)) * (1 - j / 34) * k;
				line(X - r * 0.7, row, X + r * 0.7, row, j % 3 ? '#ffb344' : '#ffefb2', (2 + (j % 5)) / mid);
			}
			C.restore();
		}
		C.save();
		C.lineJoin = 'round';
		for (let i = 4; i >= 0; i--) {
			const z = front + 2.68 * i,
				Z = z + 2.64;
			if (Z < 0.985 || z > 17) continue;
			const a = max(z, 0.985),
				b = Z;
			const [X, y] = pt(a, -9),
				end = pt(a, 508)[1];
			section(
				z,
				Z,
				-8,
				508,
				ramp(0, y, 0, end, '#263855', '#597799', '#495e78', '#364c69', '#152539'),
				'#0f2037',
				1.8,
			);
			section(z, Z, -14, 2, '#202f44');
			section(z, Z, 0, 5, '#8ae0ff');
			section(z, Z, 10, 17, '#152c4a');
			section(z, Z, 19, 24, '#708da9');
			section(z, Z, 314, 362, '#094663');
			section(z, Z, 314, 319, '#247d98');
			section(z, Z, 364, 368, '#748a9b');
			section(z, Z, 469, 482, '#1c3149');
			section(z, Z, 482, 507, '#0c1627');
			section(z, Z, 373, 378, '#748692');
			section(z, Z, 445, 449, '#142a4580');
			for (let j = 0; j < 65; j++) {
				const v = z + j * 0.04;
				section(v, v + 0.027, 29, 468, j % 3 ? '#17345819' : '#afcdd413');
				if (j % 4 === 0) {
					section(v, v + 0.012, 41, 49, '#273849');
					section(v, v + 0.012, 457, 464, '#1e304390');
				}
			}
			section(z, Z, 499, 505, '#26344a');
			section(z + 0.01, z + 0.022, -4, 486, '#162538');
			for (let j = 0; j < 15; j++) {
				const v = z + 0.042 + 0.174 * j;
				if (v < 0.82 || v > 10) continue;
				section(v - 0.014, v - 0.01, 27, 467, '#2f4356');
				section(v - 0.01, v - 0.008, 31, 465, '#718ba6');
				litWindow(v, v + 0.134, j === 4 || j === 11, door, j);
			}
			if (z > 1.01 && z < 17) {
				const [x, y] = pt(z, -13),
					ww = 239 / z,
					hh = 517 / z;
				C.save();
				C.translate(x, y);
				C.scale(ww / 240, hh / 520);
				C.beginPath();
				C.roundRect(0, 0, 240, 508, 26);
				C.fillStyle = ramp(0, 0, 0, 520, '#738ba0', '#445b72', '#293954', '#14283b');
				C.fill();
				C.lineWidth = 4;
				C.strokeStyle = '#192433';
				C.stroke();
				C.fillStyle = '#111f33';
				C.fillRect(10, 40, 220, 232);
				C.fillStyle = '#ffc364';
				C.fillRect(73, 55, 94, 15);
				for (const j of [17, 125]) {
					C.fillStyle = ramp(0, 75, 0, 248, '#456284', '#163454', '#162538');
					C.fillRect(j, 82, 96, 164);
					line(j + 4, 202, j + 85, 138, '#617789', 4);
				}
				C.fillStyle = '#09516a';
				C.fillRect(0, 310, 240, 52);
				C.fillStyle = '#a0d7e0';
				C.fillRect(0, 310, 240, 5);
				C.fillStyle = '#101c29';
				C.fillRect(6, 422, 228, 44);
				for (const j of [36, 204]) {
					ellipse(j, 341, 16, 16, '#06182b');
					ellipse(j, 341, 12, 12, i === 0 ? '#fffbd5' : '#fd533a');
					glow(j, 341, 64, i === 0 ? '#ffe697' : '#f04125');
				}
				C.restore();
			}
		}
		C.restore();
	}
	const coat = new Path2D(
		'M1123 497L1108 490L1112 479L1108 474L1115 471L1114 463L1119 454Q1126 444 1146 448Q1168 451 1177 472L1171 492L1158 501L1163 515L1164 548Q1172 587 1163 605L1176 626L1199 622L1213 677Q1243 682 1290 706L1270 744L1254 733Q1233 761 1192 774L1160 788L1155 818L1159 875L1107 878Q1103 867 1116 864L1134 846L1132 792L1094 795L1092 785L1082 792Q1089 715 1090 656L1083 589L1089 573L1098 569L1116 534L1114 519L1112 512Z',
	);
	const parasol = new Path2D(
		'M1011 414 Q1080 378 1141 384 Q1231 403 1248 513 Q1212 478 1179 472 Q1113 503 1101 488 L1042 455 Q1023 418 1011 414',
	);
	function traveller() {
		const p = phase(),
			gust =
				1 +
				0.22 * sin(t * 1.38) +
				0.12 * sin(t * 3.5) +
				0.39 * Math.exp(-((p - 3) ** 2) * 0.4) +
				0.48 * Math.exp(-((p - 22) ** 2) * 0.48);
		C.save();
		C.lineJoin = 'round';
		C.lineCap = 'round';
		ellipse(1133, 878, 60, 5, '#06101baa');
		C.save();
		C.translate(0, 1755);
		C.scale(1, -1);
		C.globalAlpha = 0.42;
		C.clip(coat);
		C.drawImage(texture, 0, 0);
		C.restore();
		C.save();
		C.globalAlpha = 0.71;
		C.clip(parasol);
		C.drawImage(texture, 0, 0);
		C.restore();
		path(
			'M1010 414 Q1078 380 1139 384 Q1227 399 1248 513 M1042 455 Q1074 401 1151 388 M1100 488 Q1114 424 1151 388 M1216 485 Q1222 418 1151 388',
			null,
			'#d8f1ffc9',
			1.45,
		);
		path('M1177 381L1084 568Q1076 589 1066 578Q1063 571 1069 564', null, '#122133', 5.8);
		line(1178, 381, 1088, 562, '#bcb4a3', 1.35);
		path('M1154 515L1191 631', null, '#291e22', 6);
		path('M1094 594 L1080 563L1089 552L1099 560L1120 545L1127 593Z', '#172134');
		C.save();
		C.clip(new Path2D('M1081 563 Q1087 546 1096 553 L1101 571L1092 585Z'));
		C.drawImage(texture, 0, 0);
		C.restore();
		C.save();
		C.clip(coat);
		C.drawImage(texture, 0, 0);
		C.restore();
		const gustPhase = t * 3.6 + 0.65 * sin(t * 1.54);
		for (const k of [0, 1]) {
			const band = [],
				len = k ? 310 : 208;
			for (let j = 0; j <= 48; j++) {
				const u = j / 48,
					z = gustPhase - u * 6.7 + k * 0.7;
				const pitch = sin(z) * (0.35 + 0.65 * u),
					rip = sin(z * 1.95 + 0.7) * u;
				const x = 1143 + len * u * (0.95 + 0.032 * sin(z * 0.63) * u);
				const y = 512 + sin(u * PI) * 21 + u * (k ? -40 : 7) + gust * u * (33 * pitch + 6 * rip);
				const wide = (k ? 11 : 8.5) * (1 - 0.86 * u ** 4) * (0.84 + 0.22 * cos(z));
				band.push([x, y, wide, cos(z)]);
			}
			const pts = (a, b) => [
				...band.map(([x, y, r]) => [x, y + r * a]),
				...band
					.slice()
					.reverse()
					.map(([x, y, r]) => [x, y + r * b]),
			];
			poly(
				pts(-1, 1),
				ramp(1140, 0, 1145 + len, 0, '#430f1d', '#801828', '#4e1224', '#c42a2d', '#ef4437'),
				'#501323',
				1.25,
			);
			poly(pts(-0.9, -0.6), '#ff957e77');
			poly(pts(0.32, 1), '#310a264b');
			for (let j = 1; j < band.length; j++) {
				const [x, y, r, d] = band[j],
					[a, b, c] = band[j - 1];
				poly(
					[
						[a, b - c],
						[x, y - r],
						[x, y + r],
						[a, b + c],
					],
					'rgba(36,5,26,' + (0.23 + 0.21 * d) + ')',
				);
			}
			const [x, y] = band.at(-1);
			for (let f = 0; f < 6; f++)
				line(x - 3, y + f - 3, x + 6 + f * 2, y + sin(gustPhase + f) * 3 + f - 3, '#a12625', 1.2);
		}
		path(
			'M1112 511 Q1127 495 1146 498 L1164 514 Q1141 509 1115 526 L1112 520Z',
			ramp(1118, 506, 1158, 519, '#51232a', '#9b2626', '#401322'),
			'#390f1b',
			1,
		);
		path('M1116 516 Q1131 505 1149 503 M1128 516 Q1140 507 1154 511', null, '#de525466', 2);
		for (let i = 0; i < 25; i++) {
			const layer = i / 25,
				wind = gustPhase * 0.89 - layer * 2.7;
			const x = 1131 + layer * 13,
				y = 450 + layer * 35;
			const dx = 33 + 13 * sin(layer * PI) + sin(i * 76) * 10 + 4 * cos(wind);
			const dy = 13 + 11 * cos(layer * 2.7) + sin(i * 61) * 6 + sin(wind) * 9 * gust;
			const b = new Path2D();
			b.moveTo(x, y);
			b.bezierCurveTo(x + 14, y - 1, x + dx * 0.62, y + dy + 6, x + dx, y + dy);
			b.quadraticCurveTo(x + dx * 0.71, y + dy + 8 + sin(wind) * 3, x + 6, y + 5);
			const top = i % 4 === 0 || i < 2;
			path(
				b,
				ramp(x, y, x + dx, y + dy, '#797883', '#59566a', top ? '#ddcfb7' : '#9295a5'),
				top ? '#ffe7cc9c' : '#272e4644',
				0.65,
			);
		}
		for (let j = 0; j < 7; j++) {
			const x = 1123 + j * 3,
				y = 448 + (j % 3);
			const b = new Path2D();
			b.moveTo(x, y);
			b.bezierCurveTo(
				x + 12,
				y - 16,
				x + 33,
				y + 23 + 10 * sin(t * 3 + j * 0.7),
				x + 58,
				y + 14 + 12 * sin(t * 3 + j * 0.5),
			);
			path(b, null, j % 2 ? '#f8e5d7' : '#b4c1d9', 0.85);
		}
		C.restore();
	}
	const feed = q('.treat'),
		snack = q('.treat span'),
		bench = q('.bench');
	const K = {
		mode: 'watch',
		x: null,
		target: null,
		began: 0,
		end: 3.6,
		facing: 1,
		cycle: 0,
		stride: 0,
		touch: -10,
		look: null,
		meal: null,
		served: 0,
		ears: 0,
		blink: 1.7,
		cue: -1,
		tail: 0,
		yawn: 0,
	};

	const savedFish = readSavedState().fishFed;
	if (Number.isSafeInteger(savedFish) && savedFish > 0) {
		K.served = savedFish;
		snack.textContent = '喂皮蛋 · ' + K.served;
	}
	let unit = 0.88,
		ground = 0,
		lo = 0,
		hi = 0;
	Object.assign(K, { seat: false, leap: null, waiting: false, pose: {}, landing: null });
	function launch(up, after) {
		K.leap = { up, at: t, x: K.x, after };
		K.facing = up ? 1 : -1;
		K.seat = false;
		K.waiting = false;
		state('leap', 0.76);
	}
	function selectSeat() {
		if (K.meal || K.leap) return;
		if (!display.motion) {
			K.seat = !K.seat;
			state(K.seat ? 'sleep' : 'watch', 7);
			paint();
			return;
		}
		if (K.seat) {
			launch(false, 'watch');
			return;
		}
		if (K.x - lo > 32 * unit) {
			go(lo, 'run');
			K.waiting = true;
		} else launch(true, 'wash');
	}
	bench.onclick = selectSeat;
	function catBounds() {
		unit = w <= 680 ? clamp(w / 490, 0.64, 0.92) : clamp(w / 1110, 0.76, 1.32);
		ground = w <= 680 ? h - 64 : h - 19 * unit;
		lo =
			w <= 680
				? 69 * unit
				: Math.max(66 * unit, q('.controls').offsetLeft + q('.controls').offsetWidth + 58 * unit);
		hi = w - 67 * unit;
		if (lo > hi) lo = hi - 40;
		if (bench.hidden && (K.leap || K.seat || K.waiting)) {
			K.leap = null;
			K.seat = false;
			K.waiting = false;
			state(K.meal ? 'notice' : 'watch', 0.7);
		}
		if (K.seat) {
			K.x = seatX;
			ground = h * 0.811;
		} else if (!K.leap) K.x = clamp(K.x ?? hi - 10, lo, hi);
		K.target = clamp(K.target ?? K.x, lo, hi);
		if (K.meal) {
			K.meal.x = clamp(K.meal.x, lo, hi);
		}
		const text = K.seat ? '叫皮蛋下来' : '叫皮蛋上来';
		if (bench.firstElementChild.textContent !== text) {
			bench.firstElementChild.textContent = text;
			bench.setAttribute('aria-label', text);
		}
	}
	function state(name, duration) {
		K.mode = name;
		K.began = t;
		K.end = t + duration;
		sleeping = name === 'sleep';
		const label = sleeping ? '叫醒皮蛋' : name === 'eat' ? '皮蛋正在吃小鱼干' : '摸摸皮蛋';
		pet.setAttribute('aria-label', label);
	}
	function go(x, mode = 'walk') {
		K.target = clamp(x, lo, hi);
		K.facing = K.target < K.x ? 1 : -1;
		state(mode, 25);
	}
	function pat() {
		if (K.leap) return;
		K.waiting = false;
		const now = performance.now();
		pats = now - lastPat < 1800 ? pats + 1 : 1;
		lastPat = now;
		say(pats >= 3 ? 'petCombo' : 'pet');
		K.touch = t;
		if (!K.meal) state(sleeping && !K.seat ? 'stretch' : 'purr', 2.2);
		if (!display.motion) {
			K.began = t - 0.82;
			K.touch = t - 0.45;
		}
		paint();
	}
	pet.onclick = pat;
	stage.addEventListener('pointermove', (e) => {
		const r = stage.getBoundingClientRect();
		K.look = [e.clientX - r.left, e.clientY - r.top, t];
		if (!display.motion && !modalOpen()) paint();
	});
	stage.addEventListener('pointerleave', () => {
		K.look = null;
	});
	stage.addEventListener('click', (e) => {
		if (photo || !display.motion || modalOpen() || e.target !== stage) return;
		const r = stage.getBoundingClientRect();
		const x = e.clientX - r.left,
			y = e.clientY - r.top;
		if (!K.meal && !K.leap && y > (w <= 680 ? h - 155 : h - 148 * unit) && y < h + 15) {
			K.waiting = false;
			if (K.seat) {
				K.landing = x;
				launch(false, 'run');
			} else go(x, 'run');
		}
	});
	feed.onclick = () => {
		if (K.meal) return;
		catBounds();
		const x = lerp(lo, hi, K.x > (lo + hi) / 2 ? 0.16 : 0.84);
		if (!display.motion) {
			finishMeal();
			state('purr', 2);
			K.began = t - 0.75;
			K.touch = t - 0.4;
			snack.textContent = '已喂 ' + K.served;
			paint();
			return;
		}
		K.waiting = false;
		K.meal = { x, at: t };
		if (K.seat) launch(false, 'notice');
		else if (K.leap) K.leap.after = 'notice';
		else {
			state('notice', 0.64);
			K.facing = K.x > x ? 1 : -1;
		}
		snack.textContent = '接住！';
		feed.disabled = true;
	};
	function catStep(d) {
		const before = K.mode,
			age = t - K.began,
			p = phase();
		if (K.leap) {
			const { at, x, up, after } = K.leap,
				u = clamp((t - at) / 0.76);
			K.x = lerp(x, up ? seatX : lo, ease(u));
			ground = lerp(h - 19 * unit, h * 0.811, up ? u : 1 - u) - 4 * u * (1 - u) * 58 * unit;
			K.stride += d * 6;
			if (u === 1) {
				K.leap = null;
				K.seat = up;
				if (up && K.meal) {
					launch(false, 'notice');
				} else if (after === 'run') {
					go(K.landing, 'run');
					K.landing = null;
				} else state(after, after === 'notice' ? 0.2 : after === 'wash' ? 3 : 2.5);
			}
			return;
		}
		if (K.seat) {
			if (t >= K.end) {
				if (before === 'wash') state('sleep', 6.5);
				else if (before === 'sleep') state('stretch', 1.75);
				else launch(false, 'watch');
			}
			return;
		}
		if (p > 9) K.cue = -1;
		if (p > 2.35 && p < 4.9 && K.cue < 0 && !K.waiting && !K.meal && !['purr', 'stretch'].includes(before)) {
			K.cue = t;
			K.facing = -1;
			state('listen', 2.2);
			return;
		}
		if (before === 'walk' || before === 'run') {
			const fast = before === 'run',
				v = (fast ? 237 : 86) * unit;
			let gap = K.target - K.x;
			const step = min(abs(gap), d * v * (fast ? 1 : clamp(0.4 + abs(gap) / 100)));
			K.x += Math.sign(gap) * step;
			K.stride += step / (unit * (fast ? 12.2 : 8.4));
			if (abs(gap) < 2) {
				K.x = K.target;
				if (K.waiting && !bench.hidden) {
					launch(true, 'wash');
					return;
				}
				state(K.meal ? 'eat' : 'watch', K.meal ? 2.25 : 3.7);
			}
		} else if (t >= K.end) {
			if (before === 'notice' && K.meal) {
				const dir = K.x > K.meal.x ? 1 : -1;
				go(K.meal.x + dir * 26 * unit, 'run');
			} else if (before === 'eat') {
				K.meal = null;
				finishMeal();
				K.touch = t;
				snack.textContent = '喂皮蛋 · ' + K.served;
				feed.disabled = false;
				state('purr', 2.6);
			} else if (before === 'sleep') state('stretch', 2.3);
			else if (before === 'stretch' || before === 'listen' || before === 'purr') state('watch', 2.7);
			else if (before === 'wash') state('sleep', 7.5);
			else {
				const n = K.cycle++ % 5;
				if (n === 0 || n === 2 || n === 4)
					go(lerp(lo, hi, K.x > (lo + hi) / 2 ? 0.08 : 0.93), n === 4 ? 'run' : 'walk');
				if (n === 1) {
					if (!bench.hidden) selectSeat();
					else state('wash', 4.3);
				}
				if (n === 3) state('sleep', 6.1);
			}
		}
		if (t - K.blink > 0.19) K.blink = t + 2.25 + Math.random() * 3.1;
	}
	let lastTick = 0;
	function drawCat() {
		catBounds();
		const delta = clamp(t - lastTick, 0, 0.125);
		lastTick = t;
		if (delta > 0) catStep(delta);
		const age = t - K.began,
			m = K.mode,
			fast = m === 'run',
			walk = fast || m === 'walk' || m === 'leap',
			nap = m === 'sleep',
			wash = m === 'wash',
			eat = m === 'eat',
			love = m === 'purr';
		const sitting = !walk && !nap && m !== 'stretch' && !eat;
		const stretch = m === 'stretch' ? sin(PI * clamp(age / 2.3)) : 0;
		const breath = sin(3.4 * t),
			purr = love ? sin(7 * t) : 0;
		const stride = K.stride,
			step = walk ? sin(2 * stride) * (fast ? 3.1 : 1.6) : 0;
		const jump = fast ? max(0, sin(stride * 2)) * 6 : 0;
		const glance = K.look && t - K.look[2] < 2.4 && !walk && !eat && !wash && !nap && !love && m !== 'listen';
		const lx = glance
			? clamp((K.look[0] - K.x) / 115, -1, 1) * K.facing
			: m === 'listen'
				? -1
				: walk
					? -0.87
					: 0.47 * sin(t * 1.34);
		const ly = glance
			? clamp((K.look[1] - ground + 58) / 125, -1, 1)
			: m === 'listen'
				? -1
				: m === 'notice'
					? 0.65
					: walk
						? 0.21
						: -0.28;
		const smooth = (id, value) =>
			(K.pose[id] = lerp(
				K.pose[id] ?? value,
				value,
				display.motion ? 1 - Math.exp(-delta * (walk ? 22 : 13)) : 1,
			));
		const backY = smooth('back', nap ? -19 : sitting ? -29 : -38 - stretch * 9 + step),
			neckY = smooth('neck', nap ? -18 : sitting ? -48 : -36 + stretch * 17 + step);
		const headX = smooth('headX', nap ? -27 : sitting ? -11 + lx * 4 : -32 - stretch * 6),
			headY = smooth(
				'headY',
				nap
					? -19 + breath * 0.7
					: eat
						? -23 + sin(age * 13) * 3
						: sitting
							? -63 + ly * 7 + breath * 1.2 + purr * 1.8 + (wash ? 9 : 0)
							: -51 + stretch * 31 + step,
			);
		const facing = K.facing,
			x = K.x;
		if (!bubble.hidden) {
			bubble.style.left = clamp(x, 116, w - 116) + 'px';
			bubble.style.top = ground - 113 * unit + 'px';
		}
		pet.style.left = x - 57 * unit + 'px';
		pet.style.top = ground - 98 * unit + 'px';
		pet.style.width = 114 * unit + 'px';
		pet.style.height = 99 * unit + 'px';
		C.save();
		C.translate(x, ground);
		C.scale(unit * facing, unit);
		C.lineJoin = 'round';
		C.lineCap = 'round';
		ellipse(3, 1, 54, 7, '#02081d6b');
		ellipse(1, 0, 46, 4, '#020a1abf');
		C.translate(0, -jump);
		const cream = ramp(-6, -73, 10, 0, '#fffaf0', '#fff1d6', '#e1c9b1', '#9d806e'),
			shade = '#413343',
			edge = '#432f3c',
			dark = '#211d30';
		function limb(ax, ay, bx, by, depth, front) {
			const c = depth ? '#9a817a' : '#e5ceba',
				knee = (ax + bx) * 0.5 + (front ? 3 : -5),
				mid = (ay + by) * 0.55;
			const p = new Path2D();
			p.moveTo(ax, ay);
			p.quadraticCurveTo(knee, mid, bx, by);
			path(p, null, edge, 14);
			path(p, null, c, 11);
			line(lerp(knee, bx, 0.65), lerp(mid, by, 0.58), bx, by, depth ? '#31293b' : '#5f4950', 11);
			ellipse(bx - 2, by, 8, 4.5, edge);
			ellipse(bx - 3, by - 1, 7.6, 4, '#513f47');
			line(bx - 8, by - 0.8, bx - 5, by + 1, '#927577', 0.8);
		}
		function paw(j) {
			const fore = j % 2 === 0,
				far = j < 2;
			const a = stride + (far ? PI : 0) + (fore ? 0 : PI * 0.7);
			const dx = walk ? sin(a) * (fast ? 18 : 13) : 0,
				dy = walk ? max(0, cos(a)) * (fast ? 14 : 8) : 0;
			const footX = fore ? (sitting ? -19 : nap ? -30 : -25 - stretch * 21) : sitting ? 17 : 24 + stretch * 7;
			limb(
				fore ? -18 : 18,
				fore ? neckY + 5 : backY + 6,
				footX + (far ? 7 : -3) + dx,
				-5 - (far ? 2 : 0) - dy,
				far,
				fore,
			);
		}
		const sway = sin(t * 2.4 + sin(t * 0.55)),
			tipY = walk ? -55 - 10 * sway : nap ? -8 : -20 + 13 * sway;
		const tail = new Path2D();
		tail.moveTo(20, backY);
		if (walk) tail.bezierCurveTo(55, backY + 6, 46, -81 + sway * 15, 66 + sway * 5, tipY);
		else tail.bezierCurveTo(55, backY - 11, 69, 6, 32, -5);
		path(tail, null, '#362837', 21);
		path(tail, null, '#735858', 18);
		path(tail, null, '#523c42', 15);
		path(tail, null, '#392b35', 8);
		if (!walk) {
			const flick = new Path2D();
			flick.moveTo(38, -6);
			flick.quadraticCurveTo(24, -4, 14 + 4 * sway, tipY * 0.44);
			path(flick, null, '#392e3b', 12);
		}
		paw(0);
		paw(1);
		const body = new Path2D();
		body.moveTo(-26, neckY - 8);
		body.bezierCurveTo(-4, neckY - 24, 30, backY - 23, 37, backY - 3);
		body.quadraticCurveTo(48, backY + 19, 21, nap || sitting ? -4 : backY + 21);
		body.quadraticCurveTo(4, nap || sitting ? 0 : neckY + 25, -20, neckY + 19);
		body.quadraticCurveTo(-40, neckY + 14, -26, neckY - 8);
		path(body, cream, edge, 1.6);
		C.save();
		C.translate(12, backY - 13 + breath * 0.6);
		path(
			'M-21 3 Q-13 -6 -7 -3L-11 -6Q-2 -7 4 -4L2 -7Q12 -6 15 -2L15 -5Q22 -2 24 6Q16 2 13 4Q3 1 -3 4Q-10 1 -21 3Z',
			ramp(0, -6, 0, 6, '#fff6df', '#f6e4cf55'),
		);
		C.restore();
		if (sitting) ellipse(19, -22, 18, 18, ramp(18, -40, 30, 0, '#ead6bd', '#b4927f'));
		paw(3);
		if (!wash) paw(2);
		C.save();
		C.translate(headX, headY);
		C.rotate(nap ? -0.1 : love ? 0.14 * sin(t * 5) : wash ? -0.26 : lx * 0.09 + ly * 0.035);
		const breeze = sin(t * 3.1 + 0.4 * sin(t * 2)) * (walk ? 1.5 : 0.9);
		C.save();
		C.scale(1, nap ? 0.48 : eat || stretch > 0.42 ? 0.59 : walk ? 0.85 : 1);
		path(
			'M-23 -2 Q-27 8 -36 11 Q-34 13 -29 13 Q-29 20 -35 23 Q-30 24 -26 22 Q-27 28 -30 31 Q-23 31 -19 27 Q-19 35 -15 38 L-11 34 Q-10 40 -5 43 L-3 38 Q0 43 4 44 Q4 40 7 36 L12 40 Q17 37 18 31 L22 34 Q25 31 25 26 L32 29 Q29 24 29 19 L36 19 Q32 15 30 10 L36 11 Q29 6 24 -4Z',
			ramp(0, 3, 1, 44, '#6b5150', '#ac9080', '#f4e3cf', '#fff8e6', '#c1a58c'),
			'#675257',
			1.15,
		);
		for (const j of [-1, 1]) {
			C.save();
			C.scale(j, 1);
			path(
				'M2 22Q16 20 29 10Q25 18 29 22L23 20Q23 25 26 28Q19 26 18 23Q16 31 13 34L12 29Q7 36 0 37L5 30L-1 30Z',
				ramp(0, 17, 0, 36, '#e7ccb5', '#fff7e8', '#fff6dfaa'),
			);
			path('M3 26Q4 31 0 35M9 25Q13 29 9 34M18 21Q18 26 21 28', null, '#aa83664a', 0.95);
			C.restore();
		}
		C.restore();
		const twitch = pow(max(0, cos(2.9 * t)), 18) * 0.18;
		for (const side of [-1, 1]) {
			C.save();
			C.scale(side, 1);
			C.translate(17, -12);
			C.rotate((nap ? 0.35 : m === 'listen' ? -0.12 : 0.05) + twitch * side);
			path(
				'M-13 -1Q-7 -14 7 -23Q10 -25 10 -21Q13 -12 10 -2L12 -4L9 5L-4 8Z',
				ramp(8, -22, 2, 3, '#171624', '#302430', '#644b46'),
				'#211b28',
				1.7,
			);
			path('M-6 -6Q-3 -12 7 -19Q9 -13 7 -4L3 0Z', ramp(3, -19, 0, -1, '#4d3541', '#9e7370', '#cfac98'));
			path('M-7 -2L-5 -11L-2 -7L4 -15L2 -8L8 -12L5 -6L10 -8L5 1Z', '#d2b29d');
			path('M-3 -2Q-3 -8 3 -11M2 0Q5 -7 11 -8M7 1Q12 -4 15 -3', null, '#fff2debd', 0.85);
			path('M-6 -12Q2 -20 7 -23', null, '#e9d6c997', 1.1);
			C.restore();
		}
		const face = C.createRadialGradient(0, 2, 5, 0, 1, 35);
		face.addColorStop(0, '#221d29');
		face.addColorStop(0.36, '#342832');
		face.addColorStop(0.57, '#604743');
		face.addColorStop(0.79, '#b4967d');
		face.addColorStop(1, '#f9e8ce');
		const mane = new Path2D(
			'M-25 -7 Q-22 -17 -13 -20 Q-6 -24 0 -23 Q13 -24 22 -13 L26 -6 Q29 0 35 1 L31 4 Q34 8 39 9 Q34 12 30 11 L34 16 Q27 17 23 15 L24 20 Q18 19 15 17 Q0 27 -15 18 L-23 21 L-22 16 Q-29 18 -35 15 L-30 11 Q-36 12 -39 9 Q-33 7 -31 4 L-36 2 Q-28 0 -25 -7Z',
		);
		path(mane, face, '#493741', 1.35);
		for (const side of [-1, 1]) {
			C.save();
			C.scale(side, 1);
			path(
				'M16 -15Q24 -13 25 -6Q27 -1 35 2L29 3Q33 8 38 9Q31 12 23 9L26 13Q19 11 16 6Q22 8 22 5Q17 3 16 -2L21 0Q19 -6 16 -7L20 -6Z',
				ramp(17, 0, 36, 4, '#69504433', '#b9997dad', '#fff1d8'),
			);
			path('M23 -5Q27 1 35 2 M22 4Q32 11 39 9 M19 11Q25 16 34 15', null, '#fff0d7b8', 0.95);
			C.restore();
		}
		C.save();
		C.translate(0.55 * breeze, 0);
		path(
			'M-24 -8Q-21 -15 -15 -18L-19 -22Q-14 -23 -9 -21L-13 -26Q-9 -27 -4 -24Q-6 -29 -4 -31Q-1 -26 3 -25Q7 -30 13 -29Q9 -26 10 -23Q14 -25 19 -23L16 -20Q23 -17 24 -9L15 -6L5 -5L-6 -6Z',
			ramp(-2, -30, 1, -5, '#998070', '#705548', '#48353a', '#312733'),
		);
		path(
			'M-23 -10Q-21 -16 -15 -18L-19 -22Q-14 -23 -9 -21L-13 -26Q-9 -27 -4 -24Q-6 -29 -4 -31Q-1 -26 3 -25Q7 -30 13 -29Q9 -26 10 -23Q14 -25 19 -23L16 -20Q22 -17 24 -10',
			null,
			'#372a33',
			1.35,
		);
		path(
			'M-13 -26Q-9 -26 -6 -22 M-4 -30Q-2 -26 3 -24 Q7 -29 12 -29 M10 -22Q14 -25 18 -23 M-20 -15Q-17 -19 -13 -18',
			null,
			'#e9c8a6',
			1.1,
		);
		path(
			'M-17 -19Q-12 -19 -8 -13L-12 -16Q-11 -11 -5 -8Q-7 -14 -6 -21L-3 -17L-2 -23Q0 -17 3 -16Q4 -21 9 -23Q6 -17 8 -14Q10 -20 16 -20Q12 -16 14 -13L18 -15Q16 -9 9 -7L0 -5L-12 -8Z',
			'#36273290',
		);
		C.restore();
		C.translate(lx * 2.6, ly * 1.6);
		const mask = C.createRadialGradient(0, 3, 4, 0, 2, 23);
		mask.addColorStop(0, '#171522');
		mask.addColorStop(0.63, '#2a202b');
		mask.addColorStop(1, '#3d2a3420');
		path('M-23 -3Q-20 -15 -8 -12L-3 -18L0 -14L5 -18L6 -11Q20 -16 23 1Q23 15 5 20L-4 20Q-25 13 -23 -3', mask);
		const shut = nap || love || wash || stretch > 0.52 || eat || abs(t - K.blink) < 0.084;
		for (const a of [-1, 1]) {
			const ex = a * 10.5;
			if (shut) {
				const eye = new Path2D();
				eye.moveTo(ex - 5, 4);
				eye.quadraticCurveTo(ex, love ? -1 : 8, ex + 5, 4);
				path(eye, null, '#130f1b', 2.3);
			} else {
				const r = m === 'notice' || m === 'listen' ? 7 : 6.25;
				ellipse(ex, 2, r + 1, r + 1.5, '#1c1825');
				ellipse(ex, 2.6, r, r, ramp(ex, -4, ex, 9, '#244d82', '#57adf1', '#9af6ff'));
				ellipse(ex + lx * 1.9, 1.8 + ly * 1.5, 3.9, r * 0.9, '#0a182e');
				ellipse(ex - 1.6, -0.8, 2, 2, '#faffff');
				ellipse(ex + 3.2, 5.4, 0.9, 0.9, '#edffff');
			}
			ellipse(a * 4.1, 11.7, 5.1, 3.6, '#97746a52');
			for (let j = 0; j < 3; j++) {
				const filament = new Path2D();
				filament.moveTo(a * 9, 10 + j * 1.5);
				filament.quadraticCurveTo(a * 22, 6 + j * 4, a * (37 - j * 2), 8 + j * 6 + breeze);
				path(filament, null, '#fff6e7b8', 0.76);
			}
		}
		path('M-3.7 8.5Q0 7 3.7 8.5Q3 10 0 11.5Q-3 10 -3.7 8.5Z', '#0c0d17');
		path('M-2.7 8.7Q0 7.7 2 8.5', null, '#b49a9e', 0.95);
		path('M-5 12Q-2 14 0 11Q2 14 5 12', null, '#140f19', 1.1);
		if ((wash || eat) && sin(age * 12) > 0.08) ellipse(0, 14, 2.6, 3.3, '#ee989f');
		C.restore();
		if (wash) limb(-15, -33, -24 + sin(t * 5) * 3, -45 + sin(t * 6) * 9, false, true);
		if (m === 'notice') limb(-16, -40, -31, -22 - 7 * sin(age * 6), false, true);
		if (nap || love || t - K.touch < 1.85) {
			C.save();
			C.translate(headX, headY - 36);
			C.scale(facing, 1);
			if (nap) {
				C.font = 'italic bold 15px Georgia';
				C.fillStyle = '#f7fcff';
				C.fillText('z', 0, 0);
				C.fillText('Z', 9, -9 + 2 * breath);
			} else
				for (let j = 0; j < 3; j++) {
					let f = (t - K.touch - j * 0.25) / 1.3;
					if (f < 0 || f > 1) continue;
					C.save();
					C.globalAlpha = sin(f * PI);
					C.translate((j - 1) * 14 + sin(f * 5 + j) * 5, -f * 28);
					C.scale(0.8, 0.8);
					path('M0 5C-19 -4 -6 -16 0 -8C7 -16 19 -4 0 5', '#ff949f', '#fff1dc', 1.2);
					C.restore();
				}
			C.restore();
		}
		C.restore();
		if (K.meal) {
			const u = clamp((t - K.meal.at) / 0.65),
				tx = lerp(w * 0.18, K.meal.x, u),
				ty = (w <= 680 ? h - 64 : h - 19 * unit) - 6 * unit - 4 * u * (1 - u) * 86 * unit;
			C.save();
			C.translate(tx, ty);
			C.scale(unit, unit);
			C.rotate(PI * 2 * u);
			if (eat) {
				const r = clamp(1 - age * 0.55);
				C.scale(r, r);
			}
			glow(0, 0, 22, '#ffd58d90');
			path('M-15 0Q-7 -10 6 -3L13 -7L13 7L6 3Q-7 10 -15 0', '#ffc469', '#593129', 1.5);
			ellipse(-8, -1, 1.5, 1.5, '#59272d');
			C.restore();
		}
	}
	function paint() {
		ctx.clearRect(0, 0, w, h);
		ctx.save();
		ctx.translate(x0, y0);
		ctx.scale(s, scaleY);
		world();
		for (const [a, b, k, i] of particles) {
			const x = 480 + a * 1100,
				y = 12 + b * 385,
				f = Math.pow(0.5 + 0.5 * Math.sin(t * 1.8 + k * 3), 4);
			ctx.globalAlpha = 0.22 + 0.75 * f;
			glow(x, y, 2 + i * 1.5, '#9deaff');
			if (i === 2 && f > 0.76) {
				ctx.fillStyle = '#dafaff';
				ctx.fillRect(x - 5, y, 10, 0.9);
				ctx.fillRect(x, y - 5, 0.9, 10);
			}
		}
		ctx.globalAlpha = 1;
		for (const [a, b, k, i] of particles.slice(0, 55)) {
			const x = 475 + 1050 * a,
				y = 742 + b * 245;
			ctx.globalAlpha = 0.33 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.9 + k * 4), 2);
			ctx.fillStyle = x > 1275 && phase() > 5 && phase() < 22 ? '#ffeea6' : '#90dfff';
			ctx.fillRect(x + Math.sin(k + t) * 9, y, 7 + i * 9, 1.3);
		}
		for (let i = 0; i < 16; i++) {
			const x = 1580 - ((t * 29 + i * 38) % 913),
				y = 362 + Math.cos(i * 4) * 21 + Math.sin(t + i) * 5 - 0.00018 * (x - 1010) ** 2;
			ctx.save();
			ctx.translate(x, y);
			ctx.scale(0.52 + (i % 4) * 0.16, 0.65);
			ctx.globalAlpha = 0.65 * Math.min(1, (x - 667) / 110, (1580 - x) / 110);
			ctx.fillStyle = '#adf5ff';
			ctx.beginPath();
			ctx.ellipse(0, 0, 7, 1.8, 0.04, 0, Math.PI * 2);
			ctx.fill();
			ctx.beginPath();
			ctx.moveTo(5, 0);
			ctx.lineTo(10, -3 + Math.sin(t * 8 + i));
			ctx.lineTo(10, 3 + Math.sin(t * 8 + i));
			ctx.fill();
			ctx.restore();
		}
		ctx.restore();
		if (!photo) drawCat();
	}
	function tick(now) {
		if (now - prev >= 33) {
			dt = Math.min(125, now - prev) / 1000;
			t += dt;
			prev = now;
			paint();
		}
		frame = requestAnimationFrame(tick);
	}
	function run() {
		cancelAnimationFrame(frame);
		if (visible && !document.hidden && display.motion && !modalOpen()) {
			prev = performance.now();
			frame = requestAnimationFrame(tick);
		}
	}
	function refresh() {
		motion.setAttribute('aria-label', display.motion ? '暂停环境动效' : '播放环境动效');
		q('.motion path').setAttribute('d', display.motion ? 'M5 3H8V17H5ZM12 3H15V17H12Z' : 'M5 2L18 10L5 18Z');
		if (w) paint();
		run();
	}
	motion.onclick = () => {
		display.motion = !display.motion;
		refresh();
	};
	texture.addEventListener('load', resize, { signal });
	prefs.addEventListener(
		'change',
		(e) => {
			display.motion = !e.matches;
			refresh();
		},
		{ signal },
	);
	const sizes = new ResizeObserver(resize);
	sizes.observe(art);
	const intersection = new IntersectionObserver((entries) => {
		visible = entries[0].isIntersecting;
		run();
	});
	intersection.observe(stage);
	const dialogs = new MutationObserver(run);
	document
		.querySelectorAll('dialog')
		.forEach((dialog) => dialogs.observe(dialog, { attributes: true, attributeFilter: ['open'] }));
	document.addEventListener('visibilitychange', run, { signal });
	resize();
	refresh();
	document.addEventListener(
		'astro:before-swap',
		() => {
			scope.abort();
			sizes.disconnect();
			intersection.disconnect();
			dialogs.disconnect();
			clearTimeout(rideTimer);
			clearTimeout(bubbleTimer);
			cancelAnimationFrame(frame);
		},
		{ once: true },
	);
}

// Bind before slow images finish loading. Astro reuses this module on client navigation.
function bootStation() {
	const root = document.getElementById('alex-sea');
	if (!root || root.hasAttribute('data-ready')) return;
	mountStation(root);
	root.setAttribute('data-ready', '');
}
bootStation();
document.addEventListener('astro:page-load', bootStation);
