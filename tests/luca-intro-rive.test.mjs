import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const asset = join(root, 'rive/page-transition.riv');
const sourcePath = join(root, 'rive/source/luca-intro/openrive.json');

test('page-transition Rive draws LUCA in the intro and retains the nested transition artboard', () => {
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
  assert.equal(trims.length, 4, 'each letter should use a Rive trim-path reveal');
  const main = wordmark.animations.find((animation) => animation.props.name === 'main');
  assert.ok(main, 'missing draw-on timeline');
  assert.equal(main.props.duration, 30, 'the complete intro reveal must finish within the first half-second');
  assert.equal(main.props.loopValue, 0, 'the wordmark should hold once fully drawn');
  assert.equal(main.children.length, 4, 'draw-on timeline should animate all four letter paths');
  const animatedTrimIds = main.children.map((track) => track.props.objectId).sort();
  assert.deepEqual(animatedTrimIds, trims.map((trim) => trim.id).sort());
  for (const track of main.children) {
    const endTrack = track.children.find((property) => property.props.propertyKey === 115);
    assert.ok(endTrack, 'letter trim path must animate its end value');
    const frames = endTrack.children.map((frame) => frame.props);
    assert.equal(frames[0].value, 0, 'each letter starts concealed');
    assert.equal(frames.at(-1).value, 1, 'each letter completes its reveal');
  }

  const nested = transition.objects.find((object) => object.type === 'NestedArtboard');
  assert.ok(nested, 'page transition should retain its nested logo artboard');
  assert.equal(nested.props.artboardId, wordmark.id, 'transition still references the Luca wordmark');
  assert.ok(Math.abs(nested.props.scaleX - 4.4) < 1e-4, 'mobile intro wordmark should be sized to read as LUCA');
  assert.ok(Math.abs(nested.props.scaleY - 4.4) < 1e-4, 'mobile intro wordmark should be sized to read as LUCA');
});
