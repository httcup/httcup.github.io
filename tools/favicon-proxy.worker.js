/**
 * 139t favicon 代理（Cloudflare Worker）
 * 用法：GET https://fav.139t.cn/<domain>   或   /?domain=<domain>（调试加 &debug=1）
 * 逻辑（参考 xinac721/favicon-api 的「源站优先 + 第三方兜底」思路）：
 *   1. 源站：并行尝试 /favicon.ico 与首页 <link rel="icon">（含 data: 内联 SVG）→ apple-touch-icon；
 *   2. 兜底：源站拿不到或被拦截时，并行请求第三方图标源 a.favicon.im（高清 PNG）、t3.gstatic.cn/faviconV2、icons.duckduckgo.com，按优先级取第一个合法图片；
 *   3. 成功缓存 30 天，全部失败（404）负缓存 6 小时，前端 <img onerror> 回退字母色块。
 */
const TTL_OK = 60 * 60 * 24 * 30;
const TTL_MISS = 60 * 60 * 6;
const TIMEOUT_MS = 2500;
const MAX_BYTES = 400 * 1024;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const HOST_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]{2,59})$/;
const IP_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function cors(extra) {
	return Object.assign({
		'access-control-allow-origin': '*',
		'access-control-allow-methods': 'GET, HEAD, OPTIONS',
		'access-control-allow-headers': '*'
	}, extra || {});
}

function validDomain(raw) {
	let d = String(raw || '').trim().toLowerCase();
	if (!d || d.length > 253) return '';
	if (/[\s\/@:?#\\]/.test(d)) return '';
	if (d.endsWith('.')) d = d.slice(0, -1);
	if (!HOST_RE.test(d)) return '';
	if (IP_RE.test(d)) return '';
	if (/(^|\.)(localhost|local|internal|lan|home\.arpa)$/.test(d)) return '';
	return d;
}

/** 通过文件头 + Content-Type 判断图片类型，HTML 错误页一律拒绝 */
function sniffType(buf, ct) {
	const b = new Uint8Array(buf, 0, Math.min(16, buf.byteLength));
	if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return 'image/x-icon';
	if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
	if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
	if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
	if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
	const headBuf = new Uint8Array(buf, 0, Math.min(256, buf.byteLength));
	const head = new TextDecoder('utf-8').decode(headBuf).replace(/^\uFEFF/, '').trimStart().toLowerCase();
	if (head.startsWith('<svg') || ((head.startsWith('<?xml') || head.startsWith('<!--')) && head.indexOf('<svg') > -1)) return 'image/svg+xml';
	if (ct && ct.startsWith('image/')) return ct;
	return '';
}

async function fetchIcon(url) {
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
	try {
		const res = await fetch(url, {
			redirect: 'follow',
			signal: ctrl.signal,
			headers: {
				'User-Agent': UA,
				'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
				'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
			}
		});
		if (!res.ok) {
			try { if (res.body) await res.body.cancel(); } catch (e) {}
			return null;
		}
		const len = Number(res.headers.get('content-length') || 0);
		if (len > MAX_BYTES) {
			try { if (res.body) await res.body.cancel(); } catch (e) {}
			return null;
		}
		const ct = (res.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
		if (/^(text\/html|application\/xhtml)/.test(ct)) {
			try { if (res.body) await res.body.cancel(); } catch (e) {}
			return null;
		}
		const buf = await res.arrayBuffer();
		if (!buf || buf.byteLength < 24 || buf.byteLength > MAX_BYTES) return null;
		const type = sniffType(buf, ct);
		if (!type) return null;
		return { buf: buf, type: type };
	} catch (e) {
		return null;
	} finally {
		clearTimeout(timer);
	}
}

async function readFirst(body, max) {
	const reader = body.getReader();
	const chunks = [];
	let total = 0;
	try {
		while (total < max) {
			const r = await reader.read();
			if (r.done) break;
			const v = r.value;
			if (!v || !v.byteLength) continue;
			const part = v.byteLength > max - total ? v.subarray(0, max - total) : v;
			chunks.push(part);
			total += part.byteLength;
		}
	} catch (e) {
	} finally {
		try { await reader.cancel(); } catch (e) {}
	}
	const out = new Uint8Array(total);
	let off = 0;
	for (let i = 0; i < chunks.length; i++) {
		out.set(chunks[i], off);
		off += chunks[i].byteLength;
	}
	return out;
}

async function fetchHomepage(domain) {
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
	const base = 'https://' + domain + '/';
	try {
		const res = await fetch(base, {
			redirect: 'follow',
			signal: ctrl.signal,
			headers: {
				'User-Agent': UA,
				'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
				'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
			}
		});
		if (!res.ok || !res.body) return { html: '', base: base };
		const ct = (res.headers.get('content-type') || '').toLowerCase();
		if (ct && !/html|xml/.test(ct)) {
			try { await res.body.cancel(); } catch (e) {}
			return { html: '', base: base };
		}
		const buf = await readFirst(res.body, 100 * 1024);
		return { html: new TextDecoder('utf-8').decode(buf), base: res.url || base };
	} catch (e) {
		return { html: '', base: base };
	} finally {
		clearTimeout(timer);
	}
}

function parseIconLinks(html, base) {
	const out = [];
	if (!html) return out;
	const re = /<link\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi;
	let m;
	while ((m = re.exec(html)) && out.length < 6) {
		const tag = m[0];
		const relM = tag.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
		if (!relM) continue;
		const rel = ((relM[1] || relM[2] || relM[3]) || '').toLowerCase();
		if (!/(^|\s)(icon|shortcut icon|apple-touch-icon|apple-touch-icon-precomposed)(\s|$)/.test(rel)) continue;
		const hrefM = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
		if (!hrefM) continue;
		const href = ((hrefM[1] || hrefM[2] || hrefM[3]) || '').trim().replace(/&amp;/g, '&');
		if (!href || /^(javascript:|#)/i.test(href)) continue;
		if (/^data:image\//i.test(href)) {
			if (out.indexOf(href) < 0 && href.length < 80 * 1024) out.push(href);
			continue;
		}
		try {
			const u = new URL(href, base);
			if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
			if (out.indexOf(u.href) < 0) out.push(u.href);
		} catch (e) {}
	}
	return out;
}

function decodeDataIcon(href) {
	const m = /^data:(image\/[a-z0-9.+-]+)(;[^,]*)?,([\s\S]*)$/i.exec(href);
	if (!m) return null;
	const type = m[1].toLowerCase();
	const params = m[2] || '';
	try {
		let bytes;
		if (/;base64/i.test(params)) {
			const bin = atob(decodeURIComponent(m[3]));
			bytes = new Uint8Array(bin.length);
			for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		} else {
			bytes = new TextEncoder().encode(decodeURIComponent(m[3]));
		}
		const buf = bytes.buffer;
		if (!buf || buf.byteLength < 10 || buf.byteLength > MAX_BYTES) return null;
		const sniffed = sniffType(buf, type);
		return sniffed ? { buf: buf, type: sniffed } : null;
	} catch (e) {
		return null;
	}
}

async function resolveIcon(domain) {
	// 直连 favicon.ico 与首页解析并行：直连成功立即返回，失败则用首页解析结果
	const directP = fetchIcon('https://' + domain + '/favicon.ico').catch(function () { return null; });
	const pageP = fetchHomepage(domain).catch(function () { return { html: '', base: 'https://' + domain + '/' }; });
	const outP = pageP.then(async function (page) {
		const links = parseIconLinks(page.html, page.base);
		for (let i = 0; i < links.length; i++) {
			if (/^data:/i.test(links[i])) {
				const d = decodeDataIcon(links[i]);
				if (d) return d;
			}
		}
		const candidates = links.filter(function (h) { return /^https?:\/\//i.test(h); }).slice(0, 3);
		candidates.push('https://' + domain + '/apple-touch-icon.png');
		const got = await Promise.all(candidates.map(fetchIcon));
		for (let j = 0; j < got.length; j++) {
			if (got[j]) return got[j];
		}
		return null;
	}).catch(function () { return null; });

	const direct = await directP;
	if (direct) { direct.source = 'origin'; return direct; }
	const fromPage = await outP;
	if (fromPage) { fromPage.source = 'origin'; return fromPage; }
	// 源站没有可用图标（或返回 403/412 被拦截）→ 第三方图标源兜底
	const fromProvider = await resolveProviderIcon(domain);
	if (fromProvider) return fromProvider;
	return null;
}

/** 第三方图标源（源站失败/被墙/被 CF 拦截时兜底），按数组顺序为优先级 */
const PROVIDERS = [
	{
		name: 'favicon.im',
		url: function (d) { return 'https://a.favicon.im/' + d; }
	},
	{
		name: 'gstatic',
		url: function (d) { return 'https://t3.gstatic.cn/faviconV2?client=SOCIAL&fallback_opts=TYPE,SIZE,URL&type=FAVICON&size=128&url=' + encodeURIComponent('https://' + d); }
	},
	{
		name: 'duckduckgo',
		url: function (d) { return 'https://icons.duckduckgo.com/ip3/' + d + '.ico'; }
	}
];

/** 识别第三方源的占位图（例如 favicon.im 对无图标站点返回的灰色 f 圆标 SVG），当失败处理 */
function isPlaceholderIcon(item) {
	if (!item) return true;
	if (item.type === 'image/svg+xml') {
		const txt = new TextDecoder('utf-8').decode(new Uint8Array(item.buf, 0, Math.min(700, item.buf.byteLength)));
		if (/#808080/i.test(txt) && /<text[^>]*>\s*f\s*<\/text>/i.test(txt)) return true;
	}
	return false;
}

async function resolveProviderIcon(domain) {
	const got = await Promise.all(PROVIDERS.map(function (p) {
		return fetchIcon(p.url(domain)).catch(function () { return null; });
	}));
	for (let i = 0; i < got.length; i++) {
		if (got[i] && !isPlaceholderIcon(got[i])) {
			got[i].source = PROVIDERS[i].name;
			return got[i];
		}
	}
	return null;
}

function missResponse(domain) {
	return new Response(JSON.stringify({ error: 'favicon not found', domain: domain }), {
		status: 404,
		headers: cors({
			'content-type': 'application/json; charset=utf-8',
			'cache-control': 'public, max-age=' + TTL_MISS
		})
	});
}

async function debugInfo(domain) {
	const out = { domain: domain, steps: [], links: [], htmlLen: 0 };
	async function probe(label, url) {
		const ctrl = new AbortController();
		const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
		const t0 = Date.now();
		try {
			const res = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { 'User-Agent': UA, 'Accept': '*/*' } });
			const ct = res.headers.get('content-type') || '';
			const buf = await res.arrayBuffer();
			out.steps.push({ label: label, url: url, status: res.status, ct: ct, finalUrl: res.url, size: buf.byteLength, sniff: sniffType(buf, ct), ms: Date.now() - t0 });
		} catch (e) {
			out.steps.push({ label: label, url: url, error: String(e && e.message || e), ms: Date.now() - t0 });
		} finally {
			clearTimeout(timer);
		}
	}
	await probe('direct', 'https://' + domain + '/favicon.ico');
	const page = await fetchHomepage(domain);
	const links = parseIconLinks(page.html, page.base);
	out.htmlLen = page.html.length;
	out.links = links.map(function (l) { return l.length > 120 ? l.slice(0, 120) + '…' : l; });
	for (let i = 0; i < links.length && i < 2; i++) {
		if (/^https?:/i.test(links[i])) await probe('link' + (i + 1), links[i]);
	}
	out.providers = [];
	for (let p = 0; p < PROVIDERS.length; p++) {
		const u = PROVIDERS[p].url(domain);
		const ctrl = new AbortController();
		const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
		const t0 = Date.now();
		try {
			const res = await fetch(u, { redirect: 'follow', signal: ctrl.signal, headers: { 'User-Agent': UA, 'Accept': '*/*' } });
			const ct = res.headers.get('content-type') || '';
			const buf = await res.arrayBuffer();
			out.providers.push({ name: PROVIDERS[p].name, url: u, status: res.status, ct: ct, size: buf.byteLength, sniff: sniffType(buf, ct), ms: Date.now() - t0 });
		} catch (e) {
			out.providers.push({ name: PROVIDERS[p].name, url: u, error: String(e && e.message || e), ms: Date.now() - t0 });
		} finally {
			clearTimeout(timer);
		}
	}
	return out;
}

export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		if (request.method === 'OPTIONS') {
			return new Response(null, { status: 204, headers: cors() });
		}
		if (request.method !== 'GET' && request.method !== 'HEAD') {
			return new Response('Method Not Allowed', { status: 405, headers: cors({ allow: 'GET, HEAD, OPTIONS' }) });
		}

		let raw = '';
		try { raw = decodeURIComponent(url.pathname.replace(/^\/+|\/+$/g, '')); } catch (e) { raw = ''; }
		if (!raw) raw = url.searchParams.get('domain') || url.searchParams.get('url') || '';
		let domain = validDomain(raw);
		if (!domain && /^https?:\/\//i.test(raw)) {
			try { domain = validDomain(new URL(raw).hostname); } catch (e) {}
		}
		if (!domain) {
			return new Response(JSON.stringify({ error: 'invalid domain' }), {
				status: 400,
				headers: cors({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
			});
		}

		if (url.searchParams.get('debug') === '1') {
			const info = await debugInfo(domain);
			return new Response(JSON.stringify(info, null, 2), {
				status: 200,
				headers: cors({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
			});
		}

		const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
		const cacheKey = cache ? new Request(url.origin + '/__cache__/v3/' + domain, { method: 'GET' }) : null;
		if (cache) {
			try {
				const hit = await cache.match(cacheKey);
				if (hit) {
					if (hit.headers.get('x-fav-status') === 'miss') return missResponse(domain);
					const h = new Headers(hit.headers);
					h.delete('x-fav-status');
					h.set('x-fav-cache', 'HIT');
					return new Response(hit.body, { status: 200, headers: h });
				}
			} catch (e) {}
		}

		const icon = await resolveIcon(domain);
		if (!icon) {
			if (cache) {
				const put = cache.put(cacheKey, new Response('miss', {
					status: 200,
					headers: { 'x-fav-status': 'miss', 'cache-control': 'public, max-age=' + TTL_MISS }
				})).catch(function () {});
				try { if (ctx && ctx.waitUntil) ctx.waitUntil(put); } catch (e) {}
			}
			return missResponse(domain);
		}

		const headers = cors({
			'content-type': icon.type,
			'cache-control': 'public, max-age=' + TTL_OK + ', immutable',
			'x-fav-source': icon.source || 'origin'
		});
		if (cache) {
			const put = cache.put(cacheKey, new Response(icon.buf.slice(0), {
				status: 200,
				headers: {
					'content-type': icon.type,
					'cache-control': 'public, max-age=' + TTL_OK,
					'x-fav-status': 'ok',
					'x-fav-source': icon.source || 'origin'
				}
			})).catch(function () {});
			try { if (ctx && ctx.waitUntil) ctx.waitUntil(put); } catch (e) {}
		}
		return new Response(icon.buf, { status: 200, headers: headers });
	}
};
