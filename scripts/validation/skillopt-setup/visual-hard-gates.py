import hashlib, runpy, sys
module = runpy.run_path(sys.argv[1])
evaluator = module['AgentSkillsEvaluator']({'judge_backend': 'heuristic'})
result = evaluator.score(
    {
        'id': 'semantic-after-hard-gates',
        'skill_name': 'test-skill',
        'expected_behavior': ['semantic requirement'],
        'deterministic_assertions': ['contains: hard-token'],
        'visual_assertions': [],
    },
    {'returncode': 0, 'response': 'hard-token only', 'artifacts': []},
)
assert result['hard'] == 0, result
assert result['judge_backend'] == 'deterministic+heuristic', result
assert any(item['text'] == 'Response semantically reflects expected behavior' for item in result['assertion_results']), result

missing = module['_match_visual_assertion'](
    [{'path': 'result.svg', 'kind': 'svg', 'valid': True}],
    'svg_contains: *.svg Visible',
)
assert not missing['passed'] and 'visible-text metadata' in missing['evidence'], missing
metadata_only = module['_match_visual_assertion'](
    [{'path': 'result.svg', 'kind': 'svg', 'valid': True, 'visible_text': ''}],
    'svg_contains: *.svg MetadataOnly',
)
assert not metadata_only['passed'], metadata_only
self_contained_svg = {
    'path': 'result.svg',
    'kind': 'svg',
    'valid': True,
    'embedded_svg_images': 1,
    'external_references': 0,
    'unsupported_images': 0,
    'flow_animation': True,
}
assert module['_match_visual_assertion'](
    [self_contained_svg],
    'svg_self_contained_images: *.svg',
)['passed']
assert not module['_match_visual_assertion'](
    [{**self_contained_svg, 'external_references': 1}],
    'svg_self_contained_images: *.svg',
)['passed']
assert module['_match_visual_assertion'](
    [self_contained_svg],
    'svg_has_flow_animation: *.svg',
)['passed']
assert not module['_match_visual_assertion'](
    [{**self_contained_svg, 'flow_animation': False}],
    'svg_has_flow_animation: *.svg',
)['passed']
self_contained_drawio = {
    'path': 'result.drawio',
    'kind': 'drawio',
    'valid': True,
    'page_count': 2,
    'adaptive_colors': True,
    'native_stencil_count': 2,
    'uncompressed': True,
    'self_contained_svg': True,
    'embedded_svg_sha256s': ['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'],
    'embedded_svg_cell_sha256s': [
        hashlib.sha256(
            'logo\0aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'.encode('utf-8')
        ).hexdigest(),
    ],
    'animation_on': True,
    'animation_off': False,
    'directed_flow_edges': 1,
    'animated_edges': 1,
    'animated_static_edges': 0,
    'cell_id_sha256s': [
        hashlib.sha256(value.encode('utf-8')).hexdigest()
        for value in ('client', 'api', 'cache')
    ],
    'native_stencil_cell_id_sha256s': [
        hashlib.sha256('cache'.encode('utf-8')).hexdigest(),
    ],
    'directed_edge_sha256s': [
        hashlib.sha256('client\0api'.encode('utf-8')).hexdigest(),
        hashlib.sha256('api\0cache'.encode('utf-8')).hexdigest(),
    ],
    'link_sha256s': [
        hashlib.sha256('https://docs.example.invalid/product'.encode('utf-8')).hexdigest(),
    ],
    'edge_role_sha256s': [
        hashlib.sha256('edge-client-api\0request'.encode('utf-8')).hexdigest(),
    ],
    'profile_style_sha256s': [
        hashlib.sha256(value.encode('utf-8')).hexdigest()
        for value in (
            'api\0designProfile\0neon-hub',
            'api\0strokeColor\0light-dark(#4D7C0F,#D7FF00)',
        )
    ],
    'page_graphs': [
        {
            'page_name_sha256': hashlib.sha256('Runtime'.encode('utf-8')).hexdigest(),
            'adaptive_colors': True,
            'cell_id_sha256s': [
                hashlib.sha256(value.encode('utf-8')).hexdigest()
                for value in ('client', 'api')
            ],
            'native_stencil_cell_id_sha256s': [],
            'directed_edge_sha256s': [
                hashlib.sha256('client\0api'.encode('utf-8')).hexdigest(),
            ],
            'edge_role_sha256s': [
                hashlib.sha256('edge-client-api\0request'.encode('utf-8')).hexdigest(),
            ],
            'profile_style_sha256s': [
                hashlib.sha256(value.encode('utf-8')).hexdigest()
                for value in (
                    'api\0designProfile\0neon-hub',
                    'api\0strokeColor\0light-dark(#4D7C0F,#D7FF00)',
                )
            ],
            'link_sha256s': [],
        },
        {
            'page_name_sha256': hashlib.sha256('Data Path'.encode('utf-8')).hexdigest(),
            'adaptive_colors': True,
            'cell_id_sha256s': [hashlib.sha256('cache'.encode('utf-8')).hexdigest()],
            'native_stencil_cell_id_sha256s': [
                hashlib.sha256('cache'.encode('utf-8')).hexdigest(),
            ],
            'directed_edge_sha256s': [],
            'edge_role_sha256s': [],
            'profile_style_sha256s': [],
            'link_sha256s': [
                hashlib.sha256(
                    'https://docs.example.invalid/product'.encode('utf-8')
                ).hexdigest(),
            ],
        },
    ],
}
assert module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_valid: *.drawio min_pages=2 min_native_stencils=2 uncompressed=1 self_contained_svg=1 animation_on=1 adaptive_colors=1',
)['passed']
assert not module['_match_visual_assertion'](
    [{
        **self_contained_drawio,
        'adaptive_colors': False,
        'page_graphs': [
            self_contained_drawio['page_graphs'][0],
            {**self_contained_drawio['page_graphs'][1], 'adaptive_colors': False},
        ],
    }],
    'drawio_valid: *.drawio adaptive_colors=1',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_valid: *.drawio animation_off=1',
)['passed']
assert not module['_match_visual_assertion'](
    [{**self_contained_drawio, 'directed_flow_edges': 0, 'animated_edges': 0}],
    'drawio_valid: *.drawio animation_on=1',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_valid: *.drawio animation_on=1 animation_off=1',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_valid: *.drawio unsupported=1',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_valid: *.drawio uncompressed=2',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_valid: *.drawio adaptive_colors=2',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_valid: *.drawio min_pages=0',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_valid: *.drawio min_native_stencils=3',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_valid: *.drawio min_native_stencils=3 uncompressed=1',
)['passed']
assert module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_self_contained_svg: *.drawio',
)['passed']
assert not module['_match_visual_assertion'](
    [{**self_contained_drawio, 'self_contained_svg': False}],
    'drawio_self_contained_svg: *.drawio',
)['passed']
compressed_self_contained_drawio = {**self_contained_drawio, 'uncompressed': False}
assert module['_match_visual_assertion'](
    [compressed_self_contained_drawio],
    'drawio_valid: *.drawio self_contained_svg=1',
)['passed']
assert not module['_match_visual_assertion'](
    [compressed_self_contained_drawio],
    'drawio_self_contained_svg: *.drawio',
)['passed']
assert module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_embeds_svg_sha256: *.drawio aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
)['passed']
assert module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_embeds_svg_sha256: *.drawio aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa cell=logo',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_embeds_svg_sha256: *.drawio aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa cell=other-logo',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_embeds_svg_sha256: *.drawio bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_embeds_svg_sha256: *.drawio AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_embeds_svg_sha256: *.drawio abc',
)['passed']
assert not module['_match_visual_assertion'](
    [{**self_contained_drawio, 'embedded_svg_sha256s': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'}],
    'drawio_embeds_svg_sha256: *.drawio aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
)['passed']
assert module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio ids=client,api,cache native_ids=cache edges=client>api,api>cache not_edges=api>client edge_roles=edge-client-api:request profile_styles=api:designProfile:neon-hub,api:strokeColor:light-dark%28%234D7C0F%2C%23D7FF00%29 links=https://docs.example.invalid/product',
)['passed']
assert module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio page=Runtime ids=client,api edges=client>api edge_roles=edge-client-api:request profile_styles=api:designProfile:neon-hub',
)['passed']
assert module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio page=Data%20Path ids=cache native_ids=cache links=https://docs.example.invalid/product',
)['passed']
split_profile_digests = {
    name: hashlib.sha256(value.encode('utf-8')).hexdigest()
    for name, value in {
        'profile': 'api\0designProfile\0neon-hub',
        'stroke': 'api\0strokeColor\0light-dark(#4D7C0F,#D7FF00)',
        'shadow': f'api\0shadow\0{0}',
    }.items()
}
split_profile_drawio = {
    **self_contained_drawio,
    'profile_style_sha256s': sorted(split_profile_digests.values()),
    'page_graphs': [
        {
            **self_contained_drawio['page_graphs'][0],
            'profile_style_sha256s': [
                split_profile_digests['profile'],
                split_profile_digests['stroke'],
            ],
        },
        {
            **self_contained_drawio['page_graphs'][1],
            'cell_id_sha256s': [hashlib.sha256('api'.encode('utf-8')).hexdigest()],
            'profile_style_sha256s': [
                split_profile_digests['profile'],
                split_profile_digests['shadow'],
            ],
        },
    ],
}
assert not module['_match_visual_assertion'](
    [split_profile_drawio],
    'drawio_graph: *.drawio profile_styles=api:designProfile:neon-hub,api:strokeColor:light-dark%28%234D7C0F%2C%23D7FF00%29,api:shadow:0',
)['passed']
assert module['_match_visual_assertion'](
    [split_profile_drawio],
    'drawio_graph: *.drawio page=Runtime profile_styles=api:designProfile:neon-hub,api:strokeColor:light-dark%28%234D7C0F%2C%23D7FF00%29',
)['passed']
assert module['_match_visual_assertion'](
    [split_profile_drawio],
    'drawio_graph: *.drawio page=Data%20Path profile_styles=api:designProfile:neon-hub,api:shadow:0',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio page=Runtime ids=cache',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio page=Missing ids=client',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio native_ids=api',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio edge_roles=edge-client-api:event',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio ids=database edges=api>client',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio not_edges=client>api',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio links=https://docs.example.invalid/missing',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio page=Data%20Path profile_styles=api:designProfile:neon-hub',
)['passed']
assert not module['_match_visual_assertion'](
    [self_contained_drawio],
    'drawio_graph: *.drawio profile_styles=api:strokeColor:%23FFFFFF',
)['passed']
for invalid_profile_styles in (
    'bad%20id:designProfile:neon-hub',
    'api:bad%3Dkey:value',
    'api:image:value',
    'api:strokeColor:%00',
    'api:strokeColor:%FF',
    f"api:strokeColor:{'a' * 2049}",
    ','.join(f'profile-{index}:designProfile:technical' for index in range(129)),
):
    assert not module['_match_visual_assertion'](
        [self_contained_drawio],
        f'drawio_graph: *.drawio profile_styles={invalid_profile_styles}',
    )['passed']
