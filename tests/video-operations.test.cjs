const test = require('node:test');
const assert = require('node:assert/strict');
const { VideoApiHub } = require('../dist/nodes/VideoApiHub/VideoApiHub.node.js');

const node = new VideoApiHub();
const input = 'uploads/source.mp4';
const audio = 'uploads/music.mp3';
const common = { output_type: 'signed_url', output_expiry: 600, output_format: 'mp4' };

async function check(params, path, expected) {
	const calls = [];
	const values = { outputType: 'signed_url', outputExpiry: 600, ...params };
	const result = await node.execute.call({
		getInputData: () => [{ json: {} }],
		getNodeParameter: (key, index, fallback) => {
			assert.ok(key in values || fallback !== undefined, 'Unexpected parameter ' + key);
			return values[key] ?? fallback;
		},
		helpers: {
			httpRequestWithAuthentication: async (credential, options) => {
				calls.push({ credential, options });
				return { task_id: 'example' };
			},
		},
	});
	assert.deepEqual(calls, [
		{
			credential: 'videoApiHubApi',
			options: {
				method: 'POST',
				url: 'https://api.videoapihub.com/v1/video/' + path,
				json: true,
				body: { ...common, ...expected },
			},
		},
	]);
	assert.equal(result[0][0].json.task_id, 'example');
}

test('Social Export shows sources and crop before delivery, without a format selector', () => {
	const fields = node.description.properties.filter((p) => {
		const show = p.displayOptions?.show;
		return show?.resource?.includes('videoEdit') && show.operation?.includes('socialExport');
	});
	assert.deepEqual(
		fields.map((p) => p.name),
		['input', 'soundtrack', 'socialRatio', 'outputType', 'outputExpiry', 'outputOptions'],
	);
	assert.equal(fields[2].default, '9:16');
});
test('Social Export fixes MP4 and maps every crop ratio', async () => {
	for (const socialRatio of ['9:16', '1:1', '4:5']) {
		await check(
			{ resource: 'videoEdit', operation: 'socialExport', input, soundtrack: audio, socialRatio },
			'social-export',
			{ input, options: { audio_key: audio, aspect_ratio: socialRatio } },
		);
	}
});
test('Add Audio retains its mix and volume settings', () =>
	check(
		{
			resource: 'videoAudio',
			operation: 'addAudio',
			input,
			outputFormat: 'mov',
			audioKey: audio,
			mixMode: 'mix',
			audioOptions: { volume: 0.3 },
		},
		'add-audio',
		{ input, output_format: 'mov', options: { audio_key: audio, mix_mode: 'mix', volume: 0.3 } },
	));
test('Resize retains preset and fit mode', () =>
	check(
		{
			resource: 'videoEdit',
			operation: 'resize',
			input,
			outputFormat: 'mp4',
			sizeMode: 'preset',
			aspectRatio: 'mobile_9_16',
			fitMode: 'cover',
		},
		'convert-aspect-ratio',
		{ input, options: { aspect_ratio: 'mobile_9_16', fit_mode: 'cover' } },
	));
test('Merge preserves video order', () =>
	check(
		{
			resource: 'videoCreate',
			operation: 'merge',
			outputFormat: 'mp4',
			videoKeys: { videoValues: [{ source: input }, { source: 'uploads/end.mp4' }] },
		},
		'merge',
		{ options: { video_keys: [input, 'uploads/end.mp4'] } },
	));
test('JSON video retains its canvas', () =>
	check(
		{
			resource: 'videoCreate',
			operation: 'createFromDesign',
			outputFormat: 'mp4',
			canvasPreset: '720x1280',
			designDuration: 10,
			fps: 30,
			backgroundType: 'solid',
			backgroundColor: '#fff',
		},
		'create',
		{
			spec: {
				width: 720,
				height: 1280,
				duration_seconds: 10,
				fps: 30,
				background: { color: '#fff' },
				layers: [],
			},
		},
	));
