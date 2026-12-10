
import base64
import hashlib
import html
import os
import runpy
import struct
import urllib.parse
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path

module = runpy.run_path(os.environ["ROLLOUT_TEMPLATE"])
public_validator = runpy.run_path(os.environ["PUBLIC_DRAWIO_VALIDATOR"])
root = Path(os.environ["TEST_ROOT"])

def chunk(kind, payload):
    crc = zlib.crc32(kind)
    crc = zlib.crc32(payload, crc) & 0xffffffff
    return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", crc)

def png(width, height, raw, color_type=6, bit_depth=8, interlace=0, before_idat=()):
    ihdr = struct.pack(">IIBBBBB", width, height, bit_depth, color_type, 0, 0, interlace)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + b"".join(before_idat)
        + chunk(b"IDAT", zlib.compress(raw))
        + chunk(b"IEND", b"")
    )

valid = png(2, 1, b"\x00\xff\x00\x00\xff\x00\xff\x00\xff")
valid_path = root / "valid.png"
valid_path.write_bytes(valid)
metadata = module["png_metadata"](valid_path)
assert metadata["valid"] and metadata["nonblank"], metadata

bad_crc = bytearray(valid)
idat = valid.index(b"IDAT")
length = struct.unpack(">I", valid[idat - 4:idat])[0]
bad_crc[idat + 4 + length] ^= 1
assert not module["png_metadata"](root / "bad-crc.png", bytes(bad_crc))["valid"]
assert not module["png_metadata"](root / "missing-iend.png", valid[:-12])["valid"]
assert not module["png_metadata"](root / "oversized.png", png(20000, 1, b""))["valid"]
assert not module["png_metadata"](root / "inflate-bomb.png", png(1, 1, b"\x00" * 400))["valid"]

adam7 = module["png_metadata"](
    root / "adam7.png",
    png(1, 1, b"\x00\x10\x20\x30\xff", interlace=1),
)
assert adam7["valid"] and adam7["visible_pixel_count"] == 1, adam7

duplicate_palette = module["png_metadata"](
    root / "duplicate-palette.png",
    png(
        2,
        1,
        b"\x00\x00\x01",
        color_type=3,
        before_idat=(chunk(b"PLTE", b"\xff\x00\x00\xff\x00\x00"),),
    ),
)
assert duplicate_palette["valid"] and not duplicate_palette["nonblank"], duplicate_palette

invalid_index = module["png_metadata"](
    root / "invalid-index.png",
    png(
        2,
        1,
        b"\x00\x00\x01",
        color_type=3,
        before_idat=(chunk(b"PLTE", b"\xff\x00\x00"),),
    ),
)
assert not invalid_index["valid"], invalid_index

cross_row_alpha = module["png_metadata"](
    root / "cross-row-alpha.png",
    png(1, 2, b"\x00\xff\x00\x00\x00\x00\xff\x00\x00\xff"),
)
assert cross_row_alpha["valid"], cross_row_alpha
assert cross_row_alpha["transparent_pixel_count"] == 1, cross_row_alpha
assert cross_row_alpha["visible_pixel_count"] == 1 and cross_row_alpha["nonblank"], cross_row_alpha

late_plte = module["png_metadata"](
    root / "late-plte.png",
    png(
        1,
        1,
        b"\x00\xff\x00\x00",
        color_type=2,
        before_idat=(
            chunk(b"tRNS", b"\x00\x00\x00\x00\x00\x00"),
            chunk(b"PLTE", b"\xff\x00\x00"),
        ),
    ),
)
assert not late_plte["valid"], late_plte

valid_svg = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><text>visible</text></svg>'
assert module["svg_metadata"](root / "valid.svg", valid_svg)["valid"]
assert module["svg_metadata"](
    root / "no-namespace.svg",
    b'<svg viewBox="0 0 16 16"><rect width="16" height="16"/></svg>',
)["valid"]
assert not module["svg_metadata"](root / "bad-utf8.svg", b'<svg>\xff</svg>')["valid"]
assert not module["svg_metadata"](root / "dtd.svg", b'<!DOCTYPE svg><svg/>')["valid"]
assert not module["svg_metadata"](root / "empty.svg", b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"/>')["valid"]
assert not module["svg_metadata"](
    root / "wrong-namespace.svg",
    b'<svg xmlns="urn:not-svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>',
)["valid"]
assert not module["svg_metadata"](
    root / "no-bounds.svg",
    b'<svg xmlns="http://www.w3.org/2000/svg"><rect width="16" height="16"/></svg>',
)["valid"]
assert not module["svg_metadata"](
    root / "processing.svg",
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><?unsafe?><rect width="16" height="16"/></svg>',
)["valid"]

original_svg_element_limit = module["svg_metadata"].__globals__["MAX_SVG_ELEMENTS"]
module["svg_metadata"].__globals__["MAX_SVG_ELEMENTS"] = 2
assert not module["svg_metadata"](
    root / "too-many-elements.svg",
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><g><rect width="16" height="16"/></g></svg>',
)["valid"]
module["svg_metadata"].__globals__["MAX_SVG_ELEMENTS"] = original_svg_element_limit
original_svg_depth_limit = module["svg_metadata"].__globals__["MAX_SVG_DEPTH"]
module["svg_metadata"].__globals__["MAX_SVG_DEPTH"] = 2
assert not module["svg_metadata"](
    root / "too-deep.svg",
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><g><rect width="16" height="16"/></g></svg>',
)["valid"]
module["svg_metadata"].__globals__["MAX_SVG_DEPTH"] = original_svg_depth_limit
assert not module["svg_metadata"](
    root / "malformed-path.svg",
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M0 0 L" stroke="#111827" fill="none"/></svg>',
)["valid"]
assert not module["svg_metadata"](
    root / "trailing-path-data.svg",
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M0 0 L10 10 garbage" stroke="#111827" fill="none"/></svg>',
)["valid"]
assert not module["svg_metadata"](
    root / "unstroked-line.svg",
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><line x1="0" y1="0" x2="10" y2="10"/></svg>',
)["valid"]
assert module["svg_metadata"](
    root / "stroked-line.svg",
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><line x1="0" y1="0" x2="10" y2="10" stroke="#111827"/></svg>',
)["valid"]
valid_path_metadata = module["svg_metadata"](
    root / "filled-path.svg",
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M0 0 L10 0 L5 10 Z"/></svg>',
)
assert valid_path_metadata["valid"] and "text_sample" not in valid_path_metadata
for name, unsafe_svg in (
    ("stylesheet-hidden.svg", b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><style>.mark{display:none}</style><rect class="mark" width="16" height="16"/></svg>'),
    ("stylesheet-transparent.svg", b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><style>.mark{fill:transparent}</style><rect class="mark" width="16" height="16"/></svg>'),
    ("unresolved-paint.svg", b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="url(#missing)" d="M0 0h16v16H0z"/></svg>'),
    ("rgb-alpha-zero.svg", b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="rgb(0 0 0 / 0)"/></svg>'),
    ("current-color-transparent.svg", b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><g color="transparent"><rect width="16" height="16" fill="currentColor"/></g></svg>'),
    ("nonfinite-path.svg", b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="none" stroke="#111827" d="M0 0L1e999 10"/></svg>'),
    ("nonfinite-polyline.svg", b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><polyline fill="none" stroke="#111827" points="0,0 1e999,10"/></svg>'),
    ("nonfinite-polygon.svg", b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><polygon fill="none" stroke="#111827" points="0,0 10,0 1e999,10"/></svg>'),
):
    assert not module["svg_metadata"](root / name, unsafe_svg)["valid"], name

def flow_svg(duration="500ms", delay="0s", start="16", keyframe_offsets="to { stroke-dashoffset: 0; }"):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16"><defs><style>@keyframes ge-flow-test {{ {keyframe_offsets} }}</style></defs><path d="M1 8L31 8" fill="none" stroke="#2563eb" stroke-dasharray="8" stroke-dashoffset="{start}" style="animation:{duration} linear {delay} infinite normal none running ge-flow-test"/></svg>'''.encode("utf-8")

animated_svg = module["svg_metadata"](root / "animated.svg", flow_svg())
assert animated_svg["valid"] and animated_svg["flow_animation"], animated_svg
zero_offset_svg = module["svg_metadata"](
    root / "zero-offset.svg",
    flow_svg(start="16", keyframe_offsets="from { stroke-dashoffset: 0; } to { stroke-dashoffset: 0; }"),
)
assert zero_offset_svg["valid"] and not zero_offset_svg["flow_animation"], zero_offset_svg
delay_only_svg = module["svg_metadata"](root / "delay-only.svg", flow_svg(duration="0s", delay="5s"))
assert delay_only_svg["valid"] and not delay_only_svg["flow_animation"], delay_only_svg
for name, invisible_flow in (
    ("transparent-rgba-flow.svg", flow_svg().replace(b'<path ', b'<rect width="4" height="4" fill="#111827"/><path ').replace(b'stroke="#2563eb"', b'stroke="rgba(37, 99, 235, 0)"')),
    ("transparent-hex-flow.svg", flow_svg().replace(b'<path ', b'<rect width="4" height="4" fill="#111827"/><path ').replace(b'stroke="#2563eb"', b'stroke="#2563eb00"')),
    ("transparent-current-color-flow.svg", flow_svg().replace(b'<path ', b'<rect width="4" height="4" fill="#111827"/><g color="transparent"><path ').replace(b'stroke="#2563eb"', b'stroke="currentColor"').replace(b'</svg>', b'</g></svg>')),
):
    invisible_metadata = module["svg_metadata"](root / name, invisible_flow)
    assert invisible_metadata["valid"] and not invisible_metadata["flow_animation"], invisible_metadata

embedded_svg = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="#111827"/></svg>'
embedded_uri = "data:image/svg+xml;base64," + base64.b64encode(embedded_svg).decode("ascii")
embedded_markerless_uri = "data:image/svg+xml," + base64.b64encode(embedded_svg).decode("ascii")
embedded_style_uri = "data:image/svg+xml," + urllib.parse.quote_from_bytes(embedded_svg, safe="")
exported_svg = (
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 32 16">'
    f'<image width="16" height="16" xlink:href="{embedded_uri}"/><text>Northstar</text></svg>'
).encode("utf-8")
exported_metadata = module["svg_metadata"](root / "self-contained.svg", exported_svg)
assert exported_metadata["valid"], exported_metadata
assert exported_metadata["embedded_svg_images"] == 1, exported_metadata
assert exported_metadata["external_references"] == 0, exported_metadata
assert exported_metadata["unsupported_images"] == 0, exported_metadata
remote_metadata = module["svg_metadata"](
    root / "remote.svg",
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><image width="16" height="16" href="https://example.invalid/logo.svg"/></svg>',
)
assert remote_metadata["external_references"] == 1, remote_metadata

for invalid_embedded in (
    "data:image/svg+xml," + urllib.parse.quote('<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>'),
    "data:image/svg+xml," + urllib.parse.quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><?unsafe?><rect width="1" height="1"/></svg>'),
    "data:image/svg+xml," + urllib.parse.quote('<svg xmlns="urn:not-svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>'),
    "data:image/svg+xml," + urllib.parse.quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>'),
    "data:image/svg+xml," + urllib.parse.quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><style>.mark{display:none}</style><rect class="mark" width="1" height="1"/></svg>'),
    "data:image/svg+xml," + urllib.parse.quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="rgb(0 0 0 / 0)"/></svg>'),
    "data:image/svg+xml," + urllib.parse.quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><g color="transparent"><rect width="1" height="1" fill="currentColor"/></g></svg>'),
    "data:image/svg+xml," + urllib.parse.quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path fill="none" stroke="#000" d="M0 0L1e999 1"/></svg>'),
    "data:image/svg+xml," + urllib.parse.quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><defs><path id="route" d="M0 0L1 1"/></defs><rect width="1" height="1"/><mpath href="#route"/></svg>'),
    "data:image/svg+xml,%GG",
):
    try:
        module["validate_embedded_image"](invalid_embedded)
    except ValueError:
        pass
    else:
        raise AssertionError("unsafe or empty embedded SVG passed harness validation")

def drawio(image_source, *, animated=True, pages=1, animation_suffix="", role="request"):
    models = []
    for index in range(pages):
        animation = "1" if animated else "0"
        models.append(f'''  <diagram name="Page {index + 1}">
    <mxGraphModel iconMode="icon-first" adaptiveColors="auto" grid="1" gridSize="8" page="1" pageWidth="827" pageHeight="1169">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="source" value="Source" style="shape=mxgraph.aws4.compute;" vertex="1" parent="1">
          <mxGeometry x="40" y="160" width="120" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="target" value="Target" style="rounded=1;" vertex="1" parent="1">
          <mxGeometry x="240" y="160" width="120" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="profile-operator-grid" value="Profile" style="rounded=1;designProfile=operator-grid;shape=rect;strokeColor=light-dark(#718096,#5B6B80);" vertex="1" parent="1">
          <mxGeometry x="400" y="160" width="120" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="logo" value="Northstar" link="https://docs.example.invalid/product" style="shape=image;image={image_source};aspect=fixed;dataRole=component;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="64" height="64" as="geometry"/>
        </mxCell>
        <mxCell id="flow" style="edgeStyle=orthogonalEdgeStyle;endArrow=block;dataRole={role};flowAnimation={animation}{animation_suffix};" edge="1" source="source" target="target" parent="1">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>''')
    return '<mxfile host="app.diagrams.net">\n' + "\n".join(models) + '\n</mxfile>'

def compressed_payload(xml):
    encoded = urllib.parse.quote(xml, safe="").encode("utf-8")
    compressor = zlib.compressobj(level=9, wbits=-15)
    compressed = compressor.compress(encoded) + compressor.flush()
    return base64.b64encode(compressed).decode("ascii")

def compressed_drawio(image_source, *, animated=True):
    source = ET.fromstring(drawio(image_source, animated=animated))
    model = source.find("diagram/mxGraphModel")
    payload = compressed_payload(ET.tostring(model, encoding="unicode"))
    return f'<mxfile host="app.diagrams.net"><diagram name="Compressed">{payload}</diagram></mxfile>'

drawio_workspace = root / "drawio-workspace"
drawio_workspace.mkdir()
(drawio_workspace / "valid.drawio").write_text(drawio(embedded_uri, pages=2), encoding="utf-8")
(drawio_workspace / "remote.drawio").write_text(
    drawio("https://example.invalid/logo.svg", animated=False),
    encoding="utf-8",
)
(drawio_workspace / "fixtures").mkdir()
(drawio_workspace / "fixtures" / "input.drawio").write_text(drawio(embedded_style_uri), encoding="utf-8")
(drawio_workspace / "fixtures" / "input.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg"><text>fixture</text></svg>',
    encoding="utf-8",
)
(drawio_workspace / "assets").mkdir()
(drawio_workspace / "assets" / "helper.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg"><text>helper</text></svg>',
    encoding="utf-8",
)
drawio_artifacts = module["collect_artifacts"](drawio_workspace)
assert [item["path"] for item in drawio_artifacts] == ["remote.drawio", "valid.drawio"], drawio_artifacts
valid_drawio = next(item for item in drawio_artifacts if item["path"] == "valid.drawio")
remote_drawio = next(item for item in drawio_artifacts if item["path"] == "remote.drawio")
assert valid_drawio["kind"] == "drawio" and valid_drawio["self_contained_svg"], valid_drawio
assert valid_drawio["page_count"] == 2 and valid_drawio["uncompressed"], valid_drawio
assert valid_drawio["adaptive_colors"], valid_drawio
assert valid_drawio["animation_on"] and not valid_drawio["animation_off"], valid_drawio
assert valid_drawio["directed_flow_edges"] == 2 and valid_drawio["animated_edges"] == 2, valid_drawio
assert valid_drawio["native_stencil_count"] == 2, valid_drawio
assert valid_drawio["embedded_svg_sha256s"] == [hashlib.sha256(embedded_svg).hexdigest()], valid_drawio
assert valid_drawio["embedded_svg_cell_sha256s"] == [
    hashlib.sha256(f"logo\0{hashlib.sha256(embedded_svg).hexdigest()}".encode("utf-8")).hexdigest()
], valid_drawio
assert valid_drawio["native_stencil_cell_id_sha256s"] == [
    hashlib.sha256(b"source").hexdigest()
], valid_drawio
assert valid_drawio["edge_role_sha256s"] == [
    hashlib.sha256(b"flow\0request").hexdigest()
], valid_drawio
expected_profile_styles = {
    hashlib.sha256(f"{cell_id}\0{key}\0{value}".encode("utf-8")).hexdigest()
    for cell_id, key, value in (
        ("profile-operator-grid", "designProfile", "operator-grid"),
        ("profile-operator-grid", "shape", "rect"),
        ("profile-operator-grid", "strokeColor", "light-dark(#718096,#5B6B80)"),
    )
}
assert set(valid_drawio["profile_style_sha256s"]) == expected_profile_styles, valid_drawio
assert hashlib.sha256(b"source\0shape\0mxgraph.aws4.compute").hexdigest() not in set(
    valid_drawio["profile_style_sha256s"]
), valid_drawio
assert valid_drawio["link_sha256s"] == [hashlib.sha256(b"https://docs.example.invalid/product").hexdigest()], valid_drawio
assert len(valid_drawio["page_graphs"]) == 2, valid_drawio
assert {
    graph["page_name_sha256"] for graph in valid_drawio["page_graphs"]
} == {
    hashlib.sha256(b"Page 1").hexdigest(),
    hashlib.sha256(b"Page 2").hexdigest(),
}, valid_drawio
for page_graph in valid_drawio["page_graphs"]:
    assert page_graph["adaptive_colors"] is True
    assert hashlib.sha256(b"source").hexdigest() in page_graph["native_stencil_cell_id_sha256s"]
    assert hashlib.sha256(b"flow\0request").hexdigest() in page_graph["edge_role_sha256s"]
    assert set(page_graph["profile_style_sha256s"]) == expected_profile_styles
assert not remote_drawio["self_contained_svg"], remote_drawio
assert remote_drawio["animation_off"] and not remote_drawio["animation_on"], remote_drawio

partially_adaptive_source = drawio(embedded_style_uri, pages=2).replace(
    ' adaptiveColors="auto"',
    '',
    1,
)
partially_adaptive_metadata = module["drawio_metadata"](
    root / "partially-adaptive.drawio",
    partially_adaptive_source.encode("utf-8"),
)
assert partially_adaptive_metadata["valid"], partially_adaptive_metadata
assert not partially_adaptive_metadata["adaptive_colors"], partially_adaptive_metadata
assert [
    page["adaptive_colors"] for page in partially_adaptive_metadata["page_graphs"]
] == [False, True], partially_adaptive_metadata

safe_drawio = drawio(embedded_style_uri)
markerless_metadata = module["drawio_metadata"](
    root / "markerless-base64.drawio",
    drawio(embedded_markerless_uri).encode("utf-8"),
)
assert markerless_metadata["valid"], markerless_metadata
assert markerless_metadata["self_contained_svg"], markerless_metadata
assert markerless_metadata["external_references"] == 0, markerless_metadata
assert markerless_metadata["embedded_svg_sha256s"] == [
    hashlib.sha256(embedded_svg).hexdigest()
], markerless_metadata

fragment_image_source = safe_drawio.replace(
    '<mxCell id="target" value="Target" style="rounded=1;"',
    '<mxCell id="target" value="Target" style="shape=image;image=#missing;aspect=fixed;"',
)
fragment_image_metadata = module["drawio_metadata"](
    root / "fragment-image-source.drawio",
    fragment_image_source.encode("utf-8"),
)
assert fragment_image_metadata["valid"], fragment_image_metadata
assert fragment_image_metadata["embedded_svg_images"] == 1, fragment_image_metadata
assert fragment_image_metadata["unsupported_images"] == 1, fragment_image_metadata
assert not fragment_image_metadata["self_contained_svg"], fragment_image_metadata

empty_image_source = safe_drawio.replace(
    '<mxCell id="target" value="Target" style="rounded=1;"',
    '<mxCell id="target" value="Target" style="shape=image;aspect=fixed;"',
)
empty_image_metadata = module["drawio_metadata"](
    root / "empty-image-source.drawio",
    empty_image_source.encode("utf-8"),
)
assert not empty_image_metadata["valid"], empty_image_metadata
assert "empty or truncated image source" in empty_image_metadata["error"], empty_image_metadata

empty_image_declaration = safe_drawio.replace(
    '<mxCell id="target" value="Target" style="rounded=1;"',
    '<mxCell id="target" value="Target" style="image=;aspect=fixed;"',
)
empty_image_declaration_metadata = module["drawio_metadata"](
    root / "empty-image-declaration.drawio",
    empty_image_declaration.encode("utf-8"),
)
assert not empty_image_declaration_metadata["valid"], empty_image_declaration_metadata
assert "empty or truncated image source" in empty_image_declaration_metadata["error"], empty_image_declaration_metadata

empty_bare_image = safe_drawio.replace(
    '<mxCell id="target" value="Target" style="rounded=1;"',
    '<mxCell id="target" value="Target" style="image;aspect=fixed;"',
)
empty_bare_image_metadata = module["drawio_metadata"](
    root / "empty-bare-image.drawio",
    empty_bare_image.encode("utf-8"),
)
assert not empty_bare_image_metadata["valid"], empty_bare_image_metadata
assert "empty or truncated image source" in empty_bare_image_metadata["error"], empty_bare_image_metadata
assert module["drawio_is_image_style"]("image;aspect=fixed;")

for public_empty_source in (empty_image_source, empty_image_declaration, empty_bare_image):
    public_empty_model = ET.fromstring(public_empty_source).find("diagram/mxGraphModel")
    public_empty_report = public_validator["validate_model"](
        "Empty image",
        public_empty_model,
        "generic",
        None,
        "preserve",
        True,
    )
    assert any(
        "image cell has an empty or missing image source" in error
        for error in public_empty_report["errors"]
    ), public_empty_report

embedded_then_remote = safe_drawio.replace(
    f"image={embedded_style_uri};aspect=fixed;",
    f"image={embedded_style_uri};image=https://last.example.invalid/icon.svg;aspect=fixed;",
)
embedded_then_remote_metadata = module["drawio_metadata"](
    root / "last-image-remote.drawio",
    embedded_then_remote.encode("utf-8"),
)
assert embedded_then_remote_metadata["valid"], embedded_then_remote_metadata
assert embedded_then_remote_metadata["embedded_svg_images"] == 0, embedded_then_remote_metadata
assert embedded_then_remote_metadata["external_references"] == 1, embedded_then_remote_metadata
assert not embedded_then_remote_metadata["self_contained_svg"], embedded_then_remote_metadata

remote_then_embedded = safe_drawio.replace(
    f"image={embedded_style_uri};aspect=fixed;",
    f"image=https://first.example.invalid/icon.svg;image={embedded_style_uri};aspect=fixed;",
)
remote_then_embedded_metadata = module["drawio_metadata"](
    root / "last-image-embedded.drawio",
    remote_then_embedded.encode("utf-8"),
)
assert remote_then_embedded_metadata["valid"], remote_then_embedded_metadata
assert remote_then_embedded_metadata["embedded_svg_images"] == 1, remote_then_embedded_metadata
assert remote_then_embedded_metadata["external_references"] == 0, remote_then_embedded_metadata
assert remote_then_embedded_metadata["self_contained_svg"], remote_then_embedded_metadata

html_remote_value = (
    '&lt;picture&gt;'
    '&lt;source srcset=&quot;#logo 1x, https://cdn.example.invalid/icon.svg 2x&quot;&gt;'
    '&lt;img src=&quot;#logo&quot; style=&quot;background-image:url(https://assets.example.invalid/icon.svg)&quot;&gt;'
    '&lt;/picture&gt;'
)
html_remote_drawio = safe_drawio.replace(
    'id="target" value="Target"',
    f'id="target" value="{html_remote_value}"',
)
html_remote_metadata = module["drawio_metadata"](
    root / "html-remote-sources.drawio",
    html_remote_drawio.encode("utf-8"),
)
assert html_remote_metadata["valid"], html_remote_metadata
assert html_remote_metadata["embedded_svg_images"] == 1, html_remote_metadata
assert html_remote_metadata["external_references"] == 2, html_remote_metadata
assert html_remote_metadata["unsupported_images"] == 1, html_remote_metadata
assert not html_remote_metadata["self_contained_svg"], html_remote_metadata
duplicate_srcset_value = (
    '&lt;source srcset=&quot;https://duplicate.example.invalid/icon.svg 2x&quot; '
    'srcset=&quot;#logo 1x&quot;&gt;'
)
duplicate_srcset_drawio = safe_drawio.replace(
    'id="target" value="Target"',
    f'id="target" value="{duplicate_srcset_value}"',
)
duplicate_srcset_metadata = module["drawio_metadata"](
    root / "duplicate-srcset.drawio",
    duplicate_srcset_drawio.encode("utf-8"),
)
assert duplicate_srcset_metadata["valid"], duplicate_srcset_metadata
assert duplicate_srcset_metadata["external_references"] == 1, duplicate_srcset_metadata
assert duplicate_srcset_metadata["unsupported_images"] == 1, duplicate_srcset_metadata
assert not duplicate_srcset_metadata["self_contained_svg"], duplicate_srcset_metadata
assert module["drawio_srcset_sources"](
    "#logo 1x, https://cdn.example.invalid/icon.svg 2x"
) == ["#logo", "https://cdn.example.invalid/icon.svg"]
assert module["drawio_srcset_sources"](
    f"{embedded_markerless_uri} 1x, https://cdn.example.invalid/fallback.svg 2x"
) == [embedded_markerless_uri, "https://cdn.example.invalid/fallback.svg"]
active_parser = module["DrawioImageSourceParser"]()
active_parser.feed('<mpath href="#logo"/>')
assert "active-content:mpath" in active_parser.sources, active_parser.sources

for navigation_href in (
    "docs/guide.html",
    "../guide.html#install",
    "/docs/guide.html",
    "https://docs.example.invalid/guide",
    "mailto:docs@example.invalid",
    "tel:+123456",
    "sms:+123456",
    "ftp://downloads.example.invalid/guide.pdf",
    "geo:0,0",
):
    navigation_value = html.escape(
        f'<a href="{navigation_href}">Docs</a>',
        quote=True,
    )
    navigation_drawio = safe_drawio.replace(
        'id="target" value="Target"',
        f'id="target" value="{navigation_value}"',
    )
    navigation_metadata = module["drawio_metadata"](
        root / "navigation.drawio",
        navigation_drawio.encode("utf-8"),
    )
    assert navigation_metadata["valid"], navigation_metadata
    assert navigation_metadata["external_references"] == 0, navigation_metadata
    assert navigation_metadata["unsupported_images"] == 0, navigation_metadata
    assert navigation_metadata["self_contained_svg"], navigation_metadata

resource_parser = module["DrawioImageSourceParser"]()
resource_parser.feed(
    '<a href="docs/guide.html">Docs</a>'
    '<svg><image href="https://cdn.example.invalid/image.svg"/>'
    '<use href="https://cdn.example.invalid/sprite.svg#mark"/></svg>'
)
assert "docs/guide.html" not in resource_parser.sources, resource_parser.sources
assert "https://cdn.example.invalid/image.svg" in resource_parser.sources, resource_parser.sources
assert "https://cdn.example.invalid/sprite.svg#mark" in resource_parser.sources, resource_parser.sources

unsafe_navigation_parser = module["DrawioImageSourceParser"]()
unsafe_navigation_parser.feed('<a href="javascript:alert(1)">Unsafe</a>')
assert "javascript:alert(1)" in unsafe_navigation_parser.sources, unsafe_navigation_parser.sources

def html_resource_drawio(markup):
    escaped_markup = html.escape(markup, quote=True)
    return safe_drawio.replace(
        'id="target" value="Target"',
        f'id="target" value="{escaped_markup}"',
    )

missing_html_resources = (
    "<img>",
    '<img src="" srcset="">',
    "<image>",
    '<image href="" xlink:href="">',
    "<source>",
    '<source src="" srcset="">',
)
fallback_html_resources = (
    f'<img src="" srcset="{embedded_markerless_uri} 1x">',
    f'<image href="" xlink:href="{embedded_markerless_uri}">',
    f'<source src="" srcset="{embedded_markerless_uri} 1x">',
)
for parser_name, parser_type in (
    ("rollout", module["DrawioImageSourceParser"]),
    ("public", public_validator["ImageSourceParser"]),
):
    for markup in missing_html_resources:
        parser = parser_type()
        parser.feed(markup)
        parser.close()
        assert any(
            source.startswith("missing-image-source:") for source in parser.sources
        ), (parser_name, markup, parser.sources)
    for markup in fallback_html_resources:
        parser = parser_type()
        parser.feed(markup)
        parser.close()
        assert not any(
            source.startswith("missing-image-source:") for source in parser.sources
        ), (parser_name, markup, parser.sources)
        assert embedded_markerless_uri in parser.sources, (parser_name, markup, parser.sources)

for markup in missing_html_resources:
    missing_html_metadata = module["drawio_metadata"](
        root / "missing-html-resource.drawio",
        html_resource_drawio(markup).encode("utf-8"),
    )
    assert missing_html_metadata["valid"], missing_html_metadata
    assert missing_html_metadata["unsupported_images"] == 1, missing_html_metadata
    assert not missing_html_metadata["self_contained_svg"], missing_html_metadata

for markup in fallback_html_resources:
    fallback_html_metadata = module["drawio_metadata"](
        root / "fallback-html-resource.drawio",
        html_resource_drawio(markup).encode("utf-8"),
    )
    assert fallback_html_metadata["valid"], fallback_html_metadata
    assert fallback_html_metadata["unsupported_images"] == 0, fallback_html_metadata
    assert fallback_html_metadata["self_contained_svg"], fallback_html_metadata

escaped_css_url = "u" + chr(92) + "72l(https://cdn.example.invalid/escaped.svg)"
unsafe_css_cases = (
    f'<span style="background:{escaped_css_url}">Escaped</span>',
    '<span style="@import url(https://cdn.example.invalid/import.css);">Import</span>',
    f'<style>.mark{{background:{escaped_css_url}}}</style><span class="mark">Escaped</span>',
    '<style>@import "https://cdn.example.invalid/import.css";.mark{background:url(https://cdn.example.invalid/visible.svg)}</style><span class="mark">Import</span>',
)
image_set_css_cases = (
    '<span style="background-image:image-set(&quot;https://cdn.example.invalid/one.png&quot; 1x, &quot;https://cdn.example.invalid/two.png&quot; 2x)">Image set</span>',
    '<style>.mark{background-image:-webkit-image-set("https://cdn.example.invalid/one.png" 1x)}</style><span class="mark">Image set</span>',
)
for parser_name, parser_type in (
    ("rollout", module["DrawioImageSourceParser"]),
    ("public", public_validator["ImageSourceParser"]),
):
    for markup in unsafe_css_cases:
        parser = parser_type()
        parser.feed(markup)
        parser.close()
        assert any(source.startswith("unsafe-css:") for source in parser.sources), (
            parser_name,
            markup,
            parser.sources,
        )
    mixed_parser = parser_type()
    mixed_parser.feed(unsafe_css_cases[-1])
    mixed_parser.close()
    assert "https://cdn.example.invalid/visible.svg" in mixed_parser.sources, (
        parser_name,
        mixed_parser.sources,
    )
    for markup in image_set_css_cases:
        parser = parser_type()
        parser.feed(markup)
        parser.close()
        assert "unsupported-css:image-set" in parser.sources, (
            parser_name,
            markup,
            parser.sources,
        )

for markup in unsafe_css_cases + image_set_css_cases:
    unsafe_css_metadata = module["drawio_metadata"](
        root / "unsafe-css.drawio",
        html_resource_drawio(markup).encode("utf-8"),
    )
    assert unsafe_css_metadata["valid"], unsafe_css_metadata
    assert unsafe_css_metadata["unsupported_images"] >= 1, unsafe_css_metadata
    assert not unsafe_css_metadata["self_contained_svg"], unsafe_css_metadata

for raw_url, normalized_url in (
    (chr(0) + " " + chr(9) + "java" + chr(10) + "script:alert(1)" + chr(13) + chr(31), "javascript:alert(1)"),
    ("java" + chr(9) + "script:alert(1)", "javascript:alert(1)"),
    ("vb" + chr(13) + "script:msgbox(1)", "vbscript:msgbox(1)"),
    ("data:" + chr(10) + "text/html,unsafe", "data:text/html,unsafe"),
):
    assert module["normalize_url_for_scheme"](raw_url) == normalized_url
    assert public_validator["normalize_url_for_scheme"](raw_url) == normalized_url
    for parser_name, parser_type in (
        ("rollout", module["DrawioImageSourceParser"]),
        ("public", public_validator["ImageSourceParser"]),
    ):
        parser = parser_type()
        parser.feed(f'<a href="{raw_url}">Unsafe</a>')
        parser.close()
        assert parser.sources, (parser_name, raw_url, parser.sources)

for unsafe_name, unsafe_href in (
    ("javascript-lf", "java&#10;script:alert(1)"),
    ("javascript-tab", "java&#9;script:alert(1)"),
    ("vbscript-cr", "vb&#13;script:msgbox(1)"),
    ("data-html-lf", "data:&#10;text/html,unsafe"),
    ("trimmed-c0", " &#9;javascript:alert(1)&#13; "),
):
    unsafe_navigation_value = (
        f'&lt;a href=&quot;{unsafe_href}&quot;&gt;Unsafe&lt;/a&gt;'
    )
    unsafe_navigation_drawio = safe_drawio.replace(
        'id="target" value="Target"',
        f'id="target" value="{unsafe_navigation_value}"',
    )
    unsafe_navigation_metadata = module["drawio_metadata"](
        root / f"unsafe-navigation-{unsafe_name}.drawio",
        unsafe_navigation_drawio.encode("utf-8"),
    )
    assert unsafe_navigation_metadata["valid"], unsafe_navigation_metadata
    assert unsafe_navigation_metadata["unsupported_images"] == 1, unsafe_navigation_metadata
    assert not unsafe_navigation_metadata["self_contained_svg"], unsafe_navigation_metadata

for profile_visibility_name, profile_visibility_source in (
    (
        "hidden-profile-cell",
        safe_drawio.replace(
            '<mxCell id="profile-operator-grid"',
            '<mxCell id="profile-operator-grid" visible="0"',
        ),
    ),
    (
        "hidden-profile-layer",
        safe_drawio.replace(
            '<mxCell id="1" parent="0"/>',
            '<mxCell id="1" parent="0" visible="0"/>',
        ),
    ),
    (
        "zero-size-profile-cell",
        safe_drawio.replace(
            '<mxGeometry x="400" y="160" width="120" height="60" as="geometry"/>',
            '<mxGeometry x="400" y="160" width="0" height="0" as="geometry"/>',
        ),
    ),
):
    profile_visibility_metadata = module["drawio_metadata"](
        root / f"{profile_visibility_name}.drawio",
        profile_visibility_source.encode("utf-8"),
    )
    assert profile_visibility_metadata["valid"], profile_visibility_metadata
    assert not profile_visibility_metadata["profile_style_sha256s"], profile_visibility_metadata
    assert not profile_visibility_metadata["page_graphs"][0]["profile_style_sha256s"], profile_visibility_metadata

terminal_image_style = safe_drawio.replace(
    f'image={embedded_style_uri};aspect=fixed;dataRole=component;',
    f'aspect=fixed;dataRole=component;image={embedded_style_uri};',
)
terminal_image_metadata = module["drawio_metadata"](
    root / "terminal-image-style.drawio",
    terminal_image_style.encode("utf-8"),
)
assert terminal_image_metadata["valid"] and terminal_image_metadata["self_contained_svg"], terminal_image_metadata

wrapped_cell = f'''        <object id="logo" label="Northstar" link="https://docs.example.invalid/product"><mxCell style="shape=image;image={embedded_style_uri};aspect=fixed;dataRole=component;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="64" height="64" as="geometry"/>
        </mxCell></object>'''
plain_logo_cell = f'''        <mxCell id="logo" value="Northstar" link="https://docs.example.invalid/product" style="shape=image;image={embedded_style_uri};aspect=fixed;dataRole=component;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="64" height="64" as="geometry"/>
        </mxCell>'''
wrapped_drawio = safe_drawio.replace(plain_logo_cell, wrapped_cell)
assert wrapped_drawio != safe_drawio
wrapped_metadata = module["drawio_metadata"](
    root / "wrapped.drawio",
    wrapped_drawio.encode("utf-8"),
)
assert wrapped_metadata["valid"] and wrapped_metadata["self_contained_svg"], wrapped_metadata
assert hashlib.sha256(b"logo").hexdigest() in wrapped_metadata["cell_id_sha256s"], wrapped_metadata
wrapped_remote_metadata = module["drawio_metadata"](
    root / "wrapped-remote.drawio",
    wrapped_drawio.replace(embedded_style_uri, "https://example.invalid/logo.svg").encode("utf-8"),
)
assert wrapped_remote_metadata["valid"] and not wrapped_remote_metadata["self_contained_svg"], wrapped_remote_metadata
assert not module["drawio_metadata"](
    root / "wrapped-missing-geometry.drawio",
    wrapped_drawio.replace('<mxGeometry x="40" y="40" width="64" height="64" as="geometry"/>', "").encode("utf-8"),
)["valid"]
near_empty_drawio = b'''<mxfile><diagram name="Empty"><mxGraphModel><root>
  <mxCell id="0"/><mxCell id="1" parent="0"/>
</root></mxGraphModel></diagram></mxfile>'''
assert not module["drawio_metadata"](root / "near-empty.drawio", near_empty_drawio)["valid"]
assert not module["drawio_metadata"](
    root / "missing-vertex-geometry.drawio",
    safe_drawio.replace(
        '<mxGeometry x="40" y="160" width="120" height="60" as="geometry"/>',
        '',
        1,
    ).encode("utf-8"),
)["valid"]
assert not module["drawio_metadata"](
    root / "nonfinite-vertex.drawio",
    safe_drawio.replace('x="40" y="160"', 'x="NaN" y="160"', 1).encode("utf-8"),
)["valid"]
assert not module["drawio_metadata"](
    root / "missing-relative-edge.drawio",
    safe_drawio.replace(
        '<mxGeometry relative="1" as="geometry"/>',
        '<mxGeometry as="geometry"/>',
        1,
    ).encode("utf-8"),
)["valid"]
assert not module["drawio_metadata"](
    root / "nonvertex-endpoint.drawio",
    safe_drawio.replace('source="source"', 'source="1"', 1).encode("utf-8"),
)["valid"]
assert not module["drawio_metadata"](
    root / "missing-terminal.drawio",
    safe_drawio.replace(' target="target"', '', 1).encode("utf-8"),
)["valid"]
explicit_terminals = safe_drawio.replace(
    ' source="source" target="target"',
    '',
    1,
).replace(
    '<mxGeometry relative="1" as="geometry"/>',
    '<mxGeometry relative="1" as="geometry"><mxPoint x="160" y="190" as="sourcePoint"/><mxPoint x="240" y="190" as="targetPoint"/></mxGeometry>',
    1,
)
assert module["drawio_metadata"](
    root / "explicit-terminals.drawio",
    explicit_terminals.encode("utf-8"),
)["valid"]
assert not module["drawio_metadata"](
    root / "nonfinite-terminal.drawio",
    explicit_terminals.replace('x="160"', 'x="Infinity"', 1).encode("utf-8"),
)["valid"]
assert not module["drawio_metadata"](
    root / "missing-parent.drawio",
    safe_drawio.replace(
        'id="source" value="Source" style="shape=mxgraph.aws4.compute;" vertex="1" parent="1"',
        'id="source" value="Source" style="shape=mxgraph.aws4.compute;" vertex="1" parent="missing"',
        1,
    ).encode("utf-8"),
)["valid"]
parent_cycle = safe_drawio.replace(
    'id="source" value="Source" style="shape=mxgraph.aws4.compute;" vertex="1" parent="1"',
    'id="source" value="Source" style="shape=mxgraph.aws4.compute;" vertex="1" parent="target"',
    1,
).replace(
    'id="target" value="Target" style="rounded=1;" vertex="1" parent="1"',
    'id="target" value="Target" style="rounded=1;" vertex="1" parent="source"',
    1,
)
assert not module["drawio_metadata"](
    root / "parent-cycle.drawio",
    parent_cycle.encode("utf-8"),
)["valid"]

compressed_metadata = module["drawio_metadata"](
    root / "compressed.drawio",
    compressed_drawio(embedded_uri).encode("utf-8"),
)
assert compressed_metadata["valid"] and not compressed_metadata["uncompressed"], compressed_metadata
assert compressed_metadata["self_contained_svg"], compressed_metadata
assert compressed_metadata["animation_on"] and not compressed_metadata["animation_off"], compressed_metadata
assert compressed_metadata["embedded_svg_sha256s"] == [hashlib.sha256(embedded_svg).hexdigest()]
encoded_malformed_percent = urllib.parse.quote(
    ET.tostring(ET.fromstring(safe_drawio).find("diagram/mxGraphModel"), encoding="unicode"),
    safe="",
).replace("Source", "%GG", 1)
compressor = zlib.compressobj(level=9, wbits=-15)
malformed_percent_payload = base64.b64encode(
    compressor.compress(encoded_malformed_percent.encode("utf-8")) + compressor.flush()
).decode("ascii")
malformed_percent_drawio = f'<mxfile><diagram name="Broken">{malformed_percent_payload}</diagram></mxfile>'
assert not module["drawio_metadata"](
    root / "malformed-percent.drawio",
    malformed_percent_drawio.encode("utf-8"),
)["valid"]
assert not module["drawio_metadata"](
    root / "garbage-compressed.drawio",
    b'<mxfile><diagram name="Broken">not-valid-base64!</diagram></mxfile>',
)["valid"]
for unsafe_inner_xml in (
    '<!DOCTYPE mxGraphModel [<!ENTITY x "boom">]><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>',
    '<mxGraphModel><?unsafe?><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>',
):
    unsafe_compressed = (
        '<mxfile><diagram name="Unsafe">'
        + compressed_payload(unsafe_inner_xml)
        + '</diagram></mxfile>'
    ).encode("utf-8")
    assert not module["drawio_metadata"](
        root / "unsafe-compressed.drawio",
        unsafe_compressed,
    )["valid"]
original_inflated_drawio_limit = module["drawio_metadata"].__globals__["MAX_INFLATED_DRAWIO_BYTES"]
module["drawio_metadata"].__globals__["MAX_INFLATED_DRAWIO_BYTES"] = 64
assert not module["drawio_metadata"](
    root / "inflated-limit.drawio",
    compressed_drawio(embedded_uri).encode("utf-8"),
)["valid"]
module["drawio_metadata"].__globals__["MAX_INFLATED_DRAWIO_BYTES"] = original_inflated_drawio_limit

static_animation = module["drawio_metadata"](
    root / "static-animation.drawio",
    drawio(embedded_style_uri, role="ownership").encode("utf-8"),
)
assert static_animation["valid"] and static_animation["animated_static_edges"] == 1
assert not static_animation["animation_on"] and not static_animation["animation_off"]
assert hashlib.sha256(b"source\0target").hexdigest() in static_animation["directed_edge_sha256s"]
no_arrow_animation = module["drawio_metadata"](
    root / "no-arrow-animation.drawio",
    drawio(embedded_style_uri).replace("endArrow=block;", "endArrow=none;startArrow=none;").encode("utf-8"),
)
assert no_arrow_animation["valid"] and not no_arrow_animation["animation_on"], no_arrow_animation

bom_metadata = module["drawio_metadata"](
    root / "bom.drawio",
    b'\xef\xbb\xbf<?xml version="1.0" encoding="UTF-8"?>' + drawio(embedded_style_uri).encode("utf-8"),
)
assert bom_metadata["valid"], bom_metadata

invalid_animation = module["drawio_metadata"](
    root / "invalid-animation.drawio",
    drawio(embedded_style_uri, animation_suffix=";flowAnimationUnknown=1").encode("utf-8"),
)
assert not invalid_animation["valid"], invalid_animation
malformed_image = module["drawio_metadata"](
    root / "malformed-image.drawio",
    drawio("data:image/svg+xml,%3Csvg%2F%3E").encode("utf-8"),
)
assert not malformed_image["valid"], malformed_image
truncated_image = module["drawio_metadata"](
    root / "truncated-image-data-uri.drawio",
    drawio("data:image/svg+xml;base64,").encode("utf-8"),
)
assert not truncated_image["valid"], truncated_image
malformed_percent_image = module["drawio_metadata"](
    root / "malformed-percent-image.drawio",
    drawio("data:image/svg+xml,%GG").encode("utf-8"),
)
assert not malformed_percent_image["valid"], malformed_percent_image
original_drawio_element_limit = module["drawio_metadata"].__globals__["MAX_DRAWIO_ELEMENTS"]
module["drawio_metadata"].__globals__["MAX_DRAWIO_ELEMENTS"] = 4
assert not module["drawio_metadata"](
    root / "too-many-drawio-elements.drawio",
    drawio(embedded_style_uri).encode("utf-8"),
)["valid"]
module["drawio_metadata"].__globals__["MAX_DRAWIO_ELEMENTS"] = original_drawio_element_limit

compressed_source = ET.fromstring(safe_drawio)
compressed_model = ET.tostring(compressed_source.find("diagram/mxGraphModel"), encoding="unicode")
compressed_model_payload = compressed_payload(compressed_model)
two_compressed_pages = (
    '<mxfile><diagram name="One">'
    + compressed_model_payload
    + '</diagram><diagram name="Two">'
    + compressed_model_payload
    + '</diagram></mxfile>'
)
outer_elements = len(list(ET.fromstring(two_compressed_pages).iter()))
model_elements = len(list(ET.fromstring(compressed_model).iter()))
module["drawio_metadata"].__globals__["MAX_DRAWIO_ELEMENTS"] = outer_elements + model_elements
assert not module["drawio_metadata"](
    root / "aggregate-element-limit.drawio",
    two_compressed_pages.encode("utf-8"),
)["valid"]
module["drawio_metadata"].__globals__["MAX_DRAWIO_ELEMENTS"] = original_drawio_element_limit

public_source = root / "public-validator.drawio"
public_source.write_text(safe_drawio, encoding="utf-8")
assert len(public_validator["parse_models"](public_source)) == 1
public_globals = public_validator["parse_models"].__globals__
for limit_name, low_limit in (
    ("MAX_DRAWIO_SOURCE_BYTES", 64),
    ("MAX_DRAWIO_ELEMENTS", 4),
    ("MAX_DRAWIO_DEPTH", 2),
):
    original_limit = public_globals[limit_name]
    public_globals[limit_name] = low_limit
    try:
        public_validator["parse_models"](public_source)
    except ValueError:
        pass
    else:
        raise AssertionError(f"public validator did not enforce {limit_name}")
    finally:
        public_globals[limit_name] = original_limit

public_malformed_percent = root / "public-malformed-percent.drawio"
public_malformed_percent.write_text(malformed_percent_drawio, encoding="utf-8")
try:
    public_validator["parse_models"](public_malformed_percent)
except ValueError:
    pass
else:
    raise AssertionError("public validator accepted malformed compressed percent encoding")

for public_name, public_xml, expected_fragment in (
    (
        "public-nonfinite-geometry.drawio",
        safe_drawio.replace('x="40" y="160"', 'x="NaN" y="160"', 1),
        "mxGeometry x must be finite",
    ),
    (
        "public-nonfinite-point.drawio",
        explicit_terminals.replace('x="160"', 'x="Infinity"', 1),
        "mxPoint x must be finite",
    ),
):
    public_path = root / public_name
    public_path.write_text(public_xml, encoding="utf-8")
    page_name, model = public_validator["parse_models"](public_path)[0]
    public_report = public_validator["validate_model"](
        page_name,
        model,
        "generic",
        None,
        "preserve",
        False,
    )
    assert any(expected_fragment in error for error in public_report["errors"]), public_report

public_two_pages = root / "public-two-compressed.drawio"
public_two_pages.write_text(two_compressed_pages, encoding="utf-8")
encoded_model_bytes = len(urllib.parse.quote(compressed_model, safe="").encode("utf-8"))
original_public_inflated_limit = public_globals["MAX_INFLATED_DIAGRAM_BYTES"]
public_globals["MAX_INFLATED_DIAGRAM_BYTES"] = encoded_model_bytes * 2 - 1
try:
    public_validator["parse_models"](public_two_pages)
except ValueError:
    pass
else:
    raise AssertionError("public validator did not enforce aggregate inflated bytes")
finally:
    public_globals["MAX_INFLATED_DIAGRAM_BYTES"] = original_public_inflated_limit

outer_public_elements = len(list(ET.fromstring(two_compressed_pages).iter()))
decoded_public_elements = len(list(ET.fromstring(compressed_model).iter()))
original_public_element_limit = public_globals["MAX_DRAWIO_ELEMENTS"]
public_globals["MAX_DRAWIO_ELEMENTS"] = outer_public_elements + decoded_public_elements
try:
    public_validator["parse_models"](public_two_pages)
except ValueError:
    pass
else:
    raise AssertionError("public validator did not enforce aggregate decoded elements")
finally:
    public_globals["MAX_DRAWIO_ELEMENTS"] = original_public_element_limit

old_workspace_limit = module["collect_artifacts"].__globals__["MAX_WORKSPACE_ENTRIES"]
module["collect_artifacts"].__globals__["MAX_WORKSPACE_ENTRIES"] = 2
assert len(module["collect_artifacts"](drawio_workspace)) == 2
module["collect_artifacts"].__globals__["MAX_WORKSPACE_ENTRIES"] = old_workspace_limit

drawio_quota = root / "drawio-quota"
drawio_quota.mkdir()
(drawio_quota / "large.drawio").write_text("x" * 64, encoding="utf-8")
module["collect_artifacts"].__globals__["MAX_ARTIFACT_TOTAL_BYTES"] = 32
try:
    module["collect_artifacts"](drawio_quota)
except module["ArtifactPolicyError"]:
    pass
else:
    raise AssertionError("draw.io artifacts did not use the aggregate byte quota")

quota = root / "quota"
quota.mkdir()
(quota / "one.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"><text>one</text></svg>', encoding="utf-8")
(quota / "two.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"><text>two</text></svg>', encoding="utf-8")
module["collect_artifacts"].__globals__["MAX_ARTIFACT_TOTAL_BYTES"] = 32
try:
    module["collect_artifacts"](quota)
except module["ArtifactPolicyError"]:
    pass
else:
    raise AssertionError("artifact total-byte quota was not enforced")

count = root / "count"
count.mkdir()
module["collect_artifacts"].__globals__["MAX_ARTIFACT_TOTAL_BYTES"] = 64 * 1024 * 1024
for index in range(module["MAX_ARTIFACT_COUNT"] + 1):
    (count / f"{index:02d}.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"><text>x</text></svg>', encoding="utf-8")
try:
    module["collect_artifacts"](count)
except module["ArtifactPolicyError"]:
    pass
else:
    raise AssertionError("artifact count quota was not enforced")

snapshot_workspace = root / "snapshot-workspace"
snapshot_workspace.mkdir()
snapshot_path = snapshot_workspace / "result.svg"
snapshot_bytes = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><text>Original</text></svg>'
replacement_bytes = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><text>Changed!</text></svg>'
snapshot_path.write_bytes(snapshot_bytes)
original_svg_metadata = module["collect_artifacts"].__globals__["svg_metadata"]

def mutate_after_snapshot(path, data):
    assert data == snapshot_bytes
    path.write_bytes(replacement_bytes)
    return original_svg_metadata(path, data)

module["collect_artifacts"].__globals__["svg_metadata"] = mutate_after_snapshot
snapshot_artifact = module["collect_artifacts"](snapshot_workspace)[0]
module["collect_artifacts"].__globals__["svg_metadata"] = original_svg_metadata
assert snapshot_artifact["sha256"] == hashlib.sha256(snapshot_bytes).hexdigest(), snapshot_artifact
assert snapshot_artifact["visible_text"] == "Original", snapshot_artifact

changing_workspace = root / "changing-workspace"
changing_workspace.mkdir()
changing_path = changing_workspace / "result.svg"
changing_path.write_bytes(snapshot_bytes)
module_os = module["read_artifact_snapshot"].__globals__["os"]
original_read = module_os.read
changed = False

def change_during_read(descriptor, size):
    global changed
    data = original_read(descriptor, size)
    if data and not changed:
        changed = True
        changing_path.write_bytes(replacement_bytes)
    return data

module_os.read = change_during_read
try:
    module["collect_artifacts"](changing_workspace)
except module["ArtifactPolicyError"]:
    pass
else:
    raise AssertionError("artifact mutation during the descriptor read was not detected")
finally:
    module_os.read = original_read

outside_dir = root / "outside-dir"
outside_dir.mkdir()
(outside_dir / "outside.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"><text>outside</text></svg>', encoding="utf-8")
symlink_workspace = root / "symlink-workspace"
symlink_workspace.mkdir()
(symlink_workspace / "linked-dir").symlink_to(outside_dir, target_is_directory=True)
assert module["collect_artifacts"](symlink_workspace) == []

symlink_file_workspace = root / "symlink-file-workspace"
symlink_file_workspace.mkdir()
(symlink_file_workspace / "outside.svg").symlink_to(outside_dir / "outside.svg")
assert module["collect_artifacts"](symlink_file_workspace) == []
assert "O_NOFOLLOW" in module["read_artifact_snapshot"].__code__.co_names
assert "O_NONBLOCK" in module["read_artifact_snapshot"].__code__.co_names
if hasattr(os, "mkfifo"):
    fifo_workspace = root / "fifo-workspace"
    fifo_workspace.mkdir()
    os.mkfifo(fifo_workspace / "blocked.svg")
    try:
        module["collect_artifacts"](fifo_workspace)
    except module["ArtifactPolicyError"]:
        pass
    else:
        raise AssertionError("FIFO artifact did not fail closed")
