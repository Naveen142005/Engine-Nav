import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { Chess } from 'chess.js';
import { StockfishEngine } from '../src/lib/engine.ts';

const fen = new Chess().fen();

function setup(t, isolated = true) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const workers = [];
  globalThis.crossOriginIsolated = isolated;
  globalThis.Worker = class {
    commands = [];
    constructor(url) {
      this.url = url;
      workers.push(this);
    }
    postMessage(command) {
      this.commands.push(command);
    }
    terminate() {
      this.terminated = true;
    }
    async send(data) {
      this.onmessage({ data });
      await setImmediate();
    }
    async handshake() {
      assert.deepEqual(this.commands, ['uci']);
      await this.send('uciok');
      assert(this.commands.includes('setoption name MultiPV value 2'));
      assert.equal(this.commands.at(-1), 'isready');
      await this.send('readyok');
      assert.deepEqual(this.commands.slice(-2), ['ucinewgame', 'isready']);
      await this.send('readyok');
      assert.equal(this.commands.at(-1), 'go depth 14');
    }
  };
  const controller = new AbortController();
  const engine = new StockfishEngine(controller.signal);
  t.after(() => {
    engine.dispose();
    delete globalThis.Worker;
    delete globalThis.crossOriginIsolated;
  });
  return { workers, engine, controller };
}

test('the new-game ready reply cannot clear a subsequent search listener', async t => {
  const { workers, engine } = setup(t);
  const result = engine.evaluate(fen, 14);
  await workers[0].handshake();
  await workers[0].send('info depth 14 multipv 2 score cp 17 pv d2d4');
  t.mock.timers.tick(301);
  await workers[0].send('info depth 14 multipv 1 score cp 23 pv e2e4');
  await workers[0].send('bestmove e2e4 ponder e7e5');
  assert.deepEqual((await result).lines.map(line => line.scoreCp), [23, 17]);
});

test('a missing bestmove retries once on single and then reports a timeout', async t => {
  const { workers, engine } = setup(t);
  const result = engine.evaluate(fen, 14);
  await workers[0].handshake();
  t.mock.timers.tick(4000);
  await setImmediate();
  assert(workers[0].terminated);
  assert.match(workers[1].url, /lite-single\.js$/);
  await workers[1].handshake();
  assert.equal(workers[1].commands.at(-2), 'position fen ' + fen);
  t.mock.timers.tick(10000);
  await assert.rejects(result, /timed out waiting for bestmove/);
  assert(workers[1].terminated);
  assert.equal(workers.length, 2);
});

test('stop during startup terminates without spawning a fallback', async t => {
  const { workers, controller, engine } = setup(t);
  const result = engine.evaluate(fen, 14);
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
  assert.equal(workers.length, 1);
  assert(workers[0].terminated);
});

test('a non-isolated page goes straight to single-threaded Stockfish', async t => {
  const { workers, engine } = setup(t, false);
  const result = engine.evaluate(fen, 14);
  assert.match(workers[0].url, /lite-single\.js$/);
  workers[0].onerror({ message: 'worker failed', preventDefault() {} });
  await assert.rejects(result, /worker failed/);
});

test('only completed same-depth evaluations are reused, and Black scores are inverted', async t => {
  const { engine, workers } = setup(t);
  const chess = new Chess();
  chess.move('e4');
  const after = chess.fen();
  const result = engine.evaluate(after, 14);
  const worker = workers[0];
  await worker.handshake();
  await worker.send('info depth 14 multipv 1 score cp -35 pv e7e5');
  await worker.send('bestmove e7e5');
  assert.equal((await result).scoreCp, 35);
  const count = worker.commands.length;
  assert.equal((await engine.evaluate(after, 14)).bestMoveSan, 'e5');
  assert.equal(worker.commands.length, count);
  const deeper = engine.evaluate(after, 15);
  assert.equal(worker.commands.at(-1), 'go depth 15');
  await worker.send('info depth 15 multipv 1 score mate 3 pv c7c5');
  await worker.send('bestmove c7c5');
  assert.equal((await deeper).mate, -3);
});
