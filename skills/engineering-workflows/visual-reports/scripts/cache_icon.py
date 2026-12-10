#!/usr/bin/env python3
"""Cache a selected public image; never installs packages or changes project policy."""
import argparse
import hashlib
import http.client
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import socket
import stat
import time
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, ProxyHandler, Request, build_opener
import xml.etree.ElementTree as ET


CACHE_COMPONENTS = ('.cache', 'show-html', 'icons')
MAX_CACHE_ENTRY_BYTES = 2 * 1024 * 1024


def secure_cache_supported():
    return (os.name == 'posix' and all(hasattr(os, name) for name in
            ('O_DIRECTORY', 'O_NOFOLLOW', 'O_NONBLOCK')) and
            os.open in os.supports_dir_fd and os.mkdir in os.supports_dir_fd and
            os.stat in os.supports_dir_fd and os.stat in os.supports_follow_symlinks and
            os.unlink in os.supports_dir_fd and os.rename in os.supports_dir_fd)


def open_cache_directory(repo):
    if not secure_cache_supported():
        raise OSError('Secure icon caching requires POSIX descriptor-relative filesystem operations')
    directory = os.open(repo, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        if not stat.S_ISDIR(os.fstat(directory).st_mode):
            raise OSError('Repository is not a directory')
        for component in CACHE_COMPONENTS:
            try:
                os.mkdir(component, mode=0o777, dir_fd=directory)
            except FileExistsError:
                pass
            child = os.open(component, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW,
                            dir_fd=directory)
            try:
                if not stat.S_ISDIR(os.fstat(child).st_mode):
                    raise OSError('Cache path contains a non-directory component')
            except BaseException:
                os.close(child)
                raise
            os.close(directory)
            directory = child
        return directory
    except BaseException:
        os.close(directory)
        raise


def cache_entry_exists(directory, name):
    try:
        info = os.stat(name, dir_fd=directory, follow_symlinks=False)
    except FileNotFoundError:
        return False
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        raise ValueError(f'Cache entry is linked or nonregular: {name}')
    return True


def read_cache_entry(directory, name):
    try:
        descriptor = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK,
                             dir_fd=directory)
    except OSError as error:
        raise ValueError(f'Cache entry is unsafe: {name}') from error
    try:
        info = os.fstat(descriptor)
        if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or
                info.st_size > MAX_CACHE_ENTRY_BYTES):
            raise ValueError(f'Cache entry is linked, nonregular or oversized: {name}')
        with os.fdopen(descriptor, 'rb') as stream:
            descriptor = None
            body = stream.read(MAX_CACHE_ENTRY_BYTES + 1)
        if len(body) > MAX_CACHE_ENTRY_BYTES:
            raise ValueError(f'Cache entry is oversized: {name}')
        return body
    finally:
        if descriptor is not None:
            os.close(descriptor)


def stage_cache_entry(directory, name, body):
    if not isinstance(body, bytes) or len(body) > MAX_CACHE_ENTRY_BYTES:
        raise ValueError(f'Cache entry is oversized: {name}')
    for _ in range(32):
        temporary = f'.cache-icon-{secrets.token_hex(16)}.tmp'
        try:
            descriptor = os.open(temporary,
                                 os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
                                 0o600, dir_fd=directory)
            break
        except FileExistsError:
            continue
    else:
        raise OSError('Could not allocate a private cache temporary file')
    try:
        info = os.fstat(descriptor)
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise OSError('Cache temporary file is not a private regular file')
        remaining = memoryview(body)
        while remaining:
            written = os.write(descriptor, remaining)
            if written <= 0:
                raise OSError('Could not write complete cache entry')
            remaining = remaining[written:]
        os.fsync(descriptor)
    except BaseException:
        try:
            os.unlink(temporary, dir_fd=directory)
        except OSError:
            pass
        raise
    finally:
        os.close(descriptor)
    return temporary


def install_cache_entries(directory, entries):
    for name in entries:
        cache_entry_exists(directory, name)
    staged = []
    try:
        for name, body in entries.items():
            staged.append([stage_cache_entry(directory, name, body), name])
        # Refuse unsafe refresh destinations even if they changed during staging.
        for name in entries:
            cache_entry_exists(directory, name)
        for item in staged:
            os.replace(item[0], item[1], src_dir_fd=directory, dst_dir_fd=directory)
            item[0] = None
    finally:
        for temporary, _ in staged:
            if temporary is not None:
                try:
                    os.unlink(temporary, dir_fd=directory)
                except OSError:
                    pass


def validate_svg(payload):
    text = payload.decode('utf-8-sig')
    if re.search(r'<!DOCTYPE|<!ENTITY', text, re.I):
        raise ValueError('SVG declarations and entities are not allowed')
    try:
        root = ET.fromstring(text)
    except ET.ParseError as error:
        raise ValueError('Invalid SVG XML') from error
    if root.tag.rsplit('}', 1)[-1].lower() != 'svg':
        raise ValueError('Response is not an SVG image')
    active = {'script', 'foreignobject', 'iframe', 'object', 'embed', 'animate', 'set', 'animatemotion', 'animatetransform'}
    for element in root.iter():
        name = element.tag.rsplit('}', 1)[-1].lower()
        if name in active:
            raise ValueError('SVG contains active content')
        if name == 'style' and element.text:
            validate_svg_css(element.text)
        for attribute, value in element.attrib.items():
            local_name = attribute.rsplit('}', 1)[-1].lower()
            if local_name.startswith('on'):
                raise ValueError('SVG contains active content')
            if local_name in {'href', 'src'} and not value.startswith('#'):
                raise ValueError('SVG references external content')
            if local_name == 'style' or 'url' in value.lower():
                validate_svg_css(value)


def validate_svg_css(value):
    # Reject CSS escapes rather than implementing tokenization; this blocks escaped
    # function names such as u\\72l(...) while retaining ordinary static styles.
    if "\\" in value:
        raise ValueError('SVG contains active or external CSS')
    for match in re.finditer(r'url\s*\(([^)]*)\)', value, re.I):
        target = match.group(1).strip().strip('\'\"')
        if not target.startswith('#'):
            raise ValueError('SVG contains active or external CSS')
    if re.search(r'(?:javascript|vbscript):|@import', value, re.I):
        raise ValueError('SVG contains active or external CSS')


def validate_public_https_url(value, label):
    try:
        parsed = urlsplit(value)
        host = parsed.hostname
        port = parsed.port
    except (ValueError, AttributeError):
        raise ValueError(f'{label} must be a public HTTPS URL') from None
    if parsed.scheme != 'https' or not host or parsed.username is not None or parsed.password is not None:
        raise ValueError(f'{label} must be a public HTTPS URL without credentials')
    reserved = ('.localhost', '.local', '.test', '.invalid', '.example')
    if port not in (None, 443) or host.lower() == 'localhost' or host.lower().endswith(reserved):
        raise ValueError(f'{label} must be a public HTTPS URL')
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        address = None
    if address is not None and not address.is_global:
        raise ValueError(f'{label} must be a public HTTPS URL')
    if address is None:
        try:
            domain = host.rstrip('.').encode('idna').decode('ascii')
        except UnicodeError:
            raise ValueError(f'{label} must be a public HTTPS URL') from None
        labels = domain.split('.')
        if len(labels) < 2 or any(not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', label, re.I) for label in labels):
            raise ValueError(f'{label} must be a public HTTPS URL')
    return parsed


def resolve_public_addresses(host):
    try:
        literal = ipaddress.ip_address(host)
    except ValueError:
        literal = None
    if literal is not None:
        if not literal.is_global:
            raise ValueError('Asset host must resolve to globally routable addresses')
        return (str(literal),)
    try:
        answers = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except OSError:
        raise ValueError('Asset host could not be resolved to a public address') from None
    addresses = []
    for answer in answers:
        try:
            address = ipaddress.ip_address(answer[4][0])
        except (IndexError, ValueError):
            raise ValueError('Asset host returned an invalid address') from None
        if not address.is_global:
            raise ValueError('Asset host must resolve to globally routable addresses')
        addresses.append(str(address))
    if not addresses:
        raise ValueError('Asset host could not be resolved to a public address')
    return tuple(dict.fromkeys(addresses))


class PinnedHTTPSConnection(http.client.HTTPSConnection):
    def __init__(self, host, *, timeout, context):
        hostname = urlsplit('//' + host).hostname or host
        self.pinned_ip = resolve_public_addresses(hostname)[0]
        super().__init__(host, timeout=timeout, context=context)
        self._create_connection = self._connect_pinned

    def _connect_pinned(self, address, timeout, source_address):
        return socket.create_connection((self.pinned_ip, address[1]), timeout, source_address)


class PublicHTTPSHandler(HTTPSHandler):
    def https_open(self, request):
        return self.do_open(PinnedHTTPSConnection, request, context=self._context)


class PublicHttpsRedirectHandler(HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        parsed = validate_public_https_url(new_url, 'Redirect URL')
        resolve_public_addresses(parsed.hostname)
        return super().redirect_request(request, response, code, message, headers, new_url)


def build_public_opener():
    # Empty proxy configuration intentionally bypasses ambient HTTP(S)_PROXY values.
    return build_opener(ProxyHandler({}), PublicHttpsRedirectHandler(), PublicHTTPSHandler())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', required=True)
    parser.add_argument('--url', required=True)
    parser.add_argument('--identity-url', required=True, help='Official product page used to verify identity')
    parser.add_argument('--license-url', default=None)
    parser.add_argument('--label', required=True)
    parser.add_argument('--refresh', action='store_true', help='Explicitly replace a cached retrieval')
    args = parser.parse_args()
    try:
        validate_public_https_url(args.url, 'Asset URL')
        validate_public_https_url(args.identity_url, 'Identity URL')
        if args.license_url is not None:
            validate_public_https_url(args.license_url, 'License URL')
    except ValueError as error:
        parser.error(str(error))
    repo = Path(args.repo).resolve()
    # Read-only check: no automatic policy/configuration edits.
    import subprocess
    result = subprocess.run(['git', '-C', str(repo), 'check-ignore', '--quiet', '.cache/show-html/icons/probe'], check=False)
    if result.returncode != 0:
        parser.error('Cache path is not Git-ignored; add a scoped ignore rule first')
    cache = repo.joinpath(*CACHE_COMPONENTS)
    key = hashlib.sha256(args.url.encode()).hexdigest()
    metadata_name = key + '.json'
    payload_name = key + '.asset'
    payload_file = cache / payload_name
    cache_directory = open_cache_directory(repo)
    try:
        metadata_exists = cache_entry_exists(cache_directory, metadata_name)
        payload_exists = cache_entry_exists(cache_directory, payload_name)
        if not args.refresh and metadata_exists and payload_exists:
            metadata = json.loads(read_cache_entry(cache_directory, metadata_name))
            payload = read_cache_entry(cache_directory, payload_name)
            if metadata['sha256'] == hashlib.sha256(payload).hexdigest():
                print(json.dumps({**metadata, 'cache': 'hit', 'path': str(payload_file)}))
                return
            raise ValueError('Cache checksum mismatch; inspect before explicit refresh')
    finally:
        os.close(cache_directory)
    opener = build_public_opener()
    with opener.open(Request(args.url, headers={'User-Agent': 'visual-reports-asset-cache/1.0'}), timeout=15) as response:
        validate_public_https_url(response.url, 'Final asset URL')
        payload = response.read(2 * 1024 * 1024 + 1)
        media_type = response.headers.get_content_type()
        final_url = response.url
    if len(payload) > MAX_CACHE_ENTRY_BYTES:
        raise ValueError('Icon exceeds 2 MiB')
    if media_type == 'image/svg+xml' or payload.lstrip().startswith((b'<svg', b'<?xml')):
        validate_svg(payload)
        media_type = 'image/svg+xml'
    elif payload.startswith(b'\x89PNG\r\n\x1a\n'):
        media_type = 'image/png'
    elif payload.startswith(b'\x00\x00\x01\x00'):
        media_type = 'image/x-icon'
    elif payload.startswith(b'RIFF') and payload[8:12] == b'WEBP':
        media_type = 'image/webp'
    elif payload.startswith(b'\xff\xd8\xff'):
        media_type = 'image/jpeg'
    else:
        raise ValueError('Unsupported or invalid image response')
    metadata = {'url': args.url, 'finalUrl': final_url, 'identityUrl': args.identity_url, 'label': args.label, 'licenseUrl': args.license_url, 'retrievedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'mediaType': media_type, 'sha256': hashlib.sha256(payload).hexdigest()}
    metadata_body = (json.dumps(metadata, indent=2) + '\n').encode('utf-8')
    cache_directory = open_cache_directory(repo)
    try:
        install_cache_entries(cache_directory, {
            payload_name: payload,
            metadata_name: metadata_body,
        })
    finally:
        os.close(cache_directory)
    print(json.dumps({**metadata, 'cache': 'miss', 'path': str(payload_file)}))


if __name__ == '__main__':
    main()
