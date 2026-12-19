import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const asset = join(root, 'rive/page-transition.riv');
const sourcePath = join(root, 'rive/source/luca-intro/openrive.json');

test('page-transition Rive repeatedly writes and wipes green LUCA on brown until the loader closes', () => {
  assert.ok(existsSync(asset), 'missing page-transition.riv');
  assert.ok(existsSync(sourcePath), 'missing editable OpenRive source');
  const source = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const boards = source.document.artboards;
  const wordmark = boards.find((board) => board.artboard.props.name === 'luca-wordmark');
  const transition = boards.find((board) => board.artboard.props.name === 'page-transition');
  assert.ok(wordmark, 'missing Luca wordmark artboard');
  assert.ok(transition, 'missing page-transition artboard');

  const letterNames = wordmark.objects
    .filter((object) => object.type === 'Shape' && /^Luca letter [LUCA]$/.test(object.props.name))
    .map((object) => object.props.name)
    .sort();
  assert.deepEqual(letterNames, ['Luca letter A', 'Luca letter C', 'Luca letter L', 'Luca letter U']);

  const trims = wordmark.objects.filter((object) => object.type === 'TrimPath');
  assert.equal(trims.length, 4, 'each letter should use a Rive trim-path reveal/wipe');
  const main = wordmark.animations.find((animation) => animation.props.name === 'main');
  assert.ok(main, 'missing repeating draw/wipe timeline');
  assert.equal(main.props.duration, 120, 'the write/wipe loop should take about two seconds rather than flashing');
  assert.equal(main.props.loopValue, 1, 'draw/wipe sequence should repeat while the loader remains visible');
  assert.equal(main.children.length, 8, 'timeline should animate start and end trims for all four letters');
  const animatedTrimIds = [...new Set(main.children.map((track) => track.props.objectId))].sort();
  assert.deepEqual(animatedTrimIds, trims.map((trim) => trim.id).sort());
  for (const trim of trims) {
    const tracks = main.children.filter((track) => track.props.objectId === trim.id);
    const propertyKeys = tracks.map((track) => track.children[0].props.propertyKey).sort();
    assert.deepEqual(propertyKeys, [114, 115], 'each letter needs both draw and wipe animation');
    const startTrack = tracks.find((track) => track.children[0].props.propertyKey === 114);
    const endTrack = tracks.find((track) => track.children[0].props.propertyKey === 115);
    assert.equal(endTrack.children[0].children[0].props.value, 0, 'each letter starts concealed');
    assert.equal(endTrack.children[0].children.at(-1).props.value, 1, 'each letter completes its write');
    assert.equal(startTrack.children[0].children.at(-1).props.value, 1, 'each letter is fully wiped before the next loop');
  }
  const drawCompleteAtFrame = Math.max(...main.children
    .filter((track) => track.children[0].props.propertyKey === 115)
    .map((track) => track.children[0].children.at(-2).props.frame));
  const firstWipeAtFrame = Math.min(...main.children
    .filter((track) => track.children[0].props.propertyKey === 114)
    .map((track) => track.children[0].children[1].props.frame));
  assert.equal(drawCompleteAtFrame, 48, 'finish writing LUCA in the first 0.8 seconds');
  assert.equal(firstWipeAtFrame, 72, 'hold the completed wordmark before erasing it');

  const wordmarkColors = wordmark.objects.filter((object) => object.type === 'SolidColor');
  assert.equal(wordmarkColors.length, 4);
  assert.ok(wordmarkColors.every((color) => color.props.colorValue === 0xffd2ff00), 'LUCA strokes should be green');

  const transitionColors = transition.objects.filter((object) => object.type === 'SolidColor');
  assert.equal(transitionColors.length, 1);
  assert.equal(transitionColors[0].props.colorValue, 0xff4a2e20, 'loader background should be brown');

  const nested = transition.objects.find((object) => object.type === 'NestedArtboard');
  assert.ok(nested, 'page transition should retain its nested logo artboard');
  assert.equal(nested.props.artboardId, wordmark.id, 'transition still references the Luca wordmark');
  assert.ok(Math.abs(nested.props.scaleX - 4.4) < 1e-4, 'mobile intro wordmark should be sized to read as LUCA');
  assert.ok(Math.abs(nested.props.scaleY - 4.4) < 1e-4, 'mobile intro wordmark should be sized to read as LUCA');
});

test('the brown Luca loader lifts away to reveal the website after page load', () => {
  const runtime = readFileSync(join(root, 'js/lando.gold-v3.js'), 'utf8');
  const stylesheet = readFileSync(join(root, 'css/luca-site-fix.css'), 'utf8');
  const handoffStart = runtime.indexOf('function H$');
  const handoffEnd = runtime.indexOf('var xU', handoffStart);
  assert.notEqual(handoffStart, -1, 'missing Rive page-in hand-off');
  const handoff = runtime.slice(handoffStart, handoffEnd);
  assert.match(handoff, /ZK\.style\.visibility="visible"/, 'the loader must be restored before it exits');
  assert.match(handoff, /ZK\.style\.pointerEvents="none"/, 'the exiting curtain must not block the revealed page');
  assert.match(handoff, /ZK\.classList\.add\("luca-opening"\)/, 'the reveal must start with the actual Rive page-in');
  assert.match(handoff, /\},900\)/, 'the loader must stay visible for the full reveal');
  assert.ok(runtime.includes('ZK.classList.remove("luca-opening")'), 'reset the reveal before the next page transition');
  assert.match(stylesheet, /\.transition-w::before/, 'an opaque brand-brown curtain must remain above the website');
  assert.match(stylesheet, /background:\s*#4a2e20/i, 'the curtain must match the existing loader backdrop');
  assert.match(stylesheet, /\.transition-w \.transition-rive\s*\{[^}]*z-index:\s*1/s, 'the Rive mark must remain on its own layer');
  assert.match(stylesheet, /\.transition-w\.luca-opening::before/, 'the exit curtain must cover transparent or changing Rive frames');
  assert.match(stylesheet, /z-index:\s*2/, 'the curtain must sit above the Rive canvas during the reveal');
  assert.match(stylesheet, /@keyframes luca-loader-reveal/, 'the page hand-off needs a visible motion sequence');
  assert.match(stylesheet, /\.transition-w\.luca-opening/, 'the Rive transition overlay must run the curtain animation');
  assert.match(stylesheet, /-105%/, 'the brown loader should lift away to reveal the website');
  assert.match(stylesheet, /prefers-reduced-motion:\s*reduce/, 'shorten the curtain motion for reduced-motion users');
});
