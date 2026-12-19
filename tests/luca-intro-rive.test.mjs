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
