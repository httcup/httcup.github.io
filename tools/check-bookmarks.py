#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
书签有效性检测工具
用法：
  python3 tools/check-bookmarks.py                          # 检测线上 json/pintree.json
  python3 tools/check-bookmarks.py --input json/pintree.json
  python3 tools/check-bookmarks.py --online-url https://xhxh.vip/json/pintree.json
可选参数：--workers 50 --timeout 10 --out reports

输出：
  <out>/bookmarks-check.json   完整结果
  <out>/bookmarks-check.csv    可用 Excel 打开的结果表
  <out>/bookmarks-invalid.txt  失效/可疑清单（标题、网址、分类路径、原因）
"""
import argparse
import concurrent.futures
import csv
import json
import os
import ssl
import sys
import threading
import time
import urllib.parse
from datetime import datetime

import requests
from requests.adapters import HTTPAdapter
try:
    import truststore
except Exception:  # 可选依赖：装了就用系统证书库（macOS 钥匙串），避免误报 SSL 错误
    truststore = None
from requests.exceptions import (
    ConnectTimeout, ReadTimeout, Timeout, SSLError,
    ConnectionError as ReqConnectionError, TooManyRedirects,
    InvalidURL, MissingSchema, ChunkedEncodingError,
)

DEFAULT_ONLINE = 'https://xhxh.vip/json/pintree.json'
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36')

_thread_local = threading.local()


def get_session():
    if not hasattr(_thread_local, 's'):
        s = requests.Session()
        # 不走系统里可能已失效的代理设置（requests 会自动读取 macOS 系统代理，常见 127.0.0.1:1082 连不上）
        s.trust_env = False
        ctx = None
        if truststore is not None:
            try:
                ctx = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
            except Exception:
                ctx = None
        adapter = HTTPAdapter(max_retries=0)
        if ctx is not None:
            adapter.init_poolmanager(20, 20, ssl_context=ctx)
        s.mount('https://', adapter)
        s.mount('http://', HTTPAdapter(max_retries=0))
        s.headers.update({
            'User-Agent': UA,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'Connection': 'close',
        })
        _thread_local.s = s
    return _thread_local.s


def flatten(data):
    """递归展开 pintree 树，返回 [(title, url, path_string)]"""
    out = []

    def walk(nodes, path):
        for n in nodes or []:
            if not isinstance(n, dict):
                continue
            if isinstance(n.get('children'), list):
                walk(n['children'], path + [str(n.get('title', ''))])
            elif n.get('url'):
                out.append((str(n.get('title', '')), str(n.get('url', '')), ' / '.join(path)))

    for n in data or []:
        if isinstance(n, dict):
            if isinstance(n.get('children'), list):
                walk(n['children'], [str(n.get('title', ''))])
            elif n.get('url'):
                out.append((str(n.get('title', '')), str(n.get('url', '')), ''))
    return out


def classify(status):
    if status is None:
        return None
    if 200 <= status < 400:
        return 'ok'
    if status in (404, 410):
        return 'dead'
    if status in (401, 403, 407, 429, 451, 503):
        return 'blocked'
    if 400 <= status < 500:
        return 'error'
    return 'error'


def check_one(item, timeout):
    title, url, path = item
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ('http', 'https') or not parsed.netloc:
        return {**item_dict(item), 'result': 'invalid_url', 'status': 0, 'error': '网址格式不正确', 'elapsed_ms': 0}

    s = get_session()
    last_err = ''
    t0 = time.time()
    for attempt in range(2):
        try:
            r = s.get(url, stream=True, timeout=(6, timeout), allow_redirects=True)
            status = r.status_code
            final_url = r.url
            # 不下载正文，只取响应头后释放连接
            r.close()
            kind = classify(status)
            return {
                **item_dict(item),
                'result': kind,
                'status': status,
                'final_url': final_url,
                'error': '',
                'elapsed_ms': int((time.time() - t0) * 1000),
            }
        except (ConnectTimeout, ReadTimeout, Timeout) as e:
            last_err = 'timeout'
            err = '请求超时'
        except SSLError as e:
            last_err = 'ssl_error'
            err = 'SSL 证书错误：%s' % (str(e)[:120],)
            # 证书错误重试也没用
            attempt = 1
        except TooManyRedirects:
            last_err = 'redirect_loop'
            err = '重定向次数过多'
            attempt = 1
        except (InvalidURL, MissingSchema) as e:
            last_err = 'invalid_url'
            err = '网址格式不正确'
            attempt = 1
        except (ReqConnectionError, ChunkedEncodingError) as e:
            msg = str(e)
            if 'NameResolutionError' in msg or 'Name or service not known' in msg or 'nodename nor servname' in msg or 'getaddrinfo failed' in msg:
                last_err = 'dns_error'
                err = '域名无法解析（可能已过期/下线）'
            elif 'SSLCertVerificationError' in msg or 'CERTIFICATE_VERIFY_FAILED' in msg:
                last_err = 'ssl_error'
                err = 'SSL 证书错误'
            elif 'Connection refused' in msg or 'ConnectionRefusedError' in msg:
                last_err = 'conn_refused'
                err = '连接被拒绝'
            else:
                last_err = 'conn_error'
                err = '连接失败：%s' % (msg[:160].replace('\n', ' '),)
            attempt = attempt  # 允许重试一次网络类错误
        except Exception as e:
            last_err = 'error'
            err = '%s: %s' % (type(e).__name__, str(e)[:140])
        if attempt == 0:
            time.sleep(0.6)

    return {
        **item_dict(item),
        'result': last_err or 'error',
        'status': 0,
        'final_url': '',
        'error': err,
        'elapsed_ms': int((time.time() - t0) * 1000),
    }


def item_dict(item):
    return {'title': item[0], 'url': item[1], 'path': item[2]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--input', help='本地 pintree.json 路径')
    ap.add_argument('--online-url', default=DEFAULT_ONLINE, help='线上 pintree.json 地址')
    ap.add_argument('--workers', type=int, default=50)
    ap.add_argument('--timeout', type=float, default=10.0)
    ap.add_argument('--out', default='reports')
    ap.add_argument('--only', help='只检测某些域名（逗号分隔）')
    args = ap.parse_args()

    if args.input:
        with open(os.path.expanduser(args.input), 'r', encoding='utf-8') as f:
            data = json.load(f)
        source = args.input
    else:
        print('拉取书签数据：' + args.online_url, flush=True)
        r = get_session().get(args.online_url, timeout=30)
        r.raise_for_status()
        data = r.json()
        source = args.online_url

    links = flatten(data)
    if args.only:
        allow = {x.strip().lower() for x in args.only.split(',') if x.strip()}
        links = [x for x in links if urllib.parse.urlparse(x[1]).hostname in allow]

    # 去重检测（同一网址只测一次），结果再映射回去
    unique = {}
    for t, u, p in links:
        unique.setdefault(u, (t, u, p))
    uniq_list = list(unique.values())
    total = len(links)
    print('共 %d 条书签，去重后 %d 个网址，开始检测（并发 %d，超时 %ss）…' % (total, len(uniq_list), args.workers, args.timeout), flush=True)

    results_by_url = {}
    done = 0
    t_start = time.time()
    lock = threading.Lock()
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futures = {ex.submit(check_one, it, args.timeout): it[1] for it in uniq_list}
        for fut in concurrent.futures.as_completed(futures):
            url = futures[fut]
            try:
                res = fut.result()
            except Exception as e:
                res = {**item_dict(unique[url]), 'result': 'error', 'status': 0, 'final_url': '', 'error': str(e), 'elapsed_ms': 0}
            results_by_url[url] = res
            with lock:
                done += 1
                if done % 100 == 0 or done == len(uniq_list):
                    print('进度 %d/%d（%.1fs）' % (done, len(uniq_list), time.time() - t_start), flush=True)

    # 按原顺序输出每条书签的结果
    results = []
    for t, u, p in links:
        base = results_by_url.get(u) or {}
        results.append({
            'title': t, 'url': u, 'path': p,
            'result': base.get('result', ''),
            'status': base.get('status', 0),
            'final_url': base.get('final_url', ''),
            'error': base.get('error', ''),
            'elapsed_ms': base.get('elapsed_ms', 0),
        })

    os.makedirs(args.out, exist_ok=True)
    stamp = datetime.now().strftime('%Y%m%d-%H%M%S')
    json_path = os.path.join(args.out, 'bookmarks-check.json')
    csv_path = os.path.join(args.out, 'bookmarks-check.csv')
    txt_path = os.path.join(args.out, 'bookmarks-invalid.txt')
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump({
            'source': source,
            'checked_at': stamp,
            'total': len(results),
            'unique': len(uniq_list),
            'results': results,
        }, f, ensure_ascii=False, indent=1)
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=['title', 'url', 'path', 'result', 'status', 'final_url', 'error', 'elapsed_ms'])
        w.writeheader()
        w.writerows(results)

    order = ['dead', 'dns_error', 'conn_refused', 'conn_error', 'timeout', 'ssl_error', 'redirect_loop', 'invalid_url', 'blocked', 'error']
    labels = {
        'dead': '404/410 页面不存在',
        'dns_error': '域名无法解析',
        'conn_refused': '连接被拒绝',
        'conn_error': '连接失败',
        'timeout': '请求超时',
        'ssl_error': 'SSL 证书错误',
        'redirect_loop': '重定向循环',
        'invalid_url': '网址格式错误',
        'blocked': '被站点拦截/需登录（403/401/429/503 等）',
        'error': '其它错误（4xx/5xx）',
    }
    bad = [r for r in results if r['result'] != 'ok']
    bad.sort(key=lambda r: (order.index(r['result']) if r['result'] in order else 99, r['title']))
    with open(txt_path, 'w', encoding='utf-8') as f:
        if not bad:
            f.write('全部书签均可访问（HTTP 2xx/3xx）。\n')
        for r in bad:
            line = '[%s] %s | %s | %s%s' % (
                labels.get(r['result'], r['result']), r['title'], r['url'], r['path'],
                (' | ' + r['error']) if r['error'] else (' | HTTP %s' % r['status']),
            )
            f.write(line + '\n')

    # 控制台摘要
    counts = {}
    for r in results:
        counts[r['result']] = counts.get(r['result'], 0) + 1
    print('\n========== 检测完成（%.1fs）==========' % (time.time() - t_start))
    print('总计 %d 条，可访问 %d 条，异常 %d 条' % (len(results), counts.get('ok', 0), len(bad)))
    for k in order:
        if counts.get(k):
            print('  %-14s %5d  %s' % (k, counts[k], labels.get(k, '')))
    print('\n结果文件：')
    print('  ' + json_path)
    print('  ' + csv_path)
    print('  ' + txt_path)

    # 列出「确定失效」与「可疑」前 40 条
    print('\n--- 失效/可疑一览（前 40 条）---')
    for r in bad[:40]:
        print('[%s] %s  %s  %s%s' % (
            labels.get(r['result'], r['result']), r['title'], r['url'], r['path'],
            ('  ' + r['error']) if r['error'] else ('  HTTP %s' % r['status'])
        ))


if __name__ == '__main__':
    main()
