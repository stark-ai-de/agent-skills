import base64
import json
import math
import re
import sys
import urllib.parse
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path

MAX_BYTES = 16777216
MAX_ELEMENTS = 20000
MAX_DEPTH = 128
SVG_NAMESPACE = "http://www.w3.org/2000/svg"
XLINK_NAMESPACE = "http://www.w3.org/1999/xlink"
XML_NAMESPACE = "http://www.w3.org/XML/1998/namespace"
DRAWIO_SVG_DOCTYPE = b'<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">'
NON_RENDERING = {"defs", "metadata", "title", "desc", "style", "script", "clipPath", "mask", "pattern", "symbol"}
GRAPHICS = {"path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "image", "use", "text", "textPath", "tspan", "foreignObject"}
TEXT_CONTEXT = {"text", "textPath", "tspan", "foreignObject"}
PAINTED_TEXT = {"text", "textPath", "tspan"}
DATA_IMAGE_RE = re.compile(r"^data:image/(svg\+xml|png)(;base64)?,(.*)$", re.IGNORECASE | re.DOTALL)
CSS_URL_RE = re.compile(r'''url\(\s*(['"]?)(.*?)\1\s*\)''', re.IGNORECASE)
CSS_IMAGE_SET_RE = re.compile(r"(?<![-_A-Za-z0-9])(?:-webkit-)?image-set\s*\(", re.IGNORECASE)
PNG_BIT_DEPTHS = {0: {1, 2, 4, 8, 16}, 2: {8, 16}, 3: {1, 2, 4, 8}, 4: {8, 16}, 6: {8, 16}}
PNG_CHANNELS = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}
MAX_EMBEDDED_PNG_DIMENSION = 32768
MAX_EMBEDDED_PNG_DECODED_BYTES = 64 * 1024 * 1024
MAX_EMBEDDED_SVG_DEPTH = 4
MAX_EMBEDDED_SVG_TOTAL_BYTES = 8 * 1024 * 1024
MAX_CANVAS_DIMENSION = int(sys.argv[2])
ACTIVE_ELEMENTS = {
    "animate", "animatemotion", "animatetransform", "audio", "base", "button", "embed",
    "form", "handler", "iframe", "input", "listener", "link", "meta", "object", "script",
    "select", "set", "source", "textarea", "track", "video",
}

def local_name(tag):
    return str(tag).rsplit("}", 1)[-1].split(":")[-1]

def namespace(tag):
    literal = str(tag)
    if literal.startswith("{") and "}" in literal:
        return literal[1:].split("}", 1)[0]
    return ""

def decoded_data_image(source):
    match = DATA_IMAGE_RE.fullmatch(str(source).strip())
    if not match or not match.group(3):
        return None
    media_type = match.group(1).lower()
    payload = match.group(3)
    if not match.group(2) and re.search(r"%(?![0-9A-Fa-f]{2})", payload):
        return None
    try:
        if match.group(2):
            raw = base64.b64decode(payload, validate=True)
        elif re.search(r"%[0-9A-Fa-f]{2}", payload):
            raw = urllib.parse.unquote_to_bytes(payload)
        elif media_type == "svg+xml" and payload.lstrip().startswith("<"):
            raw = payload.encode("utf-8")
        else:
            raw = base64.b64decode(payload, validate=True)
    except (ValueError, base64.binascii.Error):
        return None
    return (media_type, raw) if raw and len(raw) <= 2 * 1024 * 1024 else None

def positive_svg_length(value):
    match = re.fullmatch(r"\s*\+?(\d+(?:\.\d*)?|\.\d+)(?:[A-Za-z%]+)?\s*", str(value or ""))
    return bool(match and float(match.group(1)) > 0)

def canvas_dimension(value):
    match = re.fullmatch(r"\s*\+?(\d+(?:\.\d*)?|\.\d+)(?:px)?\s*", str(value or ""), re.IGNORECASE)
    if not match:
        return 0
    number = float(match.group(1))
    if not math.isfinite(number) or number <= 0:
        return 0
    dimension = math.ceil(number)
    return dimension if dimension <= MAX_CANVAS_DIMENSION else 0

def embedded_svg_has_bounds(root):
    view_box = root.attrib.get("viewBox") or root.attrib.get("viewbox")
    if view_box:
        try:
            values = [float(value) for value in re.split(r"[\s,]+", view_box.strip()) if value]
        except ValueError:
            values = []
        if len(values) == 4 and values[2] > 0 and values[3] > 0:
            return True
    return positive_svg_length(root.attrib.get("width")) and positive_svg_length(root.attrib.get("height"))

def external_css_references(text, reject_escapes=False):
    literal = str(text or "")
    count = 1 if (
        re.search(r"@import\b", literal, re.IGNORECASE)
        or CSS_IMAGE_SET_RE.search(literal)
        or (reject_escapes and chr(92) in literal)
    ) else 0
    for match in CSS_URL_RE.finditer(literal):
        reference = match.group(2).strip()
        if reference and not reference.startswith("#") and not reference.lower().startswith("data:"):
            count += 1
    return count

def local_fragment_exists(reference, identifiers):
    literal = str(reference or "").strip()
    if not literal.startswith("#"):
        return False
    try:
        fragment = urllib.parse.unquote(literal[1:])
    except (UnicodeDecodeError, ValueError):
        return False
    return bool(fragment and fragment in identifiers)

def missing_local_css_references(text, identifiers):
    return sum(
        1
        for match in CSS_URL_RE.finditer(str(text or ""))
        if match.group(2).strip().startswith("#")
        and not local_fragment_exists(match.group(2).strip(), identifiers)
    )

def embedded_css_images_are_safe(text, depth, context):
    for match in CSS_URL_RE.finditer(str(text or "")):
        reference = match.group(2).strip()
        if reference.lower().startswith("data:"):
            if not reference.lower().startswith("data:image/") or not valid_embedded_image_source(reference, depth + 1, context):
                return False
    return True

def embedded_svg_is_safe(raw, depth=0, context=None):
    if depth > MAX_EMBEDDED_SVG_DEPTH:
        return False
    inspection = context if context is not None else {"bytes": 0}
    inspection["bytes"] += len(raw)
    if inspection["bytes"] > MAX_EMBEDDED_SVG_TOTAL_BYTES:
        return False
    lowered = raw.lower()
    without_xml_declaration = re.sub(br"^\s*<\?xml\s+[^?]*\?>", b"", lowered, count=1)
    if b"\x00" in raw or b"<!doctype" in lowered or b"<!entity" in lowered or b"<?" in without_xml_declaration:
        return False
    try:
        embedded_root = ET.fromstring(raw)
    except (ET.ParseError, UnicodeDecodeError):
        return False
    if local_name(embedded_root.tag).lower() != "svg" or namespace(embedded_root.tag) not in {"", SVG_NAMESPACE} or not embedded_svg_has_bounds(embedded_root):
        return False
    if not stylesheets_supported(embedded_root):
        return False
    embedded_ids = {
        str(embedded.attrib.get("id"))
        for embedded in embedded_root.iter()
        if embedded.attrib.get("id")
    }
    for embedded in embedded_root.iter():
        name = local_name(embedded.tag).lower()
        if name in ACTIVE_ELEMENTS or name in {"discard", "foreignobject"}:
            return False
        if name == "style":
            css = "".join(embedded.itertext())
            if (
                external_css_references(css, True)
                or missing_local_css_references(css, embedded_ids)
                or not embedded_css_images_are_safe(css, depth, inspection)
            ):
                return False
        for raw_name, raw_value in embedded.attrib.items():
            key = local_name(raw_name).lower()
            value = str(raw_value).strip()
            if raw_name == f"{{{XML_NAMESPACE}}}base" or str(raw_name).lower() == "xml:base":
                return False
            if key.startswith("on") or external_css_references(value, True) or missing_local_css_references(value, embedded_ids):
                return False
            if key == "srcset":
                return False
            if key in {"href", "src"} and value:
                if value.startswith("#"):
                    if not local_fragment_exists(value, embedded_ids):
                        return False
                elif name in {"image", "feimage", "img"} and value.lower().startswith(
                    "data:image/"
                ):
                    if not valid_embedded_image_source(value, depth + 1, inspection):
                        return False
                else:
                    return False
            if key in {"background", "poster"} and value:
                if value.startswith("#"):
                    if not local_fragment_exists(value, embedded_ids):
                        return False
                elif not value.lower().startswith("data:image/") or not valid_embedded_image_source(value, depth + 1, inspection):
                    return False
            if not embedded_css_images_are_safe(value, depth, inspection):
                return False
    return embedded_svg_has_renderable_graphic(embedded_root)

def valid_embedded_image_source(source, depth=0, context=None):
    decoded = decoded_data_image(source)
    if not decoded:
        return None
    media_type, raw = decoded
    if media_type == "svg+xml":
        return media_type if embedded_svg_is_safe(raw, depth, context) else None
    return media_type if embedded_png_is_valid(raw) else None

def css_declarations(value):
    literal = str(value or "")
    if chr(92) in literal:
        return None
    declarations = []
    start = 0
    quote = None
    parentheses = 0
    for index, character in enumerate(literal):
        if quote:
            if character == quote:
                quote = None
            continue
        if character in {'"', "'"}:
            quote = character
        elif character == "(":
            parentheses += 1
        elif character == ")":
            if parentheses == 0:
                return None
            parentheses -= 1
        elif character == ";" and parentheses == 0:
            declarations.append(literal[start:index])
            start = index + 1
    if quote or parentheses:
        return None
    declarations.append(literal[start:])
    return declarations

def style_map(value):
    result = {}
    declarations = css_declarations(value)
    if declarations is None:
        return result
    for token in declarations:
        match = re.match(r"^\s*([_A-Za-z-][_A-Za-z0-9-]*)\s*:(.*)$", token, re.DOTALL)
        if match:
            result[match.group(1).lower()] = match.group(2).strip().lower()
    return result

def stylesheet_has_only_keyframes(css):
    literal = str(css or "")
    if not literal.strip():
        return True
    if chr(92) in literal or "/*" in literal or "*/" in literal:
        return False
    position = 0
    start_re = re.compile(r"@(?:-webkit-)?keyframes\s+[_A-Za-z][_A-Za-z0-9-]*\s*\{", re.IGNORECASE)
    while position < len(literal):
        while position < len(literal) and literal[position].isspace():
            position += 1
        if position == len(literal):
            return True
        match = start_re.match(literal, position)
        if match is None:
            return False
        depth = 1
        quote = None
        position = match.end()
        while position < len(literal) and depth:
            character = literal[position]
            if quote:
                if character == quote:
                    quote = None
            elif character in {'"', "'"}:
                quote = character
            elif character == "{":
                depth += 1
            elif character == "}":
                depth -= 1
            position += 1
        if depth or quote:
            return False
    return True

def stylesheets_supported(root):
    return all(
        stylesheet_has_only_keyframes("".join(element.itertext()))
        for element in root.iter()
        if local_name(element.tag).lower() == "style"
    )

def flow_keyframe_offsets(root):
    offsets = {}
    for element in root.iter():
        if local_name(element.tag).lower() != "style":
            continue
        css = "".join(element.itertext())
        for match in re.finditer(r"@keyframes\s+([_A-Za-z][_A-Za-z0-9-]*)\s*\{", css, re.IGNORECASE):
            start = match.end() - 1
            depth = 0
            end = None
            for index in range(start, len(css)):
                if css[index] == "{":
                    depth += 1
                elif css[index] == "}":
                    depth -= 1
                    if depth == 0:
                        end = index
                        break
            if end is None:
                continue
            body = css[start + 1:end]
            values = set()
            has_from = has_to = False
            for rule in re.finditer(r"([^{}]+)\{([^{}]*)\}", body):
                declaration = re.search(
                    r"stroke-dashoffset\s*:\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:px)?(?:\s*[;}])",
                    rule.group(2),
                    re.IGNORECASE,
                )
                if declaration is None or not math.isfinite(float(declaration.group(1))):
                    continue
                values.add(float(declaration.group(1)))
                selectors = {selector.strip().lower() for selector in rule.group(1).split(",")}
                has_from = has_from or bool(selectors & {"from", "0%", "0.0%"})
                has_to = has_to or bool(selectors & {"to", "100%", "100.0%"})
            if values:
                offsets[match.group(1).lower()] = {
                    "values": values,
                    "has_from": has_from,
                    "has_to": has_to,
                }
    return offsets

def has_flow_animation(root):
    keyframes = flow_keyframe_offsets(root)
    if not keyframes:
        return False

    def visit(element, inherited_paint=None, inherited_hidden=False):
        paint = paint_state(element, inherited_paint)
        hidden = element_hidden(element, inherited_hidden)
        properties = {
            local_name(name).lower(): str(value).strip().lower()
            for name, value in element.attrib.items()
        }
        properties.update(style_map(element.attrib.get("style")))
        animation = properties.get("animation", "")
        animation_tokens = set(re.split(r"\s+", animation))
        animation_name = next((name for name in keyframes if name in animation_tokens), None)
        times = [
            float(value) * (0.001 if unit.lower() == "ms" else 1)
            for value, unit in re.findall(r"(?<![-\w.])(\d+(?:\.\d+)?)(ms|s)(?![-\w])", animation, re.IGNORECASE)
        ]
        dash_array = properties.get("stroke-dasharray", "")
        dash_offset = properties.get("stroke-dashoffset", "")
        inline_offsets = {
            float(value)
            for value in re.findall(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)", dash_offset)
            if math.isfinite(float(value))
        } or {0.0}
        keyframe = keyframes.get(animation_name, {})
        keyframe_offsets = keyframe.get("values", set())
        motion = len(keyframe_offsets) > 1 or (
            not (keyframe.get("has_from") and keyframe.get("has_to"))
            and len(inline_offsets | keyframe_offsets) > 1
        )
        stroke = paint.get("color") if paint.get("stroke") == "currentcolor" else paint.get("stroke")
        animated = (
            local_name(element.tag).lower() in {"path", "line", "polyline"}
            and animation_name
            and "running" in animation_tokens
            and "infinite" in animation_tokens
            and times
            and times[0] > 0
            and any(float(value) > 0 for value in re.findall(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)", dash_array))
            and motion
            and not hidden
            and not transparent_color(stroke)
            and not zero_opacity(paint.get("stroke-opacity", "1"))
            and not zero_or_unknown_length(paint.get("stroke-width", "1"))
        )
        return animated or any(visit(child, paint, hidden) for child in element)

    return visit(root)

def attribute_value(element, key):
    for name, value in element.attrib.items():
        if local_name(name).lower() == key:
            return str(value).strip().lower()
    return ""

def paint_state(element, inherited=None):
    result = dict(inherited or {
        "color": "black",
        "fill": "black",
        "font-size": "16",
        "stroke": "none",
        "stroke-linecap": "butt",
        "stroke-width": "1",
        "fill-opacity": "1",
        "stroke-opacity": "1",
    })
    styles = style_map(element.attrib.get("style"))
    for key in ("color", "fill", "font-size", "stroke", "stroke-linecap", "stroke-width", "fill-opacity", "stroke-opacity"):
        value = styles.get(key) or attribute_value(element, key)
        if value and value != "inherit" and not (key == "color" and value == "currentcolor"):
            result[key] = value
    return result

def zero_opacity(value):
    literal = str(value or "").strip().lower()
    if not literal:
        return False
    try:
        return float(literal.rstrip("%")) <= 0
    except ValueError:
        return True

def transparent_color(value):
    compact = re.sub(r"\s+", "", str(value or "")).lower()
    if compact in {"none", "transparent"}:
        return True
    alpha = re.fullmatch(r"(?:rgba|hsla)\(.*,([^,\)]*)\)", compact) or re.fullmatch(r"(?:rgba?|hsla?)\(.*\/([^\)]*)\)", compact)
    if alpha:
        return zero_opacity(alpha.group(1))
    if re.fullmatch(r"#[0-9a-f]{4}", compact):
        return compact[-1] == "0"
    if re.fullmatch(r"#[0-9a-f]{8}", compact):
        return compact[-2:] == "00"
    return compact.startswith("url(")

def zero_or_unknown_font_size(value):
    literal = str(value or "").strip().lower()
    match = re.fullmatch(r"([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:[a-z%]+)?", literal)
    if not match:
        return True
    try:
        return float(match.group(1)) <= 0
    except ValueError:
        return True

def zero_or_unknown_length(value):
    literal = str(value or "").strip().lower()
    match = re.fullmatch(r"([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:[a-z%]+)?", literal)
    if not match:
        return True
    try:
        return float(match.group(1)) <= 0
    except ValueError:
        return True

def text_paint_hidden(paint):
    inherited_color = paint.get("color", "black")
    fill = paint.get("fill", "black")
    stroke = paint.get("stroke", "none")
    if fill == "currentcolor":
        fill = inherited_color
    if stroke == "currentcolor":
        stroke = inherited_color
    fill_visible = not transparent_color(fill) and not zero_opacity(paint.get("fill-opacity", "1"))
    stroke_visible = (
        not transparent_color(stroke)
        and not zero_opacity(paint.get("stroke-opacity", "1"))
        and not zero_or_unknown_length(paint.get("stroke-width", "1"))
    )
    return zero_or_unknown_font_size(paint.get("font-size", "16")) or not (fill_visible or stroke_visible)

def element_hidden(element, inherited):
    if inherited:
        return True
    styles = style_map(element.attrib.get("style"))
    display = str(element.attrib.get("display") or styles.get("display") or "").strip().lower()
    visibility = str(element.attrib.get("visibility") or styles.get("visibility") or "").strip().lower()
    opacity = str(element.attrib.get("opacity") or styles.get("opacity") or "").strip().lower()
    effect_hidden = any(
        str(element.attrib.get(key) or styles.get(key) or "").strip().lower() not in {"", "none"}
        for key in ("clip-path", "filter", "mask")
    )
    opacity_hidden = zero_opacity(opacity)
    return (
        display == "none"
        or visibility in {"hidden", "collapse"}
        or opacity_hidden
        or effect_hidden
        or str(element.attrib.get("aria-hidden") or "").strip().lower() == "true"
    )

def inspect(element, inherited_hidden=False, text_context=False, inherited_paint=None):
    name = local_name(element.tag)
    if name in NON_RENDERING:
        return [], 0
    hidden = element_hidden(element, inherited_hidden)
    paint = paint_state(element, inherited_paint)
    paint_hidden = name in PAINTED_TEXT and text_paint_hidden(paint)
    current_text_context = text_context or name in TEXT_CONTEXT
    text_parts = []
    graphics = 0
    if not hidden:
        if name in GRAPHICS and not paint_hidden:
            graphics += 1
        if current_text_context and not paint_hidden and element.text:
            text_parts.append(element.text)
    for child in element:
        child_text, child_graphics = inspect(child, hidden, current_text_context, paint)
        text_parts.extend(child_text)
        graphics += child_graphics
        if not hidden and current_text_context and not paint_hidden and child.tail:
            text_parts.append(child.tail)
    return text_parts, graphics

def embedded_numeric_length(value, default=0):
    match = re.fullmatch(r"\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?)(?:[A-Za-z%]+)?\s*", str(value or ""))
    if not match:
        return default
    try:
        number = float(match.group(1))
        return number if number == number and abs(number) != float("inf") else default
    except ValueError:
        return default

def embedded_attribute(element, key):
    for name, value in element.attrib.items():
        if local_name(name).lower() == key:
            return str(value)
    return ""

def embedded_color_visible(value, identifiers):
    literal = re.sub(r"\s+", "", str(value or "")).lower()
    local_paint = re.fullmatch(r'''url\((?:['"])?#([^)'"]+)(?:['"])?\)''', literal)
    if local_paint:
        return urllib.parse.unquote(local_paint.group(1)) in identifiers
    if literal.startswith("url("):
        return False
    return not transparent_color(literal)

def embedded_paint_visible(paint, identifiers, fill=True, stroke=True):
    fill_color = paint.get("color") if paint.get("fill") == "currentcolor" else paint.get("fill")
    stroke_color = paint.get("color") if paint.get("stroke") == "currentcolor" else paint.get("stroke")
    fill_visible = fill and embedded_color_visible(fill_color, identifiers) and not zero_opacity(paint.get("fill-opacity"))
    stroke_visible = (
        stroke
        and embedded_color_visible(stroke_color, identifiers)
        and not zero_opacity(paint.get("stroke-opacity"))
        and embedded_numeric_length(paint.get("stroke-width"), 1) > 0
    )
    return fill_visible or stroke_visible

def embedded_points(value):
    numbers = [float(match.group(0)) for match in re.finditer(r"[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[Ee][-+]?\d+)?", str(value or ""))]
    if len(numbers) % 2 or not all(math.isfinite(number) for number in numbers):
        return []
    return list(zip(numbers[::2], numbers[1::2]))

def embedded_points_have_area(points):
    if not points:
        return False
    origin = points[0]
    direction = next((point for point in points[1:] if point != origin), None)
    if direction is None:
        return False
    first = (direction[0] - origin[0], direction[1] - origin[1])
    return any(
        first[0] * (point[1] - origin[1]) != first[1] * (point[0] - origin[0])
        for point in points[1:]
    )

def embedded_path_geometry(value):
    data = str(value or "").strip()
    if not data:
        return False, False, False
    arity = {"m": 2, "l": 2, "h": 1, "v": 1, "c": 6, "s": 4, "q": 4, "t": 2, "a": 7}
    commands = frozenset("MmZzLlHhVvCcSsQqTtAa")
    number_re = re.compile(r"[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[Ee][-+]?\d+)?")
    index = 0
    command = None
    relative = False
    saw_command = False
    drew_segment = False
    drew_zero_length_segment = False
    fillable = False
    current = (0.0, 0.0)
    subpath_start = None
    fill_direction = None

    def record_fill_point(point):
        nonlocal fill_direction, fillable
        if subpath_start is None or point == subpath_start:
            return
        if fill_direction is None:
            fill_direction = point
            return
        first = (fill_direction[0] - subpath_start[0], fill_direction[1] - subpath_start[1])
        candidate = (point[0] - subpath_start[0], point[1] - subpath_start[1])
        if first[0] * candidate[1] != first[1] * candidate[0]:
            fillable = True

    def skip_whitespace(position):
        while position < len(data) and data[position].isspace():
            position += 1
        return position

    def consume_separator(position, allow_comma):
        position = skip_whitespace(position)
        if position < len(data) and data[position] == ",":
            if not allow_comma:
                return None
            position = skip_whitespace(position + 1)
        return position

    while index < len(data):
        index = skip_whitespace(index)
        if index >= len(data):
            break
        if data[index] in commands:
            raw_command = data[index]
            command = raw_command.lower()
            relative = raw_command.islower()
            if not saw_command and command != "m":
                return False, False, False
            saw_command = True
            index += 1
            if command == "z":
                if subpath_start is not None:
                    drew_segment = drew_segment or current != subpath_start
                    current = subpath_start
                command = None
                continue
        elif command is None:
            return False, False, False

        parameter_count = arity.get(command)
        if not parameter_count:
            return False, False, False
        group_count = 0
        while True:
            values = []
            for parameter in range(parameter_count):
                separated = consume_separator(index, parameter > 0 or group_count > 0)
                if separated is None:
                    return False, False, False
                index = separated
                if index >= len(data) or data[index] in commands:
                    return False, False, False
                if command == "a" and parameter in {3, 4}:
                    if data[index] not in {"0", "1"}:
                        return False, False, False
                    values.append(data[index])
                    index += 1
                else:
                    match = number_re.match(data, index)
                    if match is None:
                        return False, False, False
                    values.append(match.group(0))
                    index = match.end()
            if command == "a" and (float(values[0]) < 0 or float(values[1]) < 0):
                return False, False, False
            numbers = [float(item) for item in values]
            if not all(math.isfinite(number) for number in numbers):
                return False, False, False
            origin = current

            def point(x, y):
                return (origin[0] + x, origin[1] + y) if relative else (x, y)

            if command == "m":
                endpoint = point(numbers[0], numbers[1])
                if group_count == 0:
                    subpath_start = endpoint
                    fill_direction = None
                else:
                    drew_segment = drew_segment or endpoint != current
                    drew_zero_length_segment = drew_zero_length_segment or endpoint == current
                    record_fill_point(endpoint)
                current = endpoint
            elif command in {"l", "t"}:
                endpoint = point(numbers[0], numbers[1])
                drew_segment = drew_segment or endpoint != current
                drew_zero_length_segment = drew_zero_length_segment or endpoint == current
                record_fill_point(endpoint)
                current = endpoint
            elif command == "h":
                endpoint = (origin[0] + numbers[0], origin[1]) if relative else (numbers[0], origin[1])
                drew_segment = drew_segment or endpoint != current
                drew_zero_length_segment = drew_zero_length_segment or endpoint == current
                record_fill_point(endpoint)
                current = endpoint
            elif command == "v":
                endpoint = (origin[0], origin[1] + numbers[0]) if relative else (origin[0], numbers[0])
                drew_segment = drew_segment or endpoint != current
                drew_zero_length_segment = drew_zero_length_segment or endpoint == current
                record_fill_point(endpoint)
                current = endpoint
            elif command == "c":
                points = (point(numbers[0], numbers[1]), point(numbers[2], numbers[3]), point(numbers[4], numbers[5]))
                has_extent = any(item != current for item in points)
                drew_segment = drew_segment or has_extent
                drew_zero_length_segment = drew_zero_length_segment or not has_extent
                for item in points:
                    record_fill_point(item)
                current = points[2]
            elif command in {"s", "q"}:
                points = (point(numbers[0], numbers[1]), point(numbers[2], numbers[3]))
                has_extent = any(item != current for item in points)
                drew_segment = drew_segment or has_extent
                drew_zero_length_segment = drew_zero_length_segment or not has_extent
                for item in points:
                    record_fill_point(item)
                current = points[1]
            elif command == "a":
                endpoint = point(numbers[5], numbers[6])
                drew_segment = drew_segment or endpoint != current
                drew_zero_length_segment = drew_zero_length_segment or endpoint == current
                if numbers[0] > 0 and numbers[1] > 0 and endpoint != current:
                    fillable = True
                record_fill_point(endpoint)
                current = endpoint
            group_count += 1

            index = skip_whitespace(index)
            if index >= len(data):
                return drew_segment, fillable, drew_zero_length_segment
            if data[index] in commands:
                break
    return saw_command and drew_segment, saw_command and fillable, saw_command and drew_zero_length_segment

def embedded_svg_has_renderable_graphic(root):
    elements_by_id = {
        str(element.attrib.get("id")): element
        for element in root.iter()
        if element.attrib.get("id")
    }
    non_rendering = {name.lower() for name in NON_RENDERING}

    def visit(element, inherited_paint=None, inherited_hidden=False, resolving=frozenset(), referenced=False):
        name = local_name(element.tag).lower()
        styles = style_map(element.attrib.get("style"))
        hidden = inherited_hidden or str(element.attrib.get("display") or styles.get("display") or "").strip().lower() == "none"
        hidden = hidden or str(element.attrib.get("visibility") or styles.get("visibility") or "").strip().lower() in {"hidden", "collapse"}
        hidden = hidden or zero_opacity(element.attrib.get("opacity") or styles.get("opacity") or "1")
        if hidden:
            return False
        paint = paint_state(element, inherited_paint)
        if name in non_rendering and not (referenced and name == "symbol"):
            return False
        if name == "use":
            href = embedded_attribute(element, "href")
            fragment = urllib.parse.unquote(href[1:]) if href.startswith("#") else ""
            if not fragment or fragment in resolving or fragment not in elements_by_id:
                return False
            return visit(elements_by_id[fragment], paint, False, resolving | {fragment}, True)
        if name == "path":
            has_segment, has_fill_area, has_zero_length_segment = embedded_path_geometry(element.attrib.get("d"))
            if has_segment:
                return embedded_paint_visible(paint, elements_by_id, fill=has_fill_area, stroke=True)
            if has_zero_length_segment and paint.get("stroke-linecap") in {"round", "square"}:
                return embedded_paint_visible(paint, elements_by_id, fill=False, stroke=True)
        elif name == "rect":
            if embedded_numeric_length(element.attrib.get("width")) > 0 and embedded_numeric_length(element.attrib.get("height")) > 0:
                return embedded_paint_visible(paint, elements_by_id)
        elif name == "circle":
            if embedded_numeric_length(element.attrib.get("r")) > 0:
                return embedded_paint_visible(paint, elements_by_id)
        elif name == "ellipse":
            if embedded_numeric_length(element.attrib.get("rx")) > 0 and embedded_numeric_length(element.attrib.get("ry")) > 0:
                return embedded_paint_visible(paint, elements_by_id)
        elif name == "line":
            start = (embedded_numeric_length(element.attrib.get("x1")), embedded_numeric_length(element.attrib.get("y1")))
            end = (embedded_numeric_length(element.attrib.get("x2")), embedded_numeric_length(element.attrib.get("y2")))
            if start != end:
                return embedded_paint_visible(paint, elements_by_id, fill=False)
        elif name in {"polyline", "polygon"}:
            points = embedded_points(element.attrib.get("points"))
            if len(set(points)) >= 2:
                return embedded_paint_visible(paint, elements_by_id, fill=embedded_points_have_area(points), stroke=True)
        elif name == "text":
            if "".join(element.itertext()).strip() and embedded_numeric_length(paint.get("font-size"), 16) > 0:
                return embedded_paint_visible(paint, elements_by_id)
        elif name == "image":
            if embedded_attribute(element, "href") and embedded_numeric_length(element.attrib.get("width")) > 0 and embedded_numeric_length(element.attrib.get("height")) > 0:
                return True
        if name in {"path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "image"}:
            return False
        return any(visit(child, paint, False, resolving) for child in element)

    return visit(root)

def embedded_png_is_valid(raw):
    try:
        if len(raw) < 45 or raw[:8] != bytes.fromhex("89504e470d0a1a0a"):
            return False
        offset = 8
        saw_header = saw_palette = saw_idat = ended_idat = saw_end = False
        width = height = bit_depth = color_type = 0
        idat_chunks = []
        while offset + 12 <= len(raw):
            length = int.from_bytes(raw[offset:offset + 4], "big")
            chunk_type = raw[offset + 4:offset + 8]
            chunk_end = offset + 12 + length
            if chunk_end > len(raw):
                return False
            chunk_data = raw[offset + 8:offset + 8 + length]
            expected_crc = int.from_bytes(raw[offset + 8 + length:chunk_end], "big")
            if zlib.crc32(chunk_type + chunk_data) & 0xFFFFFFFF != expected_crc:
                return False
            chunk_name = chunk_type.decode("ascii")
            if not re.fullmatch(r"[A-Za-z]{2}[A-Z][A-Za-z]", chunk_name):
                return False
            if not saw_header:
                if chunk_type != b"IHDR" or length != 13:
                    return False
                width = int.from_bytes(chunk_data[:4], "big")
                height = int.from_bytes(chunk_data[4:8], "big")
                bit_depth, color_type = chunk_data[8], chunk_data[9]
                if not width or not height or width > MAX_EMBEDDED_PNG_DIMENSION or height > MAX_EMBEDDED_PNG_DIMENSION:
                    return False
                if bit_depth not in PNG_BIT_DEPTHS.get(color_type, set()) or chunk_data[10] != 0 or chunk_data[11] != 0 or chunk_data[12] != 0:
                    return False
                saw_header = True
            elif chunk_type == b"IHDR":
                return False
            elif chunk_type == b"PLTE":
                entries = length // 3
                if saw_palette or saw_idat or color_type in {0, 4} or not length or length % 3 or entries > 256 or (color_type == 3 and entries > 2 ** bit_depth):
                    return False
                saw_palette = True
            elif chunk_type == b"IDAT":
                if ended_idat or (color_type == 3 and not saw_palette):
                    return False
                saw_idat = True
                idat_chunks.append(chunk_data)
            elif chunk_type == b"IEND":
                if length or chunk_end != len(raw):
                    return False
                saw_end = True
                break
            else:
                if saw_idat:
                    ended_idat = True
                if chunk_name[0].isupper():
                    return False
            offset = chunk_end
        if not saw_header or not idat_chunks or not saw_end:
            return False
        row_bytes = (width * PNG_CHANNELS[color_type] * bit_depth + 7) // 8
        expected_length = height * (row_bytes + 1)
        if expected_length > MAX_EMBEDDED_PNG_DECODED_BYTES:
            return False
        decompressor = zlib.decompressobj()
        decoded = decompressor.decompress(b"".join(idat_chunks), expected_length + 1)
        if len(decoded) > expected_length or decompressor.unconsumed_tail:
            return False
        decoded += decompressor.flush(expected_length + 1 - len(decoded))
        if not decompressor.eof or decompressor.unused_data or len(decoded) != expected_length:
            return False
        return all(decoded[row * (row_bytes + 1)] <= 4 for row in range(height))
    except (ValueError, UnicodeDecodeError, zlib.error):
        return False

try:
    svg_path = Path(sys.argv[1])
    size = svg_path.stat().st_size
    if size > MAX_BYTES:
        raise ValueError(f"SVG exceeds {MAX_BYTES} byte validation limit")
    with svg_path.open("rb") as handle:
        data = handle.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError(f"SVG exceeds {MAX_BYTES} byte validation limit")
    lowered = data.lower()
    if b"\x00" in data:
        raise ValueError("SVG must use a UTF-8-compatible XML encoding")
    if b"<!entity" in lowered:
        raise ValueError("SVG entity declarations are not allowed")
    if b"<!doctype" in lowered:
        if lowered.count(b"<!doctype") != 1 or data.count(DRAWIO_SVG_DOCTYPE) != 1:
            raise ValueError("only the standard draw.io SVG 1.1 DOCTYPE is allowed")
        data = data.replace(DRAWIO_SVG_DOCTYPE, b"", 1)
    root = ET.fromstring(data)
    if local_name(root.tag) != "svg":
        raise ValueError("missing <svg> root")
    if namespace(root.tag) not in {"", SVG_NAMESPACE}:
        raise ValueError("SVG root uses a non-SVG namespace")
    if not stylesheets_supported(root):
        raise ValueError("SVG contains a non-keyframe stylesheet rule")
    element_count = 0
    embedded_svg_images = 0
    embedded_raster_images = 0
    embedded_context = {"bytes": 0}
    identifiers = {
        str(element.attrib.get("id"))
        for element in root.iter()
        if element.attrib.get("id")
    }
    without_xml_declaration = re.sub(br"^\s*<\?xml\s+[^?]*\?>", b"", lowered, count=1)
    external_references = 1 if b"<?" in without_xml_declaration else 0
    unsupported_images = 0
    stack = [(root, 1)]
    while stack:
        element, depth = stack.pop()
        element_count += 1
        if element_count > MAX_ELEMENTS:
            raise ValueError(f"SVG exceeds {MAX_ELEMENTS} element validation limit")
        if depth > MAX_DEPTH:
            raise ValueError(f"SVG exceeds {MAX_DEPTH} level validation limit")
        name = local_name(element.tag).lower()
        element_namespace = namespace(element.tag)
        href = element.attrib.get("href") or element.attrib.get(f"{{{XLINK_NAMESPACE}}}href") or ""
        image_sources = [href] if href else []
        is_image_element = name == "image" and element_namespace in {"", SVG_NAMESPACE}
        is_html_image = name in {"img", "source"} and element_namespace != SVG_NAMESPACE
        if is_html_image:
            image_sources.extend(
                value for value in (element.attrib.get("src"), element.attrib.get("srcset")) if value
            )
        if name == "image" and not is_image_element:
            unsupported_images += 1
        elif is_image_element or is_html_image:
            if not image_sources:
                unsupported_images += 1
            for image_source in image_sources:
                source = str(image_source).strip()
                if source.startswith("#"):
                    if not local_fragment_exists(source, identifiers):
                        unsupported_images += 1
                    continue
                embedded_type = valid_embedded_image_source(source, 0, embedded_context)
                if embedded_type == "svg+xml":
                    embedded_svg_images += 1
                elif embedded_type == "png":
                    embedded_raster_images += 1
                elif source.lower().startswith(("http://", "https://", "//")):
                    external_references += 1
                else:
                    unsupported_images += 1
        elif name in {
            "animate", "animatemotion", "animatetransform", "discard", "feimage", "filter", "lineargradient",
            "link", "mpath", "pattern", "radialgradient", "set", "textpath", "use",
        } and href:
            source = str(href).strip()
            if source.startswith("#"):
                if not local_fragment_exists(source, identifiers):
                    unsupported_images += 1
            elif source.lower().startswith("data:"):
                unsupported_images += 1
            else:
                external_references += 1
        if name in {
            "animate", "animatemotion", "animatetransform", "discard", "embed", "frame",
            "iframe", "object", "script", "set",
        }:
            external_references += 1
        for resource_attribute in {
            "audio": ("src",),
            "base": ("href",),
            "frame": ("src",),
            "input": ("src",),
            "track": ("src",),
            "video": ("src", "poster"),
        }.get(name, ()):
            if element.attrib.get(resource_attribute):
                external_references += 1
        if name == "a" and href:
            navigation = str(href).strip().lower()
            if not navigation.startswith(("#", "http://", "https://", "mailto:")):
                external_references += 1
        # draw.io uses external <a href> values only for text-fallback navigation;
        # unlike image/use/feImage/link sources, they do not load diagram assets.
        if name == "style":
            css = "".join(element.itertext())
            external_references += external_css_references(css, True)
            unsupported_images += missing_local_css_references(css, identifiers)
        for raw_name, value in element.attrib.items():
            key = local_name(raw_name).lower()
            literal = str(value).strip().lower()
            if raw_name == f"{{{XML_NAMESPACE}}}base" or str(raw_name).lower() == "xml:base":
                external_references += 1
            if key.startswith("on") or literal.startswith(("javascript:", "vbscript:", "data:text/html")):
                external_references += 1
            external_references += external_css_references(
                value, key == "style"
            )
            unsupported_images += missing_local_css_references(value, identifiers)
        stack.extend((child, depth + 1) for child in reversed(list(element)))
    visible_text, visible_graphics = inspect(root)
    renderable_graphics = 1 if embedded_svg_has_renderable_graphic(root) else 0
    flow_animation = has_flow_animation(root)
    color_scheme = style_map(root.attrib.get("style")).get("color-scheme", "")
    color_scheme_tokens = color_scheme.lower().split()
    svg_theme = (
        color_scheme_tokens[0]
        if len(color_scheme_tokens) == 1 and color_scheme_tokens[0] in {"light", "dark"}
        else "adaptive"
        if len(color_scheme_tokens) == 2 and set(color_scheme_tokens) == {"light", "dark"}
        else ""
    )
    canvas_width = canvas_dimension(root.attrib.get("width"))
    canvas_height = canvas_dimension(root.attrib.get("height"))
    print(json.dumps({
        "visible_text": " ".join(" ".join(visible_text).split()),
        "visible_graphics": visible_graphics,
        "renderable_graphics": renderable_graphics,
        "embedded_svg_images": embedded_svg_images,
        "embedded_raster_images": embedded_raster_images,
        "external_references": external_references,
        "unsupported_images": unsupported_images,
        "flow_animation": flow_animation,
        "theme": svg_theme,
        "canvas_width": canvas_width,
        "canvas_height": canvas_height,
        "size": size,
    }))
except Exception as error:
    print(str(error), file=sys.stderr)
    raise SystemExit(1)
